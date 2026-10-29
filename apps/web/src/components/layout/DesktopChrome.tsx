import { AnimatePresence, motion } from 'motion/react';
import { intro, spring } from '../../design/motion';
import { usePrefersReducedMotion } from '../../lib/hooks';
import { useAppStore } from '../../state/store';
import { EmergencyBanner } from '../chrome/EmergencyBanner';
import { MapControls } from '../chrome/MapControls';
import { MapCredits } from '../chrome/MapCredits';
import { NavigationHint } from '../chrome/NavigationHint';
import { SurfaceSwitch } from '../chrome/SurfaceSwitch';
import { WeatherTimeline } from '../map/WeatherTimeline';
import { Toolbar } from '../chrome/Toolbar';
import { DetailPanelContent } from '../events/DetailPanelContent';
import { LAYOUT } from '../globe/useGlobeInsets';
import { Sidebar } from '../sidebar/Sidebar';
import { useStormCheck } from '../stormcheck/store';

export function DesktopChrome() {
  const detailOpen = useAppStore((s) => s.selectedId != null);
  const surface = useAppStore((s) => s.surface);
  const weather = useAppStore((s) => s.weather);
  const reduced = usePrefersReducedMotion();
  const delay = (i: number) => (reduced ? 0 : intro.chromeDelay + i * intro.chromeStagger);
  // The storm check panel takes the same slot as the event panel.
  const stormOpen = useStormCheck((s) => s.open);
  const right = detailOpen || stormOpen ? LAYOUT.detailWidth + LAYOUT.gutter * 2 : LAYOUT.gutter;

  return (
    <>
      <motion.aside
        aria-label="Hazards and events"
        initial={{ opacity: 0, x: -14 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ ...spring.panel, delay: delay(0) }}
        className="glass absolute top-gutter bottom-gutter left-gutter z-10 overflow-hidden rounded-2xl"
        style={{ width: LAYOUT.listWidth }}
      >
        <Sidebar />
      </motion.aside>

      <div className="pointer-events-none absolute top-gutter right-gutter z-20">
        <Toolbar />
      </div>

      <div
        className="pointer-events-none absolute top-gutter z-20 flex flex-col items-center gap-2"
        style={{ left: LAYOUT.listWidth + LAYOUT.gutter * 2, right: 360 }}
      >
        <SurfaceSwitch />
        <EmergencyBanner />
      </div>

      <AnimatePresence>
        {detailOpen && (
          <motion.aside
            key="detail"
            aria-label="Event details"
            initial={{ opacity: 0, x: 24, scale: 0.99 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 16, scale: 0.995, transition: { duration: 0.16 } }}
            transition={spring.panel}
            className="glass absolute right-gutter bottom-gutter z-10 flex flex-col overflow-hidden rounded-2xl"
            style={{ width: LAYOUT.detailWidth, top: LAYOUT.topbar + LAYOUT.gutter }}
          >
            <DetailPanelContent />
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Bottom middle, above the credit line (which runs along the very bottom) and clear of
          the map controls on the right; the hint gives way when the room gets narrow. */}
      <div
        className="@container pointer-events-none absolute z-10 flex justify-center"
        style={{
          left: LAYOUT.listWidth + LAYOUT.gutter * 2,
          right: right + 64,
          bottom: LAYOUT.gutter + 30,
        }}
      >
        {surface === 'map' && weather ? (
          <WeatherTimeline />
        ) : (
          <NavigationHint className="@max-[640px]:hidden" />
        )}
      </div>

      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0, right }}
        transition={{ ...spring.panel, delay: delay(2) }}
        // The box is as wide as the credit line; only the controls themselves take clicks.
        className="pointer-events-none absolute bottom-gutter z-10 flex flex-col items-end gap-2 *:pointer-events-auto"
        style={{ right }}
      >
        <MapControls />
        <MapCredits />
      </motion.div>
    </>
  );
}
