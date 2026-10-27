import type { HazardEvent } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import quakes from '../../e2e/fixtures/events.json';
import live from '../../e2e/fixtures/live.json';
import { briefing } from './briefing';

const NOW = Date.parse(live.meta.fetchedAt);
const events = [...quakes.events, ...live.events] as HazardEvent[];

describe('briefing', () => {
  const lines = briefing(events, NOW);

  it('leads with warnings in effect, then cyclones and earthquakes', () => {
    expect(lines.map((l) => l.group)).toEqual(['tornadoes', 'storms', 'earthquakes', 'fires']);
    expect(lines[0]!.lead).toBe('1 tornado warning');
    expect(lines[0]!.rest).toBe(' in effect in TX');
  });

  it('names the strongest cyclone and the largest earthquake', () => {
    const cyclones = lines.find((l) => l.group === 'storms')!;
    expect(cyclones.lead).toBe('4 tropical cyclones');
    expect(cyclones.rest).toMatch(/the strongest .+ at Category \d/);
    const quake = lines.find((l) => l.group === 'earthquakes')!;
    expect(quake.rest).toBe(', the largest M7.0 near Nagqu, China');
    expect(quake.focus.magnitude).toBe(7);
  });

  it('is empty when nothing is happening', () => {
    expect(briefing([], NOW)).toEqual([]);
  });
});
