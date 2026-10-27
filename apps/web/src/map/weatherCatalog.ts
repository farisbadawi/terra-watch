/**
 * The weather layers on the map, as people see them. Each one is built from
 * one or more gateway tile layers (apps/server/src/sources/tiles/catalog.ts);
 * the first source's frames drive the timeline and the others follow to the
 * nearest frame. Sources and terms: docs/DATA_SOURCES.md, "Map view sources".
 */

export type WeatherLayerId =
  | 'satellite'
  | 'clouds'
  | 'infrared'
  | 'radar'
  | 'rain'
  | 'lightning'
  | 'snow'
  | 'smoke'
  | 'sea'
  | 'wind'
  | 'temperature';

export interface WeatherSource {
  /** Gateway tile layer id. */
  tile: string;
  maxZoom: number;
  /** West, south, east, north: where the source has data, so no empty tiles are requested elsewhere. */
  bounds?: [number, number, number, number];
}

export interface WeatherLegend {
  /** Color stops, low to high, sampled from the provider's own color map. */
  stops: string[];
  low: string;
  high: string;
  /** Meteorologist mode label, with units. */
  pro?: { low: string; high: string };
  /** A second ramp in the same layer, such as snow in a precipitation map. */
  alt?: { label: string; stops: string[] };
}

export interface WeatherLayerDef {
  id: WeatherLayerId;
  label: string;
  hint: string;
  /** Raster layers draw tiles; field layers draw decoded model grids (wind, temperature). */
  kind: 'raster' | 'field';
  /** Bottom to top. */
  sources: WeatherSource[];
  frames: number;
  /** "Frame time" or "valid time" wording for the timeline. */
  timeline: 'observed' | 'daily' | 'forecast';
  opacity: number;
  legend?: WeatherLegend;
  credit: string;
}

const NWS_REFLECTIVITY = [
  '#04e9e7',
  '#019ff4',
  '#0300f4',
  '#02fd02',
  '#01c501',
  '#008e00',
  '#fdf802',
  '#e5bc00',
  '#fd9500',
  '#fd0000',
  '#d40000',
  '#bc0000',
  '#f800fd',
  '#9854c6',
];

