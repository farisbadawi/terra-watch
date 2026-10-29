import { HAIL_RAMP, legendStops, RAIN_RAMP, SNOW_RAMP } from '@terra/shared';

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
  | 'temperature'
  | 'rain-forecast'
  | 'snow-depth'
  | 'storm-reflectivity'
  | 'storm-velocity';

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
  /** A short line under the legend, for colors outside the ramp. */
  note?: string;
  /** Several labeled ramps side by side, such as rain, snow, and hail. */
  bands?: Array<{ label: string; stops: string[] }>;
  /** A second ramp in the same layer, such as snow in a precipitation map. */
  alt?: { label: string; stops: string[] };
}

export interface WeatherLayerDef {
  id: WeatherLayerId;
  label: string;
  hint: string;
  /** Raster layers draw tiles; field layers draw decoded model grids (wind, temperature). */
  kind: 'raster' | 'field';
  /**
   * Single radar layers: the NEXRAD product, bound to one radar at a time
   * (map/radar.ts `siteLayerDef` fills in the source).
   */
  site?: 'bref' | 'bvel';
  /** For field layers: which GFS field to shade. Wind also animates particles. */
  field?: 'wind' | 't2m' | 'prate' | 'snod';
  /** Bottom to top. */
  sources: WeatherSource[];
  frames: number;
  /** Keep every Nth frame, for sources that update faster than a loop needs (MRMS every 2 min). */
  frameStep?: number;
  /** "Frame time" or "valid time" wording for the timeline. */
  timeline: 'observed' | 'daily' | 'forecast';
  opacity: number;
  legend?: WeatherLegend;
  credit: string;
}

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
    hint: 'Rain, snow, and hail right now, every few minutes (US and Canada)',
    kind: 'raster',
    sources: [
      // Both are smoothed on the gateway and requested only down to the data's own
      // resolution (1 km). In the US, NOAA MRMS reflectivity is read together with its
      // precipitation type and painted as rain, snow, or hail. Canada's network fills in
      // north of the border; US radars already reach about 230 km into Ontario and Quebec.
      { tile: 'radar-na', maxZoom: 7, bounds: [-141, 48.9, -52, 75] },
      { tile: 'precip-us', maxZoom: 8, bounds: [-127, 20, -65, 52] },
    ],
    frames: 12,
    frameStep: 3,
    timeline: 'observed',
    opacity: 0.9,
    legend: {
      stops: legendStops(RAIN_RAMP),
      low: 'Light',
      high: 'Heavy',
      pro: { low: '10 dBZ', high: '65 dBZ' },
      bands: [
        { label: 'Rain', stops: legendStops(RAIN_RAMP) },
        { label: 'Snow', stops: legendStops(SNOW_RAMP) },
        { label: 'Hail', stops: legendStops(HAIL_RAMP) },
      ],
    },
    credit: 'NOAA MRMS (NWS radar network), Environment and Climate Change Canada',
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

const NEXRAD_CREDIT = 'NOAA National Weather Service NEXRAD, served by NCEP';

/** One radar up close, the way forecasters watch storms. Colors sampled from the NCEP legends. */
WEATHER_LAYERS.push(
  {
    id: 'storm-reflectivity',
    label: 'Storm radar',
    hint: 'One NWS radar up close: rain and hail in fine detail, every 4 to 6 minutes (US)',
    kind: 'raster',
    site: 'bref',
    sources: [],
    frames: 12,
    timeline: 'observed',
    opacity: 0.9,
    legend: {
      stops: [
        '#5d71a6',
        '#5db1ca',
        '#0ed414',
        '#096009',
        '#edb927',
        '#b60c0d',
        '#eb9dfd',
        '#7800e2',
      ],
      low: 'Light rain',
      high: 'Hail',
      pro: { low: '10 dBZ', high: '70 dBZ' },
    },
    credit: NEXRAD_CREDIT,
  },
  {
    id: 'storm-velocity',
    label: 'Rotation (velocity)',
    hint: 'Wind toward the radar in green, away in red: a tight red and green pair means rotation',
    kind: 'raster',
    site: 'bvel',
    sources: [],
    frames: 12,
    timeline: 'observed',
    opacity: 0.9,
    legend: {
      stops: [
        '#300399',
        '#2ed3de',
        '#a7efdd',
        '#02ba02',
        '#4a6e3f',
        '#751e22',
        '#df0000',
        '#ffa9c4',
        '#fea667',
      ],
      low: 'Toward the radar',
      high: 'Away',
      note: 'Purple: the radar could not measure the speed there (range folding).',
    },
    credit: NEXRAD_CREDIT,
  },
);

