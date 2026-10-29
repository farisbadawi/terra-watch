import { HAZARDS, type HazardEvent, type HazardGroup, type Place } from '@terra/shared';
import {
  BookOpen,
  Compass,
  Globe2,
  Layers,
  MapPin,
  Moon,
  Search,
  Sun,
  Activity,
  Clock,
  CloudLightning,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { ease } from '../../design/motion';
import { useAllEvents, usePlaces } from '../../data/queries';
import { globeController } from '../../globe/controller';
import { chipFor, digest, significance, subtitleFor } from '../../lib/hazardFormat';
import { initialView } from '../../lib/region';
import { useDialogFocus } from '../../learn/useDialogFocus';
import { LEARN_MODULES } from '../../learn/registry';
import { useAppStore, type ProLayer } from '../../state/store';
import { openStormCheck } from '../stormcheck/store';
import { cn } from '../ui/cn';
import { HazardGlyph } from '../ui/HazardGlyph';
import { Kbd } from '../ui/Kbd';

interface Item {
  id: string;
  section: 'Suggested' | 'Places' | 'Events' | 'Layers' | 'Learn' | 'Actions';
  title: string;
  subtitle?: string;
  icon: ReactNode;
  /** Extra words that should match, e.g. "hurricane" for cyclones. */
  keywords?: string;
  right?: ReactNode;
  run: () => void;
}

const SECTION_ORDER: Item['section'][] = [
  'Suggested',
  'Places',
  'Events',
  'Layers',
  'Learn',
  'Actions',
];

const GROUP_COPY: Record<
  HazardGroup,
  { label: string; hazard: keyof typeof HAZARDS; keywords: string }
> = {
  earthquakes: { label: 'Earthquakes', hazard: 'earthquake', keywords: 'quake seismic usgs' },
  tornadoes: {
    label: 'Tornadoes and severe storms',
    hazard: 'tornado',
    keywords: 'tornado hail wind severe thunderstorm',
  },
  storms: {
    label: 'Tropical cyclones',
    hazard: 'tropical-cyclone',
    keywords: 'hurricane typhoon cyclone tropical storm',
  },
  fires: { label: 'Wildfires', hazard: 'wildfire', keywords: 'fire wildfire firms smoke' },
  volcanoes: { label: 'Volcanoes', hazard: 'volcano', keywords: 'volcano eruption ash' },
  floods: { label: 'Floods', hazard: 'flood', keywords: 'flood flash rain' },
  other: { label: 'Other events', hazard: 'other', keywords: 'ice dust drought landslide snow' },
};

const PRO_LAYERS: Array<{ key: ProLayer; label: string; keywords: string }> = [
  { key: 'warnings', label: 'NWS warnings', keywords: 'warning polygon tornado severe' },
  { key: 'watches', label: 'NWS watches', keywords: 'watch' },
  { key: 'stormReports', label: 'SPC storm reports', keywords: 'reports lsr tornado hail wind' },
  { key: 'detections', label: 'FIRMS fire detections', keywords: 'viirs hotspots satellite fire' },
  {
    key: 'outlook',
    label: 'SPC Day 1 outlook',
    keywords: 'convective outlook risk enhanced moderate high slight marginal',
  },
  { key: 'mesoscale', label: 'SPC mesoscale discussions', keywords: 'md mcd discussion' },
];

/** Lowercase, accents removed, so "sao paulo" finds São Paulo. */
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

function score(item: { title: string; keywords?: string; subtitle?: string }, q: string): number {
  const title = fold(item.title);
  if (title.startsWith(q)) return 4;
  if (title.split(/[\s,:]+/).some((w) => w.startsWith(q))) return 3;
  if (title.includes(q)) return 2;
  const extra = fold(`${item.keywords ?? ''} ${item.subtitle ?? ''}`);
  if (extra.split(/\s+/).some((w) => w.startsWith(q))) return 1.5;
  if (extra.includes(q)) return 1;
  return 0;
}

function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function CommandPalette() {
  const open = useAppStore((s) => s.paletteOpen);
  const setOpen = useAppStore((s) => s.setPaletteOpen);
  // Stable, so the focus trap does not re-run (and steal focus from the input) on every keystroke.
  const close = useCallback(() => setOpen(false), [setOpen]);
  // Let go of focus as soon as it closes, not after the exit animation, so the next key press is a shortcut again.
  useEffect(() => {
    const el = document.activeElement;
    if (!open && el instanceof HTMLElement && el.closest('[data-palette]')) el.blur();
  }, [open]);
  return <AnimatePresence>{open && <PaletteDialog onClose={close} />}</AnimatePresence>;
}

function PaletteDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const q = fold(query.trim());
  const placeQuery = useDebounced(query, 160);
  const places = usePlaces(placeQuery);
  const events = useAllEvents();
  const mode = useAppStore((st) => st.mode);
  const theme = useAppStore((st) => st.theme);
  const liveWindow = useAppStore((st) => st.liveWindow);
  const layerState = useAppStore((st) => st.layers);
  useDialogFocus(ref, onClose, true);
  useEffect(() => inputRef.current?.focus(), []);

  const items = useMemo<Item[]>(() => {
    const s = useAppStore.getState();
    const done = (fn: () => void) => () => {
      onClose();
      fn();
    };
    const eventItem = (e: HazardEvent, section: Item['section']): Item => {
      const meta = HAZARDS[e.hazardType];
      return {
        id: `event-${e.id}`,
        section,
        title: e.title,
        subtitle: subtitleFor(e),
        keywords: `${meta.label} ${chipFor(e).label}`,
        icon: (
          <HazardGlyph glyph={meta.glyph} color={`var(${meta.colorToken})`} className="size-4" />
        ),
        right: <span className="num text-xs text-ink-3">{chipFor(e).text}</span>,
        run: done(() => s.select(e.id, { fly: true })),
      };
    };
    const placeItem = (p: Place): Item => ({
      id: `place-${p.kind}-${p.countryCode}-${p.name}-${p.lat}`,
      section: 'Places',
      title: p.name,
      subtitle: p.kind === 'country' ? 'Country' : [p.admin1, p.country].filter(Boolean).join(', '),
      icon:
        p.kind === 'country' ? (
          <Globe2 className="size-4 text-ink-3" />
        ) : (
          <MapPin className="size-4 text-ink-3" />
        ),
      run: done(() => {
        s.select(null);
        globeController.current?.flyToPlace(p);
      }),
    });
    const onOff = (on: boolean) => (
      <span className={cn('text-xs font-medium', on ? 'text-accent-text' : 'text-ink-3')}>
        {on ? 'On' : 'Off'}
      </span>
    );
    const layers: Item[] = [
      ...(Object.keys(GROUP_COPY) as HazardGroup[]).map((g) => {
        const c = GROUP_COPY[g];
        const meta = HAZARDS[c.hazard];
        const on = layerState.groups[g];
        return {
          id: `group-${g}`,
          section: 'Layers' as const,
          title: `${on ? 'Hide' : 'Show'} ${c.label.toLowerCase()}`,
          keywords: `${c.label} ${c.keywords} layer toggle`,
          icon: (
            <HazardGlyph glyph={meta.glyph} color={`var(${meta.colorToken})`} className="size-4" />
          ),
          right: onOff(on),
          run: done(() => s.toggleGroup(g)),
        };
      }),
      ...PRO_LAYERS.map((l) => {
        const on = layerState[l.key];
        return {
          id: `layer-${l.key}`,
          section: 'Layers' as const,
          title: `${on ? 'Hide' : 'Show'} ${l.label}`,
          keywords: `${l.keywords} layer toggle`,
          icon: <Layers className="size-4 text-ink-3" />,
          right: onOff(on),
          run: done(() => s.setLayer(l.key, !on)),
        };
      }),
    ];
    const learn: Item[] = LEARN_MODULES.map((m) => ({
      id: `learn-${m.id}`,
      section: 'Learn',
      title: m.title,
      subtitle: m.hook,
      keywords: `learn explain ${m.concepts.join(' ')} ${m.hazard}`,
      icon: <BookOpen className="size-4 text-accent-text" />,
      right: <span className="num text-xs text-ink-3">{m.minutes} min</span>,
      run: done(() => s.openLearn(m.id)),
    }));
    const pro = mode === 'meteorologist';
    const storm: Item = {
      id: 'storm-check',
      section: 'Actions',
      title: 'Storm check: is a storm coming?',
      subtitle: 'Outlooks, watches, and warnings for a place, explained',
      keywords:
        'storm thunderstorm tornado severe weather forecast outlook watch warning check rain',
      icon: <CloudLightning className="size-4 text-ink-3" />,
      right: <Kbd>S</Kbd>,
      run: done(openStormCheck),
    };
    const actions: Item[] = [
      storm,
      {
        id: 'mode',
        section: 'Actions',
        title: pro ? 'Switch to Explorer mode' : 'Switch to Meteorologist mode',
        keywords: 'mode explorer meteorologist pro simple',
        icon: pro ? (
          <Compass className="size-4 text-ink-3" />
        ) : (
          <Activity className="size-4 text-ink-3" />
        ),
        right: <Kbd>{pro ? '1' : '2'}</Kbd>,
        run: done(() => s.setMode(pro ? 'explorer' : 'meteorologist')),
      },
      {
        id: 'theme',
        section: 'Actions',
        title: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        keywords: 'theme dark light appearance',
        icon:
          theme === 'dark' ? (
            <Sun className="size-4 text-ink-3" />
          ) : (
            <Moon className="size-4 text-ink-3" />
          ),
        right: <Kbd>T</Kbd>,
        run: done(() => s.setTheme(theme === 'dark' ? 'light' : 'dark')),
      },
      ...(['day', 'week', 'month'] as const).map((w) => ({
        id: `window-${w}`,
        section: 'Actions' as const,
        title: `Show the past ${w === 'day' ? '24 hours' : w === 'week' ? '7 days' : '30 days'}`,
        keywords: 'time window range period',
        icon: <Clock className="size-4 text-ink-3" />,
        right:
          liveWindow === w ? (
            <span className="text-xs font-medium text-accent-text">Current</span>
          ) : undefined,
        run: done(() => s.setLiveWindow(w)),
      })),
      {
        id: 'reset',
        section: 'Actions',
        title: 'Reset the view',
        keywords: 'home camera globe zoom out',
        icon: <Globe2 className="size-4 text-ink-3" />,
        right: <Kbd>0</Kbd>,
        run: done(() => globeController.current?.resetView(initialView())),
      },
      {
        id: 'learn-hub',
        section: 'Actions',
        title: 'Open the Learn library',
        keywords: 'learn lessons explainers education',
        icon: <BookOpen className="size-4 text-ink-3" />,
        right: <Kbd>L</Kbd>,
        run: done(() => s.setLearnHubOpen(true)),
      },
    ];

    if (!q) {
      return [
        ...digest(events, 4).map((e) => eventItem(e, 'Suggested')),
        ...actions.slice(0, 3),
        actions.at(-1)!,
      ];
    }
    const rank = <T extends Item>(list: T[], limit: number) =>
      list
        .map((item) => ({ item, s: score(item, q) }))
        .filter((r) => r.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, limit)
        .map((r) => r.item);
    const matchedEvents = events
      .map((e) => ({
        e,
        s: score(
          { title: e.title, keywords: `${HAZARDS[e.hazardType].label} ${chipFor(e).label}` },
          q,
        ),
      }))
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s || significance(b.e) - significance(a.e))
      .slice(0, 6)
      .map((r) => eventItem(r.e, 'Events'));
    const placeItems = q.length >= 2 ? (places.data?.places ?? []).slice(0, 5).map(placeItem) : [];
    return [
      ...placeItems,
      ...matchedEvents,
      ...rank(layers, 4),
      ...rank(learn, 4),
      ...rank(actions, 4),
    ];
  }, [q, events, places.data, mode, theme, liveWindow, layerState, onClose]);

  const sections = SECTION_ORDER.map((name) => ({
    name,
    items: items.filter((i) => i.section === name),
  })).filter((g) => g.items.length);
  const flat = sections.flatMap((g) => g.items);
  const current = Math.min(active, Math.max(0, flat.length - 1));

  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${current}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!flat.length) return;
      setActive(
        (a) =>
          (Math.min(a, flat.length - 1) + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) %
          flat.length,
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      flat[current]?.run();
    }
  };

  let index = -1;
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.16 }}
    >
      <div
        className="absolute inset-0 bg-[#03050b]/45 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden
      />
      <motion.div
        ref={ref}
        role="dialog"
        data-palette
        aria-modal="true"
        aria-label="Search and commands"
        data-popover
        tabIndex={-1}
        initial={{ opacity: 0, y: -10, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -6, scale: 0.985 }}
        transition={{ duration: 0.22, ease: ease.outExpo }}
        className="glass-strong relative flex max-h-[70vh] w-full max-w-[640px] flex-col overflow-hidden rounded-2xl outline-none"
      >
        <div className="hairline-b flex items-center gap-3 px-4">
          <Search className="size-4.5 shrink-0 text-ink-3" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search places, events, layers, and lessons"
            className="h-14 min-w-0 flex-1 bg-transparent text-md text-ink outline-none placeholder:text-ink-3"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={flat[current] ? `${listId}-${current}` : undefined}
            aria-autocomplete="list"
            spellCheck={false}
            autoComplete="off"
          />
          {places.isFetching && q.length >= 2 && (
            <span
              className="size-3.5 shrink-0 animate-spin rounded-full border-2 border-line-strong border-t-accent"
              aria-hidden
            />
          )}
          <Kbd>Esc</Kbd>
        </div>
        <div
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label="Results"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
        >
          {flat.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-ink-3">
              {q.length >= 2 && places.isFetching
                ? 'Searching…'
                : `Nothing matches “${query.trim()}”.`}
            </p>
          ) : (
            sections.map((g) => (
              <div key={g.name} role="group" aria-label={g.name} className="mb-1">
                <p className="label px-3 pt-2 pb-1.5">{g.name}</p>
                {g.items.map((item) => {
                  index += 1;
                  const i = index;
                  const selected = i === current;
                  return (
                    <div
                      key={item.id}
                      id={`${listId}-${i}`}
                      data-index={i}
                      role="option"
                      aria-selected={selected}
                      onPointerMove={() => active !== i && setActive(i)}
                      onClick={item.run}
                      className={cn(
                        'duration-fast flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 transition-colors',
                        selected ? 'bg-active' : 'hover:bg-hover',
                      )}
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-surface-raised shadow-hairline">
                        {item.icon}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm text-ink">{item.title}</span>
                        {item.subtitle && (
                          <span className="block truncate text-xs text-ink-3">{item.subtitle}</span>
                        )}
                      </span>
                      {item.right}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>
        <div className="hairline-t flex items-center gap-4 px-4 py-2 text-2xs text-ink-3">
          <span className="flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> move
          </span>
          <span className="flex items-center gap-1">
            <Kbd>↵</Kbd> open
          </span>
          <span className="ml-auto">Places from GeoNames</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
