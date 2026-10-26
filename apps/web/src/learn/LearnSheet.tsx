import { ExternalLink, LayoutGrid, X } from 'lucide-react';
import { Suspense, createElement, lazy, useEffect, type ComponentType } from 'react';
import { useAppStore } from '../state/store';
import { HazardGlyph } from '../components/ui/HazardGlyph';
import { IconButton } from '../components/ui/IconButton';
import { Skeleton } from '../components/ui/Skeleton';
import { QuickCheck } from './kit';
import { markVisited } from './progress';
import { LearnDialog } from './LearnDialog';
import { hazardLabel } from './meta';
import { LEARN_MODULES, learnModule } from './registry';
import type { LearnModuleProps } from './types';

/** Each module's interactive part, created once so React never sees a new component type. */
const COMPONENTS = new Map<string, ComponentType<LearnModuleProps>>(
  LEARN_MODULES.map((m) => [m.id, lazy(m.load)]),
);

export function LearnSheet() {
  const learn = useAppStore((s) => s.learn);
  const closeLearn = useAppStore((s) => s.closeLearn);
  const setLearnHubOpen = useAppStore((s) => s.setLearnHubOpen);
  const def = learn ? learnModule(learn.moduleId) : undefined;
  const Component = def ? COMPONENTS.get(def.id) : undefined;

  useEffect(() => {
    if (def) markVisited(def.id);
  }, [def]);

  const meta = def ? hazardLabel(def) : null;

  return (
    <LearnDialog
      open={def != null}
      onClose={closeLearn}
      label={def ? `Learn: ${def.title}` : 'Learn'}
    >
      {def && meta && Component && (
        <>
          <header className="hairline-b flex shrink-0 items-center justify-between gap-3 px-5 py-3.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-surface-raised py-1 pr-2.5 pl-2 text-xs font-medium text-ink-2 shadow-hairline">
                <HazardGlyph glyph={meta.glyph} color={meta.color} className="size-3.5" />
                {meta.label}
              </span>
              <h2 className="truncate text-md font-semibold tracking-tight text-ink">
                {def.title}
              </h2>
              <span className="hidden text-xs text-ink-3 sm:inline">{def.minutes} min</span>
            </div>
            <div className="flex items-center gap-1">
              <IconButton label="All topics" onClick={() => setLearnHubOpen(true)}>
                <LayoutGrid className="size-4" />
              </IconButton>
              <IconButton label="Close" shortcut="Esc" onClick={closeLearn}>
                <X className="size-4" />
              </IconButton>
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
            <Suspense fallback={<ModuleSkeleton />}>
              {/* Components come from the module level COMPONENTS map, so their identity is stable across renders. */}
              {createElement(Component, learn?.focus ? { focus: learn.focus } : {})}
            </Suspense>
            {def.quiz && def.quiz.length > 0 && (
              <div className="mt-8">
                <QuickCheck moduleId={def.id} questions={def.quiz} />
              </div>
            )}
            <footer className="mt-6 pb-2">
              <p className="label">Sources</p>
              <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
                {def.sources.map((s) => (
                  <li key={s.url}>
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-ink-3 transition-colors hover:text-accent-text"
                    >
                      {s.label}
                      <ExternalLink className="size-3" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            </footer>
          </div>
        </>
      )}
    </LearnDialog>
  );
}

function ModuleSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy>
      <Skeleton className="aspect-video w-full rounded-xl" />
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-4 w-2/3" />
    </div>
  );
}
