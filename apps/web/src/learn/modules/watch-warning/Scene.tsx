import { useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { useFrame, useInView } from '../../kit';
import {
  COUNTIES,
  DAY_END,
  DAY_START,
  formatClock,
  HEADING_DEG,
  HOOK,
  hookPoint,
  pathPoint,
  phaseAt,
  playRate,
  RIGHT,
  statusAt,
  stormStrength,
  TORNADO_END,
  TORNADO_START,
  TOWNS,
  VIEW_H,
  VIEW_W,
  WARNINGS,
  WATCH_COUNTY_IDS,
  WATCH_EXPIRES,
  WATCH_ISSUED,
  watchOutline,
  YOU,
  type Phase,
  type Pt,
  type Threat,
} from './science';

/**
 * A top down county map on one stormy afternoon. A radar echo of a supercell
 * crosses from southwest to northeast. The yellow watch covers whole counties
 * for hours; red warning polygons hug the storm's path and hand off to the
 * next one as it moves. One clock drives everything and writes straight to
 * the SVG each frame; React only hears about changes in status.
 */

export interface SceneStatus {
  phase: Phase;
  inWatch: boolean;
  /** Id of the warning covering you. */
  warningId: string | null;
  /** Ids of every warning in effect. */
  activeIds: string[];
  playing: boolean;
  atEnd: boolean;
}

export type SceneCommand =
  | { kind: 'idle'; n: number }
  | { kind: 'goto'; at: number; n: number }
  | { kind: 'play'; stopAt: number; n: number }
  | { kind: 'pause'; n: number };

interface SceneProps {
  initialTime: number;
  threat: Threat;
  command: SceneCommand;
  reducedMotion: boolean;
  clockRef: RefObject<HTMLSpanElement | null>;
  onStatus: (status: SceneStatus) => void;
}

const WARN_RED = '#FF0000';
const RADAR = { x: 896, y: 512 };
const WATCH_YELLOW = '#FFFF00';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const pts = (p: readonly Pt[]) => p.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' ');
const lerp = (a: Pt, b: Pt, f: number): Pt => ({
  x: a.x + (b.x - a.x) * f,
  y: a.y + (b.y - a.y) * f,
});

/** Fully shown from the moment a product is issued until it expires. */
const watchOpacity = (t: number) =>
  clamp01((t - WATCH_ISSUED + 6) / 6) * clamp01((WATCH_EXPIRES - t) / 6);
const warningOpacity = (issued: number, expires: number, t: number) =>
  clamp01((t - issued + 2) / 2) * clamp01((expires - t) / 2);

/** How each damage threat tag looks on the map: heavier, brighter, and pulsing as the threat rises. */
const POLY_STYLE: Record<Threat, { fill: number; width: number; glow: number; pulse: number }> = {
  base: { fill: 0.11, width: 2, glow: 0.35, pulse: 0 },
  considerable: { fill: 0.18, width: 2.8, glow: 0.6, pulse: 3.2 },
  catastrophic: { fill: 0.26, width: 3.6, glow: 0.85, pulse: 5.2 },
};

/** Map labels for a few counties, by grid position. */
const COUNTY_LABELS: Record<string, string> = {
  '5-1': 'Teague Co.',
  '2-3': 'Marlow Co.',
  '4-2': 'Kester Co.',
  '6-3': 'Wilkes Co.',
  '6-2': 'Harrow Co.',
};

