import {
  HAZARDS,
  isAlert,
  isCyclone,
  isEarthquake,
  isStormReport,
  type HazardEvent,
  type HazardGroup,
} from '@terra/shared';
import { magnitude } from './format';
import { formatMeasure, significance } from './hazardFormat';

/** One line of the briefing: a bold lead ("4 tropical cyclones") and the context after it. */
export interface BriefingLine {
  group: HazardGroup;
  lead: string;
  rest: string;
  /** The event the line opens when clicked. */
  focus: HazardEvent;
}

const plural = (n: number, one: string, many: string) =>
  `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

const stateOf = (areaDesc: string) => /,\s*([A-Z]{2})\b/.exec(areaDesc)?.[1] ?? null;

const top = (list: HazardEvent[], now: number) =>
  list.reduce((a, b) => (significance(b, now) > significance(a, now) ? b : a));

function cycloneLine(events: HazardEvent[], now: number): BriefingLine | null {
  const storms = events.filter(isCyclone);
  if (!storms.length) return null;
  const strongest = storms.reduce((a, b) =>
    (b.details.windKt ?? 0) > (a.details.windKt ?? 0) ? b : a,
  );
  const cat = strongest.details.category ?? 0;
  const strength = cat > 0 ? `Category ${cat}` : strongest.details.classLabel.toLowerCase();
  return {
    group: 'storms',
    lead: plural(storms.length, 'tropical cyclone', 'tropical cyclones'),
    rest:
      storms.length === 1
        ? `: ${strongest.title}, ${strength}`
        : `, the strongest ${strongest.title} at ${strength}`,
    focus: storms.length === 1 ? strongest : top(storms, now),
  };
}

function warningLine(events: HazardEvent[], now: number): BriefingLine | null {
  const warnings = events.filter((e) => isAlert(e) && e.details.alertType === 'warning');
  if (!warnings.length) return null;
  const tornado = warnings.filter((e) => isAlert(e) && e.details.event === 'Tornado Warning');
  const list = tornado.length ? tornado : warnings;
  const states = [
    ...new Set(list.map((e) => (isAlert(e) ? stateOf(e.details.areaDesc) : null)).filter(Boolean)),
  ];
  const where =
    states.length === 1
      ? ` in ${states[0]}`
      : states.length > 1
        ? ` across ${states.length} states`
        : '';
  return {
    group: 'tornadoes',
    lead: tornado.length
      ? plural(tornado.length, 'tornado warning', 'tornado warnings')
      : plural(warnings.length, 'weather warning', 'weather warnings'),
    rest: ` in effect${where}`,
    focus: top(list, now),
  };
}

function reportLine(events: HazardEvent[], now: number): BriefingLine | null {
  const tornadoes = events.filter((e) => isStormReport(e) && e.details.reportType === 'tornado');
  if (!tornadoes.length) return null;
  return {
    group: 'tornadoes',
    lead: plural(tornadoes.length, 'tornado report', 'tornado reports'),
    rest: ' from storm spotters this week',
    focus: top(tornadoes, now),
  };
}

function quakeLine(events: HazardEvent[], now: number): BriefingLine | null {
  const quakes = events.filter(isEarthquake);
  if (!quakes.length) return null;
  const largest = quakes.reduce((a, b) => ((b.magnitude ?? 0) > (a.magnitude ?? 0) ? b : a));
  const place = largest.details.place
    ? ` ${largest.details.place.replace(/^\d+\s?km\s+[NSEW]{1,3}\s+of\s+/, 'near ')}`
    : '';
  return {
    group: 'earthquakes',
    lead: plural(quakes.length, 'earthquake', 'earthquakes'),
    rest: `, the largest M${magnitude(largest.magnitude)}${place}`,
    focus: quakes.length > 1 ? largest : top(quakes, now),
  };
}

function simpleLine(
  group: HazardGroup,
  one: string,
  many: string,
  events: HazardEvent[],
  now: number,
): BriefingLine | null {
  const list = events.filter((e) => HAZARDS[e.hazardType].group === group && !isAlert(e));
  if (!list.length) return null;
  const biggest = top(list, now);
  const size =
    biggest.magnitude != null &&
    biggest.magnitudeUnit &&
    (biggest.magnitudeUnit === 'ha' || biggest.magnitudeUnit === 'acres')
      ? `, the largest about ${formatMeasure(biggest.magnitude, biggest.magnitudeUnit)}`
      : '';
  return {
    group,
    lead: plural(list.length, one, many),
    rest: size || ' being tracked',
    focus: biggest,
  };
}

/**
 * A few plain sentences about what is happening on Earth, most urgent first:
 * warnings, then cyclones, quakes, fires, volcanoes, floods, tornado reports.
 */
export function briefing(
  events: readonly HazardEvent[],
  now = Date.now(),
  limit = 4,
): BriefingLine[] {
  const all = [...events];
  const lines = [
    warningLine(all, now),
    cycloneLine(all, now),
    quakeLine(all, now),
    simpleLine('fires', 'wildfire', 'wildfires', all, now),
    simpleLine('volcanoes', 'erupting volcano', 'erupting volcanoes', all, now),
    simpleLine('floods', 'flood', 'floods', all, now),
    reportLine(all, now),
  ].filter((l): l is BriefingLine => l != null);
  return lines.slice(0, limit);
}
