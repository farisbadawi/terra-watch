/**
 * Frame times for animated layers. Upstreams publish them as ISO 8601
 * intervals ("start/end/PT10M"), comma separated lists, or a mix; slots go
 * missing, so frames are always read from the source, never computed.
 */

const DURATION = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/;

function durationMs(text: string): number | null {
  const m = DURATION.exec(text);
  if (!m) return null;
  const ms = ((Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 60_000;
  return ms > 0 ? ms : null;
}

/**
 * The newest `count` times in a time dimension value, oldest first. Long
 * intervals (EUMETView's runs back to 2024) are walked back from the end, never
 * expanded in full.
 */
export function parseTimeDimension(value: string, count: number): string[] {
  const times = new Set<number>();
  for (const part of value
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)) {
    const [start, end, period] = part.split('/');
    if (!end) {
      const t = Date.parse(start!);
      if (Number.isFinite(t)) times.add(t);
      continue;
    }
    const a = Date.parse(start!);
    const b = Date.parse(end);
    const step = period ? durationMs(period) : null;
    if (!Number.isFinite(a) || !Number.isFinite(b) || !step) continue;
    for (let t = b, i = 0; t >= a && i < count; t -= step, i++) times.add(t);
  }
  return [...times]
    .sort((x, y) => x - y)
    .slice(-count)
    .map((t) => new Date(t).toISOString().replace('.000Z', 'Z'));
}

/** The time dimension of the first layer in a WMS capabilities document. */
export function capabilitiesTimes(xml: string, count: number): string[] {
  const m = /<Dimension[^>]*name="time"[^>]*>([^<]+)<\/Dimension>/i.exec(xml);
  return m ? parseTimeDimension(m[1]!, count) : [];
}

/** GIBS DescribeDomains: the time domain value inside the XML. */
export function describeDomainsTimes(xml: string, count: number): string[] {
  const m =
    /<(?:\w+:)?Value>([^<]+)<\/(?:\w+:)?Value>/.exec(xml) ?? /<Domain>([^<]+)<\/Domain>/.exec(xml);
  return m ? parseTimeDimension(m[1]!, count) : [];
}
