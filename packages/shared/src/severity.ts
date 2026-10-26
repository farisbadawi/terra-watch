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
