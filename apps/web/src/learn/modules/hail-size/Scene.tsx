import { motion } from 'motion/react';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useInView } from '../../kit';
import { ArtDefs, Hailstone, ObjectArt } from './art';
import {
  animationMph,
  fallBandFor,
  FALL_BANDS,
  HAIL_RAMP,
  HAIL_SIZES,
  INCH_TO_CM,
  seeded,
  sizeT,
  type HailSize,
} from './science';

/**
 * A hailstone held up against the object it is compared to, both drawn to the
 * same scale over a ruler in inches and centimeters. The view zooms so even a
 * pea size stone stays legible, while the tray along the bottom keeps every
 * size at true relative scale. Hail falls behind it all at speeds scaled from
 * the NSSL estimates. One animation loop writes straight to the SVG.
 */

const VIEW_W = 960;
const VIEW_H = 600;
const CENTER_X = 480;
const BASE_Y = 368; // items rest on the ruler's top edge
const RULER_H = 72;
const RULER_END = 856;
const HORIZON = 448;
const FAR_GROUND = 504;
const GAP = 48;
const TRAY_W = 660;
const LINEUP_BASE = 582;
const LINEUP_PPI = 8;
const POOL = 40;
const SPLASHES = 14;
/** Screen pixels per second for each mph of fall speed (stylized, but proportional). */
const PX_PER_MPH = 4.4;
const WIND = 0.14;

/** On screen radius of the specimen, growing slowly with size so small stones stay legible. */
const displayRadius = (inches: number) => 46 + 72 * sizeT(inches);

const bgRadius = (inches: number) => 1.3 + 2.2 * Math.sqrt(inches);
const bgCount = (inches: number) =>
  Math.max(18, Math.min(POOL, Math.round(44 - 8 * Math.log(inches / 0.25))));

const FRACTION_LABEL: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
const inchLabel = (v: number) => {
  const whole = Math.floor(v + 1e-6);
  const frac = Math.round((v - whole) * 100) / 100;
  if (!frac) return String(whole);
  return `${whole || ''}${FRACTION_LABEL[frac] ?? ''}`;
};

interface Layout {
  stoneCx: number;
  objCx: number;
  r: number;
  rObj: number;
  ppi: number;
  x0: number;
}

function layoutFor(inches: number, compareInches: number): Layout {
  const r = displayRadius(inches);
  const ppi = (2 * r) / inches;
  const rObj = (compareInches * ppi) / 2;
  const total = 2 * r + GAP + 2 * rObj;
  const left = CENTER_X - total / 2;
  return { stoneCx: left + r, objCx: left + 2 * r + GAP + rObj, r, rObj, ppi, x0: left };
}

interface Ruler {
  inchTicks: string;
  cmTicks: string;
  inchLabels: { x: number; text: string }[];
  cmLabels: { x: number; text: string }[];
}

function rulerFor(ppi: number, x0: number, compact: boolean): Ruler {
  const top = BASE_Y;
  const bottom = BASE_Y + RULER_H;
  const units = [1 / 16, 1 / 8, 1 / 4, 1 / 2, 1];
  const u = units.find((v) => v * ppi >= 7) ?? 1;
  let inchTicks = '';
  for (let k = 0; ; k++) {
    const v = k * u;
    const x = x0 + v * ppi;
    if (x > RULER_END - 8) break;
    const sixteenths = Math.round(v * 16);
    const h =
      sixteenths % 16 === 0
        ? 22
        : sixteenths % 8 === 0
          ? 15
          : sixteenths % 4 === 0
            ? 11
            : sixteenths % 2 === 0
              ? 8
              : 5;
    inchTicks += `M${x.toFixed(1)} ${top}v${h}`;
  }
  const ppc = ppi / INCH_TO_CM;
  const cu = [0.1, 0.5, 1, 2, 5].find((v) => v * ppc >= 5) ?? 5;
  let cmTicks = '';
  for (let k = 0; ; k++) {
    const v = k * cu;
    const x = x0 + v * ppc;
    if (x > RULER_END - 8) break;
    const tenths = Math.round(v * 10);
    const h = tenths % 10 === 0 ? 13 : tenths % 5 === 0 ? 8 : 5;
    cmTicks += `M${x.toFixed(1)} ${bottom}v${-h}`;
  }
  const minGap = compact ? 74 : 44;
  const inchStep = [0.25, 0.5, 1, 2, 5, 10].find((s) => s * ppi >= minGap) ?? 10;
  const inchLabels: Ruler['inchLabels'] = [];
  for (let v = 0; x0 + v * ppi <= RULER_END - (compact ? 64 : 36); v += inchStep) {
    inchLabels.push({ x: x0 + v * ppi, text: inchLabel(v) });
  }
  const cmStep = [1, 2, 5, 10, 20].find((s) => s * ppc >= (compact ? 80 : 34)) ?? 20;
  const cmLabels: Ruler['cmLabels'] = [];
  for (let v = 0; x0 + v * ppc <= RULER_END - 40; v += cmStep) {
    cmLabels.push({ x: x0 + v * ppc, text: String(v) });
  }
  return { inchTicks, cmTicks, inchLabels, cmLabels };
}

