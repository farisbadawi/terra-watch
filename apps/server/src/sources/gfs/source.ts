import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { SwrCache, type CachePolicy } from '../../lib/cache';
import type { SourceHealthRegistry } from '../../lib/health';
import type { HttpClient } from '../../lib/http';
import { tracker } from '../../lib/tracked';
import { decodeGrib2 } from './decoder';
import { findEntry, parseIdx, type IdxEntry } from './idx';
import {
  encodePayload,
  readPayloadHeader,
  type GfsFieldName,
  type GfsFieldValues,
} from './payload';

const BUCKET = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com';

/** Forecast hours served: every 3 hours out to 2 days. */
export const GFS_HOURS: readonly number[] = Array.from({ length: 17 }, (_, i) => i * 3);
const LAST_HOUR = 48;
const RUN_MS = 6 * 3_600_000;
const RUNS_TO_TRY = 4;

/** The GFS 1.0 degree grid: 90 N to 90 S, then east from 0 E. Every decoded field must match it. */
const GRID = { nx: 360, ny: 181, lat0: 90, lon0: 0, dlat: -1, dlon: 1 } as const;

/** How long the newest complete run is trusted before checking for a newer one. */
const RUN_POLICY: CachePolicy = {
  ttlMs: 10 * 60_000,
  staleWhileRevalidateMs: 5 * 60_000,
  maxStaleMs: 12 * 3_600_000,
};
/** A posted run never changes, so a decoded hour stays until it is evicted. */
const PAYLOAD_POLICY: CachePolicy = { ttlMs: Infinity, staleWhileRevalidateMs: 0, maxStaleMs: 0 };
/** Decoded hours kept in memory, about 650 KB each. */
const PAYLOADS_IN_MEMORY = 20;
/** Runs kept on disk (17 hours of about 650 KB each). */
const RUNS_ON_DISK = 2;
/** Requests to AWS in flight at once, across all hours. */
const MAX_REQUESTS = 3;

interface FieldSpec {
  name: GfsFieldName;
  variable: string;
  level: string;
  unit: string;
  /** Discipline, category and number (GRIB2 code tables 0.0, 4.1, 4.2), checked after decoding. */
  parameter: readonly [number, number, number];
}

const FIELDS: readonly FieldSpec[] = [
  { name: 'u', variable: 'UGRD', level: '10 m above ground', unit: 'm/s', parameter: [0, 2, 2] },
  { name: 'v', variable: 'VGRD', level: '10 m above ground', unit: 'm/s', parameter: [0, 2, 3] },
  { name: 't2m', variable: 'TMP', level: '2 m above ground', unit: 'K', parameter: [0, 0, 0] },
  {
    name: 'prate',
    variable: 'PRATE',
    level: 'surface',
    unit: 'kg m-2 s-1',
    parameter: [0, 1, 7],
  },
  { name: 'snod', variable: 'SNOD', level: 'surface', unit: 'm', parameter: [0, 1, 11] },
];

/** `2026102618` for the 18z run of 2026-10-26. */
const runKey = (run: Date) => run.toISOString().slice(0, 13).replace(/\D/g, '');
const fff = (hour: number) => String(hour).padStart(3, '0');

/** The GRIB file for one forecast hour of a run; its inventory is the same URL plus `.idx`. */
export function gfsUrl(run: Date, hour: number): string {
  const key = runKey(run);
  const hh = key.slice(8);
  return `${BUCKET}/gfs.${key.slice(0, 8)}/${hh}/atmos/gfs.t${hh}z.pgrb2.1p00.f${fff(hour)}`;
}

/** Caps tasks in flight; a finished task hands its slot straight to the next one waiting. */
function limiter(max: number) {
  let active = 0;
  const waiting: Array<() => void> = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (active < max) active++;
    else await new Promise<void>((resolve) => waiting.push(resolve));
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else active--;
    }
  };
}

/** What the precipitation entry covers, in words for the payload notes. */
function describePrate(entry: IdxEntry, borrowedFrom: number | null) {
  const average = /^(\d+)-(\d+) hour ave/.exec(entry.forecast);
  const what = average
    ? `average over forecast hours ${average[1]} to ${average[2]}`
    : entry.forecast === 'anl'
      ? 'instantaneous rate at the analysis time'
      : `instantaneous rate (${entry.forecast})`;
  return borrowedFrom == null
    ? `prate: ${what}`
    : `prate: missing from this hour, so this is hour ${borrowedFrom}'s ${what}`;
}

export interface GfsSourceDeps {
  http: HttpClient;
  cache: SwrCache;
  health: SourceHealthRegistry;
  now?: () => number;
  /** Where decoded hours are kept between restarts. Omit to keep them in memory only. */
  cacheDir?: string;
}

