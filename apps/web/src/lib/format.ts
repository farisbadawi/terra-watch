/** Formatting for data readouts. Numbers use tabular figures in the UI (see the .num class). */

/** "just now", "5 min ago", "3 hr ago", "yesterday", "4 days ago". */
export function relativeTime(iso: string, now = Date.now()): string {
  const s = (now - Date.parse(iso)) / 1000;
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86_400) return `${Math.round(s / 3600)} hr ago`;
  const days = Math.round(s / 86_400);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

/** Compact age for dense rows: "4m", "3h", "2d". */
export function shortAge(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86_400)}d`;
}

const localFmt = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export const localTime = (iso: string) => localFmt.format(new Date(iso));

const friendlyFmt = {
  time: new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }),
  timeYear: new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }),
  date: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }),
  dateYear: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }),
  clock: new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }),
};

const thisYear = (d: Date, now: number) => d.getFullYear() === new Date(now).getFullYear();

/** "Oct 29, 8:55 AM" in the viewer's zone, with the year only when it is not this year. */
export function friendlyTime(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  return (thisYear(d, now) ? friendlyFmt.time : friendlyFmt.timeYear).format(d);
}

/** "Oct 18", or "Oct 18, 2025" when it is not this year. */
export function friendlyDate(iso: string, now = Date.now()): string {
  const d = new Date(iso);
  return (thisYear(d, now) ? friendlyFmt.date : friendlyFmt.dateYear).format(d);
}

/** "8:55 AM" in the viewer's zone. */
export const clockTime = (iso: string) => friendlyFmt.clock.format(new Date(iso));

/** "2026-10-18", the UTC date. */
export const utcDate = (iso: string) => new Date(iso).toISOString().slice(0, 10);

/** "19:38 UTC", the UTC time of day. */
export const utcClock = (iso: string) => `${new Date(iso).toISOString().slice(11, 16)} UTC`;

/** "2026-10-26 19:38:04 UTC", the format professionals expect. */
export function utcTime(iso: string, seconds = true): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${seconds ? `:${pad(d.getUTCSeconds())}` : ''}`;
  return `${date} ${time} UTC`;
}

export const magnitude = (m: number | null) => (m == null ? '?' : m.toFixed(1));

export function coordinate(lat: number, lon: number, digits = 2): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(digits)}°${ns}  ${Math.abs(lon).toFixed(digits)}°${ew}`;
}

export const integer = (n: number) => Math.round(n).toLocaleString('en-US');

/** Depth without the unit, for table columns whose header carries it. */
export const depthValue = (km: number): string =>
  Math.abs(km) < 10 ? km.toFixed(1) : String(Math.round(km));

export const depth = (km: number): string => `${depthValue(km)} km`;

/** "18 min", "1 hr 05 min", or "expired". */
export function countdown(untilIso: string, now: number): string {
  const ms = Date.parse(untilIso) - now;
  if (ms <= 0) return 'Expired';
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} hr ${String(min % 60).padStart(2, '0')} min`;
}
