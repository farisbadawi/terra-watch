import { ChevronDown, ChevronRight, GraduationCap } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { learnModule } from '../../learn/registry';
import { useAppStore } from '../../state/store';
import { cn } from '../ui/cn';
import type { Lesson } from './copy';

/** One rung's card: a timescale, a title, its products, then the lesson. */
export function Card({
  id,
  step,
  scale,
  title,
  aside,
  children,
}: {
  id: string;
  step?: number | undefined;
  scale: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-4 rounded-xl bg-surface-raised p-4 shadow-hairline"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="label num">{step ? `${step} · ${scale}` : scale}</p>
          <h3 id={`${id}-title`} className="mt-0.5 text-md font-semibold tracking-tight text-ink">
            {title}
          </h3>
        </div>
        {aside}
      </div>
      <div className="mt-3 flex flex-col gap-3">{children}</div>
    </section>
  );
}

/** "What it is" and "How forecasters use it", folded away until asked for. */
export function Teach({ lesson, children }: { lesson: Lesson; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="border-t border-line pt-2">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="group -mx-1 flex w-[calc(100%+8px)] items-center justify-between gap-2 rounded-md px-1 py-1 text-left text-sm font-medium text-ink-2 transition-colors hover:text-ink"
      >
        How forecasters use this
        <ChevronDown
          className={cn(
            'duration-base size-4 text-ink-3 transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden
        />
      </button>
      <div id={id} hidden={!open} className="pt-1 pb-1 text-sm leading-relaxed text-ink-2">
        <p>{lesson.what}</p>
        <p className="mt-2">{lesson.how}</p>
        {children}
      </div>
    </div>
  );
}

/** A doorway into a Learn module, opened on the value that matters here. */
export function LearnLink({
  moduleId,
  focus,
  label,
}: {
  moduleId: string;
  focus?: string | undefined;
  label: string;
}) {
  const openLearn = useAppStore((s) => s.openLearn);
  const def = learnModule(moduleId);
  if (!def) return null;
  return (
    <button
      type="button"
      onClick={() => openLearn(def.id, focus)}
      className="group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left shadow-hairline transition-colors hover:bg-hover"
    >
      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-active text-ink">
        <GraduationCap className="size-3.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink">{label}</span>
      <span className="num shrink-0 text-xs text-ink-3">{def.minutes} min</span>
      <ChevronRight
        className="size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </button>
  );
}

export function LearnRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <p className="label">Learn more</p>
      {children}
    </div>
  );
}

/** What to do at this level, always visible. */
export function Action({ children }: { children: ReactNode }) {
  return (
    <p className="text-sm leading-relaxed text-ink-2">
      <span className="font-semibold text-ink">What to do: </span>
      {children}
    </p>
  );
}

/** A quiet line for "nothing here right now". */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-ink-3">{children}</p>;
}

/** A small rounded tag; `color` adds a dot, so meaning never rests on the tint alone. */
export function Chip({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-raised px-2 py-0.5 text-xs font-medium text-ink-2 shadow-hairline">
      {color && (
        <span className="size-1.5 rounded-full" style={{ background: color }} aria-hidden />
      )}
      {children}
    </span>
  );
}
