import {
  Cartesian2,
  Credit,
  GeographicTilingScheme,
  ImageryLayer,
  Math as CesiumMath,
  Rectangle,
  UrlTemplateImageryProvider,
  type Cartographic,
} from 'cesium';
import { SOURCES } from '@terra/shared';

/**
 * NASA GIBS serves EPSG:4326 tiles on a grid that does not double per level:
 * tiles are 512 px and level 0 is two 288 degree tiles. Cesium's default
 * geographic scheme assumes 180 degree tiles, so this scheme reproduces the
 * GIBS grid (same approach as NASA's own gibs-web-examples).
 */
class GibsGeographicTilingScheme extends GeographicTilingScheme {
  private static readonly TILE_PIXELS = 512;
  /** Radians per pixel at level 0, halving each level. */
  private static readonly BASE_RESOLUTION = CesiumMath.toRadians(0.5625);
  private readonly world = Rectangle.MAX_VALUE;

  private tileSpan(level: number) {
    return (
      (GibsGeographicTilingScheme.BASE_RESOLUTION / 2 ** level) *
      GibsGeographicTilingScheme.TILE_PIXELS
    );
  }

  override getNumberOfXTilesAtLevel(level: number): number {
    return Math.ceil(CesiumMath.TWO_PI / this.tileSpan(level));
  }

  override getNumberOfYTilesAtLevel(level: number): number {
    return Math.ceil(CesiumMath.PI / this.tileSpan(level));
  }

  override tileXYToRectangle(x: number, y: number, level: number, result?: Rectangle): Rectangle {
    const span = this.tileSpan(level);
    const west = this.world.west + x * span;
    const north = this.world.north - y * span;
    const rect = result ?? new Rectangle();
    rect.west = west;
    rect.east = west + span;
    rect.north = north;
    rect.south = north - span;
    return rect;
  }

  override tileXYToNativeRectangle(
    x: number,
    y: number,
    level: number,
    result?: Rectangle,
  ): Rectangle {
    const rect = this.tileXYToRectangle(x, y, level, result);
    rect.west = CesiumMath.toDegrees(rect.west);
    rect.east = CesiumMath.toDegrees(rect.east);
    rect.north = CesiumMath.toDegrees(rect.north);
    rect.south = CesiumMath.toDegrees(rect.south);
    return rect;
  }

  override positionToTileXY(
    position: Cartographic,
    level: number,
    result?: Cartesian2,
  ): Cartesian2 {
    // Cesium's typings say Cartesian2, but its own schemes return undefined off the grid and callers handle it.
    if (!Rectangle.contains(this.world, position)) return undefined as unknown as Cartesian2;
    const span = this.tileSpan(level);
    const x = Math.min(
      Math.floor((position.longitude - this.world.west) / span),
      this.getNumberOfXTilesAtLevel(level) - 1,
    );
    const y = Math.min(
      Math.floor((this.world.north - position.latitude) / span),
      this.getNumberOfYTilesAtLevel(level) - 1,
    );
    const out = result ?? new Cartesian2();
    out.x = x;
    out.y = y;
    return out;
  }
}

const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg4326/best';

function gibsLayer(layer: string, time: string | null, ext: 'jpeg' | 'png', maximumLevel: number) {
  const timePart = time ? `${time}/` : '';
  return new UrlTemplateImageryProvider({
    url: `${GIBS}/${layer}/default/${timePart}500m/{z}/{y}/{x}.${ext}`,
    tilingScheme: new GibsGeographicTilingScheme(),
    tileWidth: 512,
    tileHeight: 512,
    maximumLevel,
    rectangle: Rectangle.MAX_VALUE,
    credit: new Credit(SOURCES['nasa-gibs'].attribution),
  });
}

