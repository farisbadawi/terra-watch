import { AnimatePresence } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Splash } from './components/chrome/Splash';
import { useVisibleEvents } from './components/events/useVisibleEvents';
import { DesktopChrome } from './components/layout/DesktopChrome';
import { CommandPalette } from './components/palette/CommandPalette';
import { MobileChrome } from './components/layout/MobileChrome';
import { StormCheck } from './components/stormcheck/StormCheck';
import { useAllEvents } from './data/queries';
import { useIsDesktop } from './lib/hooks';
import { useShortcuts } from './lib/useShortcuts';
import { applyWeatherLink } from './lib/weatherLink';
import { LearnHub } from './learn/LearnHub';
import { LearnSheet } from './learn/LearnSheet';
import { useAppStore } from './state/store';

// Cesium is most of the bundle. Loading it lazily lets the splash paint immediately.
const MapView = lazy(() =>
  import('./components/map/MapView').then((m) => ({ default: m.MapView })),
);

const GlobeView = lazy(() =>
  import('./components/globe/GlobeView').then((m) => ({ default: m.GlobeView })),
);

const WINDOW_COPY = { day: 'past 24 hours', week: 'past 7 days', month: 'past 30 days' } as const;

export function App() {
  const globeReady = useAppStore((s) => s.globeReady);
  const desktop = useIsDesktop();
  const events = useVisibleEvents();
  // A `?weather=` link opens the map with that layer on.
  useEffect(() => applyWeatherLink(), []);
  useShortcuts(events);
  // The map loads the first time it is opened and then stays mounted for instant switching.
  const surface = useAppStore((s) => s.surface);
  const [mapOpened, setMapOpened] = useState(surface === 'map');
  if (surface === 'map' && !mapOpened) setMapOpened(true);
  // Load the map quietly once the intro is over, so the first switch is instant.
  const introDone = useAppStore((s) => s.introDone);
  useEffect(() => {
    if (!introDone || mapOpened) return;
    const t = window.setTimeout(() => setMapOpened(true), 2500);
    return () => window.clearTimeout(t);
  }, [introDone, mapOpened]);

  return (
    <main className="fixed inset-0 overflow-hidden bg-space text-ink">
      <h1 className="sr-only">Terra Watch: live natural hazards on a 3D globe</h1>
      <Suspense fallback={null}>
        <GlobeView />
      </Suspense>
      {mapOpened && (
        <Suspense fallback={null}>
          <MapView />
        </Suspense>
      )}
      <AnimatePresence>{!globeReady && <Splash key="splash" />}</AnimatePresence>
      {globeReady && (desktop ? <DesktopChrome /> : <MobileChrome />)}
      <StormCheck />
      <LearnHub />
      <LearnSheet />
      <CommandPalette />
      <LiveAnnouncer />
    </main>
  );
}

/** Polite screen reader summary when the data set changes. Debounced so updates do not chatter. */
function LiveAnnouncer() {
  const all = useAllEvents();
  const shown = useVisibleEvents().length;
  const liveWindow = useAppStore((s) => s.liveWindow);
  const [message, setMessage] = useState('');
  const ready = all.length > 0;
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(
      () => setMessage(`Showing ${shown} events from the ${WINDOW_COPY[liveWindow]}.`),
      800,
    );
    return () => clearTimeout(t);
  }, [shown, liveWindow, ready]);
  return (
    <p className="sr-only" aria-live="polite">
      {message}
    </p>
  );
}
