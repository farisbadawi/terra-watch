import type { ByteRange } from '../../lib/http';

/**
 * One line of a GRIB `.idx` inventory, for example
 * `581:33981857:d=2026102618:TMP:2 m above ground:3 hour fcst:`.
 */
export interface IdxEntry {
  /** Message number; `7.2` style numbers mark a field inside a multi field message. */
  message: string;
  variable: string;
  level: string;
  /** The forecast descriptor: `anl`, `3 hour fcst`, `0-3 hour ave fcst`, and so on. */
  forecast: string;
  /** Bytes of the message in the GRIB file. */
  range: ByteRange;
}

/** Parses an inventory. Each message ends where the next one at a later offset starts. */
export function parseIdx(text: string): IdxEntry[] {
  const rows = text
    .split('\n')
    .map((line) => line.trim().split(':'))
    .filter((f) => f.length >= 6 && /^\d+$/.test(f[1]!));
  return rows.map((f, i) => {
    const start = Number(f[1]);
    let j = i + 1;
    while (j < rows.length && Number(rows[j]![1]) <= start) j++;
    return {
      message: f[0]!,
      variable: f[3]!,
      level: f[4]!,
      forecast: f[5]!,
      range: { start, end: j < rows.length ? Number(rows[j]![1]) - 1 : null },
    };
  });
}

/**
 * Finds a field by variable and level. The forecast descriptor differs by hour,
 * so it is not matched; with `preferAverage`, an averaged entry wins over an
 * instantaneous one (GFS lists both for PRATE after hour 0).
 */
export function findEntry(
  entries: readonly IdxEntry[],
  variable: string,
  level: string,
  preferAverage = false,
): IdxEntry | undefined {
  const matches = entries.filter((e) => e.variable === variable && e.level === level);
  return (
    (preferAverage ? matches.find((e) => /\bave\b/.test(e.forecast)) : undefined) ?? matches[0]
  );
}
