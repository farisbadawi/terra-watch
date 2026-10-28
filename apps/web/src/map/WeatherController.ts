import type { Map as MapLibreMap } from 'maplibre-gl';
import { smoothTileUrl } from './smoothTiles';
import type { WeatherLayerDef } from './weatherCatalog';

/** One frame of a weather layer: the time it shows and the tile key for each source. */
export interface WeatherFrame {
  time: string;
  keys: Record<string, string>;
}

const API = (import.meta.env.VITE_API_BASE as string | undefined) ?? '/api';
// Plain concatenation: new URL() would percent encode the {z}/{x}/{y} placeholders.
const absolute = (path: string) => (/^https?:/.test(path) ? path : `${location.origin}${path}`);

/**
 * Draws one weather layer on the map and plays its frames. Every frame gets
 * its own raster layers, built the first time they are needed and kept, so
 * playback crossfades between loaded frames instead of reloading tiles.
 * Weather sits under the map's labels and our hazard layers.
 */
export class WeatherController {
  private built = new Set<number>();
  private current = -1;

  constructor(
    private readonly map: MapLibreMap,
    readonly def: WeatherLayerDef,
    private readonly frames: WeatherFrame[],
    private readonly beforeId: () => string | undefined,
  ) {}

  get frameCount() {
    return this.frames.length;
  }

  /** The newest frame's time, to tell a refreshed frame list from the one already shown. */
  get lastTime() {
    return this.frames.at(-1)?.time ?? null;
  }

  private sourceId(frame: number, tile: string) {
    return `wx-${this.def.id}-${frame}-${tile}`;
  }

  private build(index: number) {
    if (this.built.has(index)) return;
    const frame = this.frames[index];
    if (!frame) return;
    for (const src of this.def.sources) {
      const key = frame.keys[src.tile];
      if (!key) continue;
      const id = this.sourceId(index, src.tile);
      if (!this.map.getSource(id)) {
        this.map.addSource(id, {
          type: 'raster',
          tiles: [
            src.smooth
              ? smoothTileUrl(`${API}/tiles/${src.tile}/${key}/{z}/{x}/{y}.png`, src.smooth)
              : absolute(`${API}/tiles/${src.tile}/${key}/{z}/{x}/{y}.png`),
          ],
          tileSize: 256,
          maxzoom: src.maxZoom,
          ...(src.bounds ? { bounds: src.bounds } : {}),
        });
      }
      if (!this.map.getLayer(id)) {
        this.map.addLayer(
          {
            id,
            type: 'raster',
            source: id,
            paint: {
              'raster-opacity': 0,
              'raster-opacity-transition': { duration: 280, delay: 0 },
              'raster-fade-duration': 0,
              'raster-resampling': 'linear',
            },
          },
          this.beforeId(),
        );
      }
    }
    this.built.add(index);
  }

  /** Shows a frame, and quietly builds the next one so playback stays smooth. */
  show(index: number) {
    if (!this.frames.length) return;
    const i = Math.max(0, Math.min(this.frames.length - 1, index));
    this.build(i);
    this.build((i + 1) % this.frames.length);
    for (const built of this.built) {
      for (const src of this.def.sources) {
        const id = this.sourceId(built, src.tile);
        if (this.map.getLayer(id))
          this.map.setPaintProperty(id, 'raster-opacity', built === i ? this.def.opacity : 0);
      }
    }
    this.current = i;
  }

  /** After a style change every layer is gone; build the current frame again. */
  reinstall() {
    this.built.clear();
    if (this.current >= 0) this.show(this.current);
  }

  destroy() {
    for (const built of this.built) {
      for (const src of this.def.sources) {
        const id = this.sourceId(built, src.tile);
        if (this.map.getLayer(id)) this.map.removeLayer(id);
        if (this.map.getSource(id)) this.map.removeSource(id);
      }
    }
    this.built.clear();
  }
}

/**
 * Lines the sources up on one timeline: the first source's frames, and for
 * every other source the newest frame at or before each time (within the
 * tolerance), so a composite never mixes satellites from different hours.
 */
export function alignFrames(
  def: WeatherLayerDef,
  bySource: Record<string, Array<{ time: string; key: string }>>,
  toleranceMin = 30,
): WeatherFrame[] {
  const master = def.sources[def.sources.length - 1]!.tile;
  const masterFrames = bySource[master] ?? [];
  return masterFrames.map((mf) => {
    const t = Date.parse(mf.time);
    const keys: Record<string, string> = { [master]: mf.key };
    for (const src of def.sources) {
      if (src.tile === master) continue;
      const candidates = (bySource[src.tile] ?? []).filter(
        (f) =>
          Date.parse(f.time) <= t + 5 * 60_000 && t - Date.parse(f.time) <= toleranceMin * 60_000,
      );
      const best = candidates.at(-1);
      if (best) keys[src.tile] = best.key;
    }
    return { time: mf.time, keys };
  });
}
