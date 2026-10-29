import { HAZARDS, SEVERITY_DESCRIPTIONS, type HazardEvent } from '@terra/shared';
import { ArrowUpRight, Check, ChevronRight, GraduationCap, Link2, MapPin, X } from 'lucide-react';
import { Fragment, useRef, useState, type ReactNode } from 'react';
import { relativeTime } from '../../../lib/format';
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
import { keepTogether, splitTitle, tidyName } from './text';
import { useTimeFormat } from './useTimeFormat';

/** Height of the bar that stays on top while the panel scrolls (h-15). */
const BAR_PX = 60;

/**
 * The frame shared by every event panel: a hero header in the hazard's color,
 * the body, and the source. Close and Copy link sit in a bar above the
 * scroller, which turns solid and picks up a compact title once the hero
 * title has scrolled away.
 */
export function DetailShell({
  event,
  onClose,
  kicker,
  title,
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
  /**
   * The title as shown, when the panel words it differently (storm reports
   * spell out their place). `hidden` is read only by screen readers, so the
   * heading still names the whole event.
   */
  title?: { hidden: string; shown: string };
  hero?: ReactNode;
  children: ReactNode;
  /** Who the data is from: a short name on screen, the full name on hover. */
  source: { name: string; full: string; linkLabel: string };
  /** Replaces the time line under the title (cyclones show their last position time). */
  when?: ReactNode;
  /**
   * Where it is, in words. `full`: sea and nearest town; `water`: only the
   * sea (when the title already names the town, as USGS quake titles do);
   * `none`: skip (warnings list their counties instead).
   */
  place?: 'full' | 'water' | 'none';
}) {
  const pro = useAppStore((s) => s.mode === 'meteorologist');
  const now = useNow();
  const time = useTimeFormat();
  const meta = HAZARDS[event.hazardType];
  const label = kicker ?? meta.label;
  // The kicker already names the type, so the title starts where it stops repeating it.
  const split = splitTitle(event.title, [label, meta.label]);
  const hidden = title?.hidden ?? split.prefix;
  const shown = title?.shown ?? keepTogether(tidyName(split.rest));

  const scroller = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const [compact, setCompact] = useState(false);
  const onScroll = () => {
    const el = scroller.current;
    const h = heading.current;
    if (!el || !h) return;
    setScrolled(el.scrollTop > 1);
    setCompact(h.getBoundingClientRect().bottom - el.getBoundingClientRect().top < BAR_PX);
  };

  const [copied, setCopied] = useState(false);
  const copyLink = () => {
    const url = new URL(location.href);
    url.searchParams.set('event', event.id);
    // The title rides along, so a link that outlives its event can still find its successor.
    url.searchParams.set('title', event.title);
    void navigator.clipboard?.writeText(url.toString()).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <article aria-labelledby="event-title" className="relative flex min-h-0 flex-1 flex-col">
      <div
        className={cn(
          'absolute inset-x-0 top-0 z-10 flex h-15 items-center gap-3 pr-3 pl-5',
          !scrolled && 'pointer-events-none',
        )}
      >
        <div
          aria-hidden
          className={cn(
            'duration-base absolute inset-0 border-b border-line bg-surface-strong backdrop-blur-xl transition-opacity ease-standard',
            scrolled ? 'opacity-100' : 'opacity-0',
          )}
          style={{
            backgroundImage: `linear-gradient(color-mix(in oklab, var(${meta.colorToken}) 8%, transparent), color-mix(in oklab, var(${meta.colorToken}) 8%, transparent))`,
          }}
        />
        <div
          aria-hidden
          className={cn(
            'duration-base relative flex min-w-0 flex-1 items-center gap-2.5 transition-[opacity,translate] ease-standard',
            compact ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0',
          )}
        >
          <HazardBadge meta={meta} glyph={glyphFor(event)} size="md" />
          <span className="min-w-0">
            <span className="block truncate text-xs text-ink-3">{label}</span>
            <span className="block truncate text-sm font-semibold text-ink">{shown}</span>
          </span>
        </div>
        <div className="pointer-events-auto relative ml-auto flex shrink-0 items-center gap-0.5">
          <IconButton
            label={copied ? 'Link copied' : 'Copy link to this event'}
            onClick={copyLink}
            size="sm"
            tooltipSide="bottom"
          >
            {copied ? <Check className="size-4" /> : <Link2 className="size-4" />}
          </IconButton>
          <IconButton label="Close" shortcut="Esc" onClick={onClose} size="sm" tooltipSide="left">
            <X className="size-4" />
          </IconButton>
        </div>
      </div>

      <div
        ref={scroller}
        data-scroller
        onScroll={onScroll}
        className="min-h-0 flex-1 scroll-pt-16 overflow-y-auto overscroll-contain"
      >
        <header
          className="relative px-5 pt-5 pb-5"
          style={{
            background: `linear-gradient(180deg, color-mix(in oklab, var(${meta.colorToken}) 16%, transparent), transparent)`,
          }}
        >
          <div className="flex">
            <HazardBadge meta={meta} glyph={glyphFor(event)} size="lg" />
          </div>
          <p className="mt-4 text-sm font-medium text-ink-2">{label}</p>
          <h2
            ref={heading}
            id="event-title"
            className="mt-0.5 text-xl font-semibold tracking-tight text-balance text-ink"
          >
            {hidden && <span className="sr-only">{hidden}</span>}
            {shown}
          </h2>
          <p className="num mt-1.5 text-sm text-ink-3">
            {when ?? (
              <>
                {relativeTime(event.startTime, now)} · {time(event.startTime)}
              </>
            )}
          </p>
          {place !== 'none' && <LocationLine event={event} mode={place} pro={pro} />}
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
        <span className="min-w-0 truncate">
          Source:{' '}
          <abbr title={source.full} className="cursor-help font-medium text-ink-2 no-underline">
            {source.name}
          </abbr>
        </span>
        <a
          href={event.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="-mr-2 inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 font-medium text-ink-2 transition-colors hover:bg-hover hover:text-ink"
        >
          {source.linkLabel}
          <ArrowUpRight className="size-3.5" aria-hidden />
        </a>
      </footer>
    </article>
  );
}

export interface Stat {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  /** A quieter line under the value, such as the same wind in mph. */
  sub?: ReactNode;
  /** `hero` for the one number the panel leads with, `xl` for those beside it. */
  size?: 'hero' | 'xl';
}

/**
 * Headline readouts side by side. Labels share the top line and values share
 * a baseline however large each value is; the last column takes what is left
 * and wraps.
 */
export function Stats({ items, className }: { items: Stat[]; className?: string }) {
  return (
    <dl
      className={cn('mt-5 grid items-baseline gap-x-6', className)}
      style={{
        gridTemplateColumns: items
          .map((_, i) => (i === items.length - 1 ? 'minmax(0, 1fr)' : 'auto'))
          .join(' '),
      }}
    >
      {items.map((s, i) => (
        <Fragment key={i}>
          <dt className="label" style={{ gridColumn: i + 1, gridRow: 1 }}>
            {s.label}
          </dt>
          <dd
            className="mt-1 flex flex-wrap items-baseline gap-x-1.5"
            style={{ gridColumn: i + 1, gridRow: 2 }}
          >
            <span
              className={cn(
                'num font-semibold text-ink',
                s.size === 'xl' ? 'text-xl tracking-tight' : 'text-hero tracking-tightest',
              )}
            >
              {s.value}
            </span>
            {s.unit && <span className="num text-sm text-ink-3">{s.unit}</span>}
          </dd>
          {s.sub && (
            <dd className="num mt-1 text-xs text-ink-3" style={{ gridColumn: i + 1, gridRow: 3 }}>
              {s.sub}
            </dd>
          )}
        </Fragment>
      ))}
    </dl>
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

export function Fact({
  label,
  value,
  hint,
  sub,
}: {
  label: string;
  value: ReactNode;
  /** The unit, right after the value. */
  hint?: string;
  /** A quieter second line, such as the value in other units. */
  sub?: ReactNode;
}) {
  return (
    <div className="rounded-lg bg-surface-raised px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--color-line)]">
      <p className="label">{label}</p>
      <p className="num mt-1 text-lg leading-6 font-semibold text-ink">
        {value}
        {hint && <span className="ml-1 text-xs font-normal text-ink-3">{hint}</span>}
      </p>
      {sub && <p className="num mt-0.5 text-xs text-ink-3">{sub}</p>}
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
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 text-xs">
      {rows.map(([label, value, hint]) => (
        <div key={label} className="hairline-b contents">
          <dt className="py-1.5 whitespace-nowrap text-ink-3" title={hint}>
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
        {keepTogether(parts.join(', '))}
        {pro && (
          <span className="num text-ink-3">
            {parts.length ? ' · ' : ''}
            <span className="whitespace-nowrap">{coordinates(lat, lon)}</span>
          </span>
        )}
      </span>
    </p>
  );
}
