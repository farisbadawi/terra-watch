import { readFileSync } from 'node:fs';
import type { AreaGeometry } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import { encodePayload, type GfsFieldName } from '../gfs/payload';
import { pointSeries, prateWindow, samplePayload } from '../gfs/point';
import { buildOutlook, OUTLOOK_FILES, type OutlookFile } from '../spc/outlook';
import { parsePointAlerts } from './alerts';
import { approach, distanceToAreaKm, inArea, inSpcDomain, outlookAtPoint } from './point';

const json = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const day1 = (dir: string, prefix = '') =>
  Object.fromEntries(
    OUTLOOK_FILES.map((f) => [f, json(`${dir}/${prefix}day1otlk_${f}.json`)]),
  ) as Partial<Record<OutlookFile, unknown>>;

/** A 2 by 2 degree square with a 1 degree hole in the middle. */
const ring = (w: number, s: number, e: number, n: number): [number, number][] => [
  [w, s],
  [e, s],
  [e, n],
  [w, n],
  [w, s],
];
const donut: AreaGeometry = {
  type: 'Polygon',
  coordinates: [ring(0, 0, 2, 2), ring(0.5, 0.5, 1.5, 1.5)],
};

describe('point in area', () => {
  it('treats holes as outside and measures the way to the edge', () => {
    expect(inArea(donut, 0.25, 1)).toBe(true);
    expect(inArea(donut, 1, 1)).toBe(false);
    expect(inArea(donut, 3, 1)).toBe(false);
    expect(distanceToAreaKm(donut, 0.25, 1)).toBe(0);
    // From the middle of the hole to its edge, half a degree of longitude near the equator.
    expect(distanceToAreaKm(donut, 1, 1)).toBeCloseTo(55.7, 0);
    expect(distanceToAreaKm(donut, 3, 1)).toBeCloseTo(111.3, 0);
  });

  it('knows where SPC outlooks apply', () => {
    expect(inSpcDomain(44.98, -93.27)).toBe(true);
    expect(inSpcDomain(61.2, -149.9)).toBe(false); // Anchorage
    expect(inSpcDomain(21.3, -157.85)).toBe(false); // Honolulu
    expect(inSpcDomain(48.85, 2.35)).toBe(false);
  });
});

describe('SPC outlook at a point (May 18, 2026, Moderate risk)', () => {
  const outlook = buildOutlook(1, day1('../spc/fixtures'), '2026-05-18T17:00:00.000Z', false);

  it('reads the highest band, every probability, and the intensity groups', () => {
    expect(outlookAtPoint(outlook, -96.57, 39.18)).toMatchObject({
      day: 1,
      ok: true,
      category: 'MDT',
      tornado: 15,
      wind: 30,
      hail: 45,
      severe: null,
      cig: { tornado: 2, wind: 1, hail: 2, severe: 0 },
      issued: '2026-05-18T16:25:00.000Z',
    });
    expect(outlookAtPoint(outlook, -94.58, 39.1)).toMatchObject({
      category: 'ENH',
      tornado: 10,
      cig: { tornado: 1 },
    });
    expect(outlookAtPoint(outlook, -95.99, 36.15)).toMatchObject({
      category: 'SLGT',
      tornado: 2,
      wind: 15,
      hail: 5,
      cig: { tornado: 0, wind: 0, hail: 0 },
    });
  });

  it('says general thunderstorms, or nothing at all, outside the severe areas', () => {
    expect(outlookAtPoint(outlook, -80.19, 25.76)).toMatchObject({
      category: 'TSTM',
      tornado: null,
      wind: null,
      hail: null,
    });
    expect(outlookAtPoint(outlook, -122.3, 47.6).category).toBeNull();
  });

  it('does not count a point in a higher band as inside the band below (nolyr holes)', () => {
    const tstm = outlook.categorical.find((f) => f.label === 'TSTM')!;
    expect(inArea(tstm.geometry, -96.57, 39.18)).toBe(false);
  });
});

