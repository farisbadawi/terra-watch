import type { OutlookFeature, SpcOutlookResponse } from '@terra/shared';
import { z } from 'zod';
import { asArea, simplifyArea } from '../../lib/geo';

export const OUTLOOK_FILES = [
  'cat',
  'torn',
  'wind',
  'hail',
  'cigtorn',
  'cigwind',
  'cighail',
] as const;
/** Day 3 has one probability for any severe weather (`prob`) and its intensity groups. */
export const DAY3_FILES = ['cat', 'prob', 'cigprob'] as const;
export type OutlookFile = (typeof OUTLOOK_FILES)[number] | (typeof DAY3_FILES)[number];
export type OutlookDay = 1 | 2 | 3;

export const outlookFiles = (day: OutlookDay): readonly OutlookFile[] =>
  day === 3 ? DAY3_FILES : OUTLOOK_FILES;

export const outlookUrl = (day: OutlookDay, file: OutlookFile) =>
  `https://www.spc.noaa.gov/products/outlook/day${day}otlk_${file}.nolyr.geojson`;

const props = z
  .object({
    LABEL: z.string().default(''),
    LABEL2: z.string().default(''),
    fill: z.string().default('#888888'),
    stroke: z.string().default('#555555'),
    ISSUE_ISO: z.string().optional(),
    VALID_ISO: z.string().optional(),
    EXPIRE_ISO: z.string().optional(),
    FORECASTER: z.string().optional(),
  })
  .passthrough();

const file = z.object({
  features: z.array(z.object({ geometry: z.unknown(), properties: props })).default([]),
});

export interface ParsedOutlookFile {
  features: OutlookFeature[];
  issued: string | null;
  valid: string | null;
  expires: string | null;
  forecaster: string | null;
}

const iso = (s: string | undefined) => (s ? new Date(s).toISOString() : null);

/**
 * One SPC outlook GeoJSON file. "nolyr" files are already non overlapping
 * bands (each level has holes where the next level sits). An empty outlook is
 * a single feature with an empty GeometryCollection, which yields nothing.
 */
export function parseOutlookFile(
  input: unknown,
  keep: (label: string) => boolean = () => true,
): ParsedOutlookFile {
  const parsed = file.parse(input);
  const meta = parsed.features[0]?.properties;
  const features: OutlookFeature[] = [];
  for (const f of parsed.features) {
    const area = asArea(f.geometry);
    if (!area || !keep(f.properties.LABEL)) continue;
    features.push({
      label: f.properties.LABEL,
      label2: f.properties.LABEL2,
      fill: f.properties.fill,
      stroke: f.properties.stroke,
      geometry: simplifyArea(area, 0.01, 3),
    });
  }
  return {
    features,
    issued: iso(meta?.ISSUE_ISO),
    valid: iso(meta?.VALID_ISO),
    expires: iso(meta?.EXPIRE_ISO),
    forecaster: meta?.FORECASTER ?? null,
  };
}

/** The probability files also carry the CIG polygons, so they are filtered to numeric labels only. */
export const isProbability = (label: string) => /^0?\.\d+$/.test(label);

export function buildOutlook(
  day: OutlookDay,
  files: Partial<Record<OutlookFile, unknown>>,
  fetchedAt: string,
  stale: boolean,
): SpcOutlookResponse {
  const cat = files.cat ? parseOutlookFile(files.cat) : null;
  const prob = (f: OutlookFile) =>
    files[f] ? parseOutlookFile(files[f], isProbability).features : [];
  const cig = (f: OutlookFile) =>
    files[f] ? parseOutlookFile(files[f], (l) => /^CIG\d$/.test(l)).features : [];
  return {
    day,
    issued: cat?.issued ?? null,
    valid: cat?.valid ?? null,
    expires: cat?.expires ?? null,
    forecaster: cat?.forecaster ?? null,
    categorical: cat?.features ?? [],
    tornado: prob('torn'),
    wind: prob('wind'),
    hail: prob('hail'),
    severe: prob('prob'),
    cig: {
      tornado: cig('cigtorn'),
      wind: cig('cigwind'),
      hail: cig('cighail'),
      severe: cig('cigprob'),
    },
    fetchedAt,
    stale,
  };
}
