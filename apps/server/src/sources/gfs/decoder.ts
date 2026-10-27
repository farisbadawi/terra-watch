/**
 * A GRIB2 decoder for exactly what NOAA GFS publishes, written from the WMO
 * specification (FM 92 GRIB edition 2) with no dependencies:
 *
 * - grid definition template 3.0 (regular latitude/longitude),
 * - product definition templates 4.0 and 4.8 (only the shared leading octets are read),
 * - data representation template 5.3 (complex packing with spatial differencing),
 * - bitmap indicator 255 (none) or 0 (a bitmap follows, as GFS uses for land only fields),
 * - data template 7.3.
 *
 * Anything else throws a GribError rather than guessing. Only the first field
 * of a message is decoded.
 */

export class GribError extends Error {
  override name = 'GribError';
}

export interface GribGrid {
  /** Points along a parallel (columns) and along a meridian (rows). */
  nx: number;
  ny: number;
  /** First grid point and the signed step between points, in degrees, in scan order. */
  lat0: number;
  lon0: number;
  dlat: number;
  dlon: number;
}

export interface GribField {
  discipline: number;
  /** Parameter category and number (code table 4.1 and 4.2), for example 2 and 2 for UGRD. */
  category: number;
  number: number;
  /** Product definition template: 0 for an instant, 8 for an average or accumulation. */
  productTemplate: number;
  referenceTime: Date;
  grid: GribGrid;
  /** One value per grid point, rows in scan order. NaN where a bitmap marks no data. */
  values: Float32Array;
}

/** GRIB2 stores signed integers as sign and magnitude, not two's complement (regulation 92.1.5). */
const signMagnitude = (raw: number, bits: number) => {
  const sign = 2 ** (bits - 1);
  return raw >= sign ? -(raw - sign) : raw;
};

/** Reads big endian unsigned integers of any width up to 52 bits from a bit offset. */
function readBits(data: Uint8Array, offset: number, width: number): number {
  let value = 0;
  let pos = offset;
  let left = width;
  while (left > 0) {
    const used = pos & 7;
    const take = Math.min(8 - used, left);
    const chunk = (data[pos >>> 3]! >>> (8 - used - take)) & ((1 << take) - 1);
    value = value * (1 << take) + chunk;
    pos += take;
    left -= take;
  }
  return value;
}

/** Reads `count` packed values of `width` bits into `out`, returning the bit offset after them. */
function readMany(data: Uint8Array, offset: number, width: number, count: number, out: number[]) {
  for (let i = 0; i < count; i++)
    out.push(width === 0 ? 0 : readBits(data, offset + i * width, width));
  return offset + width * count;
}

const byteAlign = (bitOffset: number) => Math.ceil(bitOffset / 8) * 8;

interface Sections {
  s1: number;
  s3: number;
  s4: number;
  s5: number;
  s6: number;
  s7: number;
  s7Length: number;
}

/** Finds the first complete set of sections 1 to 7. */
function locate(bytes: Uint8Array, view: DataView): Sections {
  if (bytes.length < 16 || String.fromCharCode(...bytes.subarray(0, 4)) !== 'GRIB')
    throw new GribError('Not a GRIB message (missing the GRIB indicator)');
  if (bytes[7] !== 2) throw new GribError(`GRIB edition ${bytes[7]} is not supported, only 2`);
  const total = Number(view.getBigUint64(8));
  if (total > bytes.length)
    throw new GribError(`Truncated GRIB message: ${bytes.length} of ${total} bytes`);

  const found: Partial<Sections> = {};
  let p = 16;
  while (p + 5 <= total) {
    if (view.getUint32(p) === 0x37373737) break; // "7777", end of message
    const length = view.getUint32(p);
    const number = bytes[p + 4]!;
    if (length < 5 || p + length > total)
      throw new GribError(`Section ${number} overruns the message`);
    const key = `s${number}` as keyof Sections;
    if (number >= 1 && number <= 7 && found[key] == null) found[key] = p;
    if (number === 7) {
      found.s7Length = length;
      break;
    }
    p += length;
  }
  for (const n of [1, 3, 4, 5, 6, 7]) {
    if (found[`s${n}` as keyof Sections] == null) throw new GribError(`Section ${n} is missing`);
  }
  return found as Sections;
}