export function Scene({
  initialTime,
  threat,
  command,
  reducedMotion,
  clockRef,
  onStatus,
}: SceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const clock = useRef({
    t: initialTime,
    target: null as number | null,
    playing: false,
    stopAt: DAY_END,
  });
  const elapsedRef = useRef(0);
  const lastKey = useRef('');
  const lastClock = useRef('');

  const watchRef = useRef<SVGGElement>(null);
  const warnFill = useRef<(SVGGElement | null)[]>([]);
  const warnLine = useRef<(SVGGElement | null)[]>([]);
  const warnGlow = useRef<(SVGPolygonElement | null)[]>([]);
  const storm = useRef<SVGGElement>(null);
  const core = useRef<SVGGElement>(null);
  const spin = useRef<SVGGElement>(null);
  const rotation = useRef<SVGGElement>(null);
  const tornado = useRef<SVGGElement>(null);
  const trail = useRef<SVGLineElement>(null);
  const trailCore = useRef<SVGLineElement>(null);
  const youPulse = useRef<SVGCircleElement>(null);
  const youRing = useRef<SVGCircleElement>(null);
  const sweep = useRef<SVGGElement>(null);

  const outline = useMemo(() => watchOutline(), []);
  const watchCounties = useMemo(() => COUNTIES.filter((c) => WATCH_COUNTY_IDS.has(c.id)), []);
  const trailStart = useMemo(() => hookPoint(TORNADO_START), []);

  const paint = useRef<(t: number, elapsed: number, dt?: number) => void>(() => {});
  /** Opacities as drawn. They ease toward their targets so products fade in even at fast playback. */
  const shown = useRef({ watch: 0, warnings: WARNINGS.map(() => 0), first: true });
  const onStatusRef = useRef(onStatus);

  useLayoutEffect(() => {
    onStatusRef.current = onStatus;
    const style = POLY_STYLE[threat];
    const confirmed = threat !== 'base';

    paint.current = (t, elapsed, dt = 0) => {
      const c = clock.current;
      const view = shown.current;
      // The first paint and reduced motion snap. Other repaints outside the frame
      // loop (a re-render) leave the easing to the next frame.
      const k = view.first || reducedMotion ? 1 : dt > 0 ? 1 - Math.exp(-dt * 7) : 0;
      view.first = false;
      // Watch
      view.watch += (watchOpacity(t) - view.watch) * k;
      watchRef.current?.setAttribute('opacity', view.watch.toFixed(3));

      // Warnings
      WARNINGS.forEach((w, i) => {
        const target = warningOpacity(w.issued, w.expires, t);
        const o = view.warnings[i]! + (target - view.warnings[i]!) * k;
        view.warnings[i] = o;
        for (const g of [warnFill.current[i], warnLine.current[i]]) {
          if (!g) continue;
          g.setAttribute('opacity', o.toFixed(3));
          g.setAttribute('visibility', o > 0.001 ? 'visible' : 'hidden');
        }
        const glow = warnGlow.current[i];
        if (glow) {
          const wave = style.pulse ? 0.55 + 0.45 * Math.sin(elapsed * style.pulse) : 1;
          glow.setAttribute('opacity', (style.glow * wave).toFixed(3));
        }
      });

      // Storm
      const s = stormStrength(t);
      const p = pathPoint(t);
      if (storm.current) {
        storm.current.setAttribute(
          'transform',
          `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${HEADING_DEG.toFixed(2)}) scale(${(0.35 + 0.65 * s).toFixed(3)})`,
        );
        storm.current.setAttribute('opacity', clamp01(s * 1.8).toFixed(3));
        storm.current.setAttribute('visibility', s > 0 ? 'visible' : 'hidden');
      }
      core.current?.setAttribute(
        'transform',
        `scale(${(1 + 0.04 * Math.sin(elapsed * 1.6)).toFixed(3)})`,
      );
      // Cyclonic: counterclockwise seen from above, which is a negative SVG angle.
      spin.current?.setAttribute(
        'transform',
        `translate(${HOOK.ahead} ${HOOK.right}) rotate(${(-(elapsed * 220) % 360).toFixed(1)})`,
      );
      const anyWarning = WARNINGS.some((w) => t >= w.issued && t < w.expires);
      const onGround = confirmed && t >= TORNADO_START && t <= TORNADO_END;
      rotation.current?.setAttribute('opacity', anyWarning && !onGround ? '1' : '0');
      tornado.current?.setAttribute('opacity', onGround ? '1' : '0');

      // Damage path left by a confirmed tornado
      const tEnd = Math.min(t, TORNADO_END);
      const showTrail = confirmed && t > TORNADO_START;
      const head = hookPoint(tEnd);
      for (const line of [trail.current, trailCore.current]) {
        if (!line) continue;
        line.setAttribute('x2', head.x.toFixed(1));
        line.setAttribute('y2', head.y.toFixed(1));
        line.setAttribute('visibility', showTrail ? 'visible' : 'hidden');
      }

      // You
      const status = statusAt(t);
      if (youPulse.current && youRing.current) {
        const warned = status.warning != null;
        const f = (elapsed * 0.8) % 1;
        const r = reducedMotion ? 18 : 12 + 18 * f;
        const o = reducedMotion ? 0.55 : 0.75 * (1 - f);
        youPulse.current.setAttribute('r', r.toFixed(1));
        youPulse.current.setAttribute('opacity', warned ? o.toFixed(3) : '0');
        youRing.current.setAttribute(
          'stroke',
          warned ? '#ff5a5a' : status.inWatch ? '#ffe14d' : '#ffffff',
        );
      }

      // A slow radar sweep from the NWS radar site
      sweep.current?.setAttribute(
        'transform',
        `rotate(${((elapsed * 40) % 360).toFixed(1)} ${RADAR.x} ${RADAR.y})`,
      );

      // Clock chip
      const text = formatClock(t);
      if (clockRef.current && text !== lastClock.current) {
        clockRef.current.textContent = text;
        lastClock.current = text;
      }

      // Tell React when anything it shows has changed
      const phase = phaseAt(c.target ?? t);
      const next: SceneStatus = {
        phase,
        inWatch: status.inWatch,
        warningId: status.warning?.id ?? null,
        activeIds: status.active.map((w) => w.id),
        playing: c.playing,
        atEnd: t >= DAY_END - 0.5,
      };
      const key = JSON.stringify(next);
      if (key !== lastKey.current) {
        lastKey.current = key;
        onStatusRef.current(next);
      }
    };
    paint.current(clock.current.t, elapsedRef.current);
  });

  const handled = useRef(0);
  useEffect(() => {
    // Each command acts once, even if the effect runs again (Strict Mode, hot reload).
    if (command.n === handled.current) return;
    handled.current = command.n;
    const c = clock.current;
    if (command.kind === 'goto') {
      c.playing = false;
      if (reducedMotion) {
        c.t = command.at;
        c.target = null;
      } else c.target = command.at;
    } else if (command.kind === 'play') {
      if (reducedMotion) return;
      if (c.t >= command.stopAt - 0.5) c.t = DAY_START;
      c.target = null;
      c.stopAt = command.stopAt;
      c.playing = true;
    } else if (command.kind === 'pause') {
      c.playing = false;
    }
    paint.current(c.t, elapsedRef.current);
    // Only a new command (a new n) should act; the rest is read when it arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [command.n]);

  useFrame((dt, elapsed) => {
    elapsedRef.current = elapsed;
    const c = clock.current;
    if (c.playing) {
      c.t = Math.min(c.stopAt, c.t + playRate(c.t) * dt);
      if (c.t >= c.stopAt) c.playing = false;
    } else if (c.target != null) {
      const d = c.target - c.t;
      const eased = d * Math.min(1, dt * 3.4);
      const floor = Math.sign(d) * Math.min(Math.abs(d), 30 * dt);
      c.t += Math.abs(eased) > Math.abs(floor) ? eased : floor;
      if (Math.abs(c.target - c.t) < 0.25) {
        c.t = c.target;
        c.target = null;
      }
    }
    paint.current(c.t, elapsed, dt);
  }, inView && !reducedMotion);

  const style = POLY_STYLE[threat];
  const violent = threat === 'catastrophic';

  return (
    <svg
      ref={root}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="ww-land" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor="#141d2a" />
          <stop offset="0.55" stopColor="#101824" />
          <stop offset="1" stopColor="#0b111b" />
        </linearGradient>
        <radialGradient id="ww-vignette" cx="0.5" cy="0.48" r="0.75">
          <stop offset="0.6" stopColor="#05080e" stopOpacity="0" />
          <stop offset="1" stopColor="#05080e" stopOpacity="0.75" />
        </radialGradient>
        <radialGradient id="ww-field" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#24331f" stopOpacity="0.55" />
          <stop offset="1" stopColor="#24331f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ww-sweep" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#7cf5a0" stopOpacity="0" />
          <stop offset="1" stopColor="#7cf5a0" stopOpacity="0.16" />
        </linearGradient>
        <pattern id="ww-sections" width="22" height="22" patternUnits="userSpaceOnUse">
          <path d="M22 0 L0 0 0 22" fill="none" stroke="#b9c7e6" strokeOpacity="0.035" />
        </pattern>
        <filter id="ww-echo" x="-40%" y="-60%" width="180%" height="220%">
          <feGaussianBlur stdDeviation="2.4" />
        </filter>
        <filter id="ww-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        <filter id="ww-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      {/* Land */}
      <rect width={VIEW_W} height={VIEW_H} fill="url(#ww-land)" />
      {[
        [210, 160, 220],
        [690, 380, 260],
        [480, 90, 160],
        [120, 430, 180],
      ].map(([cx, cy, r]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="url(#ww-field)" />
      ))}
      <rect width={VIEW_W} height={VIEW_H} fill="url(#ww-sections)" />

      {/* River and lake */}
      <path
        d="M236 -10 C262 70 196 140 292 206 S 430 318 386 414 S 470 516 532 560"
        fill="none"
        stroke="#1d4366"
        strokeWidth="3.4"
        strokeLinecap="round"
      />
      <path
        d="M236 -10 C262 70 196 140 292 206 S 430 318 386 414 S 470 516 532 560"
        fill="none"
        stroke="#3b6f9a"
        strokeOpacity="0.35"
        strokeWidth="1"
      />
      <ellipse cx="708" cy="420" rx="30" ry="13" fill="#1b3f60" transform="rotate(-18 708 420)" />

      {/* Roads: an interstate east to west, highways north to south */}
      <path
        d="M-10 322 C 180 300 360 318 520 304 S 800 268 970 282"
        fill="none"
        stroke="#5d687f"
        strokeWidth="2.8"
      />
      <path
        d="M-10 322 C 180 300 360 318 520 304 S 800 268 970 282"
        fill="none"
        stroke="#0e141f"
        strokeWidth="0.8"
      />
      {[
        'M612 -10 C 600 140 622 300 606 550',
        'M168 -10 C 186 190 160 380 204 550',
        'M-10 120 C 200 128 420 104 620 118 S 860 140 970 128',
      ].map((d) => (
        <path key={d} d={d} fill="none" stroke="#475168" strokeWidth="1.4" />
      ))}

      {/* Counties */}
      <g fill="none" stroke="#a9bbdf" strokeOpacity="0.2" strokeWidth="1" strokeDasharray="5 3">
        {COUNTIES.map((c) => (
          <polygon key={c.id} points={pts(c.points)} />
        ))}
      </g>
      <g
        className="max-sm:hidden"
        fill="#c6d1e6"
        fillOpacity="0.28"
        fontSize="9.5"
        fontWeight="600"
        letterSpacing="0.14em"
        textAnchor="middle"
      >
        {COUNTIES.filter((c) => COUNTY_LABELS[c.id]).map((c) => (
          <text key={c.id} x={c.center.x} y={c.center.y - 30}>
            {COUNTY_LABELS[c.id]!.toUpperCase()}
          </text>
        ))}
      </g>

      {/* NWS radar site and its sweep */}
      <g ref={sweep}>
        <path
          d={`M${RADAR.x} ${RADAR.y} L${RADAR.x + 240} ${RADAR.y} A240 240 0 0 0 ${(RADAR.x + 240 * Math.cos(Math.PI / 6)).toFixed(1)} ${RADAR.y - 120} Z`}
          fill="url(#ww-sweep)"
        />
      </g>
      <circle cx={RADAR.x} cy={RADAR.y} r="2.6" fill="#7cf5a0" opacity="0.8" />
      <text
        className="max-sm:hidden"
        x={RADAR.x - 8}
        y={RADAR.y + 3.5}
        textAnchor="end"
        fontSize="9"
        fontWeight="600"
        letterSpacing="0.12em"
        fill="#7cf5a0"
        fillOpacity="0.6"
      >
        RADAR SITE
      </text>

      {/* Tornado Watch: whole counties, for hours */}
      <g ref={watchRef} opacity="0">
        {watchCounties.map((c) => (
          <polygon key={c.id} points={pts(c.points)} fill={WATCH_YELLOW} fillOpacity="0.055" />
        ))}
        <g stroke={WATCH_YELLOW} strokeLinecap="round" fill="none">
          <g strokeOpacity="0.35" strokeWidth="6" filter="url(#ww-glow)">
            {outline.map(([a, b], i) => (
              <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            ))}
          </g>
          <g strokeOpacity="0.9" strokeWidth="2">
            {outline.map(([a, b], i) => (
              <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
            ))}
          </g>
        </g>
        <text
          x="348"
          y="104"
          fill="#ffff8a"
          fontSize="11"
          fontWeight="700"
          letterSpacing="0.12em"
          stroke="#0b111b"
          strokeWidth="3"
          paintOrder="stroke"
          className="max-sm:[font-size:19px]"
        >
          TORNADO WATCH
        </text>
        <text
          x="348"
          y="119"
          fill="#ffff8a"
          fillOpacity="0.8"
          fontSize="10"
          fontWeight="500"
          stroke="#0b111b"
          strokeWidth="3"
          paintOrder="stroke"
          className="num max-sm:hidden"
        >
          until 9 PM
        </text>
      </g>

      {/* Warning fills sit under the radar echo */}
      {WARNINGS.map((w, i) => (
        <g
          key={w.id}
          ref={(el) => {
            warnFill.current[i] = el;
          }}
          opacity="0"
          visibility="hidden"
        >
          <polygon points={pts(w.polygon)} fill={WARN_RED} fillOpacity={style.fill} />
        </g>
      ))}

      {/* Towns */}
      {TOWNS.map((town) => (
        <g key={town.name} fill="#c9d3e4" fillOpacity="0.55">
          {Array.from({ length: 7 }, (_, k) => {
            const dx = ((k * 37) % 5) - 2;
            const dy = ((k * 23) % 3) - 1;
            const s = town.size;
            return (
              <rect
                key={k}
                x={town.at.x + dx * 6 * s - 2.5}
                y={town.at.y + dy * 6 * s - 2}
                width={4.5 * s}
                height={3.6 * s}
                rx="0.8"
              />
            );
          })}
        </g>
      ))}

      {/* Damage path of a confirmed tornado */}
      <line
        ref={trail}
        x1={trailStart.x}
        y1={trailStart.y}
        x2={trailStart.x}
        y2={trailStart.y}
        stroke="#d8b08c"
        strokeOpacity={violent ? 0.42 : 0.34}
        strokeWidth={violent ? 9 : 5}
        strokeLinecap="round"
        visibility="hidden"
      />
      <line
        ref={trailCore}
        x1={trailStart.x}
        y1={trailStart.y}
        x2={trailStart.x}
        y2={trailStart.y}
        stroke="#f3dcc4"
        strokeOpacity="0.7"
        strokeWidth={violent ? 2.4 : 1.4}
        strokeLinecap="round"
        visibility="hidden"
      />

      {/* Radar echo of the supercell: storm relative, x ahead, y to the right of its motion */}
      <g ref={storm} visibility="hidden" opacity="0">
        {/* Anvil cloud streaming downstream */}
        <ellipse
          cx="96"
          cy="-26"
          rx="120"
          ry="44"
          fill="#dfe6f2"
          opacity="0.07"
          filter="url(#ww-soft)"
        />
        <g filter="url(#ww-echo)">
          <path
            d="M80 -14 C82 -40 30 -52 -6 -44 C-40 -37 -63 -18 -61 2 C-60 14 -51 20 -41 17 C-22 14 0 20 22 16 C50 12 78 6 80 -14 Z"
            fill="#2fb84f"
            fillOpacity="0.7"
          />
          <path
            d="M-44 8 C-55 23 -51 43 -32 46 C-16 48 -8 35 -16 27"
            fill="none"
            stroke="#2fb84f"
            strokeOpacity="0.75"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M54 -14 C54 -31 20 -40 -8 -34 C-32 -29 -47 -15 -45 0 C-44 10 -31 12 -18 10 C4 8 52 4 54 -14 Z"
            fill="#e4d43a"
            fillOpacity="0.85"
          />
          <path
            d="M-42 9 C-50 23 -46 39 -31 41 C-20 42 -14 35 -18 29"
            fill="none"
            stroke="#e4d43a"
            strokeOpacity="0.8"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <g ref={core}>
            <path
              d="M20 -12 C18 -27 -6 -30 -21 -24 C-35 -18 -37 -3 -29 4 C-19 9 22 4 20 -12 Z"
              fill="#f08a24"
            />
            <ellipse cx="-12" cy="-9" rx="14" ry="9.5" fill="#e5383b" />
            <ellipse cx="-14" cy="-7" rx="5.5" ry="4" fill="#d94ae0" />
          </g>
        </g>
        {/* Storm motion */}
        <g
          stroke="#ffffff"
          strokeOpacity="0.55"
          strokeWidth="1.6"
          fill="none"
          strokeLinecap="round"
        >
          <line x1="94" y1="0" x2="138" y2="0" strokeDasharray="4 5" />
          <path d="M131 -5 L139 0 L131 5" />
        </g>
        {/* Rotation at the hook */}
        <g ref={spin}>
          <g ref={rotation} opacity="0">
            <circle
              r="11"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.85"
              strokeWidth="1.6"
              strokeDasharray="13 4.3"
            />
            <path
              d="M11 0 l-3 -4 M11 0 l3.5 -3"
              stroke="#ffffff"
              strokeOpacity="0.85"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </g>
          <g ref={tornado} opacity="0">
            <circle r={violent ? 12 : 9} fill="#eef0f5" opacity="0.42" filter="url(#ww-glow)" />
            {[0, 120, 240].map((a) => (
              <path
                key={a}
                d={violent ? 'M0 0 C 6 -2 12 2 13 9' : 'M0 0 C 5 -2 9 2 10 7'}
                transform={`rotate(${a})`}
                fill="none"
                stroke="#ffffff"
                strokeWidth={violent ? 2.6 : 2}
                strokeLinecap="round"
              />
            ))}
            <circle r={violent ? 3.4 : 2.6} fill="#ffffff" />
          </g>
        </g>
      </g>

      {/* Warning outlines sit on top of the radar, as on NWS maps */}
      {WARNINGS.map((w, i) => {
        // Expiry label just outside the polygon's left (northwest) side, clear of the echo.
        const edge = lerp(w.polygon[0]!, w.polygon[3]!, 0.72);
        const at = { x: edge.x - RIGHT.x * 15, y: edge.y - RIGHT.y * 15 };
        return (
          <g
            key={w.id}
            ref={(el) => {
              warnLine.current[i] = el;
            }}
            opacity="0"
            visibility="hidden"
          >
            <polygon
              ref={(el) => {
                warnGlow.current[i] = el;
              }}
              points={pts(w.polygon)}
              fill="none"
              stroke={WARN_RED}
              strokeWidth={style.width * 3}
              strokeLinejoin="round"
              filter="url(#ww-glow)"
            />
            <polygon
              points={pts(w.polygon)}
              fill="none"
              stroke="#ff3b3b"
              strokeWidth={style.width}
              strokeLinejoin="round"
            />
            {violent && (
              <polygon
                points={pts(w.polygon)}
                fill="none"
                stroke="#ffd2d2"
                strokeWidth="1"
                strokeDasharray="6 5"
                strokeLinejoin="round"
              />
            )}
            <text
              x={at.x}
              y={at.y}
              fill="#ffd0d0"
              fontSize="10"
              fontWeight="600"
              textAnchor="middle"
              stroke="#140808"
              strokeWidth="3"
              paintOrder="stroke"
              className="num max-sm:[font-size:17px]"
            >
              until {formatClock(w.expires)}
            </text>
          </g>
        );
      })}

      {/* Town names, above the radar so they stay readable */}
      <g
        fontSize="11"
        fontWeight="600"
        fill="#eef2f8"
        fillOpacity="0.82"
        stroke="#0b111b"
        strokeWidth="3"
        paintOrder="stroke"
      >
        <g className="max-sm:hidden">
          {TOWNS.filter((t) => t.name !== 'Ashford').map((town) => (
            <text key={town.name} x={town.at.x + 14} y={town.at.y + 4}>
              {town.name}
            </text>
          ))}
          <text x={YOU.x + 20} y={YOU.y + 22}>
            Ashford
          </text>
        </g>
      </g>

      {/* You. On phones the pin grows so it stays easy to find. */}
      <g
        className="max-sm:[transform:scale(1.7)]"
        style={{ transformBox: 'view-box', transformOrigin: `${YOU.x}px ${YOU.y}px` }}
      >
        <circle
          ref={youPulse}
          cx={YOU.x}
          cy={YOU.y}
          r="12"
          fill="none"
          stroke="#ff5a5a"
          strokeWidth="2"
          opacity="0"
        />
        <circle
          ref={youRing}
          cx={YOU.x}
          cy={YOU.y}
          r="11.5"
          fill="#0b111b"
          stroke="#ffffff"
          strokeWidth="2.2"
        />
        <path
          d={`M${YOU.x - 5.5} ${YOU.y + 0.5} L${YOU.x} ${YOU.y - 5} L${YOU.x + 5.5} ${YOU.y + 0.5} M${YOU.x - 3.8} ${YOU.y - 0.6} V${YOU.y + 5} H${YOU.x + 3.8} V${YOU.y - 0.6}`}
          fill="none"
          stroke="#7cf5a0"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text
          x={YOU.x}
          y={YOU.y - 18}
          textAnchor="middle"
          fontSize="11"
          fontWeight="700"
          fill="#7cf5a0"
          stroke="#0b111b"
          strokeWidth="3"
          paintOrder="stroke"
        >
          You
        </text>
      </g>

      <rect width={VIEW_W} height={VIEW_H} fill="url(#ww-vignette)" pointerEvents="none" />
    </svg>
  );
}
