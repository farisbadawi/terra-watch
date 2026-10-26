import { z } from 'zod';

/** The subset of the USGS GeoJSON summary format we rely on. Lenient on purpose. */
export const usgsPropertiesSchema = z.object({
  mag: z.number().nullable(),
  place: z.string().nullable(),
  time: z.number(),
  updated: z.number().nullable(),
  tz: z.number().nullable().optional(),
  url: z.string(),
  detail: z.string().optional(),
  felt: z.number().nullable(),
  cdi: z.number().nullable(),
  mmi: z.number().nullable(),
  alert: z.string().nullable(),
  status: z.string(),
  tsunami: z.number(),
  sig: z.number(),
  net: z.string(),
  code: z.string(),
  types: z.string().nullable(),
  nst: z.number().nullable(),
  dmin: z.number().nullable(),
  rms: z.number().nullable(),
  gap: z.number().nullable(),
  magType: z.string().nullable(),
  type: z.string(),
});

export const usgsFeatureSchema = z.object({
  type: z.literal('Feature'),
  id: z.string(),
  properties: usgsPropertiesSchema,
  geometry: z.object({
    type: z.literal('Point'),
    coordinates: z.tuple([z.number(), z.number(), z.number().nullable()]),
  }),
});
export type UsgsFeature = z.infer<typeof usgsFeatureSchema>;

export const usgsFeedSchema = z.object({
  type: z.literal('FeatureCollection'),
  metadata: z.object({ generated: z.number(), title: z.string(), count: z.number() }).partial(),
  features: z.array(z.unknown()),
});

const productSchema = z.object({
  properties: z.record(z.string(), z.string().nullable()).optional(),
  contents: z
    .record(
      z.string(),
      z.object({ bytes: z.string().optional(), url: z.string().optional() }).passthrough(),
    )
    .optional(),
});

/** Detail format: a single feature whose properties carry the full product list. */
export const usgsDetailSchema = usgsFeatureSchema.extend({
  properties: usgsPropertiesSchema.extend({
    products: z.record(z.string(), z.array(productSchema)).default({}),
  }),
});
export type UsgsDetail = z.infer<typeof usgsDetailSchema>;