describe('SPC outlook at a point (October 28, 2026, Slight risk)', () => {
  const outlook = buildOutlook(1, day1('./fixtures', '1028-'), '2026-10-28T23:00:00.000Z', false);

  it('finds the Slight risk over Minneapolis and the Marginal around it', () => {
    expect(outlookAtPoint(outlook, -93.27, 44.98)).toMatchObject({
      category: 'SLGT',
      tornado: 5,
      wind: 5,
      hail: 15,
      cig: { tornado: 1, wind: 0, hail: 0 },
      valid: '2026-10-28T20:00:00.000Z',
      expires: '2026-10-29T12:00:00.000Z',
    });
    expect(outlookAtPoint(outlook, -91.5, 44.81).category).toBe('MRGL');
    expect(outlookAtPoint(outlook, -93.62, 41.59).category).toBe('TSTM');
  });

  it('reads Day 3, whose one probability covers any severe weather', () => {
    const d3 = buildOutlook(
      3,
      {
        cat: json('./fixtures/1028-day3otlk_cat.json'),
        prob: json('./fixtures/1028-day3otlk_prob.json'),
        cigprob: json('./fixtures/1028-day3otlk_cigprob.json'),
      },
      '2026-10-28T23:00:00.000Z',
      false,
    );
    expect(d3.day).toBe(3);
    expect(d3.severe).toEqual([]); // "Less Than 5% All Areas"
    expect(outlookAtPoint(d3, -95.37, 29.76)).toMatchObject({ category: 'TSTM', severe: null });
    expect(outlookAtPoint(d3, -93.27, 44.98).category).toBeNull();

    // The same files with a 15% area and an intensity group drawn over Houston.
    const area = { type: 'Polygon', coordinates: [ring(-96, 29, -95, 30)] };
    const props = (LABEL: string) => ({ LABEL, LABEL2: '', fill: '#FFE066', stroke: '#DDAA00' });
    const active = buildOutlook(
      3,
      {
        cat: json('./fixtures/1028-day3otlk_cat.json'),
        prob: { features: [{ geometry: area, properties: props('0.15') }] },
        cigprob: { features: [{ geometry: area, properties: props('CIG1') }] },
      },
      '2026-10-28T23:00:00.000Z',
      false,
    );
    expect(outlookAtPoint(active, -95.37, 29.76)).toMatchObject({
      severe: 15,
      cig: { severe: 1 },
    });
  });
});

describe('NWS alerts at a point', () => {
  const at = Date.parse('2026-10-28T23:05:00Z');

  it('reads a watch covering Minneapolis', () => {
    const [watch, ...rest] = parsePointAlerts(json('./fixtures/1028-point-minneapolis.json'), at);
    expect(rest).toEqual([]);
    expect(watch).toMatchObject({
      id: 'nws:29f3dba14c07a782b287aa4150fc5b5536ae488a.001.1',
      event: 'Tornado Watch',
      tier: 'watch',
      ends: '2026-10-29T02:00:00.000Z',
      areaDesc: 'Anoka, MN; Benton, MN; Carver, MN and 26 more',
      motion: null,
    });
  });

  it('reads a severe thunderstorm warning with its motion and threats', () => {
    const [warning] = parsePointAlerts(json('./fixtures/1028-point-lincoln-nm.json'), at);
    expect(warning).toMatchObject({
      event: 'Severe Thunderstorm Warning',
      tier: 'warning',
      maxHailIn: 1,
      maxWindMph: 60,
      ends: '2026-10-28T23:30:00.000Z',
      // NWS sends 320 degrees, where the storm comes from; it is heading southeast.
      motion: { dirDeg: 140, speedKt: 5, lat: 33.29, lon: -105.27 },
    });
    expect(warning!.description.startsWith('The National Weather Service')).toBe(true);
    expect(warning!.instruction).toMatch(/^Seek shelter/);
  });

  it('drops alerts once they end, and warnings a newer message cancels', () => {
    expect(
      parsePointAlerts(
        json('./fixtures/1028-point-lincoln-nm.json'),
        Date.parse('2026-10-28T23:31:00Z'),
      ),
    ).toEqual([]);
    const fc = json('./fixtures/1028-point-lincoln-nm.json') as {
      features: Array<{ properties: Record<string, unknown> }>;
    };
    const original = fc.features[0]!;
    const props = original.properties as { parameters: Record<string, string[]> };
    const cancel = {
      ...original,
      properties: {
        ...original.properties,
        id: 'urn:oid:2.49.0.1.840.0.cancel',
        sent: '2026-10-28T23:10:00-00:00',
        messageType: 'Cancel',
        parameters: {
          ...props.parameters,
          VTEC: ['/O.CAN.KABQ.SV.W.0424.000000T0000Z-261028T2330Z/'],
        },
      },
    };
    expect(parsePointAlerts({ features: [original, cancel] }, at)).toEqual([]);
  });

  it('puts warnings before watches and advisories', () => {
    const fc = json('./fixtures/1028-point-minneapolis.json') as { features: unknown[] };
    const warning = (json('./fixtures/1028-point-lincoln-nm.json') as { features: unknown[] })
      .features[0];
    const alerts = parsePointAlerts({ features: [...fc.features, warning] }, at);
    expect(alerts.map((a) => a.tier)).toEqual(['warning', 'watch']);
  });
});

