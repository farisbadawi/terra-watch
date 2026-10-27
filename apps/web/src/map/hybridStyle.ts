import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';

const LIBERTY = 'https://tiles.openfreemap.org/styles/liberty';
/** EOX Sentinel-2 cloudless 2016 (CC BY 4.0): about 10 m, Web Mercator, CORS enabled. */
const EOX = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';

let cached: Promise<StyleSpecification> | null = null;

/**
 * Satellite with streets and names on top, like a hybrid map: the Liberty
 * style's roads, borders, and labels over Sentinel-2 imagery, restyled to
 * read on photos (white text with a dark halo, quieter roads).
 */
export function hybridStyle(): Promise<StyleSpecification> {
  cached ??= fetch(LIBERTY)
    .then((r) => r.json() as Promise<StyleSpecification>)
    .then((base) => {
      const keep = (l: LayerSpecification) =>
        l.type === 'symbol' ||
        (l.type === 'line' &&
          /^(road|bridge|tunnel|boundary)/.test(l.id) &&
          !/casing|hatching|rail/.test(l.id));
      const layers: LayerSpecification[] = [
        { id: 'background', type: 'background', paint: { 'background-color': '#0b0d12' } },
        { id: 'satellite', type: 'raster', source: 'eox', paint: { 'raster-fade-duration': 150 } },
        ...base.layers.filter(keep).map((l): LayerSpecification => {
          if (l.type === 'symbol') {
            return {
              ...l,
              paint: {
                ...l.paint,
                'text-color': '#ffffff',
                'text-halo-color': 'rgba(0,0,0,0.78)',
                'text-halo-width': 1.4,
                'text-halo-blur': 0.4,
              },
            };
          }
          if (l.type === 'line' && l.id.startsWith('boundary'))
            return { ...l, paint: { ...l.paint, 'line-color': 'rgba(255,255,255,0.6)' } };
          return { ...l, paint: { ...l.paint, 'line-opacity': 0.42 } } as LayerSpecification;
        }),
      ];
      return {
        ...base,
        sources: {
          ...base.sources,
          eox: {
            type: 'raster',
            tiles: [EOX],
            tileSize: 256,
            maxzoom: 15,
            attribution: 'Sentinel-2 cloudless 2016 by EOX',
          },
        },
        layers,
      };
    });
  return cached;
}