export function createGfsSource({ http, cache, health, now = Date.now, cacheDir }: GfsSourceDeps) {
  const payloads = new SwrCache(PAYLOADS_IN_MEMORY, now);
  const limit = limiter(MAX_REQUESTS);
  const trackRun = tracker('gfs', health, cache, now);
  const trackHour = tracker('gfs', health, payloads, now);

  /** The newest run whose last hour is posted. Runs appear about 3.5 hours after their nominal time. */
  async function latestRun(): Promise<Date> {
    const newest = Math.floor(now() / RUN_MS) * RUN_MS;
    for (let i = 0; i < RUNS_TO_TRY; i++) {
      const run = new Date(newest - i * RUN_MS);
      if (await limit(() => http.exists(`${gfsUrl(run, LAST_HOUR)}.idx`))) return run;
    }
    throw new Error(`No complete GFS run in the last ${RUNS_TO_TRY * 6} hours`);
  }

  async function currentRun(): Promise<Date> {
    return (await cache.get('gfs:run', RUN_POLICY, () => trackRun('gfs:run', latestRun))).value;
  }

  async function meta(): Promise<{ run: string; hours: number[] }> {
    return { run: (await currentRun()).toISOString(), hours: [...GFS_HOURS] };
  }

  /** Fetches and decodes one message, checking it is the field and grid that was asked for. */
  async function field(url: string, entry: IdxEntry, spec: FieldSpec, run: Date) {
    const decoded = decodeGrib2(await limit(() => http.bytes(url, entry.range)));
    const got = [decoded.discipline, decoded.category, decoded.number];
    if (got.join() !== spec.parameter.join())
      throw new Error(
        `${url} message ${entry.message} is parameter ${got.join('/')}, not ${spec.variable}`,
      );
    const grid = decoded.grid;
    if ((Object.keys(GRID) as (keyof typeof GRID)[]).some((k) => grid[k] !== GRID[k]))
      throw new Error(`${url} message ${entry.message} is not on the 1.0 degree grid`);
    if (decoded.referenceTime.getTime() !== run.getTime())
      throw new Error(`${url} message ${entry.message} is from another run`);
    return decoded.values;
  }

  /** Precipitation rate, preferring the averaged entry. Hour 0 may have none; then hour 3's stands in. */
  async function precipitation(run: Date, hour: number, entries: IdxEntry[], notes: string[]) {
    const spec = FIELDS.find((f) => f.name === 'prate')!;
    const own = findEntry(entries, spec.variable, spec.level, true);
    if (own) {
      notes.push(describePrate(own, null));
      return field(gfsUrl(run, hour), own, spec, run);
    }
    if (hour === 0) {
      const url = gfsUrl(run, 3);
      const next = findEntry(
        parseIdx(await limit(() => http.text(`${url}.idx`))),
        spec.variable,
        spec.level,
        true,
      );
      if (next) {
        notes.push(describePrate(next, 3));
        return field(url, next, spec, run);
      }
    }
    notes.push('prate: not in this hour of the run, so it is all zeros');
    return new Float32Array(GRID.nx * GRID.ny);
  }

  /** Builds one forecast hour from AWS: the inventory, then one Range request per field. */
  async function build(run: Date, hour: number): Promise<Uint8Array> {
    const url = gfsUrl(run, hour);
    const entries = parseIdx(await limit(() => http.text(`${url}.idx`)));
    const notes: string[] = [];
    const fields: GfsFieldValues[] = await Promise.all(
      FIELDS.map(async (spec) => {
        if (spec.name === 'prate')
          return { ...spec, values: await precipitation(run, hour, entries, notes) };
        const entry = findEntry(entries, spec.variable, spec.level);
        if (!entry) throw new Error(`${url}.idx has no ${spec.variable}:${spec.level}`);
        return { ...spec, values: await field(url, entry, spec, run) };
      }),
    );

    // Snow depth is only defined over land and sea ice (GFS sends it with a bitmap).
    const snod = fields.find((f) => f.name === 'snod')!.values;
    let undefinedPoints = 0;
    for (let i = 0; i < snod.length; i++) {
      if (Number.isNaN(snod[i])) {
        snod[i] = 0;
        undefinedPoints++;
      }
    }
    if (undefinedPoints > 0)
      notes.push(`snod: ${undefinedPoints} points with no data (open water) are sent as 0`);

    return encodePayload(
      {
        run: run.toISOString(),
        valid: new Date(run.getTime() + hour * 3_600_000).toISOString(),
        hour,
        ...GRID,
        notes,
      },
      fields,
    );
  }

  /* ------------------------------------------------------------ Disk cache */
  const fileFor = (run: Date, hour: number) =>
    cacheDir ? path.join(cacheDir, 'gfs', runKey(run), `f${fff(hour)}.bin`) : null;

  async function readCached(file: string, run: Date, hour: number): Promise<Uint8Array | null> {
    try {
      const bytes = new Uint8Array(await readFile(file));
      const header = readPayloadHeader(bytes);
      return header.run === run.toISOString() && header.hour === hour ? bytes : null;
    } catch {
      return null;
    }
  }

  /** Writes atomically, then drops all but the newest runs. */
  async function writeCached(file: string, payload: Uint8Array) {
    const dir = path.dirname(file);
    await mkdir(dir, { recursive: true });
    const temp = `${file}.${process.pid}.tmp`;
    await writeFile(temp, payload);
    await rename(temp, file);
    const root = path.dirname(dir);
    const runs = (await readdir(root)).filter((n) => /^\d{10}$/.test(n)).sort();
    await Promise.all(
      runs
        .slice(0, -RUNS_ON_DISK)
        .map((n) => rm(path.join(root, n), { recursive: true, force: true })),
    );
  }

  async function load(run: Date, hour: number, key: string): Promise<Uint8Array> {
    const file = fileFor(run, hour);
    const cached = file ? await readCached(file, run, hour) : null;
    if (cached) return cached;
    const payload = await trackHour(key, () => build(run, hour));
    // The disk copy only saves AWS a trip after a restart; failing to write it is not an error.
    if (file) await writeCached(file, payload).catch(() => undefined);
    return payload;
  }

  /** The encoded payload for one forecast hour of the newest complete run. */
  async function hour(h: number): Promise<Uint8Array> {
    const run = await currentRun();
    const key = `gfs:${runKey(run)}:f${h}`;
    return (await payloads.get(key, PAYLOAD_POLICY, () => load(run, h, key))).value;
  }

  /** Decodes the first hour in the background so the first visitor does not wait on AWS. */
  async function warm() {
    await hour(0);
  }

  return { meta, hour, warm };
}

export type GfsSource = ReturnType<typeof createGfsSource>;
