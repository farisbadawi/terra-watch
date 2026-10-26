import { HAZARDS, SEVERITY_DESCRIPTIONS, type HazardEvent } from '@terra/shared';
import { ArrowUpRight, BookOpen, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { localTime, relativeTime, utcTime } from '../../../lib/format';
import { useNow } from '../../../lib/hooks';
import { moduleForConcept } from '../../../learn/registry';
import type { ConceptKey } from '../../../learn/types';
import { useAppStore } from '../../../state/store';
import { cn } from '../../ui/cn';
import { HazardGlyph } from '../../ui/HazardGlyph';
import { IconButton } from '../../ui/IconButton';
import { SeverityMeter } from '../../ui/SeverityMeter';

/** The frame shared by every event panel: hazard chip, title, time, severity, body, and source. */
export function DetailShell({
  event,
  onClose,
  kicker,
  hero,
  children,
  source,
}: {
  event: HazardEvent;
  onClose: () => void;
  /** Overrides the hazard label in the chip, e.g. "Tornado Warning". */
  kicker?: string;
  hero?: ReactNode;
  children: ReactNode;
  source: { label: string; linkLabel: string };
}) {
  const mode = useAppStore((s) => s.mode);
  const now = useNow();
  const meta = HAZARDS[event.hazardType];
  return (
    <article aria-labelledby="event-title" className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-2 px-5 pt-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-raised py-1 pr-2.5 pl-2 text-xs font-medium text-ink-2 shadow-hairline">
          <HazardGlyph glyph={meta.glyph} color={`var(${meta.colorToken})`} className="size-3.5" />
          {kicker ?? meta.label}
        </span>
        <IconButton label="Close" shortcut="Esc" onClick={onClose} size="sm" tooltipSide="left">
          <X className="size-4" />
        </IconButton>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pt-3 pb-5">
        <h2 id="event-title" className="text-lg font-semibold tracking-tight text-balance text-ink">
          {event.title}
        </h2>
        <p className="num mt-1 text-xs text-ink-3">
          {relativeTime(event.startTime, now)} ·{' '}
          {mode === 'meteorologist' ? utcTime(event.startTime) : localTime(event.startTime)}
        </p>
        {hero}
        <div className="mt-3">
          <SeverityMeter severity={event.severity} />
        </div>
        <p className="mt-1.5 text-xs text-ink-3">{SEVERITY_DESCRIPTIONS[event.severity]}</p>
        {children}
        <footer className="hairline-t mt-6 flex flex-wrap items-center justify-between gap-2 pt-4 text-xs text-ink-3">
          <span>Source: {source.label}</span>
          <a
            href={event.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-ink-2 transition-colors hover:text-accent-text"
          >
            {source.linkLabel}
            <ArrowUpRight className="size-3.5" aria-hidden />
          </a>
        </footer>
      </div>
    </article>
  );
}

export function Section({
  title,
  children,
  aside,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="mt-6">
      <div className="flex items-center justify-between gap-2">
        <h3 className="label">{title}</h3>
        {aside}
      </div>
      <div className="mt-2 text-sm leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

export function Fact({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-md bg-surface-raised px-3 py-2.5 shadow-hairline">
      <p className="label">{label}</p>
      <p className="num mt-1 text-md font-semibold text-ink">
        {value}
        {hint && <span className="ml-1 text-xs font-normal text-ink-3">{hint}</span>}
      </p>
    </div>
  );
}

export function ProductLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-0.5 font-medium text-ink-2 hover:text-accent-text"
    >
      {children}
      <ArrowUpRight className="size-3" aria-hidden />
    </a>
  );
}

export function Tag({
  children,
  tone = 'neutral',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'warn' | 'critical' | 'accent';
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-semibold tracking-wide uppercase',
        tone === 'neutral' && 'bg-surface-raised text-ink-2 shadow-hairline',
        tone === 'warn' && 'bg-status-warn/15 text-status-warn',
        tone === 'critical' && 'bg-status-critical/18 text-status-critical',
        tone === 'accent' && 'bg-accent-soft text-accent-text',
      )}
    >
      {children}
    </span>
  );
}

/** Data table rows for Meteorologist mode. */
export function DataRows({ rows }: { rows: Array<[string, ReactNode, string?]> }) {
  return (
    <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 text-xs">
      {rows.map(([label, value, hint]) => (
        <div key={label} className="hairline-b contents">
          <dt className="py-1.5 text-ink-3" title={hint}>
            {label}
          </dt>
          <dd className="num py-1.5 text-right text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** "Learn" doorways into the interactive explainers. Only modules that exist are shown. */
export function LearnLinks({
  items,
}: {
  items: Array<{ concept: ConceptKey; focus?: string; label: string }>;
}) {
  const openLearn = useAppStore((s) => s.openLearn);
  const available = items.filter((i) => moduleForConcept(i.concept));
  if (available.length === 0) return null;
  return (
    <Section title="Learn">
      <div className="flex flex-wrap gap-2">
        {available.map((i) => (
          <button
            key={`${i.concept}-${i.focus ?? ''}`}
            type="button"
            onClick={() => {
              const def = moduleForConcept(i.concept);
              if (def) openLearn(def.id, i.focus);
            }}
            className="group inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent-text shadow-[inset_0_0_0_1px_var(--color-accent-line)] transition-colors hover:bg-accent/20"
          >
            <BookOpen className="size-3.5" aria-hidden />
            {i.label}
          </button>
        ))}
      </div>
    </Section>
  );
}
