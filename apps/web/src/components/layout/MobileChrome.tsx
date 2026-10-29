import { Globe2, Home, Map as MapIcon } from 'lucide-react';
import { motion, type PanInfo } from 'motion/react';
import { useState } from 'react';
import { spring } from '../../design/motion';
import { activeCamera } from '../../globe/controller';
import { switchSurface } from '../../lib/switchSurface';
import { initialView } from '../../lib/region';
import { useAppStore } from '../../state/store';
import { BrandMark } from '../chrome/Brand';
import { EmergencyBanner } from '../chrome/EmergencyBanner';
import { MapCredits } from '../chrome/MapCredits';
import { MapKey } from '../chrome/MapKey';
import { MapLayersButton } from '../map/MapLayersButton';
import { NavigationHint } from '../chrome/NavigationHint';
import { WeatherTimeline } from '../map/WeatherTimeline';
import { Toolbar } from '../chrome/Toolbar';
import { DetailPanelContent } from '../events/DetailPanelContent';
import { LAYOUT } from '../globe/useGlobeInsets';
import { ModeMenu } from '../sidebar/ModeMenu';
import { SearchField } from '../sidebar/SearchField';
import { Disclaimer, SidebarBody } from '../sidebar/Sidebar';

type Snap = 'collapsed' | 'peek' | 'full';

const heightFor = (snap: Snap, detail: boolean) =>
  snap === 'collapsed'
    ? 156
    : snap === 'peek'
      ? Math.round(window.innerHeight * (detail ? 0.56 : LAYOUT.mobileSheetPeek))
      : window.innerHeight - 72;

/** Phone layout: brand and tools on top, everything else in a bottom sheet with three snap points. */
export function MobileChrome() {
  const [snap, setSnap] = useState<Snap>('peek');
  const detailOpen = useAppStore((s) => s.selectedId != null);
  const surface = useAppStore((s) => s.surface);
  const weather = useAppStore((s) => s.weather);
  const sheet = heightFor(snap, detailOpen);

  const onPanEnd = (_: unknown, info: PanInfo) => {
    const up = info.offset.y < -30 || info.velocity.y < -400;
    const down = info.offset.y > 30 || info.velocity.y > 400;
    if (up) setSnap((s) => (s === 'collapsed' ? 'peek' : 'full'));
    else if (down) setSnap((s) => (s === 'full' ? 'peek' : 'collapsed'));
  };
  const cycle = () =>
    setSnap((s) => (s === 'collapsed' ? 'peek' : s === 'peek' ? 'full' : 'collapsed'));

  return (
    <>
      <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-gutter pt-[max(var(--spacing-gutter),env(safe-area-inset-top))]">
        <div className="glass pointer-events-auto flex h-11 items-center gap-1 rounded-xl pr-1 pl-2">
          <BrandMark className="size-7" />
          <span className="sr-only">Terra Watch</span>
          <ModeMenu />
        </div>
        <Toolbar compact />
      </header>

      <div className="pointer-events-none absolute inset-x-0 top-[calc(max(var(--spacing-gutter),env(safe-area-inset-top))+56px)] z-20 flex justify-center px-gutter">
        {/* A fully open sheet reaches the header: the banner would cover it. */}
        {snap !== 'full' && <EmergencyBanner />}
      </div>

      <motion.div
        animate={{ bottom: sheet + 14 }}
        transition={spring.soft}
        className="pointer-events-none absolute left-gutter z-10"
        style={{ bottom: sheet + 14 }}
      >
        {surface === 'map' && weather ? (
          <WeatherTimeline className="w-[calc(100vw-80px)]" />
        ) : snap !== 'full' ? (
          <NavigationHint className="max-w-[calc(100vw-80px)] text-xs" />
        ) : null}
      </motion.div>

      <motion.div
        animate={{ bottom: sheet + 12 }}
        transition={spring.soft}
        className="absolute right-gutter z-10 flex flex-col items-end gap-2"
        style={{ bottom: sheet + 12 }}
      >
        {/* The same layer and legend controls as on desktop. */}
        {surface === 'map' && <MapLayersButton />}
        <MapKey />
        <div className="glass flex flex-col overflow-hidden rounded-xl">
          <button
            type="button"
            aria-label={surface === 'map' ? 'Show the globe' : 'Show the flat map'}
            onClick={() => switchSurface(surface === 'map' ? 'globe' : 'map')}
            className="flex size-11 items-center justify-center text-ink-2"
          >
            {surface === 'map' ? (
              <Globe2 className="size-[18px]" />
            ) : (
              <MapIcon className="size-[18px]" />
            )}
          </button>
          <span className="mx-2.5 h-px bg-line" aria-hidden />
          <button
            type="button"
            aria-label="Face north"
            onClick={() => activeCamera(surface)?.resetNorth()}
            className="flex size-11 items-center justify-center text-ink-2"
          >
            <svg viewBox="0 0 24 24" className="size-[22px]" aria-hidden>
              <path d="M12 3.5 15 12H9Z" fill="#f0524d" />
              <path d="M12 20.5 9 12h6Z" fill="currentColor" fillOpacity="0.55" />
            </svg>
          </button>
          <span className="mx-2.5 h-px bg-line" aria-hidden />
          <button
            type="button"
            aria-label="Back to your region"
            onClick={() => activeCamera(surface)?.resetView(initialView())}
            className="flex size-11 items-center justify-center text-ink-2"
          >
            <Home className="size-[18px]" />
          </button>
        </div>
      </motion.div>

      <motion.section
        aria-label={detailOpen ? 'Event details' : 'Hazards and events'}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1, height: sheet }}
        transition={spring.soft}
        className="glass-strong absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-hidden rounded-t-[22px] pb-[env(safe-area-inset-bottom)]"
      >
        <motion.button
          type="button"
          onPanEnd={onPanEnd}
          onClick={cycle}
          aria-label={snap === 'full' ? 'Collapse panel' : 'Expand panel'}
          className="flex h-6 w-full shrink-0 touch-none items-center justify-center"
        >
          <span className="h-1 w-9 rounded-full bg-line-strong" />
        </motion.button>
        <div className="flex min-h-0 flex-1 flex-col">
          {detailOpen ? (
            <DetailPanelContent />
          ) : (
            <>
              <div className="shrink-0 px-3 pb-2">
                <SearchField />
              </div>
              <SidebarBody compact={snap !== 'full'} />
            </>
          )}
        </div>
        {/* One slim line, so the list gets the room: the disclaimer stays, the credits shrink. */}
        <div className="flex shrink-0 flex-col gap-1 border-t border-line px-4 pt-2 pb-1.5">
          <Disclaimer short className="text-[11px]" />
          {!detailOpen && (
            <MapCredits className="self-start truncate bg-transparent px-0 text-[10px] backdrop-blur-none" />
          )}
        </div>
      </motion.section>
    </>
  );
}
