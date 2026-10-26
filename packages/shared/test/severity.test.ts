import { describe, expect, it } from 'vitest';
import {
  alertSeverity,
  clampSeverity,
  cycloneSeverity,
  earthquakeSeverity,
  gdacsSeverity,
  saffirSimpsonCategory,
  stormReportSeverity,
  wildfireSeverity,
} from '../src/severity';

const quake = (
  magnitude: number | null,
  alert: 'green' | 'yellow' | 'orange' | 'red' | null = null,
  depthKm = 10,
) => earthquakeSeverity({ magnitude, alert, depthKm });

describe('earthquakeSeverity', () => {
  it.each([
    [2.5, 0],
    [3.99, 0],
    [4.0, 1],
    [4.9, 1],
    [5.0, 2],
    [5.99, 2],
    [6.0, 3],
    [6.9, 3],
    [7.0, 4],
    [9.1, 4],
  ] as const)('maps magnitude %s to severity %s', (magnitude, expected) => {
    expect(quake(magnitude)).toBe(expected);
  });

  it('treats a missing magnitude as minor', () => {
    expect(quake(null)).toBe(0);
  });

  it('raises severity for yellow, orange, and red PAGER alerts', () => {
    expect(quake(5.4, 'yellow')).toBe(3);
    expect(quake(5.4, 'orange')).toBe(4);
    expect(quake(4.2, 'red')).toBe(4);
  });

  it('never lowers magnitude based severity because of a green alert', () => {
    expect(quake(6.5, 'green')).toBe(3);
    expect(quake(3.0, 'green')).toBe(1);
  });

  it('caps deep focus quakes with a green alert at High', () => {
    expect(quake(7.6, 'green', 580)).toBe(3);
    // Without a PAGER assessment we do not second guess the magnitude.
    expect(quake(7.6, null, 580)).toBe(4);
    // A non green alert means PAGER expects real impact, so no cap.
    expect(quake(7.6, 'orange', 580)).toBe(4);
  });
});

describe('clampSeverity', () => {
  it('rounds and clamps into the 0 to 4 range', () => {
    expect(clampSeverity(-3)).toBe(0);
    expect(clampSeverity(2.4)).toBe(2);
    expect(clampSeverity(2.6)).toBe(3);
    expect(clampSeverity(11)).toBe(4);
  });
});

describe('saffirSimpsonCategory (NHC knots)', () => {
  it.each([
    [null, 0],
    [55, 0],
    [63, 0],
    [64, 1],
    [82, 1],
    [83, 2],
    [96, 3],
    [113, 4],
    [136, 4],
    [137, 5],
    [160, 5],
  ] as const)('%s kt is category %s', (kt, cat) => {
    expect(saffirSimpsonCategory(kt)).toBe(cat);
  });
});

describe('cycloneSeverity', () => {
  it('scales from depression to major hurricane', () => {
    expect(cycloneSeverity(30)).toBe(1);
    expect(cycloneSeverity(55)).toBe(2);
    expect(cycloneSeverity(85)).toBe(3);
    expect(cycloneSeverity(115)).toBe(4);
  });
  it('lets a red GDACS alert raise a weaker storm', () => {
    expect(cycloneSeverity(55, 'red')).toBe(4);
    expect(cycloneSeverity(115, 'green')).toBe(4);
  });
});

describe('gdacsSeverity', () => {
  it('maps the three alert colors', () => {
    expect(gdacsSeverity('green')).toBe(1);
    expect(gdacsSeverity('orange')).toBe(3);
    expect(gdacsSeverity('red')).toBe(4);
    expect(gdacsSeverity(null)).toBe(0);
  });
});

describe('alertSeverity (NWS)', () => {
  const base = { damageThreat: null, pds: false, emergency: false } as const;
  it('ranks warnings above watches', () => {
    expect(alertSeverity({ ...base, event: 'Tornado Warning' })).toBe(3);
    expect(alertSeverity({ ...base, event: 'Tornado Watch' })).toBe(2);
    expect(alertSeverity({ ...base, event: 'Severe Thunderstorm Warning' })).toBe(2);
    expect(alertSeverity({ ...base, event: 'Severe Thunderstorm Watch' })).toBe(1);
  });
  it('raises tagged and emergency warnings', () => {
    expect(
      alertSeverity({ ...base, event: 'Tornado Warning', damageThreat: 'considerable', pds: true }),
    ).toBe(4);
    expect(
      alertSeverity({
        ...base,
        event: 'Tornado Warning',
        damageThreat: 'catastrophic',
        emergency: true,
      }),
    ).toBe(4);
    expect(
      alertSeverity({ ...base, event: 'Severe Thunderstorm Warning', damageThreat: 'destructive' }),
    ).toBe(3);
    expect(alertSeverity({ ...base, event: 'Flash Flood Warning', emergency: true })).toBe(4);
    expect(alertSeverity({ ...base, event: 'Tornado Watch', pds: true })).toBe(3);
  });
});

describe('stormReportSeverity (SPC)', () => {
  const r = (
    reportType: 'tornado' | 'wind' | 'hail',
    extra: Partial<{ rating: string; hailIn: number; windMph: number }> = {},
  ) => stormReportSeverity({ reportType, rating: null, hailIn: null, windMph: null, ...extra });
  it('treats tornado reports as High and strong ones as Extreme', () => {
    expect(r('tornado')).toBe(3);
    expect(r('tornado', { rating: 'EF3' })).toBe(4);
    expect(r('tornado', { rating: 'UNK' })).toBe(3);
  });
  it('uses the significant severe thresholds for hail and wind', () => {
    expect(r('hail', { hailIn: 1.75 })).toBe(1);
    expect(r('hail', { hailIn: 2 })).toBe(2);
    expect(r('wind', { windMph: 60 })).toBe(1);
    expect(r('wind', { windMph: 75 })).toBe(2);
  });
});

describe('wildfireSeverity', () => {
  it('scales by burned area', () => {
    expect(wildfireSeverity(null)).toBe(1);
    expect(wildfireSeverity(2_500)).toBe(1);
    expect(wildfireSeverity(14_000)).toBe(2);
    expect(wildfireSeverity(60_000)).toBe(3);
    expect(wildfireSeverity(250_000)).toBe(4);
  });
});
