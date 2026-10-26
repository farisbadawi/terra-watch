import { describe, expect, it } from 'vitest';
import {
  COUNTIES,
  countyAt,
  DAY_END,
  formatClock,
  hookPoint,
  isActive,
  parseFocus,
  phaseAt,
  PHASES,
  pointInPolygon,
  statusAt,
  TOWNS,
  VIEW_H,
  VIEW_W,
  WARNINGS,
  WATCH_COUNTY_IDS,
  WATCH_EXPIRES,
  WATCH_ISSUED,
  watchOutline,
  YOU,
  type Pt,
} from './science';

const square: Pt[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

describe('map geometry', () => {
  it('tests points against polygons', () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: 5, y: -1 }, square)).toBe(false);
  });

  it('tiles the view with counties, so every point has exactly one', () => {
    for (let x = 10; x < VIEW_W; x += 47) {
      for (let y = 10; y < VIEW_H; y += 43) {
        const hits = COUNTIES.filter((c) => pointInPolygon({ x, y }, c.points));
        expect(hits.length).toBe(1);
      }
    }
  });

  it('draws the watch as whole counties, with one outer border', () => {
    expect(WATCH_COUNTY_IDS.size).toBeGreaterThan(10);
    expect(WATCH_COUNTY_IDS.size).toBeLessThan(COUNTIES.length);
    const outline = watchOutline();
    const key = (p: Pt) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`;
    // A closed border: every endpoint is shared by an even number of segments.
    const degree = new Map<string, number>();
    for (const [a, b] of outline) {
      degree.set(key(a), (degree.get(key(a)) ?? 0) + 1);
      degree.set(key(b), (degree.get(key(b)) ?? 0) + 1);
    }
    for (const d of degree.values()) expect(d % 2).toBe(0);
  });

  it('puts your home inside the watch, and every warning town inside its warning', () => {
    expect(WATCH_COUNTY_IDS.has(countyAt(YOU)!.id)).toBe(true);
    for (const w of WARNINGS) {
      const town = TOWNS.find((t) => t.name === w.town);
      const at = w.town === 'Ashford' ? YOU : town!.at;
      expect(pointInPolygon(at, w.polygon)).toBe(true);
    }
  });
});

describe('the afternoon', () => {
  it('keeps the watch in effect from 2 PM to 9 PM only', () => {
    expect(statusAt(WATCH_ISSUED - 1).inWatch).toBe(false);
    expect(statusAt(WATCH_ISSUED).inWatch).toBe(true);
    expect(statusAt(WATCH_EXPIRES - 1).inWatch).toBe(true);
    expect(statusAt(WATCH_EXPIRES).inWatch).toBe(false);
  });

  it('warns you only while the storm is close: in the warning phase, not before or after', () => {
    const at = (id: string) => PHASES.find((p) => p.id === id)!.time;
    expect(statusAt(at('storm')).warning).toBeNull();
    expect(statusAt(at('storm')).active.length).toBeGreaterThan(0);
    expect(statusAt(at('warning')).warning?.town).toBe('Ashford');
    expect(statusAt(at('next')).warning).toBeNull();
    expect(statusAt(at('next')).active.length).toBeGreaterThan(0);
    expect(statusAt(at('next')).inWatch).toBe(true);
    const covering = WARNINGS.filter((w) => pointInPolygon(YOU, w.polygon));
    expect(covering.map((w) => w.town)).toEqual(['Ashford']);
  });

  it('has the warnings follow the storm with no gaps', () => {
    for (let i = 1; i < WARNINGS.length; i++) {
      // Each new polygon goes out before the last one expires.
      expect(WARNINGS[i]!.issued).toBeLessThan(WARNINGS[i - 1]!.expires);
    }
    for (const w of WARNINGS) {
      for (let t = w.issued; t < w.expires; t += 3) {
        expect(isActive(w, t)).toBe(true);
        expect(pointInPolygon(hookPoint(t), w.polygon)).toBe(true);
      }
    }
  });

  it('phases follow the clock', () => {
    for (const p of PHASES) expect(phaseAt(p.time)).toBe(p.id);
    expect(phaseAt(DAY_END + 30)).toBe('clear');
  });

  it('formats times like a warning would', () => {
    expect(formatClock(17 * 60 + 30)).toBe('5:30 PM');
    expect(formatClock(14 * 60, true)).toBe('2 PM');
    expect(formatClock(10 * 60)).toBe('10:00 AM');
    expect(formatClock(12 * 60 + 5)).toBe('12:05 PM');
  });
});

describe('focus', () => {
  it('opens on the right phase and damage threat tag', () => {
    expect(parseFocus('watch')).toMatchObject({ phase: 'watch', matched: true });
    expect(parseFocus('Warning')).toMatchObject({ phase: 'warning', threat: 'base' });
    expect(parseFocus('tornado warning')).toMatchObject({ phase: 'warning', threat: 'base' });
    expect(parseFocus('base')).toMatchObject({ phase: 'warning', threat: 'base' });
    expect(parseFocus('PDS')).toMatchObject({ phase: 'warning', threat: 'considerable' });
    expect(parseFocus('considerable')).toMatchObject({ threat: 'considerable' });
    expect(parseFocus('damage-threat:catastrophic')).toMatchObject({ threat: 'catastrophic' });
    expect(parseFocus('Tornado_Emergency')).toMatchObject({ threat: 'catastrophic' });
    expect(parseFocus('emergency')).toMatchObject({ threat: 'catastrophic' });
    expect(parseFocus('all clear')).toMatchObject({ phase: 'clear' });
    expect(parseFocus('next-warning')).toMatchObject({ phase: 'next' });
    expect(parseFocus(undefined)).toMatchObject({ phase: 'watch', threat: 'base', matched: false });
    expect(parseFocus('nonsense').matched).toBe(false);
  });
});
