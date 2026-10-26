/**
 * The universal 0 to 4 severity scale. Every source maps its own scale onto this
 * one so the globe, lists, and alerts can rank events from different agencies.
 */

export const SEVERITIES = [0, 1, 2, 3, 4] as const;
export type Severity = (typeof SEVERITIES)[number];

export const SEVERITY_LABELS: Record<Severity, string> = {
  0: 'Minor',
  1: 'Low',
  2: 'Moderate',
  3: 'High',
  4: 'Extreme',
};

export const SEVERITY_DESCRIPTIONS: Record<Severity, string> = {
  0: 'Usually not felt or no impact expected.',
  1: 'Noticeable, with little or no damage.',
  2: 'Can cause damage close to the source.',
  3: 'Likely to cause significant damage or disruption.',
  4: 'Potential for widespread damage and loss of life.',
};

export const clampSeverity = (value: number): Severity =>
  Math.max(0, Math.min(4, Math.round(value))) as Severity;

export type PagerAlert = 'green' | 'yellow' | 'orange' | 'red';

export interface EarthquakeSeverityInput {
  magnitude: number | null;
  depthKm: number | null;
  /** USGS PAGER impact alert level, when one has been issued. */
  alert: PagerAlert | null;
}

/**
 * Earthquake severity.
 *
 * Magnitude bands: below 4 is Minor, 4 Low, 5 Moderate, 6 High, 7 and above Extreme.
 * A PAGER alert can raise the level (yellow to High, orange or red to Extreme),
 * because PAGER accounts for population exposure and building vulnerability.
 * Deep focus quakes (over 300 km) that PAGER rates green are capped at High:
 * the shaking is spread over a huge area and rarely damaging at the surface.
 */
export function earthquakeSeverity({
  magnitude,
  depthKm,
  alert,
}: EarthquakeSeverityInput): Severity {
  const m = magnitude ?? 0;
  const byMagnitude: Severity = m >= 7 ? 4 : m >= 6 ? 3 : m >= 5 ? 2 : m >= 4 ? 1 : 0;
  const byAlert: Severity =
    alert === 'red' || alert === 'orange' ? 4 : alert === 'yellow' ? 3 : alert === 'green' ? 1 : 0;
  let severity = Math.max(byMagnitude, byAlert) as Severity;
  if (alert === 'green' && depthKm != null && depthKm > 300 && severity > 3) severity = 3;
  return severity;
}

/** GDACS alert levels: green is local impact, orange is moderate, red is severe and likely needs international help. */
export function gdacsSeverity(level: 'green' | 'orange' | 'red' | null): Severity {
  return level === 'red' ? 4 : level === 'orange' ? 3 : level === 'green' ? 1 : 0;
}

/**
 * Saffir-Simpson category from 1 minute sustained wind in knots (NHC):
 * 1: 64 to 82, 2: 83 to 95, 3: 96 to 112, 4: 113 to 136, 5: 137 and above.
 * Returns 0 for tropical storms and depressions.
 */
export function saffirSimpsonCategory(windKt: number | null): 0 | 1 | 2 | 3 | 4 | 5 {
  if (windKt == null || windKt < 64) return 0;
  if (windKt < 83) return 1;
  if (windKt < 96) return 2;
  if (windKt < 113) return 3;
  if (windKt < 137) return 4;
  return 5;
}

/**
 * Tropical cyclones: depression Low, tropical storm Moderate, category 1 and 2
 * High, major hurricane (category 3+) Extreme. A GDACS alert can raise it.
 */
export function cycloneSeverity(
  windKt: number | null,
  gdacs: 'green' | 'orange' | 'red' | null = null,
): Severity {
  const category = saffirSimpsonCategory(windKt);
  const byWind: Severity = category >= 3 ? 4 : category >= 1 ? 3 : (windKt ?? 0) >= 34 ? 2 : 1;
  return Math.max(byWind, gdacs ? gdacsSeverity(gdacs) : 0) as Severity;
}

export interface AlertSeverityInput {
  event: string;
  damageThreat: 'considerable' | 'destructive' | 'catastrophic' | null;
  pds: boolean;
  emergency: boolean;
}

/**
 * NWS watches and warnings. Warnings outrank watches; impact tags raise the level.
 *   Tornado Warning: High, Extreme when tagged considerable (PDS) or catastrophic (emergency).
 *   Severe Thunderstorm Warning: Moderate, High when considerable or destructive.
 *   Flash Flood Warning: Moderate, High when considerable, Extreme for a Flash Flood Emergency.
 *   Tornado Watch: Moderate (High for a PDS watch). Severe Thunderstorm Watch: Low (Moderate if PDS).
 */
export function alertSeverity({
  event,
  damageThreat,
  pds,
  emergency,
}: AlertSeverityInput): Severity {
  const e = event.toLowerCase();
  if (emergency) return 4;
  if (e === 'tornado warning') return damageThreat || pds ? 4 : 3;
  if (e === 'severe thunderstorm warning') return damageThreat ? 3 : 2;
  if (e === 'flash flood warning') return damageThreat === 'considerable' ? 3 : 2;
  if (e === 'tornado watch') return pds ? 3 : 2;
  if (e === 'severe thunderstorm watch') return pds ? 2 : 1;
  return 1;
}

/**
 * SPC storm reports. A tornado report is High (Extreme once rated EF3 or more);
 * hail and wind are Low unless they reach SPC's "significant" thresholds
 * (hail 2 inches or more, wind 75 mph or more), which are Moderate.
 */
export function stormReportSeverity(report: {
  reportType: 'tornado' | 'wind' | 'hail';
  rating: string | null;
  hailIn: number | null;
  windMph: number | null;
}): Severity {
  if (report.reportType === 'tornado') {
    const ef = Number(/(\d)/.exec(report.rating ?? '')?.[1] ?? -1);
    return ef >= 3 ? 4 : 3;
  }
  if (report.reportType === 'hail') return (report.hailIn ?? 0) >= 2 ? 2 : 1;
  return (report.windMph ?? 0) >= 75 ? 2 : 1;
}

/**
 * Wildfire size in acres. Most fires are small; only very large fires rate
 * High (50,000 acres) or Extreme (megafires, 250,000 acres and more).
 */
export function wildfireSeverity(acres: number | null): Severity {
  if (acres == null) return 1;
  if (acres >= 250_000) return 4;
  if (acres >= 50_000) return 3;
  if (acres >= 5_000) return 2;
  return 1;
}