export interface BaseImagery {
  /** Blue Marble shaded relief with bathymetry. Beautiful at planet scale. */
  blueMarble: ImageryLayer;
  /** Sentinel-2 cloudless at 10 m. Takes over as you zoom toward city level. */
  sentinel: ImageryLayer;
  /** VIIRS Black Marble city lights, only visible on the night side. */
  cityLights: ImageryLayer;
  /** USGS aerial imagery for the United States, down to about 1 m: sharp street level close ups. */
  usgs: ImageryLayer[];
  /** Esri World Imagery, sub meter worldwide, only when an API key is configured. */
  esri: ImageryLayer | null;
}

const ESRI_KEY = import.meta.env.VITE_ESRI_API_KEY?.trim() || null;

/** Areas where USGS imagery covers the ground, for the zoom limit. */
export const USGS_AREAS = [
  [-125, 24, -66.5, 49.5],
  [-170, 51, -129.5, 71.5],
  [-160.5, 18.8, -154.6, 22.4],
  [-67.4, 17.8, -64.5, 18.6],
] as const;

/**
 * How close the camera may get above a point: as close as the imagery there
 * stays sharp. Sub meter Esri anywhere (with a key), USGS in the US, and the
 * 10 m Sentinel-2 mosaic elsewhere.
 */
export function closestSharpHeight(lat: number, lon: number): number {
  if (ESRI_KEY) return 250;
  const inUs = USGS_AREAS.some(([w, s, e, n]) => lon >= w && lon <= e && lat >= s && lat <= n);
  return inUs ? 900 : 2_500;
}

export function createBaseImagery(): BaseImagery {
  const blueMarble = new ImageryLayer(
    gibsLayer('BlueMarble_ShadedRelief_Bathymetry', null, 'jpeg', 7),
    {
      // A faint moonlit Earth on the night side, so the planet never dissolves into space.
      nightAlpha: 0.62,
      dayAlpha: 1,
      saturation: 1.08,
      contrast: 1.06,
      gamma: 1.02,
    },
  );

  const sentinel = new ImageryLayer(
    new UrlTemplateImageryProvider({
      url: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless/default/WGS84/{z}/{y}/{x}.jpg',
      tilingScheme: new GeographicTilingScheme(),
      maximumLevel: 15,
      credit: new Credit(SOURCES.eox.attribution),
    }),
    {
      // Only kicks in once tiles are small enough that Blue Marble would look soft.
      minimumTerrainLevel: 7,
      nightAlpha: 0.62,
      dayAlpha: 1,
      saturation: 1.05,
      contrast: 1.04,
    },
  );

  const cityLights = new ImageryLayer(gibsLayer('VIIRS_Black_Marble', '2016-01-01', 'png', 7), {
    dayAlpha: 0,
    nightAlpha: 1,
    // Cesium lights the night side at 30%; this compensates so city lights glow.
    brightness: 2.6,
    contrast: 1.15,
    gamma: 0.9,
  });

  // US only, so it is limited to the states and territories it covers (no requests elsewhere).
  const usgs = USGS_AREAS.map(([w, s, e, n]) => Rectangle.fromDegrees(w, s, e, n)).map(
    (rectangle) =>
      new ImageryLayer(
        new UrlTemplateImageryProvider({
          url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',
          maximumLevel: 16,
          rectangle,
          credit: new Credit(SOURCES['usgs-imagery'].attribution),
        }),
        // From about city scale down: Sentinel-2 stays the base wider out.
        { minimumTerrainLevel: 11, nightAlpha: 0.62, dayAlpha: 1, saturation: 1.02 },
      ),
  );

  const esri = ESRI_KEY
    ? new ImageryLayer(
        new UrlTemplateImageryProvider({
          url: `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${encodeURIComponent(ESRI_KEY)}`,
          maximumLevel: 19,
          credit: new Credit(SOURCES.esri.attribution),
        }),
        { minimumTerrainLevel: 11, nightAlpha: 0.62, dayAlpha: 1 },
      )
    : null;

  return { blueMarble, sentinel, cityLights, usgs, esri };
}