describe('a warned storm approaching a place', () => {
  // A storm at 35.3 N, 97.6 W moving due east at 30 kt (about 56 km/h).
  const fix = {
    lat: 35.3,
    lon: -97.6,
    time: Date.parse('2026-05-18T20:00:00Z'),
    towardDeg: 90,
    speedKt: 30,
  };
  const at = (min: number) => fix.time + min * 60_000;
  // One degree of longitude is about 90.9 km at this latitude.
  const east = (km: number, northKm = 0) => ({
    lat: 35.3 + northKm / 111.32,
    lon: -97.6 + km / (111.32 * Math.cos((35.3 * Math.PI) / 180)),
  });

  it('gives an arrival time from the motion, counted from now, not from the fix', () => {
    const atFix = approach(fix, east(18), at(0));
    expect(atFix.etaMin).toBe(19);
    expect(atFix.passKm).toBe(0);
    expect(atFix.distanceKm).toBeCloseTo(18, 0);
    expect(atFix.bearingDeg).toBe(270); // the storm is west of the place

    // Ten minutes later the storm has covered about 9 km of the 18.
    const later = approach(fix, east(18), at(10));
    expect(later.etaMin).toBe(9);
    expect(later.lon).toBeGreaterThan(fix.lon);
    expect(later.distanceKm).toBeCloseTo(8.7, 0);
  });

  it('widens the swath with distance, and leaves places off to the side alone', () => {
    expect(approach(fix, east(18, 9), at(0)).etaMin).not.toBeNull(); // 9 km off, inside 8 + 2.7
    expect(approach(fix, east(18, 15), at(0)).etaMin).toBeNull();
    expect(approach(fix, east(100, 20), at(0)).passKm).toBeCloseTo(20, 0);
  });

  it('gives nothing for a place behind the storm, a stationary storm, or one hours away', () => {
    expect(approach(fix, east(-20), at(0)).etaMin).toBeNull();
    expect(approach({ ...fix, speedKt: 2 }, east(5), at(0)).etaMin).toBeNull();
    // 200 km at 56 km/h is about 3.6 hours, past the 3 hour limit.
    expect(approach(fix, east(200), at(0)).etaMin).toBeNull();
    expect(approach(fix, east(200), at(0), 240).etaMin).toBe(216);
  });

  it('counts a storm that is passing over the place as arriving now', () => {
    expect(approach(fix, east(9), at(10)).etaMin).toBe(0);
  });

  it('matches the recorded New Mexico storm heading southeast at 5 kt', () => {
    const nm = {
      lat: 33.29,
      lon: -105.27,
      time: Date.parse('2026-10-28T22:58:00Z'),
      towardDeg: 140,
      speedKt: 5,
    };
    const a = approach(nm, { lat: 33.1524, lon: -105.1318 }, Date.parse('2026-10-28T23:05:00Z'));
    expect(a).toMatchObject({ etaMin: 123, bearingDeg: 320 });
    expect(a.distanceKm).toBeCloseTo(18.9, 0);
  });
});