export const WEATHER_LAYERS: WeatherLayerDef[] = [
  {
    id: 'satellite',
    label: 'Live satellite',
    hint: 'True color view from four weather satellite fleets, every 10 minutes',
    kind: 'raster',
    sources: [
      { tile: 'mtg-geocolor', maxZoom: 8, bounds: [-80, -80, 80, 80] },
      { tile: 'himawari-visible', maxZoom: 7 },
      { tile: 'goes-west-geocolor', maxZoom: 7 },
      { tile: 'goes-east-geocolor', maxZoom: 7, bounds: [-160, -80, 10, 80] },
    ],
    frames: 12,
    timeline: 'observed',
    opacity: 0.92,
    credit: 'NASA GIBS (GOES, Himawari), contains modified EUMETSAT Meteosat data 2026',
  },
  {
    id: 'clouds',
    label: 'Clouds',
    hint: 'Infrared clouds worldwide, day and night, every hour',
    kind: 'raster',
    sources: [{ tile: 'clouds-global', maxZoom: 8 }],
    frames: 8,
    timeline: 'observed',
    opacity: 0.8,
    legend: {
      stops: ['#1a1a1a', '#7a7a7a', '#ffffff'],
      low: 'Warm ground',
      high: 'Cold, tall clouds',
    },
    credit: 'NOAA NESDIS GMGSI (GOES, Himawari, Meteosat) via nowCOAST',
  },
  {
    id: 'infrared',
    label: 'Enhanced infrared',
    hint: 'Storm top temperatures in color: the colder, the stronger (Americas, Asia, Pacific)',
    kind: 'raster',
    sources: [
      { tile: 'himawari-ir', maxZoom: 6 },
      { tile: 'goes-west-ir', maxZoom: 6 },
      { tile: 'goes-east-ir', maxZoom: 6, bounds: [-160, -80, 10, 80] },
    ],
    frames: 12,
    timeline: 'observed',
    opacity: 0.85,
    // GIBS Clean_Longwave_Infrared_Window_Band color map, warm (dark) to coldest tops (colored, then white).
    legend: {
      stops: [
        '#030303',
        '#565656',
        '#a9a9a9',
        '#00cce3',
        '#00007d',
        '#4dff00',
        '#ff1a00',
        '#ffffff',
      ],
      low: 'Warm ground',
      high: 'Cold storm tops',
      pro: { low: '57 °C', high: '-92 °C' },
    },
    credit: 'NASA GIBS (GOES, Himawari)',
  },
  {
    id: 'radar',
    label: 'Radar',
    hint: 'Rain and storms right now, every 5 minutes (US and Canada)',
    kind: 'raster',
    sources: [
      { tile: 'radar-na', maxZoom: 10, bounds: [-170, 40, -50, 75] },
      { tile: 'radar-us', maxZoom: 10, bounds: [-130, 20, -60, 52] },
    ],
    frames: 12,
    timeline: 'observed',
    opacity: 0.85,
    legend: {
      stops: NWS_REFLECTIVITY,
      low: 'Light',
      high: 'Heavy',
      pro: { low: '5 dBZ', high: '75 dBZ' },
    },
    credit: 'Iowa Environmental Mesonet (NWS NEXRAD), Environment and Climate Change Canada',
  },
  {
    id: 'rain',
    label: 'Rain',
    hint: 'Worldwide rain and snow rate from satellites (about 6 hours old)',
    kind: 'raster',
    sources: [{ tile: 'rain-global', maxZoom: 6 }],
    frames: 12,
    timeline: 'observed',
    opacity: 0.85,
    // GIBS GPM_Precipitation_Rate color map: a rain ramp and a snow ramp.
    legend: {
      stops: ['#10ad00', '#daea00', '#ff5927', '#c20000', '#390000'],
      low: 'Light rain',
      high: 'Heavy',
      pro: { low: '0.3 mm/h', high: '50 mm/h' },
      alt: { label: 'Snow', stops: ['#76c9e6', '#4c6dc6', '#5632e0', '#7b09b2', '#3f0336'] },
    },
    credit: 'NASA GPM IMERG via GIBS',
  },
  {
    id: 'lightning',
    label: 'Lightning',
    hint: 'Where lightning is striking (Americas, Europe, Africa)',
    kind: 'raster',
    sources: [
      { tile: 'lightning-europe', maxZoom: 8, bounds: [-80, -80, 80, 80] },
      { tile: 'lightning-americas', maxZoom: 9 },
    ],
    frames: 12,
    timeline: 'observed',
    opacity: 1,
    // nowCOAST strike density legend (GetLegendGraphic), low to high.
    legend: {
      stops: [
        '#ffffcc',
        '#ffff00',
        '#ffa400',
        '#ff4500',
        '#bc0025',
        '#ff00ff',
        '#4000c0',
        '#0000ff',
        '#00c7ff',
        '#00ff00',
      ],
      low: 'Few strikes',
      high: 'Many',
    },
    credit: 'NOAA nowCOAST (NLDN, GLD360 density), EUMETSAT MTG Lightning Imager',
  },
  {
    id: 'snow',
    label: 'Snow cover',
    hint: 'Snow on the ground from VIIRS, daily (gaps under clouds)',
    kind: 'raster',
    sources: [{ tile: 'snow-cover', maxZoom: 8 }],
    frames: 7,
    timeline: 'daily',
    opacity: 0.85,
    credit: 'NASA VIIRS NDSI snow cover via GIBS',
  },
  {
    id: 'smoke',
    label: 'Smoke and dust',
    hint: 'Aerosol index from the OMPS instrument, daily',
    kind: 'raster',
    sources: [{ tile: 'smoke', maxZoom: 6 }],
    frames: 7,
    timeline: 'daily',
    opacity: 0.75,
    // GIBS OMPS_Aerosol_Index color map.
    legend: {
      stops: ['#ffffff', '#f1f12a', '#dc8d00', '#f51000', '#730019'],
      low: 'Clear',
      high: 'Thick smoke or dust',
    },
    credit: 'NASA OMPS aerosol index via GIBS',
  },
  {
    id: 'sea',
    label: 'Sea temperature',
    hint: 'Sea surface temperature, daily (hurricanes feed on warm water)',
    kind: 'raster',
    sources: [{ tile: 'sea-temperature', maxZoom: 7 }],
    frames: 7,
    timeline: 'daily',
    opacity: 0.8,
    // GIBS GHRSST_Sea_Surface_Temperature color map.
    legend: {
      stops: [
        '#690461',
        '#1f2366',
        '#2254a7',
        '#2c98e6',
        '#20b30d',
        '#f3f700',
        '#ff8e00',
        '#de3b00',
        '#820a00',
      ],
      low: 'Cold',
      high: 'Warm',
      pro: { low: '3 °C', high: '31 °C' },
    },
    credit: 'GHRSST MUR, NASA JPL, via GIBS',
  },
];

export const weatherLayer = (id: string | null) => WEATHER_LAYERS.find((l) => l.id === id) ?? null;
