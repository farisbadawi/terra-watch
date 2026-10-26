/**
 * Data providers and the attribution each one asks for. The UI renders these
 * verbatim in the attribution panel, so keep the wording faithful to each
 * provider's terms.
 */

export const SOURCE_IDS = ['usgs', 'nasa-gibs', 'eox', 'cesium'] as const;
export type SourceId = (typeof SOURCE_IDS)[number];

export interface SourceInfo {
  id: SourceId;
  name: string;
  shortName: string;
  /** `data` sources are polled by the backend and get a health indicator. */
  kind: 'data' | 'imagery' | 'software';
  homepage: string;
  attribution: string;
  license: string;
}

export const SOURCES: Record<SourceId, SourceInfo> = {
  usgs: {
    id: 'usgs',
    name: 'USGS Earthquake Hazards Program',
    shortName: 'USGS',
    kind: 'data',
    homepage: 'https://earthquake.usgs.gov/earthquakes/feed/',
    attribution: 'Earthquake data courtesy of the U.S. Geological Survey.',
    license: 'Public domain (U.S. Government work)',
  },
  'nasa-gibs': {
    id: 'nasa-gibs',
    name: 'NASA Global Imagery Browse Services (GIBS)',
    shortName: 'NASA GIBS',
    kind: 'imagery',
    homepage:
      'https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api',
    attribution:
      'Blue Marble and VIIRS Black Marble imagery courtesy of NASA Global Imagery Browse Services (GIBS), part of NASA Earth Science Data and Information System (ESDIS).',
    license: 'NASA open data policy, no restrictions on reuse',
  },
  eox: {
    id: 'eox',
    name: 'Sentinel-2 cloudless by EOX',
    shortName: 'EOX',
    kind: 'imagery',
    homepage: 'https://s2maps.eu',
    attribution:
      'Sentinel-2 cloudless (https://s2maps.eu) by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017).',
    license: 'CC BY 4.0',
  },
  cesium: {
    id: 'cesium',
    name: 'CesiumJS',
    shortName: 'CesiumJS',
    kind: 'software',
    homepage: 'https://cesium.com/platform/cesiumjs/',
    attribution: 'Globe rendering by CesiumJS.',
    license: 'Apache 2.0',
  },
};
