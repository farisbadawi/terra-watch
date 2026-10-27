import { ArrowRight, Check, Crosshair, RotateCcw, Trophy, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { ease } from '../../../design/motion';
import { cn } from '../../../components/ui/cn';
import { recordQuiz } from '../../progress';
import { createField, sweep } from './field';
import { RadarView, type RadarPointer } from './RadarView';
import { project, type View } from './render';
import { buildScenario, roundOrder, type Mark } from './scenarios';
import {
  SCENARIOS,
  TAP_TOLERANCE_KM,
  VERDICTS,
  kmToMiles,
  type Product,
  type SectionId,
  type Verdict,
} from './science';
import { PRODUCT_NAME, PRODUCT_WHAT } from './labels';
import { Chip, ProductSwitch, ScaleBar, SectionHeader } from './ui';

interface Result {
  verdict: Verdict;
  correct: boolean;
  /** Distance of the tornado tap, km, when one was made. */
  tapKm?: number;
}

const ROUNDS = 6;

export function GameSection({ id, index }: { id: SectionId; index: number }) {
  const [seed, setSeed] = useState(1);
  const order = useMemo(() => roundOrder(seed), [seed]);
  const [round, setRound] = useState(0);
  const [product, setProduct] = useState<Product>('dbz');
  const [results, setResults] = useState<Result[]>([]);
  const [tapping, setTapping] = useState(false);
  const [tap, setTap] = useState<[number, number] | null>(null);
  const [cursor, setCursor] = useState<[number, number] | null>(null);
  const [done, setDone] = useState(false);
  const field = useMemo(() => createField(110), []);
  const scenarioId = order[Math.min(round, ROUNDS - 1)]!;
  const scenario = useMemo(
    () => buildScenario(scenarioId, seed * 13 + round),
    [scenarioId, seed, round],
  );
  const copy = SCENARIOS[scenarioId];
  const version = useMemo(() => {
    sweep(field, scenario.model, scenario.scan);
    return field.version;
  }, [field, scenario]);

  const result = results[round];
  const answered = result != null;
  const score = results.filter((r) => r.correct).length;
  const bonus = results.filter((r) => r.tapKm != null && r.tapKm <= TAP_TOLERANCE_KM).length;

  const answer = (v: Verdict) => {
    if (answered) return;
    const correct = v === copy.answer;
    recordQuiz(`radar-game:${scenarioId}`, correct);
    setResults((rs) => {
      const next = [...rs];
      next[round] = { verdict: v, correct };
      return next;
    });
    if (scenario.tornado) {
      setTapping(true);
      setProduct('vel');
      const [x0, y0, x1, y1] = [scenario.roi.x0, scenario.roi.y0, scenario.roi.x1, scenario.roi.y1];
      setCursor([(x0 + x1) / 2, (y0 + y1) / 2]);
    }
  };

  const place = (x: number, y: number) => {
    if (!scenario.tornado) return;
    const d = Math.hypot(x - scenario.tornado[0], y - scenario.tornado[1]);
    setTap([x, y]);
    setTapping(false);
    setResults((rs) => {
      const next = [...rs];
      next[round] = { ...next[round]!, tapKm: d };
      return next;
    });
  };

  const next = () => {
    setRound((r) => r + 1);
    setProduct('dbz');
    setTap(null);
    setTapping(false);
    setCursor(null);
  };

  const restart = () => {
    setDone(false);
    setSeed((s) => s + 1);
    setRound(0);
    setResults([]);
    setProduct('dbz');
    setTap(null);
    setTapping(false);
    setCursor(null);
  };

  const onPointer = (p: RadarPointer) => {
    if (p.type === 'down') place(p.x, p.y);
  };

  const onCursorKey = (e: KeyboardEvent) => {
    if (!cursor) return;
    const step = e.shiftKey ? 3 : 0.8;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      setCursor([cursor[0] + m[0], cursor[1] + m[1]]);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      place(cursor[0], cursor[1]);
    }
  };

  const lastRound = round >= ROUNDS - 1;
  const showSummary = done;
  const label = `Storm ${round + 1} of ${ROUNDS}, ${PRODUCT_NAME[product]}. ${copy.describe}${answered ? ` Answer: ${copy.title}.` : ''}`;

  const marksFor = (view: View) => {
    if (!answered || tapping) return null;
    const ms = scenario.marks.filter((m) => m.product === product || m.product === 'all');
    return <Marks view={view} marks={ms} tap={tap} tornado={scenario.tornado} />;
  };

  return (
    <section id={`radar-${id}`} aria-labelledby={`radar-${id}-title`} className="scroll-mt-4">
      <SectionHeader id={id} index={index} title="Spot the tornado">
        Six storms, three products each. Flip between reflectivity, velocity, and CC, then call it.
        The last storm has a bonus: find the tornado on the map.
      </SectionHeader>

      <div className="mt-5 rounded-2xl bg-surface-raised p-3 shadow-hairline sm:p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Progress results={results} round={round} />
            <span className="num text-sm text-ink-2">
              Storm {Math.min(round + 1, ROUNDS)} of {ROUNDS}
            </span>
          </div>
          <span className="num inline-flex items-center gap-1.5 rounded-full bg-active px-2.5 py-1 text-xs font-semibold text-ink">
            <Trophy className="size-3.5 text-status-warn" aria-hidden />
            {score + bonus} point{score + bonus === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
          <div>
            <RadarView
              field={field}
              version={version}
              product={product}
              roi={scenario.roi}
              narrowAspect={1}
              live
              label={label}
              overlay={marksFor}
              onPointer={tapping ? onPointer : undefined}
              cursor={tapping ? 'crosshair' : undefined}
              htmlOverlay={(view) =>
                tapping && cursor ? (
                  <button
                    type="button"
                    autoFocus
                    onKeyDown={onCursorKey}
                    onClick={() => place(cursor[0], cursor[1])}
                    aria-label="Tornado marker. Move it with the arrow keys and press Enter to place it, or tap the radar."
                    className="pointer-events-auto absolute flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-white"
                    style={{
                      left: project(view, cursor[0], cursor[1])[0],
                      top: project(view, cursor[0], cursor[1])[1],
                    }}
                  >
                    <Crosshair className="size-7 drop-shadow-[0_0_2px_rgb(0_0_0)]" aria-hidden />
                  </button>
                ) : null
              }
            >
              <div className="flex h-full flex-col justify-between p-3">
                <div className="flex items-start justify-between gap-2">
                  <Chip>{PRODUCT_NAME[product]}</Chip>
                  {tapping && <Chip className="bg-white text-[#0b0c0f]">Tap the tornado</Chip>}
                </div>
              </div>
            </RadarView>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <ProductSwitch
                value={product}
                onChange={setProduct}
                label="Radar product for this storm"
              />
              <ScaleBar product={product} className="w-full max-w-[220px]" />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <AnimatePresence mode="wait" initial={false}>
              {showSummary ? (
                <Summary
                  key="summary"
                  score={score}
                  bonus={bonus}
                  results={results}
                  order={order}
                  onRestart={restart}
                />
              ) : (
                <motion.div
                  key={`round-${seed}-${round}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.28, ease: ease.outExpo }}
                  className="flex flex-col gap-3"
                >
                  <p className="text-sm font-semibold text-ink">What is this storm doing?</p>
                  <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1 xl:grid-cols-2">
                    {VERDICTS.map((v) => {
                      const correct = v.id === copy.answer;
                      const chosen = result?.verdict === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={answered && !chosen && !correct}
                          onClick={() => answer(v.id)}
                          className={cn(
                            'flex items-center justify-between gap-2 rounded-md px-3 py-2 text-left text-sm shadow-hairline transition-colors',
                            !answered && 'text-ink-2 hover:bg-hover hover:text-ink',
                            answered &&
                              correct &&
                              'bg-status-ok/12 text-ink shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-status-ok)_45%,transparent)]',
                            answered &&
                              chosen &&
                              !correct &&
                              'bg-status-critical/12 text-ink shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-status-critical)_45%,transparent)]',
                            answered && !chosen && !correct && 'opacity-45',
                          )}
                        >
                          {v.label}
                          {answered && correct && (
                            <Check
                              className="size-4 shrink-0 text-status-ok"
                              aria-label="Correct answer"
                            />
                          )}
                          {answered && chosen && !correct && (
                            <X
                              className="size-4 shrink-0 text-status-critical"
                              aria-label="Your answer"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {!answered && (
                    <dl className="mt-1 flex flex-col gap-1.5 text-xs text-ink-3">
                      {(['dbz', 'vel', 'cc'] as const).map((p) => (
                        <div key={p} className="flex items-center gap-2">
                          <dt className="w-[86px] shrink-0 font-medium text-ink-2">
                            {p === 'cc' ? 'CC' : PRODUCT_NAME[p]}
                          </dt>
                          <dd>{PRODUCT_WHAT[p]}</dd>
                        </div>
                      ))}
                    </dl>
                  )}

                  {answered && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, ease: ease.outExpo }}
                      className="flex flex-col gap-3"
                    >
                      <div role="status">
                        <p className="text-sm text-ink-2">
                          <span className="font-semibold text-ink">
                            {result.correct ? 'Right. ' : 'Not quite. '}
                          </span>
                          This is {copy.title.toLowerCase()}. {copy.trap}
                        </p>
                      </div>
                      {tapping ? (
                        <div className="rounded-lg bg-white/[0.06] p-3 text-sm text-ink-2 shadow-hairline">
                          <p className="font-semibold text-ink">
                            Bonus point: where is the tornado?
                          </p>
                          <p className="mt-1">
                            Tap the radar where you think it is. Velocity is up, so look for the
                            brightest green and red side by side. Keyboard: arrow keys, then Enter.
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setTapping(false);
                              setResults((rs) => {
                                const n = [...rs];
                                n[round] = { ...n[round]!, tapKm: Infinity };
                                return n;
                              });
                            }}
                            className="mt-2 text-xs font-medium text-ink-3 underline-offset-2 hover:text-ink hover:underline"
                          >
                            Skip the bonus
                          </button>
                        </div>
                      ) : (
                        <>
                          {result.tapKm != null && Number.isFinite(result.tapKm) && (
                            <p className="text-sm text-ink-2">
                              <span className="font-semibold text-ink">
                                {result.tapKm <= TAP_TOLERANCE_KM
                                  ? 'Bonus point. '
                                  : result.tapKm <= TAP_TOLERANCE_KM * 2
                                    ? 'Close, but no bonus. '
                                    : 'No bonus this time. '}
                              </span>
                              Your tap was {kmToMiles(result.tapKm).toFixed(1)} miles from the
                              tornado, which sits at the tip of the hook, right in the couplet.
                            </p>
                          )}
                          <div>
                            <p className="label">The tells</p>
                            <ul className="mt-1.5 flex flex-col gap-1">
                              {copy.tells.map((t, i) => (
                                <li key={i}>
                                  <button
                                    type="button"
                                    onClick={() => setProduct(t.product)}
                                    className={cn(
                                      'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-hover',
                                      product === t.product ? 'text-ink' : 'text-ink-2',
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        'mt-0.5 shrink-0 rounded px-1.5 py-px text-2xs font-semibold',
                                        product === t.product
                                          ? 'bg-ink text-canvas'
                                          : 'bg-active text-ink-2',
                                      )}
                                    >
                                      {t.product === 'cc' ? 'CC' : PRODUCT_NAME[t.product]}
                                    </span>
                                    <span>{t.text}</span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <button
                            type="button"
                            onClick={lastRound ? () => setDone(true) : next}
                            className="inline-flex items-center gap-2 self-start rounded-full bg-ink px-4 py-2 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
                          >
                            {lastRound ? 'See your score' : 'Next storm'}
                            <ArrowRight className="size-4" aria-hidden />
                          </button>
                        </>
                      )}
                    </motion.div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

function Progress({ results, round }: { results: Result[]; round: number }) {
  return (
    <ol className="flex items-center gap-1" aria-label="Rounds">
      {Array.from({ length: ROUNDS }, (_, i) => {
        const r = results[i];
        return (
          <li
            key={i}
            aria-label={`Storm ${i + 1}: ${r ? (r.correct ? 'right' : 'wrong') : i === round ? 'now' : 'to come'}`}
            className={cn(
              'h-1.5 w-5 rounded-full transition-colors',
              r
                ? r.correct
                  ? 'bg-status-ok'
                  : 'bg-status-critical'
                : i === round
                  ? 'bg-ink-2'
                  : 'bg-active',
            )}
          />
        );
      })}
    </ol>
  );
}

function Summary({
  score,
  bonus,
  results,
  order,
  onRestart,
}: {
  score: number;
  bonus: number;
  results: Result[];
  order: string[];
  onRestart: () => void;
}) {
  const verdict =
    score === ROUNDS
      ? 'You read every storm. That is forecaster thinking.'
      : score >= 4
        ? 'Strong reading. The misses are worth a second look.'
        : 'Radar takes practice. Try a new set: the storms move and the colors flip.';
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: ease.outExpo }}
      className="flex flex-col gap-3"
      role="status"
    >
      <p className="label">Your read</p>
      <p className="num text-2xl font-semibold tracking-tight text-ink">
        {score} of {ROUNDS} storms
        {bonus > 0 && <span className="text-lg text-status-ok"> + bonus</span>}
      </p>
      <p className="text-sm text-ink-2">{verdict}</p>
      <ul className="flex flex-col gap-1 text-sm">
        {results.map((r, i) => {
          const s = SCENARIOS[order[i] as keyof typeof SCENARIOS];
          return (
            <li key={i} className="flex items-center gap-2">
              {r.correct ? (
                <Check className="size-4 shrink-0 text-status-ok" aria-label="Right" />
              ) : (
                <X className="size-4 shrink-0 text-status-critical" aria-label="Wrong" />
              )}
              <span className={r.correct ? 'text-ink-2' : 'text-ink'}>{s.title}</span>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={onRestart}
        className="inline-flex items-center gap-2 self-start rounded-full bg-ink px-4 py-2 text-sm font-semibold text-canvas transition-opacity hover:opacity-90"
      >
        <RotateCcw className="size-4" aria-hidden /> Play a new set
      </button>
    </motion.div>
  );
}

function Marks({
  view,
  marks,
  tap,
  tornado,
}: {
  view: View;
  marks: Mark[];
  tap: [number, number] | null;
  tornado?: [number, number];
}) {
  return (
    <g>
      {marks.map((m, i) => {
        const [x, y] = project(view, m.at[0], m.at[1]);
        const r = Math.max(10, m.r / view.k);
        const above = y - r > 26;
        return (
          <motion.g
            key={`${m.label}-${i}`}
            initial={{ opacity: 0, scale: 1.15 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, ease: ease.outExpo, delay: i * 0.06 }}
            style={{ transformOrigin: `${x}px ${y}px` }}
          >
            <circle cx={x} cy={y} r={r} fill="none" stroke="rgb(0 0 0 / 0.55)" strokeWidth={3.5} />
            <circle
              cx={x}
              cy={y}
              r={r}
              fill="none"
              stroke="white"
              strokeWidth={1.5}
              strokeDasharray={m.ring ? '5 4' : undefined}
            />
            <text
              x={Math.max(60, Math.min(view.w - 60, x))}
              y={above ? y - r - 8 : y + r + 16}
              textAnchor="middle"
              fill="white"
              fontSize={11.5}
              fontWeight={600}
              style={{ paintOrder: 'stroke', stroke: 'rgb(8 9 12 / 0.9)', strokeWidth: 3.5 }}
            >
              {m.label}
            </text>
          </motion.g>
        );
      })}
      {tap && (
        <g>
          {tornado && (
            <line
              x1={project(view, ...tap)[0]}
              y1={project(view, ...tap)[1]}
              x2={project(view, ...tornado)[0]}
              y2={project(view, ...tornado)[1]}
              stroke="white"
              strokeOpacity={0.6}
              strokeDasharray="2 3"
            />
          )}
          <circle
            cx={project(view, ...tap)[0]}
            cy={project(view, ...tap)[1]}
            r={5}
            fill="#f5b83d"
            stroke="black"
            strokeWidth={1.5}
          />
        </g>
      )}
    </g>
  );
}
