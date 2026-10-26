import { stormReportSeverity, tidyDashes, type StormReportEvent } from '@terra/shared';

export type ReportType = 'tornado' | 'wind' | 'hail';

/** "YYMMDD" for an SPC day file. */
export const spcDayCode = (d: Date) =>
  `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;

/** The SPC "day" runs 12 UTC to 12 UTC, labelled by the date it starts on. */
export function currentSpcDay(now: Date): Date {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  if (now.getUTCHours() < 12) d.setUTCDate(d.getUTCDate() - 1);
  return d;
}

export const reportsUrl = (day: Date) =>
  `https://www.spc.noaa.gov/climo/reports/${spcDayCode(day)}_rpts.csv`;

/** Splits a CSV line, honoring quoted fields that contain commas. */
function splitCsv(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if (ch === ',' && !quoted) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * SPC report files are three CSV tables in one file (tornado, wind, hail),
 * each with its own header line starting "Time,". Times are HHMM UTC within
 * the SPC day: 1200 to 2359 fall on the file date, 0000 to 1159 on the next day.
 */
export function parseReports(csv: string, day: Date): StormReportEvent[] {
  const events: StormReportEvent[] = [];
  let type: ReportType | null = null;
  for (const raw of csv.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('Time,')) {
      type = line.includes('F_Scale')
        ? 'tornado'
        : line.includes('Speed')
          ? 'wind'
          : line.includes('Size')
            ? 'hail'
            : null;
      continue;
    }
    if (!type) continue;
    const [
      time = '',
      value = '',
      location = '',
      county = '',
      state = '',
      latS = '',
      lonS = '',
      ...rest
    ] = splitCsv(line);
    const lat = Number(latS);
    const lon = Number(lonS);
    if (!/^\d{3,4}$/.test(time) || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const hhmm = time.padStart(4, '0');
    const hour = Number(hhmm.slice(0, 2));
    const at = new Date(
      Date.UTC(
        day.getUTCFullYear(),
        day.getUTCMonth(),
        day.getUTCDate() + (hour < 12 ? 1 : 0),
        hour,
        Number(hhmm.slice(2)),
      ),
    );
    let comments = tidyDashes(rest.join(',').trim());
    const office = /\(([A-Z]{3})\)\s*$/.exec(comments)?.[1] ?? null;
    if (office) comments = comments.replace(/\s*\([A-Z]{3}\)\s*$/, '');

    const hailIn = type === 'hail' && /^\d+$/.test(value) ? Number(value) / 100 : null;
    const windMph = type === 'wind' && /^\d+$/.test(value) ? Number(value) : null;
    const rating =
      type === 'tornado' && value && value.toUpperCase() !== 'UNK' ? value.toUpperCase() : null;
    const details = { reportType: type, rating, hailIn, windMph };
    const place = `${location}, ${state}`;
    const title =
      type === 'tornado'
        ? `Tornado report: ${place}`
        : type === 'hail'
          ? `${hailIn != null ? `${hailIn.toFixed(2)} inch hail` : 'Hail'}: ${place}`
          : `${windMph != null ? `${windMph} mph wind` : 'Wind damage'}: ${place}`;
    const key = `${type[0]}${spcDayCode(day)}${hhmm}${lat.toFixed(2)}${lon.toFixed(2)}`.replace(
      /[^A-Za-z0-9]/g,
      '',
    );

    events.push({
      id: `spc:${key}`,
      source: 'spc',
      sourceEventId: key,
      hazardType: type === 'tornado' ? 'tornado' : 'severe-storm',
      title,
      startTime: at.toISOString(),
      endTime: null,
      updatedTime: null,
      geometry: { type: 'Point', coordinates: [lon, lat] },
      anchor: [lon, lat],
      severity: stormReportSeverity(details),
      magnitude: hailIn ?? windMph,
      magnitudeUnit: hailIn != null ? 'in' : windMph != null ? 'mph' : null,
      sourceUrl: `https://www.spc.noaa.gov/climo/reports/${spcDayCode(day)}_rpts.html`,
      details: { kind: 'storm-report', ...details, location, county, state, comments, office },
    });
  }
  return events;
}
