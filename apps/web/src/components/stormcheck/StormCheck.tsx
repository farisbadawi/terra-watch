import { MapPin, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { spring } from '../../design/motion';
import { useReverseGeocode } from '../../data/queries';
import { globeController } from '../../globe/controller';
import { mapEngineRef } from '../../lib/switchSurface';
import { useIsDesktop } from '../../lib/hooks';
import { describeLocation, placeName } from '../../lib/location';
import { useAppStore } from '../../state/store';
import { LAYOUT } from '../globe/useGlobeInsets';
import { IconButton } from '../ui/IconButton';
import { HowItWorks, PlacePicker } from './PlacePicker';
import { Report } from './Report';
import { useStormCheck, type StormPlace } from './store';

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** S opens and closes the storm check; Escape closes it (after any open event panel). */
function useStormKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (document.querySelector('[data-popover]')) return;
      const s = useStormCheck.getState();
      if (e.key === 's' || e.key === 'S') s.setOpen(!s.open);
      // The event panel sits on top of the storm check, so Escape closes that first.
      else if (e.key === 'Escape' && s.open && useAppStore.getState().selectedId == null)
        s.setOpen(false);
    };
    // Capture, so this runs before the global shortcut closes an event panel on the same key.
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, []);
}

/** On desktop the panel leaves the map in view, so it shows the place and the warnings around it. */
function useShowPlace(active: boolean) {
  const place = useStormCheck((s) => s.place);
  const introDone = useAppStore((s) => s.introDone);
  const lat = place?.lat;
  const lon = place?.lon;
  useEffect(() => {
    if (!active || !introDone || lat == null || lon == null) return;
    if (useAppStore.getState().surface === 'map') mapEngineRef.current?.flyTo(lat, lon, 7);
    else
      globeController.current?.flyToPlace({
        name: '',
        admin1: null,
        country: '',
        countryCode: '',
        lat,
        lon,
        population: 0,
        // A country sized view: the place and a few hundred kilometres around it.
        kind: 'country',
        extentDeg: 5,
      });
  }, [active, introDone, lat, lon]);
}

function PlaceLine({ place }: { place: StormPlace }) {
  const setPicking = useStormCheck((s) => s.setPicking);
  const r = useReverseGeocode(place.name ? null : place.lat, place.name ? null : place.lon);
  const nearby = r.data ? describeLocation(r.data).nearby : null;
  const name =
    place.name ??
    (r.data?.place && r.data.place.distanceKm <= 10 ? placeName(r.data.place) : nearby) ??
    `${place.lat.toFixed(2)}, ${place.lon.toFixed(2)}`;
  return (
    <div className="flex items-center gap-2 rounded-lg bg-surface-raised py-1.5 pr-1.5 pl-3 shadow-hairline">
      <MapPin className="size-4 shrink-0 text-ink-3" aria-hidden />
      <p className="min-w-0 flex-1 truncate text-sm text-ink">
        <span className="font-semibold">{name}</span>
        {place.region && <span className="text-ink-3">, {place.region}</span>}
      </p>
      <button
        type="button"
        onClick={() => setPicking(true)}
        className="h-7 shrink-0 rounded-md px-2.5 text-xs font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
      >
        Change
      </button>
    </div>
  );
}

function Body() {
  const place = useStormCheck((s) => s.place);
  const picking = useStormCheck((s) => s.picking);
  const close = useStormCheck((s) => s.setOpen);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <>
      <header className="flex shrink-0 flex-col gap-3 px-5 pt-4 pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-ink-2">Storm check</p>
            <h2
              ref={heading}
              tabIndex={-1}
              className="mt-0.5 text-xl font-semibold tracking-tight text-ink outline-none"
            >
              Is a storm coming?
            </h2>
          </div>
          <IconButton
            label="Close"
            shortcut="Esc"
            size="sm"
            tooltipSide="left"
            onClick={() => close(false)}
          >
            <X className="size-4" />
          </IconButton>
        </div>
        {place && !picking && <PlaceLine place={place} />}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6">
        {!place || picking ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm leading-relaxed text-ink-2">
              Pick a place to see what forecasters see there today: the outlook days ahead, watches
              hours ahead, and warnings minutes ahead, each explained.
            </p>
            <PlacePicker />
            {!place && <HowItWorks />}
          </div>
        ) : (
          <Report key={`${place.lat},${place.lon}`} place={place} />
        )}
      </div>
    </>
  );
}

/**
 * "Is a storm coming?" for one place. On desktop a panel in the event
 * panel's slot (an open event takes the slot, and closing it comes back
 * here); on a phone a sheet over the map.
 */
export function StormCheck() {
  useStormKeys();
  const open = useStormCheck((s) => s.open);
  const detailOpen = useAppStore((s) => s.selectedId != null);
  const globeReady = useAppStore((s) => s.globeReady);
  const desktop = useIsDesktop();
  const show = open && !detailOpen && globeReady;
  useShowPlace(show && desktop);

  return (
    <AnimatePresence>
      {show &&
        (desktop ? (
          <motion.aside
            key="storm-desktop"
            aria-label="Storm check"
            initial={{ opacity: 0, x: 24, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.995, transition: { duration: 0.16 } }}
            transition={spring.panel}
            className="glass absolute right-gutter bottom-gutter z-10 flex flex-col overflow-hidden rounded-2xl"
            style={{ width: LAYOUT.detailWidth, top: LAYOUT.topbar + LAYOUT.gutter }}
          >
            <Body />
          </motion.aside>
        ) : (
          <motion.section
            key="storm-mobile"
            aria-label="Storm check"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%', transition: { duration: 0.2 } }}
            transition={spring.soft}
            className="glass-strong absolute inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-[22px] pb-[env(safe-area-inset-bottom)]"
            style={{ top: 'calc(max(var(--spacing-gutter), env(safe-area-inset-top)) + 56px)' }}
          >
            <Body />
          </motion.section>
        ))}
    </AnimatePresence>
  );
}
