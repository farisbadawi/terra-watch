import { AnimatePresence, motion } from 'motion/react';
import { intro, spring } from '../../design/motion';
import { usePrefersReducedMotion } from '../../lib/hooks';
import { useAppStore } from '../../state/store';
import { AttributionBar } from '../chrome/AttributionBar';
import { EmergencyBanner } from '../chrome/EmergencyBanner';
import { GlobeControls } from '../chrome/GlobeControls';
import { Legend } from '../chrome/Legend';
import { TopBar } from '../chrome/TopBar';
import { DetailPanelContent } from '../events/DetailPanelContent';
import { LivePanel } from '../events/LivePanel';
import { LAYOUT } from '../globe/useGlobeInsets';

export function DesktopChrome() {
  const detailOpen = useAppStore((s) => s.selectedId != null);
  const reduced = usePrefersReducedMotion();
  const delay = (i: number) => (reduced ? 0 : intro.chromeDelay + i * intro.chromeStagger);

  return (
    <>
      <TopBar />

      <div
        className="pointer-events-none absolute top-[72px] z-20 flex justify-center"
        style={{
          left: LAYOUT.listWidth + LAYOUT.gutter * 2,
          right: detailOpen ? LAYOUT.detailWidth + LAYOUT.gutter * 2 : LAYOUT.gutter,
        }}
      >
        <EmergencyBanner />
      </div>

      <motion.aside
        aria-label="Live events"
        initial={{ opacity: 0, x: -16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ ...spring.panel, delay: delay(1) }}
        className="glass absolute top-[72px] bottom-[60px] left-gutter z-10 flex flex-col overflow-hidden rounded-xl"
        style={{ width: LAYOUT.listWidth }}
      >
        <LivePanel className="flex-1" />
      </motion.aside>

      <AnimatePresence>
        {detailOpen && (
          <motion.aside
            key="detail"
            aria-label="Event details"
            initial={{ opacity: 0, x: 28, scale: 0.985 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 20, scale: 0.99, transition: { duration: 0.18 } }}
            transition={spring.panel}
            className="glass absolute top-[72px] right-gutter bottom-gutter z-10 flex flex-col overflow-hidden rounded-xl"
            style={{ width: LAYOUT.detailWidth }}
          >
            <DetailPanelContent />
          </motion.aside>
        )}
      </AnimatePresence>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...spring.panel, delay: delay(2) }}
        className="absolute bottom-gutter left-gutter z-10"
      >
        <AttributionBar />
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{
          opacity: 1,
          y: 0,
          right: detailOpen ? LAYOUT.detailWidth + LAYOUT.gutter * 2 : LAYOUT.gutter,
        }}
        transition={{ ...spring.panel, delay: delay(3) }}
        className="absolute bottom-gutter z-10 flex items-end gap-3"
        style={{ right: LAYOUT.gutter }}
      >
        <Legend forceCollapsed={detailOpen} />
        <GlobeControls />
      </motion.div>
    </>
  );
}
