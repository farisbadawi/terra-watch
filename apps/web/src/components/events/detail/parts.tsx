import { HAZARDS, SEVERITY_DESCRIPTIONS, type HazardEvent } from '@terra/shared';
import { ArrowUpRight, Check, ChevronRight, GraduationCap, Link2, MapPin, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { localTime, relativeTime, utcTime } from '../../../lib/format';
import { useNow } from '../../../lib/hooks';
import { coordinates, describeLocation } from '../../../lib/location';
import { useReverseGeocode } from '../../../data/queries';
import { moduleForConcept } from '../../../learn/registry';
import type { ConceptKey } from '../../../learn/types';
import { useAppStore } from '../../../state/store';
import { cn } from '../../ui/cn';
import { HazardBadge } from '../../ui/HazardGlyph';
import { glyphFor } from '../../../lib/hazardFormat';
import { IconButton } from '../../ui/IconButton';
import { SeverityMeter } from '../../ui/SeverityMeter';

/** The frame shared by every event panel: a hero header in the hazard's color, the body, and the source. */
export function DetailShell({
  event,
  onClose,
  kicker,
  hero,
  children,
  source,
  when,
  place = 'full',
}: {
  event: HazardEvent;
  onClose: () => void;
  /** Overrides the hazard label above the title, e.g. "Tornado Warning". */
  kicker?: string;
  hero?: ReactNode;
  children: ReactNode;
  source: { label: string; linkLabel: string };
  /** Replaces the time line under the title (cyclones show their last position time). */
  when?: ReactNode;
  /**
   * Where it is, in words. `full`: sea and nearest town; `water`: only the
   * sea (when the title already names the town, as USGS quake titles do);
   * `none`: skip (warnings list their counties instead).
   */
  place?: 'full' | 'water' | 'none';
}) {
  const mode = useAppStore((s) => s.mode);
  const now = useNow();
  const meta = HAZARDS[event.hazardType];
  const [copied, setCopied] = useState(false);
  const copyLink = () => {
    const url = new URL(location.href);
    url.searchParams.set('event', event.id);
    void navigator.clipboard?.writeText(url.toString()).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };
  return (
    <article aria-labelledby="event-title" className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <header
          className="relative px-5 pt-5 pb-5"
          style={{
            background: `linear-gradient(180deg, color-mix(in oklab, var(${meta.colorToken}) 16%, transparent), transparent)`,
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <HazardBadge meta={meta} glyph={glyphFor(event)} size="lg" />
            <div className="flex items-center gap-0.5">
              <IconButton
                label={copied ? 'Link copied' : 'Copy link to this event'}
                onClick={copyLink}
                size="sm"
                tooltipSide="bottom"
              >
                {copied ? <Check className="size-4" /> : <Link2 className="size-4" />}
              </IconButton>
              <IconButton
                label="Close"
                shortcut="Esc"
                onClick={onClose}
                size="sm"
                tooltipSide="left"
              >
                <X className="size-4" />
              </IconButton>
            </div>
          </div>
          <p className="mt-4 text-sm font-medium text-ink-2">{kicker ?? meta.label}</p>
          <h2
            id="event-title"
            className="mt-0.5 text-xl font-semibold tracking-tight text-balance text-ink"
          >
            {event.title}
          </h2>
          <p className="num mt-1.5 text-sm text-ink-3">
            {when ?? (
              <>
                {relativeTime(event.startTime, now)} ·{' '}
                {mode === 'meteorologist' ? utcTime(event.startTime) : localTime(event.startTime)}
              </>
            )}
          </p>
          {place !== 'none' && (
            <LocationLine event={event} mode={place} pro={mode === 'meteorologist'} />
          )}
        </header>
        <div className="px-5 pb-6">
          {hero}
          <div className="mt-5 rounded-lg bg-surface-raised p-3 shadow-[inset_0_0_0_1px_var(--color-line)]">
            <SeverityMeter severity={event.severity} />
            <p className="mt-2 text-sm text-ink-2">{SEVERITY_DESCRIPTIONS[event.severity]}</p>
          </div>
          {children}
        </div>
      </div>
      <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-line px-5 py-3 text-xs text-ink-3">
        <span className="truncate">Source: {source.label}</span>
        <a
          href={event.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
        >
          {source.linkLabel}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      </footer>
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
    <section className="mt-7">
      <div className="flex items-center justify-between gap-2">
        <h3 className="eyebrow">{title}</h3>
        {aside}
      </div>
      <div className="mt-2 text-sm leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

export function Fact({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="rounded-lg bg-surface-raised px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--color-line)]">
      <p className="label">{label}</p>
      <p className="num mt-1 text-lg leading-6 font-semibold text-ink">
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
      className="inline-flex items-center gap-0.5 font-medium text-ink-2 underline-offset-2 hover:text-ink hover:underline"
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
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium',
        tone === 'neutral' &&
          'bg-surface-raised text-ink-2 shadow-[inset_0_0_0_1px_var(--color-line)]',
        tone === 'accent' &&
          'bg-surface-raised text-ink shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
        tone === 'warn' &&
          'bg-[color-mix(in_oklab,var(--color-status-warn)_14%,transparent)] text-status-warn',
        tone === 'critical' &&
          'bg-[color-mix(in_oklab,var(--color-status-critical)_16%,transparent)] text-status-critical',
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
    <Section title="Understand it">
      <div className="flex flex-col gap-1.5">
        {available.map((i) => {
          const def = moduleForConcept(i.concept)!;
          return (
            <button
              key={`${i.concept}-${i.focus ?? ''}`}
              type="button"
              onClick={() => openLearn(def.id, i.focus)}
              className="group duration-fast flex items-center gap-3 rounded-lg bg-surface-raised px-3 py-2.5 text-left shadow-[inset_0_0_0_1px_var(--color-line)] transition-colors hover:bg-hover"
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-active text-ink">
                <GraduationCap className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">{i.label}</span>
                <span className="block text-xs text-ink-3">Interactive · {def.minutes} min</span>
              </span>
              <ChevronRight
                className="size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5"
                aria-hidden
              />
            </button>
          );
        })}
      </div>
    </Section>
  );
}

/** Where the event is: the sea it is over and the nearest notable town, plus coordinates for forecasters. */
function LocationLine({
  event,
  mode,
  pro,
}: {
  event: HazardEvent;
  mode: 'full' | 'water';
  pro: boolean;
}) {
  const [lon, lat] = event.anchor;
  const r = useReverseGeocode(lat, lon);
  const words = r.data
    ? describeLocation(r.data, {
        overWater: event.hazardType === 'tropical-cyclone' ? 'Over the' : 'In the',
      })
    : null;
  const parts = [words?.water, mode === 'full' ? words?.nearby : null].filter(Boolean) as string[];
  if (!parts.length && !pro) return null;
  return (
    <p className="mt-3 flex items-start gap-1.5 text-sm text-ink-2">
      <MapPin className="mt-0.5 size-3.5 shrink-0 text-ink-3" aria-hidden />
      <span>
        {parts.join(', ')}
        {pro && (
          <span className="num text-ink-3">
            {parts.length ? ' · ' : ''}
            {coordinates(lat, lon)}
          </span>
        )}
      </span>
    </p>
  );
}
