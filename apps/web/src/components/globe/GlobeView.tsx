import 'cesium/Build/Cesium/Widgets/CesiumWidget/CesiumWidget.css';
import { useEffect, useRef, useState } from 'react';
import { GlobeEngine, type HoverInfo } from '../../globe/GlobeEngine';
import { globeController } from '../../globe/controller';
import { useAllEvents, useFires, useMesoscale, useSpcOutlook } from '../../data/queries';
import { moduleForConcept } from '../../learn/registry';
import { useVisibleEvents } from '../events/useVisibleEvents';
import { surfaceStyle } from '../../lib/switchSurface';
import { usePrefersReducedMotion } from '../../lib/hooks';
import { initialView } from '../../lib/region';
import { useAppStore } from '../../state/store';
import { HoverCard } from './HoverCard';
import { useGlobeInsets } from './useGlobeInsets';
import { revealGroup } from '../../lib/revealGroup';

declare global {
  interface Window {
    /** Exposed for end to end tests and debugging. */
    __terra?: GlobeEngine;
  }
}

export function GlobeView() {
  const container = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GlobeEngine | null>(null);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const fatal = useAppStore((s) => s.globeError);

  const theme = useAppStore((s) => s.theme);
  const selectedId = useAppStore((s) => s.selectedId);
  const highlightedId = useAppStore((s) => s.highlightedId);
  const flyNonce = useAppStore((s) => s.flyNonce);
  const reducedMotion = usePrefersReducedMotion();
  const events = useAllEvents();
  const visibleCount = useVisibleEvents().length;
  const layers = useAppStore((s) => s.layers);
  const mode = useAppStore((s) => s.mode);
  const fires = useFires(layers.groups.fires && layers.detections);
  const outlook = useSpcOutlook(layers.outlook);
  const mesoscale = useMesoscale(layers.mesoscale);
  const insets = useGlobeInsets();

  // Create the engine once. Later prop changes go through updateOptions.
  useEffect(() => {
    const el = container.current;
    if (!el) return;
    const {
      select,
      setView,
      openLearn,
      setGlobeReady,
      setIntroDone,
      setGlobeError,
      theme: initialTheme,
    } = useAppStore.getState();
    let engine: GlobeEngine;
    try {
      engine = new GlobeEngine(el, {
        reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        theme: initialTheme,
        onSelect: (id) => select(id, { fly: 'center' }),
        onHover: setHover,
        onViewChange: setView,
        onInteract: () => useAppStore.getState().setGlobeTouched(),
        onOutlook: (pick) => {
          const def = moduleForConcept(pick.category === 'cig' ? 'cig' : 'spc-risk');
          if (def) openLearn(def.id, pick.label);
        },
        onFatal: () => setGlobeError('The globe stopped rendering. Reload the page to try again.'),
        onReady: () => {
          setGlobeReady();
          engine.playIntro(initialView(), setIntroDone);
        },
      });
    } catch (error) {
      console.error(error);
      setGlobeError(
        'This browser could not start WebGL, so the globe is unavailable. The event list still works.',
      );
      return;
    }
    engineRef.current = engine;
    globeController.current = engine;
    window.__terra = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
      globeController.current = null;
      delete window.__terra;
    };
  }, []);

  useEffect(
    () => engineRef.current?.updateOptions({ theme, reducedMotion }),
    [theme, reducedMotion],
  );
  useEffect(() => engineRef.current?.setEvents(events), [events]);
  useEffect(() => engineRef.current?.setVisibility(layers), [layers]);
  useEffect(() => engineRef.current?.setMode(mode), [mode]);
  useEffect(() => engineRef.current?.setFires(fires.data ?? null), [fires.data]);
  useEffect(() => engineRef.current?.setOutlook(outlook.data ?? null), [outlook.data]);
  useEffect(() => engineRef.current?.setMesoscale(mesoscale.data ?? null), [mesoscale.data]);
  useEffect(() => engineRef.current?.setSelected(selectedId), [selectedId]);
  useEffect(() => engineRef.current?.setHighlighted(highlightedId), [highlightedId]);
  useEffect(() => engineRef.current?.setInsets(insets), [insets]);

  // A shared link (?event=) flies once, after the intro, as soon as its event has loaded.
  const introDone = useAppStore((s) => s.introDone);
  const deepLink = useRef(new URLSearchParams(location.search).get('event'));
  useEffect(() => {
    const id = deepLink.current;
    if (!id || !introDone) return;
    const event = events.find((e) => e.id === id);
    if (!event) return;
    deepLink.current = null;
    engineRef.current?.flyToEvent(event);
  }, [events, introDone]);

  const surface = useAppStore((s) => s.surface);
  // Keep rendering through the fade out, then stop.
  useEffect(() => {
    if (surface === 'globe') {
      engineRef.current?.setPaused(false);
      return;
    }
    const t = window.setTimeout(() => engineRef.current?.setPaused(true), 500);
    return () => window.clearTimeout(t);
  }, [surface]);

  // Fly only for user initiated selections (list clicks, globe clicks, keyboard).
  useEffect(() => {
    if (!flyNonce || useAppStore.getState().surface !== 'globe') return;
    const id = useAppStore.getState().selectedId;
    const event = id ? events.find((e) => e.id === id) : undefined;
    if (event) {
      revealGroup(event);
      engineRef.current?.flyToEvent(event, useAppStore.getState().flyMode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyNonce]);

  const hoveredEvent =
    hover?.pick.kind === 'event'
      ? events.find((e) => e.id === (hover.pick as { id: string }).id)
      : undefined;

  return (
    <div
      className="absolute inset-0"
      style={surfaceStyle(surface === 'globe')}
      aria-hidden={surface !== 'globe' || undefined}
    >
      <div className="space-backdrop absolute inset-0 hidden light:block" aria-hidden />
      <div
        ref={container}
        className="absolute inset-0 outline-none"
        role="application"
        aria-roledescription="interactive globe"
        aria-label={`Globe showing ${visibleCount} events. Use arrow keys to rotate, Shift and arrows to tilt, plus and minus to zoom, N to face north. The event list has the same data.`}
        tabIndex={0}
        onKeyDown={(e) => {
          const engine = engineRef.current;
          if (!engine) return;
          const nudges: Record<string, 'left' | 'right' | 'up' | 'down'> = {
            ArrowLeft: 'left',
            ArrowRight: 'right',
            ArrowUp: 'up',
            ArrowDown: 'down',
          };
          const axis = nudges[e.key];
          if (axis) {
            e.preventDefault();
            engine.nudge(axis, e.shiftKey);
          }
        }}
      />
      {fatal && (
        <div className="absolute inset-0 grid place-items-center p-6">
          <p className="glass max-w-sm rounded-lg p-5 text-center text-sm text-ink-2">{fatal}</p>
        </div>
      )}
      <HoverCard hover={hover} event={hoveredEvent} fires={fires.data ?? null} />
    </div>
  );
}