const GFS_CREDIT = 'Forecast: NOAA NCEP GFS, 1 degree';

/** Forecast fields from the NOAA GFS model, next 48 hours. Legends match map/fields.ts ramps. */
WEATHER_LAYERS.push(
  {
    id: 'wind',
    label: 'Wind',
    hint: 'Animated wind forecast for the next 48 hours',
    kind: 'field',
    field: 'wind',
    sources: [],
    frames: 17,
    timeline: 'forecast',
    opacity: 1,
    legend: {
      stops: ['#2a6bb5', '#2fa3a0', '#c9c83a', '#e5752e', '#d12a4a', '#9b1fa6'],
      low: 'Calm',
      high: 'Storm force',
      pro: { low: '10 km/h', high: '140 km/h' },
    },
    credit: GFS_CREDIT,
  },
  {
    id: 'temperature',
    label: 'Temperature',
    hint: 'Air temperature forecast, 2 m above the ground',
    kind: 'field',
    field: 't2m',
    sources: [],
    frames: 17,
    timeline: 'forecast',
    opacity: 0.75,
    legend: {
      stops: [
        '#3b0f6f',
        '#3f7fe0',
        '#cfeff2',
        '#7fd38a',
        '#e6e15a',
        '#f7a43c',
        '#e5462f',
        '#8c1238',
      ],
      low: '-45 °C',
      high: '42 °C',
    },
    credit: GFS_CREDIT,
  },
  {
    id: 'rain-forecast',
    label: 'Rain forecast',
    hint: 'Where rain and snow will fall over the next 48 hours',
    kind: 'field',
    field: 'prate',
    sources: [],
    frames: 17,
    timeline: 'forecast',
    opacity: 0.85,
    legend: {
      stops: ['#4fb3ff', '#2f7fe8', '#36c35b', '#f2d33a', '#f2792f', '#d9264a', '#b31ab3'],
      low: 'Light',
      high: 'Heavy',
      pro: { low: '0.2 mm/h', high: '60 mm/h' },
    },
    credit: GFS_CREDIT,
  },
  {
    id: 'snow-depth',
    label: 'Snow depth',
    hint: 'Forecast snow on the ground',
    kind: 'field',
    field: 'snod',
    sources: [],
    frames: 17,
    timeline: 'forecast',
    opacity: 0.85,
    legend: {
      stops: ['#dff1ff', '#a9d4ff', '#6aa6f2', '#4a63d8', '#7a3fc2'],
      low: '2 cm',
      high: '2 m',
    },
    credit: GFS_CREDIT,
  },
);

export const weatherLayer = (id: string | null) => WEATHER_LAYERS.find((l) => l.id === id) ?? null;

/**
 * Layers that stack on top of the main one, the way weather apps combine
 * them: clouds under the radar, lightning over it, wind particles on top.
 * They follow the main layer's time when it has one.
 */
export type OverlayId = 'clouds' | 'lightning' | 'wind';

export const OVERLAYS: Record<OverlayId, { label: string; hint: string; def: WeatherLayerDef }> = {
  clouds: {
    label: 'Clouds',
    hint: 'White where there are clouds, hourly',
    def: {
      id: 'clouds',
      label: 'Clouds',
      hint: '',
      kind: 'raster',
      sources: [{ tile: 'clouds-overlay', maxZoom: 6 }],
      frames: 8,
      timeline: 'observed',
      opacity: 0.85,
      credit: 'NOAA NESDIS GMGSI via nowCOAST',
    },
  },
  lightning: {
    label: 'Lightning',
    hint: 'Where lightning is striking',
    def: { ...weatherLayer('lightning')!, opacity: 0.95 },
  },
  wind: {
    label: 'Wind',
    hint: 'Moving wind lines, from the forecast model',
    def: weatherLayer('wind')!,
  },
};
