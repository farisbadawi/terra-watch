import { describe, expect, it } from 'vitest';
import { TILE_LAYERS, tileBbox, upstreamUrl } from './catalog';
import { capabilitiesTimes, describeDomainsTimes, parseTimeDimension } from './frames';

describe('time dimensions', () => {
  it('walks a long interval back from its end without expanding it all', () => {
    expect(
      parseTimeDimension('2024-09-23T00:00:00.000Z/2026-10-27T02:10:00.000Z/PT10M', 3),
    ).toEqual(['2026-10-27T01:50:00Z', '2026-10-27T02:00:00Z', '2026-10-27T02:10:00Z']);
  });

  it('merges ranges with gaps and keeps the newest', () => {
    const value =
      '2026-10-26T20:00:00Z/2026-10-27T00:40:00Z/PT10M,2026-10-27T01:00:00Z/2026-10-27T01:20:00Z/PT10M';
    expect(parseTimeDimension(value, 4)).toEqual([
      '2026-10-27T00:40:00Z',
      '2026-10-27T01:00:00Z',
      '2026-10-27T01:10:00Z',
      '2026-10-27T01:20:00Z',
    ]);
  });

  it('reads comma lists, daily periods, capabilities, and DescribeDomains', () => {
    expect(parseTimeDimension('2026-10-26T20:15:00.000Z,2026-10-26T20:30:00.000Z', 5)).toHaveLength(
      2,
    );
    expect(parseTimeDimension('2026-10-18/2026-10-27/P1D', 2)).toEqual([
      '2026-10-26T00:00:00Z',
      '2026-10-27T00:00:00Z',
    ]);
    const caps =
      '<Layer><Dimension name="time" default="x" units="ISO8601">2026-10-26T23:30:00Z/2026-10-27T02:30:00Z/PT6M</Dimension></Layer>';
    expect(capabilitiesTimes(caps, 1)).toEqual(['2026-10-27T02:30:00Z']);
    const domains =
      '<Domains><DimensionDomain><Domain>2026-10-26T22:00:00Z/2026-10-27T02:00:00Z/PT10M</Domain></DimensionDomain></Domains>';
    expect(describeDomainsTimes(domains, 2)).toEqual([
      '2026-10-27T01:50:00Z',
      '2026-10-27T02:00:00Z',
    ]);
  });
});

describe('tile catalog', () => {
  it('computes Web Mercator tile extents', () => {
    const [minX, minY, maxX, maxY] = tileBbox(1, 1, 0);
    expect(minX).toBeCloseTo(0, 3);
    expect(maxX).toBeCloseTo(20_037_508.34, 1);
    expect(minY).toBeCloseTo(0, 3);
    expect(maxY).toBeCloseTo(20_037_508.34, 1);
  });

  it('builds upstream URLs for each kind', () => {
    expect(upstreamUrl(TILE_LAYERS['goes-east-ir']!, '2026-10-27T02:00:00Z', 3, 2, 3)).toBe(
      'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GOES-East_ABI_Band13_Clean_Infrared/default/2026-10-27T02:00:00Z/GoogleMapsCompatible_Level6/3/3/2.png',
    );
    expect(upstreamUrl(TILE_LAYERS['radar-us']!, 'm15m', 5, 7, 12)).toBe(
      'https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913-m15m/5/7/12.png',
    );
    expect(upstreamUrl(TILE_LAYERS['radar-us']!, 'm00m', 5, 7, 12)).toContain(
      '/nexrad-n0q-900913/5/7/12.png',
    );
    const wms = new URL(upstreamUrl(TILE_LAYERS['mtg-ir']!, '2026-10-27T02:10:00Z', 0, 0, 0));
    expect(wms.searchParams.get('LAYERS')).toBe('mtg_fd:ir105_hrfi');
    expect(wms.searchParams.get('CRS')).toBe('EPSG:3857');
    expect(wms.searchParams.get('TIME')).toBe('2026-10-27T02:10:00Z');
  });
});
