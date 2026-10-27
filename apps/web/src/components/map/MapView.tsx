import { isAlert, type HazardEvent } from '@terra/shared';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { fetchGfsHour } from '../../data/api';
import {
  defaultFrame,
  useAllEvents,
  useFires,
  useGfsHour,
  useGfsMeta,
  useLayerFrames,
  useSpcOutlook,
  useWeatherFrames,
} from '../../data/queries';
import { decodeFields } from '../../map/fields';
import { mapController } from '../../globe/controller';
import type { HoverInfo } from '../../globe/GlobeEngine';
import { mapEngineRef, switchSurface } from '../../lib/switchSurface';
import { MapEngine } from '../../map/MapEngine';
import { weatherLayer } from '../../map/weatherCatalog';
import { useAppStore } from '../../state/store';
import { HoverCard } from '../globe/HoverCard';
import { LAYOUT } from '../globe/useGlobeInsets';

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
  const weatherDef = weatherLayer(useAppStore((s) => s.weather));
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

  useEffect(() => {
    if (!container.current) return;
    const s = useAppStore.getState();
    const engine = new MapEngine(container.current, {
      theme: s.theme,
      view: s.mapView ?? { lat: 30, lon: -40, zoom: 2.2 },
      onSelect: (id) => s.select(id, { fly: false }),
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
      onZoomOutPastLimit: () => switchSurface('globe'),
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
    if (!active) return;
    engineRef.current?.resize();
    const v = useAppStore.getState().mapView;
    if (v) engineRef.current?.jumpTo(v);
  }, [active]);

  useEffect(() => engineRef.current?.setTheme(theme), [theme]);
  useEffect(() => engineRef.current?.setBase(mapBase), [mapBase]);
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
    if (event) engineRef.current?.flyToEvent(event);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyNonce]);

  const hovered =
    hover?.pick.kind === 'event'
      ? events.find((e) => e.id === (hover.pick as { id: string }).id)
      : undefined;
  const label = `Map showing ${events.filter((e) => !isAlert(e)).length} events. Drag to pan, scroll to zoom, right drag to rotate.`;

  return (
    <div
      className="absolute inset-0 transition-opacity duration-300"
      style={{
        opacity: active ? 1 : 0,
        visibility: active ? 'visible' : 'hidden',
        pointerEvents: active ? 'auto' : 'none',
      }}
      aria-hidden={!active}
    >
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
