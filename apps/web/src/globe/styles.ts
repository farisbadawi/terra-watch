import {
  HAZARDS,
  isAlert,
  isCyclone,
  isEarthquake,
  isStormReport,
  type AlertEvent,
  type HazardEvent,
  type HazardGroup,
} from '@terra/shared';
import type { AreaStyle } from './layers/AreaLayer';
import { ageOpacity, type PointStyle } from './layers/HtmlPointLayer';
import { token } from './sprites';
import { magnitude } from '../lib/format';
import { rowMetric } from '../lib/hazardFormat';

export type Mode = 'explorer' | 'meteorologist';

/** Which Explorer toggle an event belongs to. */
export function groupOf(event: HazardEvent): HazardGroup {
  return HAZARDS[event.hazardType].group;
}

const LIVE_MS = 3_600_000;

const globeColor = (group: HazardGroup | 'cyclone') => {
  const name =
    group === 'earthquakes'
      ? 'earthquake'
      : group === 'tornadoes'
        ? 'tornado'
        : group === 'fires'
          ? 'wildfire'
          : group === 'volcanoes'
            ? 'volcano'
            : group === 'floods'
              ? 'flood'
              : group === 'storms' || group === 'cyclone'
                ? 'cyclone'
                : 'other';
  return token(`--globe-hazard-${name}`, '#c2cbda');
};

/** SPC's conventional report colors, used in Meteorologist mode. Pictograms differ too, so color is never alone. */
const SPC_REPORT = { tornado: '#ff4d5e', wind: '#5bb1fe', hail: '#4ade80' } as const;

/** Visible size of a minor quake dot by magnitude (CSS px). */
const quakeDot = (m: number | null) => Math.max(5, Math.min(9, 5 + ((m ?? 2.5) - 2.5) * 1.6));
/** Badge diameter by severity (CSS px). */
const BADGE = { 1: 16, 2: 19, 3: 23, 4: 27 } as const;

export function pointStyle(event: HazardEvent, now: number, mode: Mode): PointStyle {
  const age = now - Date.parse(event.startTime);
  const sev = event.severity;
  if (isEarthquake(event)) {
    const live = age < LIVE_MS;
    const minor = sev <= 1 && !live;
    return {
      color: globeColor('earthquakes'),
      glyph: 'quake',
      tier: minor ? 'dot' : 'badge',
      size: minor ? quakeDot(event.magnitude) : BADGE[Math.max(2, sev) as 2 | 3 | 4],
      label: sev >= 3 ? `M${magnitude(event.magnitude)}` : undefined,
      labelPriority: sev * 10 + (event.magnitude ?? 0),
      clusterable: minor,
      live,
      severe: sev >= 4,
      opacity: ageOpacity(age),
    };
  }
  if (isCyclone(event)) {
    const d = event.details;
    const cat = d.category ?? 0;
    const strength = cat > 0 ? `Cat ${cat}` : d.classification === 'TD' ? 'TD' : 'TS';
    return {
      color: globeColor('cyclone'),
      glyph: 'cyclone',
      tier: 'badge',
      size: 22 + cat * 1.4,
      label: `${d.name} · ${strength}`,
      labelPriority: 60 + cat,
      clusterable: false,
      live: true,
      severe: cat >= 3,
      opacity: 1,
      // Cyclones spin counterclockwise in the northern hemisphere, clockwise in the southern.
      spin: event.anchor[1] >= 0 ? 1 : -1,
    };
  }
  if (isStormReport(event)) {
    const t = event.details.reportType;
    const color = mode === 'meteorologist' ? SPC_REPORT[t] : globeColor('tornadoes');
    const notable = t === 'tornado' || sev >= 2;
    return {
      color,
      glyph: t === 'tornado' ? 'tornado' : t === 'hail' ? 'hail' : 'wind',
      tier: notable ? 'badge' : 'dot',
      size: notable ? 17 : 6,
      clusterable: true,
      live: age < LIVE_MS,
      severe: false,
      opacity: ageOpacity(age),
    };
  }
  const group = groupOf(event);
  return {
    color: globeColor(group),
    glyph: HAZARDS[event.hazardType].glyph,
    tier: 'badge',
    size: BADGE[Math.max(1, sev) as 1 | 2 | 3 | 4],
    label: sev >= 3 ? mapLabel(event) : undefined,
    labelPriority: sev * 10,
    clusterable: sev <= 2,
    live: false,
    severe: sev >= 4,
    opacity: event.hazardType === 'sea-lake-ice' ? 0.75 : 1,
  };
}

/** A label short enough for the map: a fire's size, otherwise its name. */
function mapLabel(event: HazardEvent): string {
  const metric = rowMetric(event).value;
  if (metric) return metric;
  const t = event.title.replace(
    /^(Wildfire|Forest fires?|Fires?|Flood(ing)?|Volcano|Eruption)( in| of| at)?\s+/i,
    '',
  );
  return t.length > 22 ? `${t.slice(0, 21)}…` : t;
}

/** Warning and watch polygons. Explorer uses hazard colors; Meteorologist uses the NWS conventions. */
export function alertStyle(event: AlertEvent, mode: Mode): AreaStyle {
  const d = event.details;
  const warning = d.alertType === 'warning';
  const pro = mode === 'meteorologist';
  const tornado = d.event.startsWith('Tornado');
  const flood = d.event.startsWith('Flash Flood');
  const color = d.emergency
    ? '#ff4dd8'
    : pro
      ? tornado
        ? warning
          ? '#ff4d5e'
          : '#ffe14d'
        : flood
          ? '#4ade80'
          : warning
            ? '#ffb03a'
            : '#f08fb4'
      : tornado
        ? globeColor('tornadoes')
        : flood
          ? globeColor('floods')
          : globeColor('tornadoes');
  if (!warning) {
    return {
      fill: color,
      fillAlpha: pro ? 0.08 : 0.06,
      outline: color,
      outlineAlpha: 0.9,
      outlineWidth: 2,
      dashed: true,
    };
  }
  return {
    fill: color,
    fillAlpha: tornado ? 0.24 : 0.16,
    outline: color,
    outlineAlpha: 1,
    outlineWidth: d.emergency ? 7 : tornado ? 6 : 4,
    glow: { pulse: tornado || d.emergency, speed: d.emergency ? 2.2 : 1 },
  };
}

export const coneStyle = (): AreaStyle => ({
  fill: globeColor('cyclone'),
  fillAlpha: 0.14,
  outline: '#ffffff',
  outlineAlpha: 0.55,
  outlineWidth: 1.5,
  dashed: true,
});

export const isAlertEvent = isAlert;