function readGrid(bytes: Uint8Array, view: DataView, s3: number): GribGrid {
  const template = view.getUint16(s3 + 12);
  if (template !== 0)
    throw new GribError(`Grid template 3.${template} is not supported, only 3.0 (lat/lon)`);
  const nx = view.getUint32(s3 + 30);
  const ny = view.getUint32(s3 + 34);
  if (view.getUint32(s3 + 6) !== nx * ny)
    throw new GribError('Grid point count does not match Ni x Nj');
  const basic = view.getUint32(s3 + 38);
  const subdivisions = view.getUint32(s3 + 42);
  // Angles are in micro degrees unless a basic angle and its subdivisions say otherwise.
  const unit = basic === 0 || basic === 0xffffffff ? 1e-6 : basic / subdivisions;
  const angle = (o: number) => signMagnitude(view.getUint32(s3 + o), 32) * unit;
  const lat0 = angle(46);
  const lon0 = angle(50);
  const lat1 = angle(55);
  const lon1 = angle(59);
  const di = view.getUint32(s3 + 63);
  const dj = view.getUint32(s3 + 67);
  const scan = bytes[s3 + 71]!;
  // Flag 0x20 (columns consecutive) and 0x10 (alternating rows) would change the point order.
  if (scan & 0x30) throw new GribError(`Scanning mode ${scan} is not supported`);
  const stepX = di === 0xffffffff ? Math.abs(lon1 - lon0) / (nx - 1) : di * unit;
  const stepY = dj === 0xffffffff ? Math.abs(lat1 - lat0) / (ny - 1) : dj * unit;
  return {
    nx,
    ny,
    lat0,
    lon0,
    dlat: scan & 0x40 ? stepY : -stepY,
    dlon: scan & 0x80 ? -stepX : stepX,
  };
}

/** Unpacks data template 7.3 into the integers X of `Y = (R + X * 2^E) / 10^D`. */
function unpackComplex(
  bytes: Uint8Array,
  view: DataView,
  s5: number,
  s7: number,
  s7Length: number,
  count: number,
) {
  const refBits = bytes[s5 + 19]!;
  const missing = bytes[s5 + 22]!;
  if (missing !== 0)
    throw new GribError(`Missing value management ${missing} is not supported, only 0`);
  const groups = view.getUint32(s5 + 31);
  const widthRef = bytes[s5 + 35]!;
  const widthBits = bytes[s5 + 36]!;
  const lengthRef = view.getUint32(s5 + 37);
  const lengthStep = bytes[s5 + 41]!;
  const lastLength = view.getUint32(s5 + 42);
  const lengthBits = bytes[s5 + 46]!;
  const order = bytes[s5 + 47]!;
  const extra = bytes[s5 + 48]!;
  if (order !== 1 && order !== 2)
    throw new GribError(`Spatial differencing order ${order} is not supported, only 1 or 2`);
  if (extra < 1 || extra > 6) throw new GribError(`Bad spatial differencing octet count ${extra}`);

  const x = new Float64Array(count);
  if (groups === 0) return x;

  const data = bytes.subarray(s7 + 5, s7 + s7Length);
  const dataBits = data.length * 8;
  // The first one or two original values, then the overall minimum of the differences.
  const descriptor = (i: number) =>
    signMagnitude(readBits(data, i * extra * 8, extra * 8), extra * 8);
  const first = [descriptor(0), order === 2 ? descriptor(1) : 0];
  const minimum = descriptor(order);
  let bit = (order + 1) * extra * 8;

  const refs: number[] = [];
  const widths: number[] = [];
  const lengths: number[] = [];
  bit = byteAlign(readMany(data, bit, refBits, groups, refs));
  bit = byteAlign(readMany(data, bit, widthBits, groups, widths));
  bit = byteAlign(readMany(data, bit, lengthBits, groups, lengths));
  let total = 0;
  let packedBits = 0;
  for (let g = 0; g < groups; g++) {
    widths[g]! += widthRef;
    lengths[g] = g === groups - 1 ? lastLength : lengthRef + lengths[g]! * lengthStep;
    total += lengths[g]!;
    packedBits += widths[g]! * lengths[g]!;
  }
  if (total !== count)
    throw new GribError(`Group lengths add up to ${total} values, expected ${count}`);
  if (bit > dataBits || bit + packedBits > dataBits)
    throw new GribError('Section 7 is shorter than its packing parameters need');

  let n = 0;
  for (let g = 0; g < groups; g++) {
    const width = widths[g]!;
    const ref = refs[g]!;
    for (let k = 0; k < lengths[g]!; k++, n++) {
      x[n] = ref + (width === 0 ? 0 : readBits(data, bit + k * width, width));
    }
    bit += width * lengths[g]!;
  }

  // Undo the differencing: the first values are stored whole, the rest as offsets from the minimum.
  x[0] = first[0]!;
  if (order === 1) {
    for (let i = 1; i < count; i++) x[i] = x[i]! + minimum + x[i - 1]!;
  } else if (count > 1) {
    x[1] = first[1]!;
    for (let i = 2; i < count; i++) x[i] = x[i]! + minimum + 2 * x[i - 1]! - x[i - 2]!;
  }
  return x;
}

