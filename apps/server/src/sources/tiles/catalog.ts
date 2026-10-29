/**
 * Weather tile layers the gateway proxies and caches. An allow list, never an
 * open proxy: the web app asks for a layer by id and the gateway builds the
 * upstream URL. Sources and terms: docs/DATA_SOURCES.md, "Map view sources".
 */

interface Base {
  id: string;
  /** Highest zoom the upstream serves; the map overzooms beyond it. */
  maxZoom: number;
  /** How long a frame stays fresh in the cache, in seconds. Timed frames never change. */
  ttl: number;
}

export interface GibsLayer extends Base {
  kind: 'gibs';
  layer: string;
  matrixSet: string;
  /** Daily layers take a date, sub daily ones a full timestamp. */
  daily: boolean;
  /** How far back to look for frames, in hours (IMERG runs about 6 hours behind). */
  windowHours: number;
}

export interface IemLayer extends Base {
  kind: 'iem';
}

export interface WmsLayer extends Base {
  kind: 'wms';
  service: 'eumetview' | 'eccc' | 'nowcoast' | 'nexrad';
  layer: string;
  /** NEXRAD site (opengeo serves one workspace per radar). */
  site?: string;
  /**
   * Radar cells are painted as hard squares: the gateway renders 4 x 4 tile
   * blocks, blurs them by this many pixels, and cuts them up (sources/tiles/raster.ts).
   */
  smooth?: number;
  /** Cleared inside this area (west, south, east, north), where a better layer draws instead. */
  except?: [number, number, number, number];
  /** Infrared turned into white clouds on a clear background, to lay over other layers. */
  clouds?: boolean;
}

/** Where NOAA MRMS has data: the US and southern Canada, built from both countries' radars. */
export const MRMS_DOMAIN: [number, number, number, number] = [-130, 20, -60, 55];

/**
 * Precipitation the way weather apps show it: NOAA MRMS reflectivity read
 * together with its precipitation type, painted as rain, snow, or hail, and
 * smoothed. Keys join both scan times: `<reflectivity time>~<type time>`.
 */
export interface PrecipLayer extends Base {
  kind: 'precip';
  ref: string;
  type: string;
  smooth: number;
}

export type TileLayer = GibsLayer | IemLayer | WmsLayer | PrecipLayer;

const DAY = 86_400;
const gibs = (
  id: string,
  layer: string,
  maxZoom: number,
  daily = false,
  windowHours = 6,
): GibsLayer => ({
  id,
  kind: 'gibs',
  layer,
  matrixSet: `GoogleMapsCompatible_Level${maxZoom}`,
  maxZoom,
  daily,
  windowHours: daily ? 240 : windowHours,
  ttl: DAY,
});
const wms = (id: string, service: WmsLayer['service'], layer: string, maxZoom = 9): WmsLayer => ({
  id,
  kind: 'wms',
  service,
  layer,
  maxZoom,
  ttl: DAY,
});

export const TILE_LAYERS: Record<string, TileLayer> = Object.fromEntries(
  [
    // Satellite clouds: true color (GeoColor) and infrared, from four geostationary fleets.
    gibs('goes-east-geocolor', 'GOES-East_ABI_GeoColor', 7),
    gibs('goes-west-geocolor', 'GOES-West_ABI_GeoColor', 7),
    gibs('goes-east-ir', 'GOES-East_ABI_Band13_Clean_Infrared', 6),
    gibs('goes-west-ir', 'GOES-West_ABI_Band13_Clean_Infrared', 6),
    gibs('himawari-ir', 'Himawari_AHI_Band13_Clean_Infrared', 6),
    gibs('himawari-visible', 'Himawari_AHI_Band3_Red_Visible_1km', 7),
    wms('mtg-geocolor', 'eumetview', 'mtg_fd:rgb_geocolour', 8),
    wms('mtg-ir', 'eumetview', 'mtg_fd:ir105_hrfi', 8),
    wms('iodc-ir', 'eumetview', 'msg_iodc:ir108', 7),
    // One seamless global infrared mosaic (GOES, Himawari, Meteosat), hourly.
    wms('clouds-global', 'nowcoast', 'satellite:global_longwave_imagery_mosaic', 8),
    // The same mosaic as white clouds over a clear background, for stacking under radar.
    {
      ...wms('clouds-overlay', 'nowcoast', 'satellite:global_longwave_imagery_mosaic', 6),
      smooth: 0.6,
      clouds: true,
    },
    // Radar and rain.
    // Scan times never change, so a tile can be kept for a day.
    { id: 'radar-us', kind: 'iem', maxZoom: 10, ttl: DAY } satisfies IemLayer,
    // NOAA MRMS from NCEP (public domain): quality controlled reflectivity (birds and ground
    // clutter removed) and the precipitation type at each spot, 1 km, every 2 minutes.
    { ...wms('mrms-bref', 'nexrad', 'conus_bref_qcd', 8), site: 'conus' },
    { ...wms('mrms-ptype', 'nexrad', 'conus_pcpn_typ', 8), site: 'conus' },
    {
      id: 'precip-us',
      kind: 'precip',
      ref: 'mrms-bref',
      type: 'mrms-ptype',
      maxZoom: 8,
      smooth: 1.4,
      ttl: DAY,
    } satisfies PrecipLayer,
    // Canada's network only where MRMS does not reach (the far north and Atlantic Canada).
    { ...wms('radar-na', 'eccc', 'RADAR_1KM_RRAI', 7), smooth: 2, except: MRMS_DOMAIN },
    gibs('rain-global', 'IMERG_Precipitation_Rate_30min', 6, false, 14),
    // Lightning density.
    wms('lightning-americas', 'nowcoast', 'lightning_detection:ldn_lightning_strike_density', 9),
    wms('lightning-europe', 'eumetview', 'mtg_fd:li_afa', 8),
    // Daily layers.
    gibs('snow-cover', 'VIIRS_NOAA20_NDSI_Snow_Cover', 8, true),
    gibs('smoke', 'OMPS_NOAA20_NadirMapper_AerosolIndex_380', 6, true),
    gibs('sea-temperature', 'GHRSST_L4_MUR_Sea_Surface_Temperature', 7, true),
  ].map((l) => [l.id, l]),
);

