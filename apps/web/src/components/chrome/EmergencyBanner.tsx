import { isAlert, type AlertEvent } from '@terra/shared';
import { ChevronRight, Siren } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useRef } from 'react';
import { spring } from '../../design/motion';
import { useAllEvents } from '../../data/queries';
import { useNow } from '../../lib/hooks';
import { significance } from '../../lib/hazardFormat';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';

/**
 * A single pill under the top bar while tornado warnings or emergencies are in
 * effect. Emergencies always show, whatever the toggles say. Clicking steps
 * through the warnings, most significant first.
 */
export function EmergencyBanner({ className }: { className?: string }) {
  const all = useAllEvents();
  const now = useNow(30_000);
  const tornadoesOn = useAppStore((s) => s.layers.groups.tornadoes && s.layers.warnings);
  const select = useAppStore((s) => s.select);
  const selectedId = useAppStore((s) => s.selectedId);
  const cursor = useRef(0);

  const { emergencies, tornado } = useMemo(() => {
    const active = all.filter(
      (e): e is AlertEvent =>
        isAlert(e) &&
        e.details.alertType === 'warning' &&
        Date.parse(e.details.ends ?? e.details.expires) > now,
    );
    const rank = (list: AlertEvent[]) =>
      list.sort((a, b) => significance(b, now) - significance(a, now));
    return {
      emergencies: rank(active.filter((e) => e.details.emergency)),
      tornado: rank(active.filter((e) => e.details.event === 'Tornado Warning')),
    };
  }, [all, now]);

  const emergency = emergencies.length > 0;
  const list = emergency ? emergencies : tornadoesOn ? tornado : [];
  const show = list.length > 0;

  const label = emergency
    ? emergencies.length === 1
      ? `${emergencies[0]!.details.event.startsWith('Flash') ? 'Flash flood' : 'Tornado'} emergency: ${shortArea(emergencies[0]!.details.areaDesc)}`
      : `${emergencies.length} emergencies in effect`
    : `${tornado.length} tornado ${tornado.length === 1 ? 'warning' : 'warnings'} in effect`;
  const pds = !emergency && tornado.some((e) => e.details.pds);

  const step = () => {
    const at = list.findIndex((e) => e.id === selectedId);
    cursor.current = at === -1 ? 0 : (at + 1) % list.length;
    const target = list[cursor.current];
    if (target) select(target.id, { fly: true });
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="banner"
          initial={{ opacity: 0, y: -8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.98 }}
          transition={spring.panel}
          className={cn('pointer-events-auto', className)}
          role="status"
          aria-live={emergency ? 'assertive' : 'polite'}
        >
          <button
            type="button"
            onClick={step}
            className={cn(
              'group glass-strong flex h-9 items-center gap-2 rounded-full pr-2.5 pl-2 text-sm font-medium text-ink transition-transform active:scale-[0.98]',
            )}
            style={{
              boxShadow: emergency
                ? 'inset 0 0 0 1.5px #ff4dd8, 0 0 24px -4px color-mix(in oklab, #ff4dd8 70%, transparent)'
                : 'inset 0 0 0 1px color-mix(in oklab, var(--color-hazard-tornado) 55%, transparent), 0 0 18px -6px var(--color-hazard-tornado)',
            }}
          >
            <span
              className="relative flex size-6 items-center justify-center rounded-full"
              style={{
                background: emergency
                  ? '#ff4dd8'
                  : 'color-mix(in oklab, var(--color-hazard-tornado) 28%, transparent)',
              }}
            >
              <span
                className="absolute inset-0 rounded-full motion-safe:animate-ping"
                style={{
                  background: emergency ? '#ff4dd8' : 'var(--color-hazard-tornado)',
                  opacity: 0.35,
                }}
                aria-hidden
              />
              <Siren
                className={cn('relative size-3.5', emergency ? 'text-[#1a0016]' : 'text-ink')}
                aria-hidden
              />
            </span>
            <span className="num max-w-[60vw] truncate">{label}</span>
            {pds && (
              <span className="rounded-full bg-status-warn/18 px-1.5 py-0.5 text-2xs font-semibold text-status-warn uppercase">
                PDS
              </span>
            )}
            <span className="flex items-center text-xs text-ink-3 group-hover:text-ink-2">
              {list.length > 1 ? 'Next' : 'View'}
              <ChevronRight
                className="size-3.5 transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </span>
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function shortArea(areaDesc: string): string {
  const first = areaDesc.split(';')[0]?.trim() ?? areaDesc;
  return first.length > 40 ? `${first.slice(0, 38)}…` : first;
}
