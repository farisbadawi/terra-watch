import { decodeDbz, decodePtype, precipColor, PTYPE } from '@terra/shared';
import { PNG } from 'pngjs';

/**
 * Pixel work for radar tiles, done once per block on the gateway: reading
 * PNGs, painting precipitation by type, smoothing the radar's square cells,
 * and cutting the block into map tiles.
 */

export interface Rgba {
  width: number;
  height: number;
  data: Buffer;
}

export function decodePng(body: Buffer): Rgba | null {
  try {
    const png = PNG.sync.read(body);
    return { width: png.width, height: png.height, data: png.data };
  } catch {
    return null;
  }
}

/**
 * Reflectivity plus precipitation type, painted the way weather apps show
 * radar: rain green to red, snow in blues, hail in magenta. Where the type is
 * unknown, it reads as rain.
 */
export function paintPrecip(ref: Rgba, type: Rgba | null): Rgba {
  const out = Buffer.alloc(ref.data.length);
  const d = ref.data;
  const t = type && type.width === ref.width && type.height === ref.height ? type.data : null;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3]! < 128) continue;
    const dbz = decodeDbz(d[i]!, d[i + 1]!, d[i + 2]!);
    const kind = t && t[i + 3]! >= 128 ? decodePtype(t[i]!, t[i + 1]!, t[i + 2]!) : PTYPE.rain;
    const [r, g, b, a] = precipColor(kind, dbz);
    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = a;
  }
  return { width: ref.width, height: ref.height, data: out };
}

/**
 * A Gaussian like blur of about `sigma` pixels (repeated 3 x 3 box passes), on
 * premultiplied color so soft edges fade out instead of turning dark.
 */
export function blur(img: Rgba, sigma: number): Rgba {
  const { width: w, height: h } = img;
  const passes = Math.max(1, Math.round((sigma * sigma) / (2 / 3)));
  let a = new Float32Array(img.data.length);
  for (let i = 0; i < img.data.length; i += 4) {
    const alpha = img.data[i + 3]! / 255;
    a[i] = img.data[i]! * alpha;
    a[i + 1] = img.data[i + 1]! * alpha;
    a[i + 2] = img.data[i + 2]! * alpha;
    a[i + 3] = img.data[i + 3]!;
  }
  let b = new Float32Array(a.length);
  for (let p = 0; p < passes; p++) {
    // Horizontal.
    for (let y = 0; y < h; y++) {
      const row = y * w * 4;
      for (let x = 0; x < w; x++) {
        const l = row + Math.max(0, x - 1) * 4;
        const c = row + x * 4;
        const r = row + Math.min(w - 1, x + 1) * 4;
        for (let k = 0; k < 4; k++) b[c + k] = (a[l + k]! + a[c + k]! + a[r + k]!) / 3;
      }
    }
    [a, b] = [b, a];
    // Vertical.
    for (let y = 0; y < h; y++) {
      const up = Math.max(0, y - 1) * w * 4;
      const row = y * w * 4;
      const down = Math.min(h - 1, y + 1) * w * 4;
      for (let x = 0; x < w * 4; x++) b[row + x] = (a[up + x]! + a[row + x]! + a[down + x]!) / 3;
    }
    [a, b] = [b, a];
  }
  const out = Buffer.alloc(img.data.length);
  for (let i = 0; i < a.length; i += 4) {
    const alpha = a[i + 3]!;
    if (alpha < 1) continue;
    const k = 255 / alpha;
    out[i] = Math.min(255, Math.round(a[i]! * k));
    out[i + 1] = Math.min(255, Math.round(a[i + 1]! * k));
    out[i + 2] = Math.min(255, Math.round(a[i + 2]! * k));
    out[i + 3] = Math.round(alpha);
  }
  return { width: w, height: h, data: out };
}

/**
 * Grey infrared (bright is cold, high cloud) to white clouds with matching
 * opacity: warm ground and low haze disappear, tall storm tops show solid.
 */
export function cloudsOnly(img: Rgba): Rgba {
  const data = Buffer.alloc(img.data.length);
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3]! < 128) continue;
    const v = (img.data[i]! + img.data[i + 1]! + img.data[i + 2]!) / 3;
    // Clear land reads about 40 to 70 and open water 100 to 130, so clouds start at 140.
    const t = Math.min(1, Math.max(0, (v - 140) / 80));
    if (t <= 0) continue;
    const shade = 222 + 33 * t;
    data[i] = shade;
    data[i + 1] = shade;
    data[i + 2] = Math.min(255, shade + 5);
    data[i + 3] = Math.round(70 + 170 * Math.pow(t, 0.7));
  }
  return { ...img, data };
}

/**
 * Clears the pixels of a Web Mercator image (covering `box` in meters) that
 * fall inside a longitude and latitude area.
 */
export function clearArea(
  img: Rgba,
  box: [number, number, number, number],
  area: [number, number, number, number],
): Rgba {
  const R = 6378137;
  const [w, s, e, n] = area;
  const data = Buffer.from(img.data);
  for (let y = 0; y < img.height; y++) {
    const my = box[3] - ((y + 0.5) / img.height) * (box[3] - box[1]);
    const lat = (Math.atan(Math.sinh(my / R)) * 180) / Math.PI;
    if (lat < s || lat > n) continue;
    for (let x = 0; x < img.width; x++) {
      const lon = ((box[0] + ((x + 0.5) / img.width) * (box[2] - box[0])) / R) * (180 / Math.PI);
      if (lon >= w && lon <= e) data[(y * img.width + x) * 4 + 3] = 0;
    }
  }
  return { ...img, data };
}

/**
 * Cuts a block of `cols` x `rows` tiles of `size` pixels, framed by `margin`
 * pixels on every side, into tile PNGs (row by row). Fully transparent tiles
 * come back as null, so the caller can send its tiny empty tile instead.
 */
export function slice(img: Rgba, cols: number, rows: number, size: number, margin: number) {
  const out: Array<Buffer | null> = [];
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const png = new PNG({ width: size, height: size });
      let any = false;
      for (let y = 0; y < size; y++) {
        const src = ((margin + ty * size + y) * img.width + margin + tx * size) * 4;
        img.data.copy(png.data, y * size * 4, src, src + size * 4);
        if (!any) {
          for (let i = 3; i < size * 4; i += 4) {
            if (png.data[y * size * 4 + i]! > 0) {
              any = true;
              break;
            }
          }
        }
      }
      out.push(any ? PNG.sync.write(png) : null);
    }
  }
  return out;
}
