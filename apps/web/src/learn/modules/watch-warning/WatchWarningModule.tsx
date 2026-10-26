import { Car, Home, Pause, Play, RotateCcw, School, TreeDeciduous } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useRef, useState, type ReactNode } from 'react';
import { ease } from '../../../design/motion';
import { useMediaQuery, usePrefersReducedMotion } from '../../../lib/hooks';
import { cn } from '../../../components/ui/cn';
import { SegmentedControl } from '../../../components/ui/SegmentedControl';
import { Fact, Readout, Stage, StepSlider, type Step } from '../../kit';
import type { LearnModuleProps } from '../../types';
import { Scene, type SceneCommand, type SceneStatus } from './Scene';
import {
  DAY_END,
  formatClock,
  parseFocus,
  phaseAt,
  phaseDef,
  PHASES,
  statusAt,
  THREAT_ORDER,
  THREATS,
  WARNINGS,
  WATCH_EXPIRES,
  WATCH_ISSUED,
  type Phase,
  type Threat,
} from './science';

type Level = 'none' | 'watch' | 'warning';
/** A command without its sequence number. */
type CommandBody = SceneCommand extends infer C
  ? C extends SceneCommand
    ? Omit<C, 'n'>
    : never
  : never;

/** Status colors for the timeline: what you would be under at each stop. */
const LEVEL_COLOR: Record<Level, string> = {
  none: 'var(--color-ink-3)',
  watch: 'var(--color-status-warn)',
  warning: 'var(--color-status-critical)',
};

const LEVEL_NAME: Record<Level, string> = {
  none: 'No alerts',
  watch: 'Tornado Watch',
  warning: 'Tornado Warning',
};

const levelOf = (s: Pick<SceneStatus, 'inWatch' | 'warningId'>): Level =>
  s.warningId ? 'warning' : s.inWatch ? 'watch' : 'none';

const STEPS: Step<Phase>[] = PHASES.map((p) => {
  const s = statusAt(p.time);
  return {
    value: p.id,
    label: p.label,
    caption: formatClock(p.time, true),
    color: LEVEL_COLOR[levelOf({ inWatch: s.inWatch, warningId: s.warning?.id ?? null })],
  };
});

const PHASE_COPY: Record<Phase, { title: string; body: string }> = {
  morning: {
    title: 'Storms possible later',
    body: 'Forecasters see the ingredients for tornadoes coming together this afternoon, but nothing is in effect yet. A calm morning is the best time to decide where you would shelter.',
  },
  watch: {
    title: 'Tornado Watch: be prepared',
    body: 'The Storm Prediction Center issues a watch for a big block of counties, good for the next several hours. Tornadoes are possible in and near the watch area. Nothing has formed yet, so this is your cue to get ready.',
  },
  storm: {
    title: 'A storm forms, a warning for others',
    body: 'A supercell grows in the southwest corner of the watch and heads northeast. The local National Weather Service office warns the towns in its path. You are still only under the watch: no warning covers your home yet.',
  },
  warning: {
    title: 'Tornado Warning: take action',
    body: 'The storm is close. The warning polygon now covers Ashford, which means a tornado has been sighted or indicated by radar and there is imminent danger to life and property. Go to your safe place now.',
  },
  next: {
    title: 'The warning moves on',
    body: 'The storm has passed you. A new polygon covers the towns ahead of it and yours expires, so the warning follows the storm. You are back under the watch, which still runs until 9 PM.',
  },
  clear: {
    title: 'The watch expires',
    body: 'The storm has moved away and the watch ends. Keep listening to local news or NOAA Weather Radio for updates, since new watches can be issued as storms move on.',
  },
};

/** In the warning phase, the story depends on what forecasters know. */
const WARNING_COPY: Record<Threat, { title: string; body: string }> = {
  base: PHASE_COPY.warning,
  considerable: {
    title: 'Tornado Warning, considerable threat',
    body: 'A strong tornado is on the ground and heading toward Ashford. The considerable tag, also called a Particularly Dangerous Situation, is used in rare cases when a strong, ongoing tornado threatens life and property. Take shelter now.',
  },
  catastrophic: {
    title: 'Tornado Emergency: shelter now',
    body: "A violent tornado is on the ground and heading into Ashford. This is the National Weather Service's highest alert level, used in exceedingly rare cases. Get to the safest place you can, immediately.",
  },
};