/**
 * The tray along the bottom: every chart size, true relative scale. On a small
 * stage it shifts left to leave room for the pause button.
 */
function lineupFor(compact: boolean) {
  const gap = 15;
  const center = compact ? 440 : CENTER_X;
  const widths = HAIL_SIZES.map((s) => s.inches * LINEUP_PPI);
  const total = widths.reduce((a, w) => a + w, 0) + gap * (HAIL_SIZES.length - 1);
  let x = center - total / 2;
  const items = HAIL_SIZES.map((s, i) => {
    const w = widths[i]!;
    const item = { size: s, cx: x + w / 2, r: w / 2 };
    x += w + gap;
    return item;
  });
  const tray = { x: center - TRAY_W / 2, y: 498, w: TRAY_W, h: 96 };
  return { items, tray };
}

interface Particle {
  x: number;
  y: number;
  vy: number;
  ground: number;
  depth: number;
  jitter: number;
  state: 0 | 1 | 2;
  t: number;
}

interface SceneProps {
  size: HailSize;
  /** The object drawn beside the stone: the matching one, or a softball for the record. */
  compare: HailSize;
  index: number;
  reducedMotion: boolean;
  paused: boolean;
  /** Small stage: larger type and fewer labels. */
  compact: boolean;
}

export function Scene({ size, compare, index, reducedMotion, paused, compact }: SceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const stoneG = useRef<SVGGElement>(null);
  const objG = useRef<SVGGElement>(null);
  const stoneShadow = useRef<SVGEllipseElement>(null);
  const objShadow = useRef<SVGEllipseElement>(null);
  const stoneLabel = useRef<SVGTextElement>(null);
  const objLabel = useRef<SVGTextElement>(null);
  const rulerBody = useRef<SVGRectElement>(null);
  const inchTicks = useRef<SVGPathElement>(null);
  const cmTicks = useRef<SVGPathElement>(null);
  const band = useRef<SVGRectElement>(null);
  const inchText = useRef<(SVGTextElement | null)[]>([]);
  const cmText = useRef<(SVGTextElement | null)[]>([]);
  const hail = useRef<(SVGLineElement | null)[]>([]);
  const splash = useRef<(SVGEllipseElement | null)[]>([]);

  const color = HAIL_RAMP[index] ?? HAIL_RAMP[0];

  // Animated values live in a ref: the log of the shown size, and the shown comparison size.
  const shown = useRef({ ln: Math.log(size.inches), cmp: Math.log(compare.inches), ready: false });
  const particles = useRef<Particle[]>([]);
  const splashes = useRef(Array.from({ length: SPLASHES }, () => ({ x: 0, y: 0, t: 1, r: 3 })));
  const rand = useMemo(() => seeded(42), []);

  /** Writes the specimen, ruler, and labels for a given (possibly mid animation) size. */
  const apply = (inches: number, compareInches: number) => {
    const l = layoutFor(inches, compareInches);
    stoneG.current?.setAttribute(
      'transform',
      `translate(${l.stoneCx.toFixed(2)} ${(BASE_Y - l.r).toFixed(2)}) scale(${(l.r / 100).toFixed(4)})`,
    );
    objG.current?.setAttribute(
      'transform',
      `translate(${l.objCx.toFixed(2)} ${(BASE_Y - l.rObj).toFixed(2)}) scale(${(l.rObj / 100).toFixed(4)})`,
    );
    for (const [el, cx, r] of [
      [stoneShadow.current, l.stoneCx, l.r],
      [objShadow.current, l.objCx, l.rObj],
    ] as const) {
      el?.setAttribute('cx', cx.toFixed(1));
      el?.setAttribute('rx', (r * 0.85).toFixed(1));
      el?.setAttribute('ry', Math.max(2, r * 0.1).toFixed(1));
    }
    const labelY = (r: number) => (BASE_Y - 2 * r - 18).toFixed(1);
    stoneLabel.current?.setAttribute('x', l.stoneCx.toFixed(1));
    stoneLabel.current?.setAttribute('y', labelY(l.r * 1.06));
    objLabel.current?.setAttribute('x', l.objCx.toFixed(1));
    objLabel.current?.setAttribute('y', labelY(Math.max(l.rObj, 14)));

    rulerBody.current?.setAttribute('x', (l.x0 - 30).toFixed(1));
    rulerBody.current?.setAttribute('width', (RULER_END + 30 - l.x0).toFixed(1));
    band.current?.setAttribute('x', l.x0.toFixed(1));
    band.current?.setAttribute('width', (inches * l.ppi).toFixed(1));
    const ruler = rulerFor(l.ppi, l.x0, compact);
    inchTicks.current?.setAttribute('d', ruler.inchTicks);
    cmTicks.current?.setAttribute('d', ruler.cmTicks);
    inchText.current.forEach((el, i) => {
      const lab = ruler.inchLabels[i];
      if (!el) return;
      el.setAttribute('opacity', lab ? '1' : '0');
      if (!lab) return;
      el.setAttribute('x', lab.x.toFixed(1));
      if (el.textContent !== lab.text) el.textContent = lab.text;
    });
    cmText.current.forEach((el, i) => {
      const lab = ruler.cmLabels[i];
      if (!el) return;
      el.setAttribute('opacity', lab && !compact ? '1' : '0');
      if (!lab) return;
      el.setAttribute('x', lab.x.toFixed(1));
      if (el.textContent !== lab.text) el.textContent = lab.text;
    });
  };

  const spawn = (p: Particle, anywhere: boolean) => {
    p.depth = rand();
    p.ground = HORIZON + 4 + p.depth * (FAR_GROUND - HORIZON - 8);
    p.x = rand() * (VIEW_W + 160) - 140;
    p.y = anywhere ? -40 + rand() * (p.ground + 40) : -30 - rand() * 220;
    p.jitter = 0.88 + rand() * 0.24;
    p.state = 0;
    p.vy = 0;
    p.t = 0;
  };

  /** Hail placement for a still frame: some stones resting, some caught mid air. */
  const drawStill = (inches: number) => {
    const count = bgCount(inches);
    const r = bgRadius(inches);
    const still = seeded(7);
    hail.current.forEach((el, i) => {
      if (!el) return;
      if (i >= count) {
        el.setAttribute('opacity', '0');
        return;
      }
      const depth = still();
      const ground = HORIZON + 4 + depth * (FAR_GROUND - HORIZON - 8);
      const x = still() * VIEW_W;
      const resting = i % 3 === 0;
      const y = resting ? ground : 40 + still() * (ground - 80);
      const len = resting ? 0 : animationMph(fallBandFor(inches) ?? FALL_BANDS.typical) * 0.22;
      el.setAttribute('x1', (x - len * WIND).toFixed(1));
      el.setAttribute('y1', (y - len).toFixed(1));
      el.setAttribute('x2', x.toFixed(1));
      el.setAttribute('y2', y.toFixed(1));
      el.setAttribute('stroke-width', (2 * r * (0.7 + 0.6 * depth)).toFixed(2));
      el.setAttribute('opacity', resting ? '0.85' : '0.6');
    });
    splash.current.forEach((el) => el?.setAttribute('opacity', '0'));
  };

  // Still frames: the first paint, and every change while motion is reduced.
  useLayoutEffect(() => {
    if (reducedMotion || !shown.current.ready) {
      shown.current = { ln: Math.log(size.inches), cmp: Math.log(compare.inches), ready: true };
      drawStill(size.inches);
    }
    // Otherwise keep the current, possibly mid animation, values; the loop eases from there.
    apply(Math.exp(shown.current.ln), Math.exp(shown.current.cmp));
    // apply and drawStill only touch refs; they need to rerun when the inputs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.inches, compare.inches, reducedMotion, compact]);

  useFrame((dt) => {
    // Ease the shown size in log space so growth feels even from a pea to the record.
    const s = shown.current;
    const k = 1 - Math.exp(-dt * 7);
    const targetLn = Math.log(size.inches);
    const targetCmp = Math.log(compare.inches);
    if (Math.abs(targetLn - s.ln) > 1e-4 || Math.abs(targetCmp - s.cmp) > 1e-4) {
      s.ln += (targetLn - s.ln) * k;
      s.cmp += (targetCmp - s.cmp) * k;
      apply(Math.exp(s.ln), Math.exp(s.cmp));
    }

    if (particles.current.length === 0) {
      particles.current = Array.from({ length: POOL }, () => {
        const p: Particle = { x: 0, y: 0, vy: 0, ground: 0, depth: 0, jitter: 1, state: 0, t: 0 };
        spawn(p, true);
        return p;
      });
    }
    if (paused) return;

    const inches = Math.exp(s.ln);
    const speed = animationMph(fallBandFor(size.inches) ?? FALL_BANDS.typical) * PX_PER_MPH;
    const radius = bgRadius(inches);
    const count = bgCount(inches);
    particles.current.forEach((p, i) => {
      const el = hail.current[i];
      if (!el) return;
      if (i >= count) {
        el.setAttribute('opacity', '0');
        return;
      }
      const v = speed * (0.6 + 0.55 * p.depth) * p.jitter;
      let len = 0;
      let opacity = 0.35 + 0.5 * p.depth;
      if (p.state === 0) {
        p.y += v * dt;
        p.x += v * WIND * dt;
        len = Math.min(48, v * 0.05);
        if (p.y >= p.ground) {
          p.y = p.ground;
          p.state = 1;
          p.vy = -v * (0.12 + 0.06 * p.depth);
          const sp = splashes.current.find((q) => q.t >= 1);
          if (sp)
            Object.assign(sp, { x: p.x, y: p.ground, t: 0, r: radius * (0.7 + 0.6 * p.depth) });
        }
      } else if (p.state === 1) {
        p.vy += 1700 * dt;
        p.y += p.vy * dt;
        p.x += v * WIND * 0.35 * dt;
        if (p.y >= p.ground && p.vy > 0) {
          p.y = p.ground;
          p.state = 2;
          p.t = 0;
        }
      } else {
        p.t += dt;
        opacity *= Math.max(0, 1 - p.t / 0.9);
        if (p.t > 0.9) spawn(p, false);
      }
      el.setAttribute('x1', (p.x - len * WIND).toFixed(1));
      el.setAttribute('y1', (p.y - len).toFixed(1));
      el.setAttribute('x2', p.x.toFixed(1));
      el.setAttribute('y2', p.y.toFixed(1));
      el.setAttribute('stroke-width', (2 * radius * (0.7 + 0.6 * p.depth)).toFixed(2));
      el.setAttribute('opacity', opacity.toFixed(2));
    });

    splashes.current.forEach((sp, i) => {
      const el = splash.current[i];
      if (!el) return;
      if (sp.t >= 1) {
        el.setAttribute('opacity', '0');
        return;
      }
      sp.t = Math.min(1, sp.t + dt / 0.45);
      const rx = sp.r * (1.2 + 3.2 * sp.t);
      el.setAttribute('cx', sp.x.toFixed(1));
      el.setAttribute('cy', sp.y.toFixed(1));
      el.setAttribute('rx', rx.toFixed(1));
      el.setAttribute('ry', (rx * 0.28).toFixed(1));
      el.setAttribute('opacity', (0.45 * (1 - sp.t)).toFixed(2));
    });
  }, inView && !reducedMotion);

  const compareIsOther = compare.id !== size.id;
  const { items: lineup, tray: TRAY } = useMemo(() => lineupFor(compact), [compact]);
  const fontRuler = compact ? 26 : 16;

  return (
    <svg
      ref={root}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <ArtDefs />
        <linearGradient id="hs-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#151b2c" />
          <stop offset="0.45" stopColor="#2b3348" />
          <stop offset="0.78" stopColor="#4a5266" />
          <stop offset="1" stopColor="#6c6f7c" />
        </linearGradient>
        <linearGradient id="hs-far" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#3a4636" />
          <stop offset="1" stopColor="#273024" />
        </linearGradient>
        <linearGradient id="hs-near" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#1d2419" />
          <stop offset="1" stopColor="#11150f" />
        </linearGradient>
        <radialGradient id="hs-spot" cx="0.5" cy="0.62" r="0.5">
          <stop offset="0" stopColor="#c9dcf2" stopOpacity="0.2" />
          <stop offset="1" stopColor="#c9dcf2" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hs-ruler" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e9eef6" stopOpacity="0.24" />
          <stop offset="1" stopColor="#c6d0de" stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id="hs-shaft" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#c9d6e6" stopOpacity="0.2" />
          <stop offset="1" stopColor="#c9d6e6" stopOpacity="0.03" />
        </linearGradient>
        <filter id="hs-soft" x="-30%" y="-60%" width="160%" height="220%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
        <filter id="hs-blur6" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="6" />
        </filter>
      </defs>

      {/* Storm sky with a pale hail shaft under the cloud base */}
      <rect width={VIEW_W} height={VIEW_H} fill="url(#hs-sky)" />
      <g filter="url(#hs-soft)">
        <ellipse cx="140" cy="20" rx="380" ry="92" fill="#0f1422" />
        <ellipse cx="560" cy="6" rx="480" ry="100" fill="#121828" />
        <ellipse cx="900" cy="30" rx="320" ry="90" fill="#0f1422" />
        <ellipse cx="520" cy="96" rx="420" ry="34" fill="#20283a" opacity="0.8" />
      </g>
      <g filter="url(#hs-blur6)">
        <path d="M540 92 L800 92 L872 452 L596 452 Z" fill="url(#hs-shaft)" />
        <path d="M40 92 L200 92 L254 452 L74 452 Z" fill="url(#hs-shaft)" />
      </g>
      <path d="M0 410 Q140 386 280 402 T560 396 T820 390 T960 402 V452 H0Z" fill="#363d4c" />

      {/* Far field where the hail lands */}
      <rect y={HORIZON} width={VIEW_W} height={FAR_GROUND - HORIZON} fill="url(#hs-far)" />
      <rect y={FAR_GROUND} width={VIEW_W} height={VIEW_H - FAR_GROUND} fill="url(#hs-near)" />

      {/* Falling hail and the little bursts where it hits */}
      <g>
        {Array.from({ length: SPLASHES }, (_, i) => (
          <ellipse
            key={i}
            ref={(el) => {
              splash.current[i] = el;
            }}
            fill="none"
            stroke="#e8f1fb"
            strokeWidth="1.2"
            opacity="0"
          />
        ))}
        {Array.from({ length: POOL }, (_, i) => (
          <line
            key={i}
            ref={(el) => {
              hail.current[i] = el;
            }}
            stroke="#e6f0fb"
            strokeLinecap="round"
            opacity="0"
          />
        ))}
      </g>

      {/* Specimen: the stone and its object on a ruler */}
      <ellipse cx={CENTER_X} cy="300" rx="380" ry="210" fill="url(#hs-spot)" />
      <ellipse
        ref={stoneShadow}
        cy={BASE_Y + 2}
        fill="#000000"
        opacity="0.4"
        filter="url(#hs-blur3)"
      />
      <ellipse
        ref={objShadow}
        cy={BASE_Y + 2}
        fill="#000000"
        opacity="0.4"
        filter="url(#hs-blur3)"
      />
      <g ref={stoneG}>
        <Hailstone inches={size.inches} />
      </g>
      <g ref={objG}>
        <motion.g
          key={compare.id}
          initial={{ opacity: reducedMotion ? 1 : 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.35 }}
        >
          <ObjectArt id={compare.id} />
        </motion.g>
      </g>
      {!compact && (
        <>
          <text
            ref={stoneLabel}
            textAnchor="middle"
            fontSize="15"
            fontWeight="600"
            letterSpacing="1.6"
            fill="#ffffff"
            opacity="0.72"
          >
            HAILSTONE
          </text>
          <text
            ref={objLabel}
            textAnchor="middle"
            fontSize="15"
            fontWeight="600"
            letterSpacing="1.6"
            fill="#ffffff"
            opacity="0.72"
          >
            {(compareIsOther ? `${compare.name}, for scale` : compare.name).toUpperCase()}
          </text>
        </>
      )}

      {/* Clear acrylic ruler, inches on top, centimeters below */}
      <g>
        <rect
          ref={rulerBody}
          y={BASE_Y}
          height={RULER_H}
          rx="6"
          fill="url(#hs-ruler)"
          stroke="#ffffff"
          strokeOpacity="0.28"
        />
        <rect ref={band} y={BASE_Y} height="4" fill={color} />
        <path ref={inchTicks} stroke="#f3f6fb" strokeOpacity="0.9" strokeWidth="1.4" fill="none" />
        <path ref={cmTicks} stroke="#f3f6fb" strokeOpacity="0.65" strokeWidth="1.2" fill="none" />
        {Array.from({ length: 16 }, (_, i) => (
          <text
            key={i}
            ref={(el) => {
              inchText.current[i] = el;
            }}
            y={BASE_Y + (compact ? 52 : 38)}
            textAnchor="middle"
            fontSize={fontRuler}
            fontWeight="600"
            fill="#f6f8fc"
            opacity="0"
            className="num"
          />
        ))}
        {Array.from({ length: 16 }, (_, i) => (
          <text
            key={i}
            ref={(el) => {
              cmText.current[i] = el;
            }}
            y={BASE_Y + RULER_H - 17}
            textAnchor="middle"
            fontSize="13"
            fill="#dfe6f0"
            opacity="0"
            className="num"
          />
        ))}
        <text
          x={RULER_END - 12}
          y={BASE_Y + (compact ? 52 : 38)}
          textAnchor="end"
          fontSize={compact ? 22 : 13}
          fontWeight="600"
          fill="#f6f8fc"
          opacity="0.75"
        >
          in
        </text>
        {!compact && (
          <text
            x={RULER_END - 12}
            y={BASE_Y + RULER_H - 17}
            textAnchor="end"
            fontSize="12"
            fill="#dfe6f0"
            opacity="0.7"
          >
            cm
          </text>
        )}
      </g>

      {/* True scale tray */}
      <rect
        x={TRAY.x}
        y={TRAY.y}
        width={TRAY.w}
        height={TRAY.h}
        rx="12"
        fill="#06080d"
        fillOpacity="0.45"
        stroke="#ffffff"
        strokeOpacity="0.1"
      />
      {!compact && (
        <text
          x={TRAY.x + 14}
          y={TRAY.y + 20}
          fontSize="12"
          fontWeight="600"
          letterSpacing="1.4"
          fill="#ffffff"
          opacity="0.5"
        >
          TRUE SCALE
        </text>
      )}
      <line
        x1={TRAY.x + 12}
        x2={TRAY.x + TRAY.w - 12}
        y1={LINEUP_BASE}
        y2={LINEUP_BASE}
        stroke="#ffffff"
        strokeOpacity="0.12"
      />
      {lineup.map((item, i) => {
        const active = i === index;
        return (
          <g key={item.size.id} style={{ opacity: active ? 1 : 0.5, transition: 'opacity 220ms' }}>
            <g
              transform={`translate(${item.cx.toFixed(2)} ${(LINEUP_BASE - item.r).toFixed(2)}) scale(${(item.r / 100).toFixed(4)})`}
            >
              {item.size.id === 'record' ? (
                <Hailstone inches={8} glow={false} />
              ) : (
                <ObjectArt id={item.size.id} />
              )}
            </g>
            {active && (
              <path
                d={`M${item.cx - 6} ${LINEUP_BASE - 2 * item.r - 14} L${item.cx + 6} ${LINEUP_BASE - 2 * item.r - 14} L${item.cx} ${LINEUP_BASE - 2 * item.r - 6} Z`}
                fill={color}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
