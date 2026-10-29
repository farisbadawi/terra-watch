/**
 * The binary format `/api/weather/gfs` answers with, built for the web client
 * to read without a parser:
 *
 * - bytes 0 to 3: uint32 little endian N, the length of the JSON header;
 * - N bytes of UTF-8 JSON (`GfsPayloadHeader`);
 * - zero or one pad byte, so the field data starts at an even offset;
 * - for each field in header order, nx * ny uint16 little endian values q,
 *   where the physical value is `min + (q / 65535) * (max - min)`.
 *
 * Rows run north to south from `lat0`, columns east from `lon0` (GFS native order).
 */

export type GfsFieldName = 'u' | 'v' | 't2m' | 'prate' | 'snod';

export interface GfsFieldHeader {
  name: GfsFieldName;
  unit: string;
  min: number;
  max: number;
}

export interface GfsPayloadHeader {
  run: string;
  valid: string;
  hour: number;
  nx: number;
  ny: number;
  lat0: number;
  lon0: number;
  dlat: number;
  dlon: number;
  fields: GfsFieldHeader[];
  notes: string[];
}

export interface GfsFieldValues {
  name: GfsFieldName;
  unit: string;
  values: Float32Array;
}

const Q_MAX = 65535;

/** Where the field data starts for a header of `headerBytes`. */
export const dataOffset = (headerBytes: number) => (4 + headerBytes + 1) & ~1;

/** Packs fields into the payload. Non finite values are written as the field minimum. */
export function encodePayload(
  header: Omit<GfsPayloadHeader, 'fields'>,
  fields: readonly GfsFieldValues[],
): Uint8Array {
  const points = header.nx * header.ny;
  const ranges = fields.map(({ name, unit, values }) => {
    if (values.length !== points) throw new Error(`Field ${name} has ${values.length} values`);
    let min = Infinity;
    let max = -Infinity;
    for (const v of values) {
      if (!Number.isFinite(v)) continue;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    return min <= max ? { name, unit, min, max } : { name, unit, min: 0, max: 0 };
  });
  const json = new TextEncoder().encode(JSON.stringify({ ...header, fields: ranges }));
  const start = dataOffset(json.length);
  const out = new Uint8Array(start + fields.length * points * 2);
  const view = new DataView(out.buffer);
  view.setUint32(0, json.length, true);
  out.set(json, 4);

  fields.forEach(({ values }, f) => {
    const { min, max } = ranges[f]!;
    const scale = max > min ? Q_MAX / (max - min) : 0;
    const base = start + f * points * 2;
    for (let i = 0; i < points; i++) {
      const v = values[i]!;
      const q = Number.isFinite(v) ? Math.round((v - min) * scale) : 0;
      view.setUint16(base + i * 2, Math.min(Q_MAX, Math.max(0, q)), true);
    }
  });
  return out;
}

/** Reads and checks the header: the payload length must match what the header describes. */
export function readPayloadHeader(bytes: Uint8Array): GfsPayloadHeader {
  if (bytes.length < 4) throw new Error('GFS payload is truncated');
  const headerBytes = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
  if (4 + headerBytes > bytes.length) throw new Error('GFS payload header is truncated');
  const header = JSON.parse(
    new TextDecoder().decode(bytes.subarray(4, 4 + headerBytes)),
  ) as GfsPayloadHeader;
  if (bytes.length !== dataOffset(headerBytes) + header.fields.length * header.nx * header.ny * 2)
    throw new Error('GFS payload length does not match its header');
  return header;
}

/** Reads a payload back into physical values, the way a client would. */
export function decodePayload(bytes: Uint8Array): {
  header: GfsPayloadHeader;
  fields: Partial<Record<GfsFieldName, Float32Array>>;
} {
  const header = readPayloadHeader(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const points = header.nx * header.ny;
  const start = dataOffset(view.getUint32(0, true));
  const fields: Partial<Record<GfsFieldName, Float32Array>> = {};
  header.fields.forEach(({ name, min, max }, f) => {
    const values = new Float32Array(points);
    const base = start + f * points * 2;
    for (let i = 0; i < points; i++)
      values[i] = min + (view.getUint16(base + i * 2, true) / Q_MAX) * (max - min);
    fields[name] = values;
  });
  return { header, fields };
}
