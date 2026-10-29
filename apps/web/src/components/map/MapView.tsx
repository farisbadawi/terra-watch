import { isAlert, type HazardEvent } from '@terra/shared';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { fetchGfsHour } from '../../data/api';
import {
  defaultFrame,
  useAllEvents,
  useFires,
  useGfsHour,
  useGfsMeta,
  useActiveWeather,
  useLayerFrames,
  useRadarSites,
  useSpcOutlook,
  useWeatherFrames,
} from '../../data/queries';
import { decodeFields } from '../../map/fields';
import { nearestSite } from '../../map/radar';
import { mapController } from '../../globe/controller';
import type { HoverInfo } from '../../globe/GlobeEngine';
import { mapEngineRef, surfaceStyle } from '../../lib/switchSurface';
import { MapEngine } from '../../map/MapEngine';
import { useNow } from '../../lib/hooks';
import { OVERLAYS, weatherLayer } from '../../map/weatherCatalog';
import { useAppStore } from '../../state/store';
import { HoverCard } from '../globe/HoverCard';
import { LAYOUT } from '../globe/useGlobeInsets';
import { revealGroup } from '../../lib/revealGroup';

declare global {
  interface Window {
    /** The live map engine, for end to end tests. */
    __terraMap?: MapEngine;
  }
}

