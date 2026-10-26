import type { MesoscaleDiscussion } from '@terra/shared';
import { z } from 'zod';
import { asArea, simplifyArea } from '../../lib/geo';
import { utcIso } from '../../lib/tracked';

export const MCD_URL = 'https://mesonet.agron.iastate.edu/api/1/nws/spc_mcd.geojson?hours=6';

const feature = z.object({
  geometry: z.unknown(),
  properties: z.object({
    product_id: z.string(),
    year: z.number(),
    num: z.number(),
    issue: z.string(),
    expire: z.string(),
    watch_confidence: z.number().nullable().optional(),
    concerning: z.string().nullable().optional(),
  }),
});

/** SPC mesoscale discussions (via IEM). Only discussions that have not expired are kept. */
export function parseMesoscale(input: unknown, now = Date.now()): MesoscaleDiscussion[] {
  const fc = z.object({ features: z.array(z.unknown()).default([]) }).parse(input);
  const out: MesoscaleDiscussion[] = [];
  for (const raw of fc.features) {
    const f = feature.safeParse(raw);
    if (!f.success) continue;
    const p = f.data.properties;
    const area = asArea(f.data.geometry);
    const issued = utcIso(p.issue);
    const expires = utcIso(p.expire);
    if (!area || !issued || !expires || Date.parse(expires) < now) continue;
    out.push({
      id: p.product_id,
      number: p.num,
      issued,
      expires,
      concerning: (p.concerning ?? 'Severe potential')
        .replace(/\.\.\./g, ', ')
        .replace(/\s+/g, ' ')
        .trim(),
      watchProbability: p.watch_confidence ?? null,
      url: `https://www.spc.noaa.gov/products/md/${p.year}/md${String(p.num).padStart(4, '0')}.html`,
      geometry: simplifyArea(area, 0.01, 3),
    });
  }
  return out;
}
