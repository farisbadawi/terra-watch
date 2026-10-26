/**
 * Data providers and the attribution each one asks for. The UI renders these
 * verbatim in the attribution panel, so keep the wording faithful to each
 * provider's terms.
 *
 * Terra Watch is meant to be usable commercially, so every source records
 * whether commercial use is allowed. A unit test rejects any source marked
 * non-commercial (see docs/DATA_SOURCES.md, "Commercial use policy").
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
  /**
   * `allowed`: free for commercial use. `conditions`: commercial use is allowed
   * but with terms worth knowing (fair use limits, no SLA, share-alike).
   * `non-commercial`: not allowed in this app.
   */
  commercialUse: 'allowed' | 'conditions' | 'non-commercial';
  /** What to keep in mind when the app is used commercially. */
  commercialNote?: string;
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
    commercialUse: 'allowed',
    commercialNote: 'Do not use USGS logos or imply endorsement.',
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
    commercialUse: 'allowed',
    commercialNote: 'Free service with no SLA. Do not use NASA logos or imply endorsement.',
  },
  eox: {
    id: 'eox',
    name: 'EOxCloudless 2016 by EOX',
    shortName: 'EOX',
    kind: 'imagery',
    homepage: 'https://cloudless.eox.at',
    attribution:
      'EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016).',
    license: 'CC BY 4.0 (the 2016 mosaic only)',
    commercialUse: 'conditions',
    commercialNote:
      'The public endpoint allows commercial apps for the 2016 mosaic under fair use, with no uptime guarantee or SLA. Later years need a paid EOX license. For production, cache tiles or buy a dedicated endpoint.',
  },
  cesium: {
    id: 'cesium',
    name: 'CesiumJS',
    shortName: 'CesiumJS',
    kind: 'software',
    homepage: 'https://cesium.com/platform/cesiumjs/',
    attribution: 'Globe rendering by CesiumJS.',
    license: 'Apache 2.0',
    commercialUse: 'allowed',
    commercialNote:
      'Cesium ion (optional, off by default) is a separate service: its free tier is non-commercial.',
  },
};
