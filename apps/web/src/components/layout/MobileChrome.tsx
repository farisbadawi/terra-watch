import { motion, type PanInfo } from 'motion/react';
import { useState } from 'react';
import { spring } from '../../design/motion';
import { useAppStore } from '../../state/store';
import { AttributionBar } from '../chrome/AttributionBar';
import { EmergencyBanner } from '../chrome/EmergencyBanner';
import { TopBar } from '../chrome/TopBar';
import { DetailPanelContent } from '../events/DetailPanelContent';
import { LivePanel } from '../events/LivePanel';
import { LAYOUT } from '../globe/useGlobeInsets';

type Snap = 'collapsed' | 'peek' | 'full';

const heightFor = (snap: Snap) =>
  snap === 'collapsed'
    ? 148
    : snap === 'peek'
      ? Math.round(window.innerHeight * LAYOUT.mobileSheetPeek)
      : window.innerHeight - 76;

/** Bottom sheet with three snap points. Drag the handle, or tap it to cycle. */
export function MobileChrome() {
  const [snap, setSnap] = useState<Snap>('peek');
  const detailOpen = useAppStore((s) => s.selectedId != null);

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
      <TopBar />
      <div className="pointer-events-none absolute inset-x-0 top-[calc(max(var(--spacing-gutter),env(safe-area-inset-top))+52px)] z-20 flex justify-center px-gutter">
        <EmergencyBanner />
      </div>
      <motion.section
        aria-label={detailOpen ? 'Event details' : 'Live events'}
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1, height: heightFor(snap) }}
        transition={spring.soft}
        className="glass-strong absolute inset-x-0 bottom-0 z-10 flex flex-col overflow-hidden rounded-t-2xl pb-[env(safe-area-inset-bottom)]"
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
            <LivePanel className="flex-1" compact={snap !== 'full'} />
          )}
        </div>
        <AttributionBar className="mx-3 mb-2 shrink-0 bg-transparent! shadow-none! backdrop-blur-none!" />
      </motion.section>
    </>
  );
}