/** The flat, street level map. Mounted the first time it is opened, then kept alive for instant switches. */
export function MapView() {
  const container = useRef<HTMLDivElement>(null);
  const engineRef = useRef<MapEngine | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const surface = useAppStore((s) => s.surface);
  const theme = useAppStore((s) => s.theme);
  const mapBase = useAppStore((s) => s.mapBase);
  const mode = useAppStore((s) => s.mode);
  const layers = useAppStore((s) => s.layers);
  const selectedId = useAppStore((s) => s.selectedId);
  const highlightedId = useAppStore((s) => s.highlightedId);
  const flyNonce = useAppStore((s) => s.flyNonce);
  const events = useAllEvents();
  const fires = useFires(layers.groups.fires && layers.detections);
  const outlook = useSpcOutlook(layers.outlook);
  const active = surface === 'map';
  const { base: baseWeather, def: weatherDef } = useActiveWeather();
  const radarSite = useAppStore((s) => s.radarSite);
  const radarSites = useRadarSites(active && baseWeather?.site != null).data;
  const weatherFrame = useAppStore((s) => s.weatherFrame);
  const weatherFrames = useWeatherFrames(
    active && weatherDef?.kind === 'raster' ? weatherDef : null,
  );
  const frames = useLayerFrames(active ? weatherDef : null);
  const frameIndex =
    weatherFrame < 0 ? defaultFrame(frames, weatherDef) : Math.min(weatherFrame, frames.length - 1);
  const isField = weatherDef?.kind === 'field';
  const meta = useGfsMeta(active && isField);
  const hour = isField && frames[frameIndex] ? Number(frames[frameIndex]!.key) : null;
  const fieldData = useGfsHour(isField ? meta.data?.run : undefined, hour);
  const queryClient = useQueryClient();

  // Overlays follow the main layer's time: the newest frame at or before it.
  const overlays = useAppStore((s) => s.overlays);
  const mainTime = frames[frameIndex]?.time ?? null;
  const cloudFrames = useWeatherFrames(
    active && overlays.includes('clouds') ? OVERLAYS.clouds.def : null,
  ).data;
  const lightningFrames = useWeatherFrames(
    active && overlays.includes('lightning') ? OVERLAYS.lightning.def : null,
  ).data;
  const windOn = active && overlays.includes('wind');
  const windMeta = useGfsMeta(windOn);
  const now = useNow(10 * 60_000);
  const windHour = useMemo(() => {
    const run = windMeta.data;
    if (!run) return null;
    const at = mainTime && weatherDef?.timeline === 'forecast' ? Date.parse(mainTime) : now;
    const h = (at - Date.parse(run.run)) / 3_600_000;
    return run.hours.reduce(
      (best, x) => (Math.abs(x - h) < Math.abs(best - h) ? x : best),
      run.hours[0] ?? 0,
    );
  }, [windMeta.data, mainTime, weatherDef?.timeline, now]);
  const windData = useGfsHour(windOn ? windMeta.data?.run : undefined, windOn ? windHour : null);

  const sitesRef = useRef(radarSites);
  useEffect(() => {
    sitesRef.current = radarSites;
  }, [radarSites]);
  const followRadar = (lat: number, lon: number) => {
    const s = useAppStore.getState();
    const sites = sitesRef.current;
    if (!sites || s.radarPinned || !weatherLayer(s.weather)?.site) return;
    const near = nearestSite(sites, lat, lon);
    if (near && near.id !== s.radarSite) s.setRadarSite(near.id, false);
  };

  useEffect(() => {
    if (!container.current) return;
    const s = useAppStore.getState();
    const engine = new MapEngine(container.current, {
      theme: s.theme,
      view: s.mapView ?? { lat: 30, lon: -40, zoom: 2.2 },
      onSelect: (id) => s.select(id, { fly: id ? 'center' : false }),
      onHover: (info) =>
        setHover(
          info
            ? {
                pick: info.pick.kind === 'event' ? info.pick : { kind: 'event', id: '' },
                x: info.x,
                y: info.y,
              }
            : null,
        ),
      onRadarSite: (id) => useAppStore.getState().setRadarSite(id, true),
      // Storm radar follows the map: the nearest radar to the middle of the view, unless one was picked.
      onMoveEnd: (view) => followRadar(view.lat, view.lon),
      padding: () => {
        const detail = useAppStore.getState().selectedId != null;
        return {
          top: LAYOUT.gutter + 48,
          bottom: LAYOUT.gutter + 24,
          left: window.innerWidth >= 1024 ? LAYOUT.listWidth + LAYOUT.gutter * 2 : 0,
          right: detail && window.innerWidth >= 1024 ? LAYOUT.detailWidth + LAYOUT.gutter * 2 : 72,
        };
      },
    });
    engineRef.current = engine;
    mapEngineRef.current = engine;
    window.__terraMap = engine;
    mapController.current = {
      zoom: (d) => engine.zoom(d),
      resetNorth: () => engine.resetNorth(),
      resetView: (t) => engine.flyTo(t.lat, t.lon, 4),
      cameraState: () => engine.cameraState(),
    };
    return () => {
      engine.destroy();
      engineRef.current = null;
      mapEngineRef.current = null;
      mapController.current = null;
      delete window.__terraMap;
    };
  }, []);

  useEffect(() => {
    if (active) engineRef.current?.resize();
  }, [active]);

  useEffect(() => engineRef.current?.setTheme(theme), [theme]);
  useEffect(() => engineRef.current?.setBase(mapBase), [mapBase]);
  useEffect(() => {
    for (const [id, list] of [
      ['clouds', cloudFrames],
      ['lightning', lightningFrames],
    ] as const) {
      const def = OVERLAYS[id].def;
      const on = overlays.includes(id) && list?.length;
      engineRef.current?.setOverlay(def, on ? list! : null, on ? frameAt(list!, mainTime) : -1);
    }
  }, [overlays, cloudFrames, lightningFrames, mainTime]);
  useEffect(
    () => engineRef.current?.setOverlayWind(windOn ? (windData.data ?? null) : null),
    [windOn, windData.data, weatherDef],
  );
  // Pick a radar as soon as a storm radar layer turns on (or the radar list arrives).
  useEffect(() => {
    const v = engineRef.current?.view();
    if (v && radarSites && baseWeather?.site) followRadar(v.lat, v.lon);
  }, [radarSites, baseWeather?.site]);
  useEffect(
    () =>
      engineRef.current?.setRadarSites(
        baseWeather?.site && radarSites ? radarSites : null,
        radarSite,
      ),
    [baseWeather?.site, radarSites, radarSite],
  );
  useEffect(
    () =>
      engineRef.current?.setWeather(
        weatherDef?.kind === 'raster' ? weatherDef : null,
        weatherFrames.data ?? [],
      ),
    [weatherDef, weatherFrames.data],
  );
  useEffect(
    () => engineRef.current?.showWeatherFrame(frameIndex),
    [frameIndex, weatherFrames.data],
  );
  useEffect(
    () =>
      engineRef.current?.setField(
        isField ? weatherDef : null,
        isField ? (fieldData.data ?? null) : null,
      ),
    [isField, weatherDef, fieldData.data],
  );
  // Preload the next forecast hour so playback never waits.
  useEffect(() => {
    const run = meta.data?.run;
    const next = frames[(frameIndex + 1) % Math.max(1, frames.length)];
    if (!isField || !run || !next) return;
    const h = Number(next.key);
    void queryClient.prefetchQuery({
      queryKey: ['gfs', run, h],
      queryFn: async ({ signal }) => decodeFields(await fetchGfsHour(h, signal)),
      staleTime: Infinity,
    });
  }, [isField, meta.data?.run, frames, frameIndex, queryClient]);
  useEffect(() => engineRef.current?.setMode(mode), [mode]);
  useEffect(() => engineRef.current?.setVisibility(layers), [layers]);
  useEffect(() => engineRef.current?.setEvents(events as HazardEvent[]), [events]);
  useEffect(() => engineRef.current?.setFires(fires.data ?? null), [fires.data]);
  useEffect(() => engineRef.current?.setOutlook(outlook.data ?? null), [outlook.data]);
  useEffect(() => engineRef.current?.setSelected(selectedId), [selectedId]);
  useEffect(() => engineRef.current?.setHighlighted(highlightedId), [highlightedId]);
  useEffect(() => {
    if (!flyNonce || !active) return;
    const id = useAppStore.getState().selectedId;
    const event = id ? events.find((e) => e.id === id) : undefined;
    if (event) {
      revealGroup(event);
      engineRef.current?.flyToEvent(event, useAppStore.getState().flyMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyNonce]);

  const hovered =
    hover?.pick.kind === 'event'
      ? events.find((e) => e.id === (hover.pick as { id: string }).id)
      : undefined;
  const label = `Map showing ${events.filter((e) => !isAlert(e)).length} events. Drag to pan, scroll to zoom, right drag to rotate.`;

  return (
    <div className="absolute inset-0" style={surfaceStyle(active)} aria-hidden={!active}>
      {/* MapLibre's stylesheet makes its container position: relative, so size it explicitly. */}
      <div
        ref={container}
        style={{ width: '100%', height: '100%' }}
        role="application"
        aria-roledescription="interactive map"
        aria-label={label}
      />
      {active && <HoverCard hover={hovered ? hover : null} event={hovered} fires={null} />}
    </div>
  );
}

/** The newest frame at or before a time (or the newest of all when there is no time). */
function frameAt(frames: ReadonlyArray<{ time: string }>, time: string | null): number {
  if (!time) return frames.length - 1;
  const t = Date.parse(time) + 2 * 60_000;
  let at = -1;
  frames.forEach((f, i) => {
    if (Date.parse(f.time) <= t) at = i;
  });
  return at < 0 ? 0 : at;
}