/** Decodes the first field of a GRIB2 message. */
export function decodeGrib2(bytes: Uint8Array): GribField {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const { s1, s3, s4, s5, s6, s7, s7Length } = locate(bytes, view);

  const referenceTime = new Date(
    Date.UTC(
      view.getUint16(s1 + 12),
      bytes[s1 + 14]! - 1,
      bytes[s1 + 15]!,
      bytes[s1 + 16]!,
      bytes[s1 + 17]!,
      bytes[s1 + 18]!,
    ),
  );
  const grid = readGrid(bytes, view, s3);
  const points = grid.nx * grid.ny;

  const template = view.getUint16(s5 + 9);
  if (template !== 3)
    throw new GribError(`Data representation template 5.${template} is not supported, only 5.3`);
  const count = view.getUint32(s5 + 5);
  const reference = view.getFloat32(s5 + 11);
  const binaryScale = 2 ** signMagnitude(view.getUint16(s5 + 15), 16);
  const decimalScale = 10 ** signMagnitude(view.getUint16(s5 + 17), 16);

  const indicator = bytes[s6 + 5]!;
  if (indicator !== 255 && indicator !== 0)
    throw new GribError(`Bitmap indicator ${indicator} is not supported, only 255 (none) or 0`);
  const bitmap = indicator === 0 ? bytes.subarray(s6 + 6, s6 + view.getUint32(s6)) : null;
  if (bitmap && bitmap.length * 8 < points) throw new GribError('Bitmap is shorter than the grid');
  if (!bitmap && count !== points)
    throw new GribError(`Section 5 has ${count} values for ${points} grid points and no bitmap`);

  const x = unpackComplex(bytes, view, s5, s7, s7Length, count);
  const values = new Float32Array(points);
  if (bitmap) {
    let k = 0;
    for (let i = 0; i < points; i++) {
      if ((bitmap[i >>> 3]! >>> (7 - (i & 7))) & 1) {
        values[i] = k < count ? (reference + x[k]! * binaryScale) / decimalScale : NaN;
        k++;
      } else {
        values[i] = NaN;
      }
    }
    if (k !== count) throw new GribError(`Bitmap marks ${k} points, section 5 has ${count} values`);
  } else {
    for (let i = 0; i < points; i++) values[i] = (reference + x[i]! * binaryScale) / decimalScale;
  }

  return {
    discipline: bytes[6]!,
    category: bytes[s4 + 9]!,
    number: bytes[s4 + 10]!,
    productTemplate: view.getUint16(s4 + 7),
    referenceTime,
    grid,
    values,
  };
}