const WMS_BASE: Record<Exclude<WmsLayer['service'], 'nexrad'>, string> = {
  eumetview: 'https://view.eumetsat.int/geoserver/wms',
  eccc: 'https://geo.weather.gc.ca/geomet',
  nowcoast: 'https://nowcoast.noaa.gov/geoserver/ows',
};

const OPENGEO = 'https://opengeo.ncep.noaa.gov/geoserver';

/** Single site NEXRAD products from NOAA (super resolution, about 250 m gates). */
export const NEXRAD_PRODUCTS = { bref: 'sr_bref', bvel: 'sr_bvel' } as const;
export type NexradProduct = keyof typeof NEXRAD_PRODUCTS;

/**
 * A layer by id: the fixed catalog, or a radar site product such as
 * `nexrad-ktlx-bvel`. Site ids are checked by pattern, so this never becomes
 * an open proxy.
 */
export function tileLayer(id: string): TileLayer | undefined {
  const fixed = TILE_LAYERS[id];
  if (fixed) return fixed;
  const m = /^nexrad-([kpt][a-z]{3})-(bref|bvel)$/.exec(id);
  if (!m) return undefined;
  const site = m[1]!;
  return {
    id,
    kind: 'wms',
    service: 'nexrad',
    site,
    layer: `${site}_${NEXRAD_PRODUCTS[m[2] as NexradProduct]}`,
    maxZoom: 10,
    smooth: 1.2,
    ttl: DAY,
  };
}

/** Where each WMS layer's time dimension is published (small, layer scoped capabilities). */
export function capabilitiesUrl(layer: WmsLayer): string {
  if (layer.service === 'nexrad')
    return `${OPENGEO}/${layer.site}/${layer.layer}/ows?service=WMS&version=1.3.0&request=GetCapabilities`;
  if (layer.service === 'eccc')
    return `${WMS_BASE.eccc}?service=WMS&version=1.3.0&request=GetCapabilities&layer=${layer.layer}`;
  const [workspace, name] = layer.layer.split(':');
  const host =
    layer.service === 'eumetview'
      ? 'https://view.eumetsat.int/geoserver'
      : 'https://nowcoast.noaa.gov/geoserver';
  return `${host}/${workspace}/${name}/ows?service=WMS&version=1.3.0&request=GetCapabilities`;
}

export const IEM_TMS = 'https://mesonet.agron.iastate.edu/json/tms.json';
/** IEM serves the current composite and fixed offsets back to 55 minutes. */
export const IEM_OFFSETS = [55, 50, 45, 40, 35, 30, 25, 20, 15, 10, 5, 0];

const HALF = 20_037_508.342789244;

/** A Web Mercator tile's extent in meters. */
export function tileBbox(z: number, x: number, y: number): [number, number, number, number] {
  const size = (2 * HALF) / 2 ** z;
  const minX = -HALF + x * size;
  const maxY = HALF - y * size;
  return [minX, maxY - size, minX + size, maxY];
}

/**
 * The upstream URL for one tile. `key` is a frame: an ISO time (GIBS and
 * WMS, a date for daily GIBS layers) or an IEM offset such as "m15m".
 */
export function upstreamUrl(
  layer: TileLayer,
  key: string,
  z: number,
  x: number,
  y: number,
): string {
  if (layer.kind === 'precip') throw new Error('Precipitation tiles are built from blocks');
  if (layer.kind === 'gibs') {
    return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer.layer}/default/${key}/${layer.matrixSet}/${z}/${y}/${x}.png`;
  }
  if (layer.kind === 'iem') {
    // A scan time ("202610282255") reads from IEM's archive; an old relative key still works.
    const service = /^\d{12}$/.test(key)
      ? `ridge::USCOMP-N0Q-${key}`
      : `nexrad-n0q-900913${key && key !== 'm00m' ? `-${key}` : ''}`;
    return `https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/${service}/${z}/${x}/${y}.png`;
  }
  return wmsUrl(layer, key, tileBbox(z, x, y), 256, 256);
}

/** A WMS GetMap for any area and size: one tile, or a whole block of them. */
export function wmsUrl(
  layer: WmsLayer,
  key: string,
  box: [number, number, number, number],
  width: number,
  height: number,
): string {
  const bbox = box.map((n) => n.toFixed(2)).join(',');
  const params = new URLSearchParams({
    SERVICE: 'WMS',
    VERSION: '1.3.0',
    REQUEST: 'GetMap',
    LAYERS: layer.layer,
    STYLES: '',
    CRS: 'EPSG:3857',
    BBOX: bbox,
    WIDTH: String(width),
    HEIGHT: String(height),
    FORMAT: 'image/png',
    TRANSPARENT: 'true',
    TIME: key,
  });
  const base =
    layer.service === 'nexrad' ? `${OPENGEO}/${layer.site}/ows` : WMS_BASE[layer.service];
  return `${base}?${params}`;
}