const SHELTER: Array<{ icon: ReactNode; place: string; action: string }> = [
  {
    icon: <Home className="size-4" />,
    place: 'At home',
    action: 'Go to your basement, safe room, or an interior room away from windows.',
  },
  {
    icon: <School className="size-4" />,
    place: 'At work or school',
    action:
      'Follow your tornado drill. Stay away from windows and large open rooms like cafeterias, gyms, and auditoriums.',
  },
  {
    icon: <TreeDeciduous className="size-4" />,
    place: 'Outside',
    action:
      'Get inside a sturdy building right away. Sheds, storage buildings, mobile homes, and tents are not safe.',
  },
  {
    icon: <Car className="size-4" />,
    place: 'In a vehicle',
    action:
      'Drive to the closest shelter. If you cannot, get down and cover your head, or get to a low lying area such as a ditch.',
  },
];

const THREAT_OPTIONS = THREAT_ORDER.map((id) => ({
  value: id,
  ariaLabel: THREATS[id].known,
  label: (
    <>
      <span className="sm:hidden">{THREATS[id].knownShort}</span>
      <span className="hidden sm:inline">{THREATS[id].known}</span>
    </>
  ),
}));

const WARNING_TIME = phaseDef('warning').time;

export default function WatchWarningModule({ focus }: LearnModuleProps) {
  const reduced = usePrefersReducedMotion();
  // On phones a taller frame crops the map's edges and keeps the storm big enough to read.
  const narrow = useMediaQuery('(max-width: 639px)');
  const [initial] = useState(() => {
    const f = parseFocus(focus);
    // Without a focus, the afternoon plays itself from the watch up to your warning.
    const autoplay = !f.matched && !reduced;
    return { ...f, autoplay, time: autoplay ? WATCH_ISSUED - 20 : phaseDef(f.phase).time };
  });
  const [threat, setThreat] = useState<Threat>(initial.threat);
  const [command, setCommand] = useState<SceneCommand>(() =>
    initial.autoplay ? { kind: 'play', stopAt: WARNING_TIME, n: 1 } : { kind: 'idle', n: 0 },
  );
  const [status, setStatus] = useState<SceneStatus>(() => {
    const s = statusAt(initial.time);
    return {
      phase: phaseAt(initial.time),
      inWatch: s.inWatch,
      warningId: s.warning?.id ?? null,
      activeIds: s.active.map((w) => w.id),
      playing: initial.autoplay,
      atEnd: false,
    };
  });
  const clockRef = useRef<HTMLSpanElement>(null);

  const level = levelOf(status);
  const t = THREATS[threat];
  const yours = WARNINGS.find((w) => w.id === status.warningId) ?? null;
  const elsewhere = WARNINGS.filter((w) => status.activeIds.includes(w.id) && w !== yours);
  const copy = status.phase === 'warning' ? WARNING_COPY[threat] : PHASE_COPY[status.phase];
  const phaseTime = phaseDef(status.phase).time;

  const send = (next: CommandBody) => setCommand((c) => ({ ...next, n: c.n + 1 }) as SceneCommand);
  const goTo = (phase: Phase) => send({ kind: 'goto', at: phaseDef(phase).time });
  const pickThreat = (next: Threat) => {
    setThreat(next);
    // Tags live in warnings, so jump to the moment a warning covers you.
    if (!status.warningId && status.activeIds.length === 0) goTo('warning');
  };
  const togglePlay = () =>
    status.playing ? send({ kind: 'pause' }) : send({ kind: 'play', stopAt: DAY_END });

  const statusChip =
    level === 'warning'
      ? {
          text: threat === 'considerable' ? 'Tornado Warning, PDS' : t.product,
          className: 'bg-[#ff5a5a] text-[#1a0505]',
        }
      : level === 'watch'
        ? { text: 'Tornado Watch', className: 'bg-[#ffe14d] text-[#1a1605]' }
        : { text: 'No alerts', className: 'bg-black/45 text-white/85 backdrop-blur' };

  const sceneLabel = [
    `Map of fictional counties at ${status.playing ? 'a moment in the afternoon' : formatClock(phaseTime)}.`,
    status.inWatch
      ? 'A Tornado Watch covers your county and most of the map until 9 PM.'
      : phaseTime < WATCH_ISSUED
        ? 'No watch has been issued yet.'
        : 'The watch has expired.',
    yours
      ? `A ${t.product} covers your home in Ashford until ${formatClock(yours.expires)}.${t.damageTag ? ` Damage threat: ${threat}.` : ''}`
      : elsewhere.length
        ? `A Tornado Warning is in effect for ${elsewhere.map((w) => w.town).join(' and ')}, but not for you.`
        : 'No warnings are in effect.',
    status.phase === 'storm' || status.phase === 'warning' || status.phase === 'next'
      ? 'A supercell on radar is moving northeast across the map.'
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-3xl text-base leading-relaxed text-ink-2">
        A watch and a warning sound alike, but they ask different things of you. A watch means
        tornadoes are possible, so get ready. A warning means a tornado has been sighted or
        indicated by radar, so act now. Play one stormy afternoon and see how a quiet watch turns
        into a warning at your door.
      </p>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <Stage
            aspect={narrow ? 4 / 3 : 16 / 9}
            label={sceneLabel}
            overlay={
              <div className="flex h-full flex-col justify-between p-3 sm:p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      ref={clockRef}
                      className="num rounded-lg bg-black/45 px-2.5 py-1 text-sm font-semibold text-white shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)] backdrop-blur"
                    >
                      {formatClock(initial.time)}
                    </span>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={statusChip.text}
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.25, ease: ease.outExpo }}
                        className={cn(
                          'rounded-lg px-2.5 py-1 text-sm font-semibold shadow-[0_6px_24px_-6px_rgb(0_0_0/0.6)]',
                          statusChip.className,
                        )}
                      >
                        {statusChip.text}
                      </motion.span>
                    </AnimatePresence>
                  </div>
                  <div
                    className="hidden items-center gap-3 rounded-full bg-black/40 px-3 py-1 text-2xs font-medium text-white/85 backdrop-blur sm:flex"
                    aria-hidden
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-[3px] border-2 border-[#FFFF00] bg-[#FFFF00]/15" />
                      Watch
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-2.5 rounded-[3px] border-2 border-[#ff3b3b] bg-[#FF0000]/25" />
                      Warning
                    </span>
                  </div>
                </div>
                <div className="pointer-events-auto flex justify-start">
                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={reduced}
                    className="inline-flex items-center gap-2 rounded-full bg-white/12 px-3.5 py-2 text-sm font-medium text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.15)] backdrop-blur-md transition-colors hover:bg-white/20 disabled:opacity-40"
                  >
                    {status.playing ? (
                      <Pause className="size-4" aria-hidden />
                    ) : status.atEnd ? (
                      <RotateCcw className="size-4" aria-hidden />
                    ) : (
                      <Play className="size-4" aria-hidden />
                    )}
                    {reduced ? (
                      <span>
                        <span className="sm:hidden">Motion off</span>
                        <span className="hidden sm:inline">Animation off (reduced motion)</span>
                      </span>
                    ) : status.playing ? (
                      'Pause'
                    ) : (
                      <span>
                        {status.atEnd ? 'Replay' : 'Play'}
                        <span className="hidden sm:inline">
                          {status.atEnd ? ' the day' : ' the afternoon'}
                        </span>
                      </span>
                    )}
                  </button>
                </div>
              </div>
            }
          >
            <Scene
              initialTime={initial.time}
              threat={threat}
              command={command}
              reducedMotion={reduced}
              clockRef={clockRef}
              onStatus={setStatus}
            />
          </Stage>
          <StepSlider
            steps={STEPS}
            value={status.phase}
            onChange={goTo}
            label="Time of day"
            className="mt-4"
          />

          <div className="mt-5">
            <p className="label">What forecasters know</p>
            <SegmentedControl
              value={threat}
              options={THREAT_OPTIONS}
              onChange={pickThreat}
              label="What forecasters know about the tornado"
              size="sm"
              stretch
              className="mt-2"
            />
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={threat}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.22, ease: ease.outExpo }}
                className="mt-2.5 text-sm leading-relaxed text-ink-2"
              >
                <span className="font-semibold text-ink">
                  {t.damageTag
                    ? threat === 'considerable'
                      ? 'Considerable'
                      : 'Catastrophic'
                    : 'No tag'}
                </span>
                {t.alias ? <span className="text-ink-3"> ({t.alias})</span> : null}
                <span className="text-ink-3">. NWS: </span>
                {t.nws}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>

        <aside className="flex flex-col gap-5">
          <AnimatePresence mode="wait">
            <motion.div
              key={status.phase === 'warning' ? `warning-${threat}` : status.phase}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.25, ease: ease.outExpo }}
            >
              <p className="flex items-center gap-2 text-sm font-medium text-ink-2">
                <span
                  className="size-2 rounded-full"
                  style={{ background: LEVEL_COLOR[level] }}
                  aria-hidden
                />
                {!status.playing && <span className="num">{formatClock(phaseTime)}</span>}
                <span className="text-ink-3">{LEVEL_NAME[level]}</span>
              </p>
              <h3 className="mt-0.5 text-xl font-semibold tracking-tight text-ink">{copy.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-2">{copy.body}</p>
            </motion.div>
          </AnimatePresence>

          <div className="grid grid-cols-2 gap-3">
            <Readout
              label="Tornado Watch"
              size="md"
              value={<StatusValue on={status.inWatch} tone="watch" />}
              hint={
                status.inWatch
                  ? `until ${formatClock(WATCH_EXPIRES, true)}`
                  : phaseTime < WATCH_ISSUED
                    ? 'not issued yet'
                    : 'expired'
              }
            />
            <Readout
              label="Tornado Warning"
              size="md"
              value={<StatusValue on={yours != null} tone="warning" />}
              hint={
                yours
                  ? `until ${formatClock(yours.expires)}`
                  : elsewhere.length
                    ? `in effect for ${elsewhere.map((w) => w.town).join(', ')}`
                    : 'none nearby'
              }
            />
          </div>

          <AlertCard
            level={level}
            threat={threat}
            until={yours ? formatClock(yours.expires) : null}
            phase={status.phase}
          />

          <div>
            <p className={cn('label', level === 'warning' && 'text-status-critical')}>
              {level === 'warning' ? 'Shelter now' : 'Where to shelter in a warning'}
            </p>
            <ul className="mt-2 flex flex-col">
              {SHELTER.map((s) => (
                <li key={s.place} className="flex items-start gap-3 rounded-md px-2 py-2">
                  <span className="mt-0.5 text-ink-3">{s.icon}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-ink">{s.place}</span>
                    <span className="block text-xs text-ink-3">{s.action}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr]">
        <Fact title="Watch or warning?">
          <table className="mt-1 w-full text-xs">
            <caption className="sr-only">How a Tornado Watch and a Tornado Warning differ</caption>
            <thead>
              <tr className="text-left">
                <th scope="col" className="w-[22%] pb-1.5 font-normal" />
                <th scope="col" className="pb-1.5 font-semibold text-ink">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-status-warn" aria-hidden />
                    Watch
                  </span>
                </th>
                <th scope="col" className="pb-1.5 pl-2 font-semibold text-ink">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full bg-status-critical" aria-hidden />
                    Warning
                  </span>
                </th>
              </tr>
            </thead>
            <tbody className="align-top text-ink-2">
              {[
                [
                  'Means',
                  'Tornadoes are possible. Be prepared.',
                  'A tornado is sighted or on radar. Act now.',
                ],
                ['From', 'The Storm Prediction Center', 'Your local NWS forecast office'],
                [
                  'Covers',
                  'Many counties, typically about 25,000 square miles',
                  'About a city or a small county',
                ],
                ['When', 'The next few hours', 'Now, or expected within the hour'],
              ].map(([k, a, b]) => (
                <tr key={k} className="hairline-t">
                  <th scope="row" className="py-1.5 pr-2 text-left font-medium text-ink-3">
                    {k}
                  </th>
                  <td className="py-1.5">{a}</td>
                  <td className="py-1.5 pl-2">{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Fact>

        <Fact title="Warnings follow the storm">
          <p>
            Since October 1, 2007, the NWS draws each warning as a polygon around the storm&apos;s
            path instead of warning whole counties. As the storm moves, new polygons go out ahead of
            it.
          </p>
          <p className="mt-2 text-xs text-ink-3">
            Every Tornado Warning triggers Wireless Emergency Alerts. NOAA Weather Radio still
            alerts the entire county.
          </p>
        </Fact>

        <Fact title="Radar indicated or observed?">
          <p>
            Every warning says what it is based on.{' '}
            <span className="font-medium text-ink">TORNADO...RADAR INDICATED</span> means radar
            shows a tornado or one developing, not yet confirmed.{' '}
            <span className="font-medium text-ink">TORNADO...OBSERVED</span> means radar has
            confirmed it, for example by spotting debris, or there are reliable reports.
          </p>
          <p className="mt-2 text-xs text-ink-3">
            Either way the advice is the same: take shelter.
          </p>
        </Fact>
      </div>

      <Fact title="Terra Watch is not a warning system" tone="warn">
        Terra Watch is for learning and exploring. It does not issue or relay official alerts, and
        what you see here can be late or incomplete. For warnings, rely on the National Weather
        Service, NOAA Weather Radio, Wireless Emergency Alerts on your phone, and local media.
      </Fact>
    </div>
  );
}

function StatusValue({ on, tone }: { on: boolean; tone: 'watch' | 'warning' }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={cn(
          'size-2 rounded-full',
          on ? (tone === 'watch' ? 'bg-status-warn' : 'bg-status-critical') : 'bg-active',
        )}
        aria-hidden
      />
      {on ? 'In effect' : 'None'}
    </span>
  );
}

/** A mock phone alert, clearly marked as an example, showing how the tags read. */
function AlertCard({
  level,
  threat,
  until,
  phase,
}: {
  level: Level;
  threat: Threat;
  until: string | null;
  phase: Phase;
}) {
  const t = THREATS[threat];
  const content =
    level === 'warning'
      ? {
          bar: 'bg-status-critical',
          title: threat === 'catastrophic' ? 'Tornado Emergency for Ashford' : 'Tornado Warning',
          body: `In effect for Ashford and nearby until ${until ?? ''}. ${
            threat === 'catastrophic'
              ? 'Seek shelter immediately in the safest place you can.'
              : 'Take shelter now.'
          }`,
          tags: [t.sourceTag, t.damageTag].filter((x): x is NonNullable<typeof x> => x != null),
        }
      : level === 'watch'
        ? {
            bar: 'bg-status-warn',
            title: 'Tornado Watch',
            body: `Until ${formatClock(WATCH_EXPIRES, true)}. Tornadoes are possible in and near the watch area. Review your plan and be ready to act quickly.`,
            tags: [],
          }
        : {
            bar: 'bg-active',
            title: 'No alerts',
            body:
              phase === 'clear'
                ? 'The watch has expired for your area.'
                : 'Nothing is in effect for your area yet.',
            tags: [],
          };

  return (
    <div
      role="group"
      aria-label="Example alert"
      className="relative overflow-hidden rounded-lg bg-surface-raised py-3 pr-3.5 pl-4.5 shadow-hairline"
    >
      <span className={cn('absolute inset-y-0 left-0 w-1', content.bar)} aria-hidden />
      <div className="flex items-center justify-between gap-2">
        <span className="label">Example alert</span>
        <span className="text-2xs text-ink-3">Illustration, not a real warning</span>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`${content.title}-${content.tags.join()}`}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: ease.outExpo }}
        >
          <p className="mt-1 text-md font-semibold tracking-tight text-ink">{content.title}</p>
          <p className="mt-0.5 text-sm text-ink-2">{content.body}</p>
          {content.tags.length > 0 && (
            <div className="mt-2 flex flex-col gap-0.5">
              {content.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-2xs font-semibold tracking-[0.06em] text-ink uppercase"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
