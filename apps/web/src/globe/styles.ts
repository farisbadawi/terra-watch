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
import type { PointStyle } from './layers/PointLayer';
import { ageOpacity } from './layers/PointLayer';
import { token, type Glyph } from './sprites';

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

/** SPC's conventional report colors, used in Meteorologist mode. Shapes differ too, so color is never alone. */
const SPC_REPORT = { tornado: '#ff4d5e', wind: '#5bb1fe', hail: '#4ade80' } as const;

/** Earthquake core size by magnitude (CSS px). */
export const quakeSize = (m: number | null) =>
  Math.max(3.5, Math.min(18, 4 + ((m ?? 2.5) - 2.5) * 2.1));

export function pointStyle(event: HazardEvent, now: number, mode: Mode): PointStyle {
  const age = now - Date.parse(event.startTime);
  const severe = event.severity >= 3;
  if (isEarthquake(event)) {
    const live = age < LIVE_MS;
    return {
      color: globeColor('earthquakes'),
      glyph: 'ring',
      size: quakeSize(event.magnitude),
      clusterable: event.severity <= 1 && !live,
      live,
      severe,
      opacity: ageOpacity(age),
    };
  }
  if (isCyclone(event)) {
    const cat = event.details.category ?? 0;
    return {
      color: globeColor('cyclone'),
      glyph: 'spiral',
      size: 16 + cat * 2.5,
      clusterable: false,
      live: true,
      severe,
      opacity: 1,
      // Cyclones spin counterclockwise in the northern hemisphere, clockwise in the southern.
      spin: event.anchor[1] >= 0 ? 1 : -1,
    };
  }
  if (isStormReport(event)) {
    const t = event.details.reportType;
    const glyph: Glyph = t === 'tornado' ? 'funnel' : t === 'hail' ? 'dot' : 'square';
    return {
      // Tornado, hail, and wind reports share the severe storm violet in Explorer; shapes tell them apart.
      color: mode === 'meteorologist' ? SPC_REPORT[t] : globeColor('tornadoes'),
      glyph,
      size: t === 'tornado' ? 11 : 7 + event.severity * 1.5,
      clusterable: t !== 'tornado',
      live: age < LIVE_MS,
      severe: t === 'tornado' && age < 6 * LIVE_MS,
      opacity: ageOpacity(age),
    };
  }
  const group = groupOf(event);
  const glyph = HAZARDS[event.hazardType].glyph as Glyph;
  return {
    color: globeColor(group),
    glyph,
    size: 8 + event.severity * 2.5,
    clusterable: event.severity <= 2,
    live: false,
    severe,
    opacity: event.hazardType === 'sea-lake-ice' ? 0.7 : 1,
  };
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
