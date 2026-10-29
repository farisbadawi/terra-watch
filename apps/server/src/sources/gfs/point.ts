import type { GfsPoint, GfsPointResponse } from '@terra/shared';
import { dataOffset, readPayloadHeader, type GfsFieldName, type GfsPayloadHeader } from './payload';
import { GFS_HOURS, type GfsSource } from './source';

const Q_MAX = 65535;

export interface PointSample {
  header: GfsPayloadHeader;
  values: Record<GfsFieldName, number>;
}

/**
 * Every field of one payload at a point, interpolated bilinearly between the
 * four grid points around it. Only those four values per field are read, so
 * nothing is decoded in full. Columns wrap at the antimeridian; rows clamp at
 * the poles.
 */
export function samplePayload(bytes: Uint8Array, lat: number, lon: number): PointSample {
  const header = readPayloadHeader(bytes);
  const { nx, ny, lat0, lon0, dlat, dlon } = header;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const start = dataOffset(view.getUint32(0, true));

  const row = Math.min(ny - 1, Math.max(0, (lat - lat0) / dlat));
  const col = ((((lon - lon0) / dlon) % nx) + nx) % nx;
  const r0 = Math.floor(row);
  const r1 = Math.min(ny - 1, r0 + 1);
  const c0 = Math.floor(col);
  const c1 = (c0 + 1) % nx;
  const fr = row - r0;
  const fc = col - c0;

  const values = {} as Record<GfsFieldName, number>;
  header.fields.forEach(({ name, min, max }, f) => {
    const base = start + f * nx * ny * 2;
    const at = (r: number, c: number) =>
      min + (view.getUint16(base + (r * nx + c) * 2, true) / Q_MAX) * (max - min);
    const top = at(r0, c0) * (1 - fc) + at(r0, c1) * fc;
    const bottom = at(r1, c0) * (1 - fc) + at(r1, c1) * fc;
    values[name] = top * (1 - fr) + bottom * fr;
  });
  return { header, values };
}

export type PrateWindow = { from: number; to: number } | 'instant' | 'none';

/** What a payload's precipitation rate covers, read from the note the gateway writes (source.ts). */
export function prateWindow(notes: readonly string[]): PrateWindow {
  const note = notes.find((n) => n.startsWith('prate:')) ?? '';
  const average = /average over forecast hours (\d+) to (\d+)/.exec(note);
  if (average) return { from: Number(average[1]), to: Number(average[2]) };
  return /instantaneous/.test(note) ? 'instant' : 'none';
}

const round = (n: number, digits = 1) => Number(n.toFixed(digits));

/**
 * The series for one point, oldest first. GFS averages precipitation from the
 * last 6 hour boundary (0 to 3, 0 to 6, 6 to 9, 6 to 12, ...), so a 6 hour
 * average is turned into its last 3 hours with the 3 hour average before it:
 * rate(9 to 12) = 2 x rate(6 to 12) - rate(6 to 9). Every step then means the
 * same thing: the mean rate over the 3 hours ending at that time.
 */
export function pointSeries(samples: readonly PointSample[]): GfsPoint[] {
  const sorted = [...samples].sort((a, b) => a.header.hour - b.header.hour);
  const byHour = new Map(sorted.map((s) => [s.header.hour, s]));
  return sorted.map(({ header, values }) => {
    // kg m-2 s-1 is a millimetre of water per second.
    let prate = values.prate * 3600;
    const window = prateWindow(header.notes);
    if (window !== 'instant' && window !== 'none' && window.to - window.from === 6) {
      const prev = byHour.get(window.from + 3);
      const prevWindow = prev ? prateWindow(prev.header.notes) : 'none';
      if (prev && typeof prevWindow === 'object' && prevWindow.from === window.from)
        prate = 2 * prate - prev.values.prate * 3600;
    }
    const { u, v } = values;
    return {
      hour: header.hour,
      valid: header.valid,
      tempC: round(values.t2m - 273.15),
      windMs: round(Math.hypot(u, v)),
      // Meteorological convention: where the wind blows from.
      windFromDeg: Math.round(((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360),
      // Quantization can leave a hair below zero after the subtraction.
      precipMmH: round(Math.max(0, prate), 2),
      snowDepthCm: round(Math.max(0, values.snod * 100)),
    };
  });
}

/** Sampled series stay valid for the life of a run; this caps how many points are remembered. */
const POINTS_REMEMBERED = 400;

/**
 * The next 48 hours at a point from the newest run. Hours already decoded
 * (by the map, or an earlier point) come from the GFS source's caches, so a
 * point only costs AWS requests for hours nobody has asked for yet.
 */
export function createGfsPoint(gfs: GfsSource) {
  const remembered = new Map<string, GfsPointResponse>();

  return async function point(lat: number, lon: number): Promise<GfsPointResponse> {
    const { run } = await gfs.meta();
    const key = `${run}:${lat.toFixed(2)},${lon.toFixed(2)}`;
    const known = remembered.get(key);
    if (known) return known;

    const settled = await Promise.allSettled(GFS_HOURS.map((h) => gfs.hour(h)));
    const samples = settled
      .flatMap((r) => (r.status === 'fulfilled' ? [samplePayload(r.value, lat, lon)] : []))
      // A new run can land while the hours load; keep the run asked for.
      .filter((s) => s.header.run === run);
    if (samples.length === 0) throw new Error('No GFS hours could be loaded');

    const missing = GFS_HOURS.length - samples.length;
    const body: GfsPointResponse = {
      run,
      lat,
      lon,
      gridDeg: Math.abs(samples[0]!.header.dlat),
      points: pointSeries(samples),
      notes: [
        'precip: mean rate over the 3 hours ending at each time (hour 0: the rate at the analysis)',
        ...(missing > 0 ? [`${missing} forecast hours could not be loaded and are left out`] : []),
      ],
    };
    // Only a complete series is remembered, so a gap is retried on the next request.
    if (missing === 0) {
      remembered.set(key, body);
      if (remembered.size > POINTS_REMEMBERED) remembered.delete(remembered.keys().next().value!);
    }
    return body;
  };
}

export type GfsPointLookup = ReturnType<typeof createGfsPoint>;
