/**
 * Data providers and the attribution each one asks for. The UI renders these
 * verbatim in the attribution panel, so keep the wording faithful to each
 * provider's terms.
 *
 * Terra Watch is meant to be usable commercially, so every source records
 * whether commercial use is allowed. A unit test rejects any source marked
 * non-commercial (see docs/DATA_SOURCES.md, "Commercial use policy").
 */

export const SOURCE_IDS = [
  'usgs',
  'eonet',
  'gdacs',
  'firms',
  'nhc',
  'nws',
  'spc',
  'iem',
  'gfs',
  'geonames',
  'natural-earth',
  'nasa-gibs',
  'eox',
  'usgs-imagery',
  'esri',
  'nexrad',
  'cesium',
] as const;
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
  eonet: {
    id: 'eonet',
    name: 'NASA Earth Observatory Natural Event Tracker (EONET)',
    shortName: 'NASA EONET',
    kind: 'data',
    homepage: 'https://eonet.gsfc.nasa.gov/',
    attribution: 'Natural events: NASA EONET.',
    license: 'NASA open data',
    commercialUse: 'allowed',
    commercialNote:
      'Throttled to about 60 requests per window, so it is always cached by the gateway.',
  },
  gdacs: {
    id: 'gdacs',
    name: 'Global Disaster Alert and Coordination System (GDACS)',
    shortName: 'GDACS',
    kind: 'data',
    homepage: 'https://www.gdacs.org/',
    attribution:
      'Disaster alerts: GDACS (gdacs.org), a cooperation of the United Nations and the European Commission. Alerts are automatic and not reviewed.',
    license: 'GDACS terms of use (no named license; the RSS feed declares public domain)',
    commercialUse: 'conditions',
    commercialNote:
      'GDACS alerts must not be presented as a substitute for official alerts from national authorities.',
  },
  firms: {
    id: 'firms',
    name: 'NASA Fire Information for Resource Management System (FIRMS)',
    shortName: 'NASA FIRMS',
    kind: 'data',
    homepage: 'https://firms.modaps.eosdis.nasa.gov/',
    attribution:
      "We acknowledge the use of data and imagery from NASA's Fire Information for Resource Management System (FIRMS), part of NASA's Earth Science Data and Information System (ESDIS).",
    license: 'NASA open data',
    commercialUse: 'allowed',
  },
  nhc: {
    id: 'nhc',
    name: 'NOAA National Hurricane Center',
    shortName: 'NHC',
    kind: 'data',
    homepage: 'https://www.nhc.noaa.gov/',
    attribution: 'Tropical cyclone data: NOAA National Hurricane Center.',
    license: 'Public domain (U.S. Government work)',
    commercialUse: 'allowed',
  },
  nws: {
    id: 'nws',
    name: 'NOAA National Weather Service',
    shortName: 'NWS',
    kind: 'data',
    homepage: 'https://www.weather.gov/documentation/services-web-api',
    attribution: 'Alerts: NOAA National Weather Service.',
    license: 'Open data, free to use for any purpose',
    commercialUse: 'allowed',
    commercialNote:
      'Requests must carry an identifying User-Agent; add a contact before a public launch.',
  },
  spc: {
    id: 'spc',
    name: 'NOAA Storm Prediction Center',
    shortName: 'SPC',
    kind: 'data',
    homepage: 'https://www.spc.noaa.gov/',
    attribution:
      'Convective outlooks and storm reports: NOAA Storm Prediction Center. Storm reports are preliminary.',
    license: 'Public domain (U.S. Government work)',
    commercialUse: 'allowed',
  },
  iem: {
    id: 'iem',
    name: 'Iowa Environmental Mesonet (Iowa State University)',
    shortName: 'IEM',
    kind: 'data',
    homepage: 'https://mesonet.agron.iastate.edu/',
    attribution:
      'SPC mesoscale discussion polygons via the Iowa Environmental Mesonet, Iowa State University.',
    license: 'Free for most any legal purpose',
    commercialUse: 'conditions',
    commercialNote:
      'A university service with finite capacity: always cached by the gateway, never called from browsers.',
  },
  gfs: {
    id: 'gfs',
    name: 'NOAA NCEP Global Forecast System (GFS)',
    shortName: 'GFS',
    kind: 'data',
    homepage: 'https://registry.opendata.aws/noaa-gfs-bdp-pds/',
    attribution: 'Model data: NOAA NCEP GFS',
    license: 'Public domain (U.S. Government work)',
    commercialUse: 'allowed',
  },
  geonames: {
    id: 'geonames',
    name: 'GeoNames',
    shortName: 'GeoNames',
    kind: 'software',
    homepage: 'https://www.geonames.org/',
    attribution: 'Place names: GeoNames (geonames.org), CC BY 4.0.',
    license: 'CC BY 4.0',
    commercialUse: 'allowed',
  },
  'natural-earth': {
    id: 'natural-earth',
    name: 'Natural Earth marine areas',
    shortName: 'Natural Earth',
    kind: 'software',
    homepage: 'https://www.naturalearthdata.com/',
    attribution: 'Sea and ocean names: Natural Earth.',
    license: 'Public domain',
    commercialUse: 'allowed',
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
  'usgs-imagery': {
    id: 'usgs-imagery',
    name: 'USGS The National Map, imagery',
    shortName: 'USGS',
    kind: 'imagery',
    homepage: 'https://www.usgs.gov/programs/national-geospatial-program/national-map',
    attribution:
      'Map services and data available from U.S. Geological Survey, National Geospatial Program.',
    license: 'Public domain (U.S. Government work)',
    commercialUse: 'allowed',
    commercialNote: 'United States only, down to about 1 m. No SLA.',
  },
  esri: {
    id: 'esri',
    name: 'Esri World Imagery (optional, with your API key)',
    shortName: 'Esri',
    kind: 'imagery',
    homepage: 'https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9',
    attribution:
      'Powered by Esri. Imagery: Esri, Maxar, Earthstar Geographics, and the GIS User Community.',
    license: 'Esri terms of use, with an ArcGIS Location Platform API key',
    commercialUse: 'conditions',
    commercialNote:
      'Off unless VITE_ESRI_API_KEY is set. Free tier then pay as you go; show the Powered by Esri credit.',
  },
  nexrad: {
    id: 'nexrad',
    name: 'NOAA NWS NEXRAD radar (per site, via NCEP)',
    shortName: 'NOAA NEXRAD',
    kind: 'imagery',
    homepage: 'https://opengeo.ncep.noaa.gov/geoserver/www/index.html',
    attribution: 'Radar: NOAA National Weather Service NEXRAD, served by NCEP.',
    license: 'Public domain (U.S. Government work)',
    commercialUse: 'allowed',
    commercialNote: 'WMS with no fees or access constraints. Proxied and cached by the gateway.',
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
