import { readFileSync } from 'node:fs';
import { hazardEventSchema, spcOutlookResponseSchema } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import cat from './fixtures/day1otlk_cat.json';
import cighail from './fixtures/day1otlk_cighail.json';
import cigtorn from './fixtures/day1otlk_cigtorn.json';
import cigwind from './fixtures/day1otlk_cigwind.json';
import hail from './fixtures/day1otlk_hail.json';
import torn from './fixtures/day1otlk_torn.json';
import wind from './fixtures/day1otlk_wind.json';
import mcd from './fixtures/mcd.json';
import { parseMesoscale } from './mesoscale';
import { buildOutlook, isProbability, parseOutlookFile } from './outlook';
import { currentSpcDay, parseReports, spcDayCode } from './reports';

const csv = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

describe('SPC outlook (May 18, 2026, Moderate risk)', () => {
  const outlook = buildOutlook(
    1,
    { cat, torn, wind, hail, cigtorn, cigwind, cighail },
    '2026-05-18T17:00:00.000Z',
    false,
  );

  it('validates and keeps the categorical bands in order', () => {
    expect(() => spcOutlookResponseSchema.parse(outlook)).not.toThrow();
    expect(outlook.categorical.map((f) => f.label)).toEqual(['TSTM', 'MRGL', 'SLGT', 'ENH', 'MDT']);
    expect(outlook.issued).toBe('2026-05-18T16:25:00.000Z');
    expect(outlook.forecaster).toBeTruthy();
  });

  it('separates tornado probabilities from conditional intensity hatching', () => {
    expect(outlook.tornado.map((f) => f.label)).toEqual(['0.02', '0.05', '0.10', '0.15']);
    expect(outlook.cig.tornado.map((f) => f.label)).toEqual(['CIG1', 'CIG2']);
    expect(outlook.tornado.every((f) => f.fill.startsWith('#'))).toBe(true);
  });

  it('treats an empty outlook as no features', () => {
    const empty = {
      features: [
        { geometry: { type: 'GeometryCollection', geometries: [] }, properties: { DN: 0 } },
      ],
    };
    expect(parseOutlookFile(empty).features).toEqual([]);
    expect(isProbability('CIG1')).toBe(false);
    expect(isProbability('0.30')).toBe(true);
  });
});

describe('SPC storm reports', () => {
  const day = new Date(Date.UTC(2026, 4, 18));
  const reports = parseReports(csv('reports-260518.csv'), day);

  it('reads all three tables with valid shared events', () => {
    const types = new Set(reports.map((r) => r.details.reportType));
    expect(types).toEqual(new Set(['tornado', 'wind', 'hail']));
    for (const r of reports) expect(() => hazardEventSchema.parse(r)).not.toThrow();
  });

  it('puts times before 12 UTC on the next calendar day', () => {
    const late = reports.find((r) => Number(r.startTime.slice(11, 13)) < 12);
    if (late) expect(late.startTime.slice(0, 10)).toBe('2026-05-19');
    const early = reports.find((r) => Number(r.startTime.slice(11, 13)) >= 12);
    expect(early?.startTime.slice(0, 10)).toBe('2026-05-18');
  });

  it('converts hail from hundredths of an inch and strips the office tag', () => {
    const hailReport = reports.find(
      (r) => r.details.reportType === 'hail' && r.details.hailIn != null,
    )!;
    expect(hailReport.details.hailIn).toBeLessThan(10);
    expect(hailReport.title).toMatch(/inch hail/);
    expect(reports.every((r) => !/\([A-Z]{3}\)\s*$/.test(r.details.comments))).toBe(true);
  });

  it('handles an empty day and computes the SPC day', () => {
    expect(parseReports(csv('reports-empty.csv'), day)).toEqual([]);
    expect(spcDayCode(currentSpcDay(new Date('2026-10-26T08:00:00Z')))).toBe('261025');
    expect(spcDayCode(currentSpcDay(new Date('2026-10-26T13:00:00Z')))).toBe('261026');
  });
});

describe('SPC mesoscale discussions (via IEM)', () => {
  it('keeps unexpired discussions with polygons and links', () => {
    const mds = parseMesoscale(mcd, Date.parse('2026-05-18T20:00:00Z'));
    expect(mds.length).toBeGreaterThan(0);
    expect(mds[0]?.url).toMatch(
      /^https:\/\/www\.spc\.noaa\.gov\/products\/md\/2026\/md\d{4}\.html$/,
    );
    expect(parseMesoscale(mcd, Date.parse('2027-01-01T00:00:00Z'))).toEqual([]);
  });
});
