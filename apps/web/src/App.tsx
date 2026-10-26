import { AnimatePresence } from 'motion/react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Splash } from './components/chrome/Splash';
import { useSortedEvents } from './components/events/useSortedEvents';
import { DesktopChrome } from './components/layout/DesktopChrome';
import { MobileChrome } from './components/layout/MobileChrome';
import { useEarthquakes } from './data/queries';
import { useIsDesktop } from './lib/hooks';
import { useShortcuts } from './lib/useShortcuts';
import { LearnHub } from './learn/LearnHub';
import { LearnSheet } from './learn/LearnSheet';
import { useAppStore } from './state/store';

// Cesium is most of the bundle. Loading it lazily lets the splash paint immediately.
const GlobeView = lazy(() =>
  import('./components/globe/GlobeView').then((m) => ({ default: m.GlobeView })),
);

const WINDOW_COPY = { day: 'past 24 hours', week: 'past 7 days', month: 'past 30 days' } as const;

export function App() {
  const globeReady = useAppStore((s) => s.globeReady);
  const desktop = useIsDesktop();
  const events = useSortedEvents();
  useShortcuts(events);

  return (
    <main className="fixed inset-0 overflow-hidden bg-space text-ink">
      <h1 className="sr-only">Terra Watch: live earthquakes on a 3D globe</h1>
      <Suspense fallback={null}>
        <GlobeView />
      </Suspense>
      <AnimatePresence>{!globeReady && <Splash key="splash" />}</AnimatePresence>
      {globeReady && (desktop ? <DesktopChrome /> : <MobileChrome />)}
      <LearnHub />
      <LearnSheet />
      <LiveAnnouncer />
    </main>
  );
}

/** Polite screen reader summary when the data set changes. Debounced so updates do not chatter. */
function LiveAnnouncer() {
  const { data } = useEarthquakes();
  const [message, setMessage] = useState('');
  const count = data?.meta.count;
  const window = data?.meta.window;
  const stale = data?.meta.stale;
  useEffect(() => {
    if (count == null || !window) return;
    const t = setTimeout(
      () =>
        setMessage(
          `Showing ${count} earthquakes from the ${WINDOW_COPY[window]}${stale ? ', from cached data' : ''}.`,
        ),
      800,
    );
    return () => clearTimeout(t);
  }, [count, window, stale]);
  return (
    <p className="sr-only" aria-live="polite">
      {message}
    </p>
  );
}