/** A synthetic GFS payload on the real 1 degree grid, one field value per point from `f`. */
function payload(
  hour: number,
  f: (lat: number, lon: number) => number,
  notes: string[] = ['prate: average over forecast hours 0 to 3'],
) {
  const nx = 360;
  const ny = 181;
  const field = (g: (lat: number, lon: number) => number) => {
    const values = new Float32Array(nx * ny);
    for (let r = 0; r < ny; r++) for (let c = 0; c < nx; c++) values[r * nx + c] = g(90 - r, c);
    return values;
  };
  const names: Array<[GfsFieldName, string]> = [
    ['u', 'm/s'],
    ['v', 'm/s'],
    ['t2m', 'K'],
    ['prate', 'kg m-2 s-1'],
    ['snod', 'm'],
  ];
  return encodePayload(
    {
      run: '2026-10-28T18:00:00.000Z',
      valid: new Date(Date.parse('2026-10-28T18:00:00Z') + hour * 3_600_000).toISOString(),
      hour,
      nx,
      ny,
      lat0: 90,
      lon0: 0,
      dlat: -1,
      dlon: 1,
      notes,
    },
    names.map(([name, unit]) => ({ name, unit, values: field(f) })),
  );
}

describe('GFS at a point', () => {
  it('interpolates bilinearly between the four grid points around it', () => {
    // A plane in latitude and longitude is reproduced exactly by bilinear interpolation.
    const plane = (lat: number, lon: number) => 200 + lat + lon / 10;
    const { values, header } = samplePayload(payload(3, plane), 44.98, 266.73);
    expect(header.hour).toBe(3);
    expect(values.t2m).toBeCloseTo(plane(44.98, 266.73), 2);
    // Negative longitudes are east of 180: -93.27 is column 266.73.
    expect(samplePayload(payload(3, plane), 44.98, -93.27).values.t2m).toBeCloseTo(
      plane(44.98, 266.73),
      2,
    );
  });

  it('wraps across the antimeridian and clamps at the poles', () => {
    // Between column 359 (value 1) and column 0 (value 0): -0.25 is three quarters of the way to 0.
    const seam = (_lat: number, lon: number) => (lon === 359 ? 1 : 0);
    expect(samplePayload(payload(0, seam), 10, -0.25).values.t2m).toBeCloseTo(0.25, 3);
    expect(samplePayload(payload(0, seam), 10, 359.75).values.t2m).toBeCloseTo(0.25, 3);
    expect(samplePayload(payload(0, seam), 10, -0.75).values.t2m).toBeCloseTo(0.75, 3);
    const north = (lat: number) => lat;
    expect(samplePayload(payload(0, north), 90, 10).values.t2m).toBeCloseTo(90, 2);
    expect(samplePayload(payload(0, north), -90, 10).values.t2m).toBeCloseTo(-90, 2);
  });

  it('reads the precipitation window from the payload notes', () => {
    expect(prateWindow(['prate: average over forecast hours 6 to 12'])).toEqual({
      from: 6,
      to: 12,
    });
    expect(prateWindow(['prate: instantaneous rate at the analysis time'])).toBe('instant');
    expect(
      prateWindow([
        "prate: missing from this hour, so this is hour 3's average over forecast hours 0 to 3",
      ]),
    ).toEqual({ from: 0, to: 3 });
    expect(prateWindow(['prate: not in this hour of the run, so it is all zeros'])).toBe('none');
  });

  it('turns 6 hour averages into the last 3 hours, and converts units', () => {
    // 1 mm/h for hours 6 to 9, then 3 mm/h for 9 to 12: the 6 to 12 average is 2 mm/h.
    const mmh = (rate: number) => () => rate / 3600;
    const h9 = samplePayload(
      payload(9, mmh(1), ['prate: average over forecast hours 6 to 9']),
      0,
      0,
    );
    const h12 = samplePayload(
      payload(12, mmh(2), ['prate: average over forecast hours 6 to 12']),
      0,
      0,
    );
    const [p9, p12] = pointSeries([h12, h9]);
    expect(p9!.precipMmH).toBeCloseTo(1, 2);
    expect(p12!.precipMmH).toBeCloseTo(3, 2);

    // Wind from the west (u = +10 m/s), 15 C, 12 cm of snow.
    const [p] = pointSeries([
      {
        header: h9.header,
        values: { u: 10, v: 0, t2m: 288.15, prate: 0, snod: 0.12 },
      },
    ]);
    expect(p).toMatchObject({ hour: 9, tempC: 15, windMs: 10, windFromDeg: 270, snowDepthCm: 12 });
  });
});
