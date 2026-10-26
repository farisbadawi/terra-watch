import { Check, X } from 'lucide-react';
import { motion } from 'motion/react';
import { ease } from '../design/motion';
import { useAppStore } from '../state/store';
import { HazardGlyph } from '../components/ui/HazardGlyph';
import { IconButton } from '../components/ui/IconButton';
import { LearnDialog } from './LearnDialog';
import { hazardLabel, LEARN_SECTIONS, learnSection } from './meta';
import { useLearnProgress } from './progress';
import { LEARN_MODULES } from './registry';
import type { LearnModuleDef } from './types';

/** Every interactive explainer in one place, grouped by hazard, with progress. */
export function LearnHub() {
  const open = useAppStore((s) => s.learnHubOpen);
  const setOpen = useAppStore((s) => s.setLearnHubOpen);
  const openLearn = useAppStore((s) => s.openLearn);
  const progress = useLearnProgress();

  const groups = new Map<string, LearnModuleDef[]>(LEARN_SECTIONS.map((sec) => [sec.label, []]));
  for (const m of LEARN_MODULES) groups.get(learnSection(m))?.push(m);
  for (const [key, list] of groups) if (list.length === 0) groups.delete(key);
  const visited = LEARN_MODULES.filter((m) => progress.visited.includes(m.id)).length;

  return (
    <LearnDialog open={open} onClose={() => setOpen(false)} label="Learn about natural hazards">
      <header className="hairline-b flex shrink-0 items-center justify-between gap-3 px-6 py-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-ink">Learn</h2>
          <p className="text-sm text-ink-3">
            Interactive explainers for the scales and science behind every hazard.{' '}
            <span className="num">
              {visited} of {LEARN_MODULES.length}
            </span>{' '}
            explored.
          </p>
        </div>
        <IconButton label="Close" shortcut="Esc" onClick={() => setOpen(false)}>
          <X className="size-4" />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
        {[...groups.entries()].map(([group, modules], gi) => (
          <section key={group} className="mb-7">
            <h3 className="label mb-3">{group}</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map((m, i) => {
                const meta = hazardLabel(m);
                const done = progress.visited.includes(m.id);
                return (
                  <motion.button
                    key={m.id}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, ease: ease.outExpo, delay: 0.03 * (gi * 3 + i) }}
                    onClick={() => openLearn(m.id)}
                    className="group duration-base relative overflow-hidden rounded-xl bg-surface-raised p-4 text-left shadow-hairline transition-[background-color,transform] hover:-translate-y-0.5 hover:bg-hover"
                  >
                    <span
                      aria-hidden
                      className="duration-base absolute -top-10 -right-10 size-28 rounded-full opacity-25 blur-2xl transition-opacity group-hover:opacity-45"
                      style={{ background: meta.color }}
                    />
                    <span className="flex items-center justify-between">
                      <HazardGlyph glyph={meta.glyph} color={meta.color} className="size-5" />
                      {done ? (
                        <span className="inline-flex items-center gap-1 text-2xs font-medium text-status-ok">
                          <Check className="size-3" aria-hidden /> Explored
                        </span>
                      ) : (
                        <span className="num text-2xs text-ink-3">{m.minutes} min</span>
                      )}
                    </span>
                    <span className="mt-3 block text-sm font-semibold text-ink">{m.title}</span>
                    <span className="mt-1 block text-xs leading-relaxed text-ink-3">{m.hook}</span>
                  </motion.button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </LearnDialog>
  );
}
