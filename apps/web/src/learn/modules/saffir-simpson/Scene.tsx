import { motion, type MotionStyle, type TargetAndTransition, type Transition } from 'motion/react';
import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';
import { useFrame, useInView } from '../../kit';
import type { CoastDamage } from './science';

/**
 * A stretch of coast under a hurricane: a marina, a beach with palms, a one
 * story frame house, a power pole, and an oak. Wind (the category) bends the
 * palms, drives the rain, and does the damage NHC describes for each category.
 * Storm surge is a separate control that raises the sea against the house.
 *
 * Per frame work (wind, waves, rain, water level, power lines) writes straight
 * to the SVG. Damage is declarative: Motion animates each part between states.
 */

const VIEW_W = 960;
const VIEW_H = 540;
/** The yard. Everything on land stands on this line. */
const GROUND = 430;
/** Pixels per foot of water. */
const FT = 13;
/** Normal sea level, two feet below the yard. */
const SEA_LEVEL_FT = -2;

/** The land and seabed profile, left (offshore) to right (inland). */
const TERRAIN: readonly [number, number][] = [
  [-20, 528],
  [120, 512],
  [210, 490],
  [262, 470],
  [300, 452],
  [340, 439],
  [380, 431],
  [400, GROUND],
  [980, GROUND],
];

function terrainY(x: number): number {
  for (let i = 1; i < TERRAIN.length; i++) {
    const [x1, y1] = TERRAIN[i]!;
    const [x0, y0] = TERRAIN[i - 1]!;
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return GROUND;
}

const pivot = (x: number, y: number): MotionStyle => ({
  transformBox: 'view-box',
  originX: x / VIEW_W,
  originY: y / VIEW_H,
});
const selfCenter: CSSProperties = { transformBox: 'fill-box', transformOrigin: 'center' };

const fly = (
  gone: boolean,
  dx: number,
  dy: number,
  rotate: number,
  delay = 0,
): { animate: TargetAndTransition; transition: Transition } => ({
  animate: gone ? { x: dx, y: dy, rotate, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 },
  transition: gone
    ? { duration: 1.2, ease: [0.2, 0.7, 0.3, 1], delay }
    : { duration: 0.5, ease: [0.2, 0, 0, 1] },
});

/** Three palms, in the order the wind snaps them (Category 3, 4, then 5). */
const PALMS = [
  { x: 392, h: 250, lean: 4, phase: 0.6 },
  { x: 905, h: 214, lean: -3, phase: 2.1 },
  { x: 326, h: 228, lean: 8, phase: 1.3 },
] as const;

const FRONDS = [-172, -148, -124, -100, -76, -52, -28, -6, 16] as const;

/** A palm frond pointing along +x: smooth upper edge, leaflets hanging below. */
const FROND =
  'M0 0 C30 -15 70 -17 112 2 L100 5 L103 10 L89 9 L91 16 L77 13 L77 20 L63 15 L61 21 L49 15 L45 20 L35 13 L29 16 L21 10 L13 10 Z';
const FROND_SPINE = 'M0 0 C30 -15 70 -17 112 2';

const BOATS = [
  { id: 'sail', x: 70, drift: 220, roll: 1 },
  { id: 'motor', x: 205, drift: 200, roll: 1.4 },
] as const;

const POLE = { x: 808, base: GROUND, top: 232, snap: 322 } as const;
const HOUSE_SERVICE = { x: 712, y: 308 } as const;
const OAK = { x: 752, y: GROUND } as const;

/** The front roof plane of the house (oblique view), used to clip shingles and decking. */
const ROOF = 'M474 330 L670 330 L694 246 L512 246 Z';
const GABLE = 'M660 322 L716 300 L688 249 Z';

interface SceneProps {
  /** 0 tropical depression to 6 Category 5. */
  index: number;
  windMph: number;
  damage: CoastDamage;
  surgeFt: number;
  reducedMotion: boolean;
}

export function Scene({ index, windMph, damage, surgeFt, reducedMotion }: SceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const water = useRef<SVGPathElement>(null);
  const foam = useRef<SVGPathElement>(null);
  const gaugeMark = useRef<SVGGElement>(null);
  const boats = useRef<(SVGGElement | null)[]>([]);
  const trunks = useRef<(SVGPathElement | null)[]>([]);
  const crowns = useRef<(SVGGElement | null)[]>([]);
  const fronds = useRef<(SVGGElement | null)[][]>([[], [], []]);
  const oakCanopy = useRef<SVGGElement>(null);
  const rain = useRef<(SVGLineElement | null)[]>([]);
  const rainFar = useRef<SVGGElement>(null);
  const clouds = useRef<(SVGGElement | null)[]>([]);
  const debris = useRef<(SVGRectElement | null)[]>([]);
  const lineToHouse = useRef<SVGPathElement>(null);
  const lineOut = useRef<SVGPathElement>(null);
  const poleTop = useRef<SVGGElement>(null);

  const props = useRef({ index, windMph, damage, surgeFt });
  useLayoutEffect(() => {
    props.current = { index, windMph, damage, surgeFt };
  });

  // Smoothed values the frame loop eases toward.
  const eased = useRef({
    level: surgeFt > 0 ? surgeFt : SEA_LEVEL_FT,
    wind: windMph,
    houseLine: damage.lines >= 1 ? 1 : 0,
    outLine: damage.lines >= 2 ? 1 : 0,
    poleFall: damage.pole ? 1 : 0,
  });

  const rainSeeds = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        x: rand01(i * 3 + 1) * 1100,
        y: rand01(i * 3 + 2) * 600,
        len: 16 + rand01(i * 7 + 5) * 22,
        speed: 0.75 + rand01(i * 3 + 3) * 0.5,
      })),
    [],
  );
  const debrisSeeds = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => ({
        y: 150 + ((i * 53) % 260),
        offset: (i * 211) % 1200,
        speed: 0.8 + ((i * 17) % 10) / 12,
        size: 3 + (i % 4) * 1.5,
        spin: 200 + ((i * 47) % 400),
        tone: ['#a88a62', '#6d5545', '#c9b99c', '#4f4a47', '#8a8f96'][i % 5]!,
      })),
    [],
  );

  const update = (dt: number, t: number) => {
    const p = props.current;
    const e = eased.current;
    const k = (rate: number) => 1 - Math.exp(-dt * rate);
    e.wind += (p.windMph - e.wind) * k(2.2);
    const targetLevel = p.surgeFt > 0 ? p.surgeFt : SEA_LEVEL_FT;
    e.level += (targetLevel - e.level) * k(1.6);
    e.houseLine += ((p.damage.lines >= 1 ? 1 : 0) - e.houseLine) * k(3);
    e.outLine += ((p.damage.lines >= 2 ? 1 : 0) - e.outLine) * k(3);
    e.poleFall += ((p.damage.pole ? 1 : 0) - e.poleFall) * k(2.4);

    const w = Math.min(1.1, e.wind / 165);
    const animate = !reducedMotion;
    const tt = animate ? t : 0;

    // Water: one surface across the scene, sitting on the terrain where it is deeper.
    const surface = GROUND - e.level * FT;
    const amp = 2 + w * 7;
    const wave = (x: number) =>
      animate
        ? Math.sin(x * 0.028 - tt * 2.4) * amp +
          Math.sin(x * 0.061 - tt * 3.7 + 1.3) * amp * 0.45 +
          Math.sin(x * 0.012 - tt * 1.1) * amp * 0.6
        : Math.sin(x * 0.028) * amp * 0.6;
    const top: string[] = [];
    const bottom: string[] = [];
    const foamPts: string[] = [];
    let started = false;
    // Once the water tops the yard, everything in front of it floods too.
    const flooded = e.level > 0;
    for (let x = -20; x <= 980; x += 10) {
      const ground = flooded ? VIEW_H + 4 : terrainY(x);
      const y = Math.min(ground, surface + wave(x));
      top.push(`${x},${y.toFixed(1)}`);
      bottom.unshift(`${x},${ground.toFixed(1)}`);
      if (y < ground - 0.5) {
        foamPts.push(`${started ? 'L' : 'M'}${x},${y.toFixed(1)}`);
        started = true;
      } else started = false;
    }
    water.current?.setAttribute('d', `M${top.join(' L')} L${bottom.join(' L')} Z`);
    foam.current?.setAttribute('d', foamPts.join(' '));
    gaugeMark.current?.setAttribute(
      'transform',
      `translate(0 ${Math.max(GROUND - 15.5 * FT, Math.min(GROUND, surface)).toFixed(1)})`,
    );
    gaugeMark.current?.setAttribute('opacity', e.level > 0.2 ? '1' : '0');

    // Boats ride the surface and drift inland as the surge rises.
    BOATS.forEach((b, i) => {
      const el = boats.current[i];
      if (!el) return;
      const x = b.x + Math.min(1, Math.max(0, e.level / 14)) * b.drift;
      const y = Math.min(surface + wave(x), terrainY(x) - 4);
      const slope = (wave(x + 8) - wave(x - 8)) / 16;
      const roll =
        (Math.atan(slope) * 180) / Math.PI +
        (animate ? Math.sin(tt * 1.7 + i) * w * 4 * b.roll : 0) +
        w * 6;
      el.setAttribute(
        'transform',
        `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${roll.toFixed(2)})`,
      );
    });

    // Palms bend downwind (to the right), with gusts.
    PALMS.forEach((palm, i) => {
      const trunk = trunks.current[i];
      const crown = crowns.current[i];
      const base = terrainY(palm.x);
      const gust = animate
        ? (Math.sin(tt * 1.9 + palm.phase) + 0.5 * Math.sin(tt * 4.6 + palm.phase * 2)) *
          (0.02 + w * 0.05)
        : 0;
      const bend = palm.h * (0.03 + 0.34 * w ** 1.6 + gust) + palm.lean;
      const topX = palm.x + bend;
      const topY = base - palm.h * (1 - 0.1 * Math.min(1, bend / palm.h) ** 2);
      trunk?.setAttribute(
        'd',
        `M${palm.x - 7} ${base} Q${palm.x - 4 + bend * 0.1} ${base - palm.h * 0.55} ${topX - 3} ${topY} L${topX + 3} ${topY} Q${palm.x + 5 + bend * 0.1} ${base - palm.h * 0.55} ${palm.x + 7} ${base} Z`,
      );
      const tilt = (Math.atan2(bend, palm.h) * 180) / Math.PI;
      crown?.setAttribute(
        'transform',
        `translate(${topX.toFixed(1)} ${topY.toFixed(1)}) rotate(${(tilt * 0.6).toFixed(2)}) scale(${(palm.h / 250).toFixed(3)})`,
      );
      const stream = Math.min(0.92, w * 1.05);
      fronds.current[i]?.forEach((f, j) => {
        if (!f) return;
        const baseAngle = FRONDS[j]!;
        const target = 6 + (j - 4) * 4 * (1 - stream);
        const flutter = animate ? Math.sin(tt * (6 + j) + palm.phase + j) * (3 + w * 9) : 0;
        const a = baseAngle + (target - baseAngle) * stream + flutter;
        f.setAttribute('transform', `rotate(${a.toFixed(1)})`);
      });
    });

    // Oak canopy sways about its trunk.
    const sway =
      w * 5 + (animate ? Math.sin(tt * 1.6) * (0.6 + w * 2.4) + Math.sin(tt * 3.9) * w : 0);
    oakCanopy.current?.setAttribute(
      'transform',
      `rotate(${sway.toFixed(2)} ${OAK.x} ${OAK.y - 40})`,
    );

    // Power pole falls about its snap point; lines sag, sway, and drop.
    const fall = e.poleFall * 84;
    poleTop.current?.setAttribute('transform', `rotate(${fall.toFixed(1)} ${POLE.x} ${POLE.snap})`);
    const rad = (fall * Math.PI) / 180;
    const dx = 0;
    const dy = POLE.top + 12 - POLE.snap;
    const attach = {
      x: POLE.x + dx * Math.cos(rad) - dy * Math.sin(rad),
      y: POLE.snap + dx * Math.sin(rad) + dy * Math.cos(rad),
    };
    const swing = animate ? Math.sin(tt * 2.3) * (2 + w * 10) : 0;
    {
      const d = e.houseLine;
      const mx = (attach.x + HOUSE_SERVICE.x) / 2;
      const sag = attach.y + 28 + swing * 0.6;
      // Intact: a catenary to the house. Down: hanging from the pole to the ground.
      const endX = HOUSE_SERVICE.x + (attach.x - 30 - HOUSE_SERVICE.x) * d;
      const endY = HOUSE_SERVICE.y + (GROUND - 2 - HOUSE_SERVICE.y) * d;
      const cx = mx + (attach.x - 10 - mx) * d;
      const cy = sag + (GROUND - 30 - sag) * d;
      lineToHouse.current?.setAttribute(
        'd',
        `M${attach.x.toFixed(1)} ${attach.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
      );
    }
    {
      const d = e.outLine;
      const endX = 980 + (attach.x + 70 - 980) * d;
      const endY = 238 + (GROUND - 1 - 238) * d;
      const cx = (attach.x + 980) / 2 + (attach.x + 40 - (attach.x + 980) / 2) * d;
      const cy = attach.y + 34 + swing + (GROUND - 10 - attach.y - 34) * d;
      lineOut.current?.setAttribute(
        'd',
        `M${attach.x.toFixed(1)} ${attach.y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${endX.toFixed(1)} ${endY.toFixed(1)}`,
      );
    }

    // Rain slants with the wind.
    const slant = 0.25 + w * 1.7;
    const shown = 24 + Math.round(p.index * 11);
    rain.current.forEach((line, i) => {
      const s = rainSeeds[i];
      if (!line || !s) return;
      if (i >= shown) {
        line.setAttribute('opacity', '0');
        return;
      }
      const fallSpeed = (520 + w * 380) * s.speed;
      const travel = animate ? tt * fallSpeed : 0;
      const y = ((s.y + travel) % 600) - 40;
      const x = ((s.x + travel * slant) % 1100) - 80;
      const len = s.len * (1 + w * 0.8);
      const nx = slant / Math.hypot(1, slant);
      const ny = 1 / Math.hypot(1, slant);
      line.setAttribute('x1', x.toFixed(1));
      line.setAttribute('y1', y.toFixed(1));
      line.setAttribute('x2', (x + nx * len).toFixed(1));
      line.setAttribute('y2', (y + ny * len).toFixed(1));
      line.setAttribute('opacity', (0.22 + w * 0.2).toFixed(2));
    });
    rainFar.current?.setAttribute(
      'transform',
      `translate(${(animate ? (tt * 60 * (0.3 + w)) % 120 : 0).toFixed(1)} 0) skewX(${(-Math.atan(slant) * 180) / Math.PI})`,
    );

    // Low clouds race past.
    clouds.current.forEach((c, i) => {
      if (!c) return;
      const speed = 12 + w * 120 + i * 6;
      const x = animate ? ((tt * speed + i * 260) % 1500) - 400 : i * 260 - 200;
      c.setAttribute('transform', `translate(${x.toFixed(1)} 0)`);
    });

    // Flying debris in the strongest winds.
    const debrisCount = p.index >= 3 ? (p.index - 2) * 6 : 0;
    debris.current.forEach((r, i) => {
      const s = debrisSeeds[i];
      if (!r || !s) return;
      if (i >= debrisCount || !animate) {
        r.setAttribute('opacity', '0');
        return;
      }
      const x = ((s.offset + tt * 620 * s.speed * (0.5 + w)) % 1300) - 160;
      const y = s.y + Math.sin(tt * 3 + i) * 18 - (x / 960) * 40;
      r.setAttribute('x', x.toFixed(1));
      r.setAttribute('y', y.toFixed(1));
      r.setAttribute('opacity', '0.9');
      r.setAttribute(
        'transform',
        `rotate(${((tt * s.spin) % 360).toFixed(0)} ${(x + s.size).toFixed(1)} ${(y + s.size / 2).toFixed(1)})`,
      );
    });
  };

  const updateRef = useRef(update);
  useLayoutEffect(() => {
    updateRef.current = update;
  });

  useFrame((dt, t) => updateRef.current(dt, t), inView && !reducedMotion);

  // Without animation, settle every eased value at once and draw a still frame.
  useEffect(() => {
    if (reducedMotion) updateRef.current(60, 0);
  }, [reducedMotion, index, windMph, damage, surgeFt]);

  const h = damage.house;
  const lit = !damage.outage;

  return (
    <svg
      ref={root}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="ss-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#141b29" />
          <stop offset="0.55" stopColor="#2c3a48" />
          <stop offset="1" stopColor="#5a6a72" />
        </linearGradient>
        <linearGradient id="ss-sea-far" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#4c626b" />
          <stop offset="1" stopColor="#223943" />
        </linearGradient>
        <linearGradient id="ss-water" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#3f6b74" stopOpacity="0.74" />
          <stop offset="0.3" stopColor="#2c5059" stopOpacity="0.84" />
          <stop offset="1" stopColor="#15282f" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="ss-sand" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#b7a27c" />
          <stop offset="1" stopColor="#6f6048" />
        </linearGradient>
        <linearGradient id="ss-grass" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#4a5a3b" />
          <stop offset="1" stopColor="#262f20" />
        </linearGradient>
        <linearGradient id="ss-siding" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#dfe3df" />
          <stop offset="1" stopColor="#c3c9c6" />
        </linearGradient>
        <linearGradient id="ss-siding-side" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#aab1b0" />
          <stop offset="1" stopColor="#8f9796" />
        </linearGradient>
        <radialGradient id="ss-window" cx="0.5" cy="0.4" r="0.75">
          <stop offset="0" stopColor="#ffe8b0" />
          <stop offset="1" stopColor="#eaa84e" />
        </radialGradient>
        <linearGradient id="ss-palm" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#6b5a46" />
          <stop offset="0.5" stopColor="#8d7a60" />
          <stop offset="1" stopColor="#5d4e3d" />
        </linearGradient>
        <filter id="ss-soft" x="-30%" y="-60%" width="160%" height="220%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <filter id="ss-blur4" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <clipPath id="ss-roof-clip">
          <path d={ROOF} />
        </clipPath>
      </defs>

      {/* Sky and storm clouds */}
      <rect width={VIEW_W} height={VIEW_H} fill="url(#ss-sky)" />
      <g filter="url(#ss-soft)">
        <ellipse cx="160" cy="40" rx="380" ry="90" fill="#0f1520" />
        <ellipse cx="640" cy="24" rx="460" ry="96" fill="#111824" />
        <ellipse cx="920" cy="60" rx="300" ry="80" fill="#0f1520" />
      </g>
      <g opacity="0.75" filter="url(#ss-soft)">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <g
            key={i}
            ref={(el) => {
              clouds.current[i] = el;
            }}
          >
            <ellipse
              cx="0"
              cy={120 + (i % 3) * 46}
              rx={150 + (i % 2) * 70}
              ry={22 + (i % 3) * 6}
              fill={i % 2 ? '#3a4652' : '#2e3945'}
            />
          </g>
        ))}
      </g>
      <motion.rect
        width={VIEW_W}
        height={VIEW_H}
        fill="#05080e"
        animate={{ opacity: 0.04 * index }}
        transition={{ duration: 0.8 }}
      />

      {/* Distant sea, horizon haze, and the far shore */}
      <rect x="0" y="330" width={VIEW_W} height="140" fill="url(#ss-sea-far)" />
      <rect
        x="0"
        y="318"
        width={VIEW_W}
        height="26"
        fill="#6b7b80"
        opacity="0.35"
        filter="url(#ss-blur4)"
      />
      <ellipse
        cx="620"
        cy="350"
        rx="460"
        ry="70"
        fill="#8fa2a6"
        opacity="0.16"
        filter="url(#ss-soft)"
      />
      <path
        d={`M300 ${GROUND} L300 392 Q360 372 420 384 T540 376 T660 380 T780 368 T900 378 T980 370 L980 ${GROUND} Z`}
        fill="#2a3530"
      />
      <path
        d={`M300 ${GROUND} L300 404 Q380 392 460 400 T620 396 T780 398 T980 392 L980 ${GROUND} Z`}
        fill="#222c27"
      />

      {/* Far rain curtain */}
      <g opacity="0.12" filter="url(#ss-blur4)">
        <g ref={rainFar}>
          {[-60, 60, 180, 300, 420, 540, 660, 780, 900].map((x) => (
            <rect key={x} x={x} y="60" width="46" height="380" fill="#c8d2dc" />
          ))}
        </g>
      </g>

      {/* Land: beach and yard */}
      <path
        d={`M${TERRAIN.map(([x, y]) => `${x},${y}`).join(' L')} L980 ${VIEW_H} L-20 ${VIEW_H} Z`}
        fill="url(#ss-sand)"
      />
      <path
        d={`M372 ${GROUND + 1} Q386 ${GROUND - 2} 400 ${GROUND} L980 ${GROUND} L980 ${VIEW_H} L372 ${VIEW_H} Z`}
        fill="url(#ss-grass)"
      />
      {/* Dune grass */}
      <g stroke="#6b7a4c" strokeWidth="1.6" strokeLinecap="round" opacity="0.9">
        {[344, 352, 360, 368, 376].map((x, i) => (
          <path
            key={x}
            d={`M${x} ${terrainY(x)} q${2 + i} -${10 + (i % 3) * 3} ${5 + w2(i)} -${16 + (i % 2) * 4}`}
            fill="none"
          />
        ))}
      </g>

      {/* Beach road, sidewalk, and driveway */}
      <rect x="384" y="446" width="596" height="6" fill="#7d8184" />
      <path d="M372 452 L980 452 L980 486 L372 486 Q360 469 372 452 Z" fill="#2b2e34" />
      <line
        x1="404"
        x2="980"
        y1="469"
        y2="469"
        stroke="#d1b04f"
        strokeOpacity="0.75"
        strokeWidth="2"
        strokeDasharray="22 22"
      />
      <path d="M556 431 L594 431 L604 446 L548 446 Z" fill="#6c7076" />

      {/* Dock on piles */}
      <g>
        {[118, 156, 194, 232, 270].map((x) => (
          <rect key={x} x={x - 3} y="436" width="6" height={terrainY(x) - 436} fill="#4a3c30" />
        ))}
        <rect x="108" y="434" width="200" height="6" rx="1" fill="#7a6248" />
        <rect x="108" y="440" width="200" height="2" fill="#3d3127" />
      </g>

      {/* Palms, behind the house */}
      {PALMS.map((palm, i) => {
        const snapped = damage.palms > i;
        const base = terrainY(palm.x);
        return (
          <g key={palm.x}>
            {snapped && (
              <path
                d={`M${palm.x - 7} ${base} L${palm.x - 6} ${base - palm.h * 0.42} L${palm.x - 2} ${base - palm.h * 0.45} L${palm.x + 1} ${base - palm.h * 0.4} L${palm.x + 5} ${base - palm.h * 0.46} L${palm.x + 7} ${base} Z`}
                fill="url(#ss-palm)"
              />
            )}
            <motion.g
              {...fly(snapped, 340, -180, 80, 0.05 * i)}
              style={pivot(palm.x, base - palm.h)}
            >
              <path
                ref={(el) => {
                  trunks.current[i] = el;
                }}
                fill="url(#ss-palm)"
                d={`M${palm.x - 7} ${base} L${palm.x - 3} ${base - palm.h} L${palm.x + 3} ${base - palm.h} L${palm.x + 7} ${base} Z`}
              />
              <g
                ref={(el) => {
                  crowns.current[i] = el;
                }}
                transform={`translate(${palm.x} ${base - palm.h})`}
              >
                {FRONDS.map((angle, j) => (
                  <g
                    key={angle}
                    ref={(el) => {
                      fronds.current[i]![j] = el;
                    }}
                    transform={`rotate(${angle})`}
                  >
                    <path d={FROND} fill={j % 2 ? '#3a5636' : '#48663f'} />
                    <path d={FROND_SPINE} fill="none" stroke="#6f8a55" strokeWidth="1.4" />
                  </g>
                ))}
                <circle r="6" fill="#5b4a36" />
                <circle cx="-3" cy="4" r="3.5" fill="#6d5a3e" />
                <circle cx="4" cy="3" r="3.5" fill="#6d5a3e" />
              </g>
            </motion.g>
          </g>
        );
      })}

      {/* Storm surge depth gauge */}
      <g>
        <rect x="448" y={GROUND - 15.6 * FT} width="9" height={15.6 * FT} fill="#e9ecef" />
        {Array.from({ length: 16 }, (_, ft) => (
          <rect
            key={ft}
            x="448"
            y={GROUND - ft * FT - 1}
            width={ft % 3 === 0 ? 9 : 5}
            height="2"
            fill="#1d2430"
          />
        ))}
        {[3, 6, 9, 12, 15].map((ft) => (
          <text
            key={ft}
            x="444"
            y={GROUND - ft * FT + 4}
            fontSize="11"
            fontWeight="600"
            fill="#e6ebf2"
            textAnchor="end"
            className="num"
          >
            {ft}
          </text>
        ))}
        <text
          x="452"
          y={GROUND - 15.6 * FT - 6}
          fontSize="10"
          fontWeight="600"
          fill="#c9d2de"
          textAnchor="middle"
        >
          ft
        </text>
      </g>

      {/* Oak: loses a big limb at Category 1, uprooted from Category 2 */}
      <motion.g
        animate={{ rotate: damage.tree >= 2 ? 78 : 0 }}
        transition={{ duration: 1.3, ease: [0.55, 0, 0.75, 0.35] }}
        style={pivot(OAK.x + 14, OAK.y)}
      >
        {damage.tree >= 2 && <ellipse cx={OAK.x} cy={OAK.y - 2} rx="26" ry="10" fill="#4a3b2c" />}
        <path
          d={`M${OAK.x - 12} ${OAK.y} L${OAK.x - 7} ${OAK.y - 130} L${OAK.x + 7} ${OAK.y - 130} L${OAK.x + 12} ${OAK.y} Z`}
          fill="#4f3e30"
        />
        <g ref={oakCanopy}>
          <path
            d={`M${OAK.x} ${OAK.y - 110} L${OAK.x - 44} ${OAK.y - 170} M${OAK.x} ${OAK.y - 120} L${OAK.x + 40} ${OAK.y - 176}`}
            stroke="#4f3e30"
            strokeWidth="8"
            strokeLinecap="round"
          />
          <circle cx={OAK.x} cy={OAK.y - 196} r="58" fill="#2e4632" />
          <circle cx={OAK.x - 48} cy={OAK.y - 172} r="40" fill="#34503a" />
          <circle cx={OAK.x + 46} cy={OAK.y - 178} r="38" fill="#2a4130" />
          <motion.g
            {...fly(damage.tree >= 1, 140, -60, 90, 0.1)}
            style={pivot(OAK.x - 60, OAK.y - 140)}
          >
            <path
              d={`M${OAK.x - 16} ${OAK.y - 104} L${OAK.x - 70} ${OAK.y - 130}`}
              stroke="#4f3e30"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <circle cx={OAK.x - 82} cy={OAK.y - 136} r="28" fill="#3a5840" />
          </motion.g>
          <circle cx={OAK.x + 10} cy={OAK.y - 228} r="26" fill="#3b5a40" />
        </g>
      </motion.g>

      {/* House */}
      <g>
        {/* Slab and interior: what is left when the walls go */}
        <path d="M480 434 L668 434 L724 412 L540 412 Z" fill="#8c9096" />
        {/* Exposed framing: the back and inside of the house once a wall or the roof is gone */}
        <motion.g
          animate={{ opacity: h === 4 ? 1 : 0 }}
          transition={{ duration: 0.4, delay: 0.25 }}
        >
          <path d="M488 322 L660 322 L716 300 L716 408 L660 430 L488 430 Z" fill="#4c5159" />
          <path d="M544 300 L716 300 L716 408 L544 408 Z" fill="#3d4249" />
          <g stroke="#a98a62" strokeWidth="2.5" opacity="0.85">
            {[560, 590, 620, 650, 680, 706].map((x) => (
              <line key={x} x1={x} y1="302" x2={x} y2="408" />
            ))}
            <line x1="544" y1="302" x2="716" y2="302" />
          </g>
        </motion.g>

        {/* Attic void and trusses, seen once the decking or gable end is gone */}
        <motion.g {...fly(h >= 4, 300, -230, 30, 0.05)} style={pivot(600, 290)}>
          <path d={ROOF} fill="#16181e" />
          <path d={GABLE} fill="#16181e" />
          <g stroke="#a98a62" strokeWidth="3">
            {[520, 560, 600, 640].map((x, i) => (
              <line key={x} x1={x - 12} y1="330" x2={x + 16 + i * 2} y2="247" />
            ))}
            <line x1="512" y1="247" x2="694" y2="247" />
            <line x1="664" y1="324" x2="690" y2="252" />
          </g>
        </motion.g>

        {/* Side wall with gable end */}
        <motion.g {...fly(h >= 4, 200, -40, 50, 0.15)} style={pivot(688, 365)}>
          <path d="M660 322 L716 300 L716 408 L660 430 Z" fill="url(#ss-siding-side)" />
          {[338, 352, 366, 380, 394, 408].map((y) => (
            <line
              key={y}
              x1="660"
              y1={y}
              x2="716"
              y2={y - 22}
              stroke="#7d8584"
              strokeOpacity="0.6"
            />
          ))}
          <path
            d="M676 354 L700 345 L700 370 L676 379 Z"
            fill={lit ? 'url(#ss-window)' : '#151a24'}
          />
          <path
            d="M676 354 L700 345 L700 370 L676 379 Z"
            fill="none"
            stroke="#e8ebe8"
            strokeWidth="2"
          />
        </motion.g>
        <motion.g {...fly(h >= 3, 260, -170, 70)} style={pivot(688, 290)}>
          <path d={GABLE} fill="url(#ss-siding-side)" />
          {[312, 296, 280, 264].map((y, i) => (
            <line
              key={y}
              x1={668 + i * 6}
              y1={y + 6}
              x2={710 - i * 7}
              y2={y - 8 + i * 1}
              stroke="#7d8584"
              strokeOpacity="0.55"
            />
          ))}
          <path d="M682 286 L694 281 L694 293 L682 298 Z" fill="#5d6466" />
        </motion.g>

        {/* Front wall */}
        <motion.g {...fly(h >= 5, 180, -50, 30, 0.2)} style={pivot(574, 380)}>
          {/* Sheathing shows wherever the siding is torn away */}
          <rect x="488" y="323" width="172" height={GROUND - 323} fill="#c4ab84" />
          <rect x="486" y="319" width="176" height="5" fill="#a98a62" />
          {Array.from({ length: 11 }, (_, row) => {
            const y = 323 + row * 9.8;
            // A couple of strips go at Category 1, most of them at Category 2.
            const goneAt = row === 3 || row === 8 ? 1 : [0, 1, 5, 6, 9].includes(row) ? 2 : 9;
            return (
              <motion.g
                key={row}
                {...fly(h >= goneAt, 220 + row * 14, -100 - row * 9, 40 + row * 24, row * 0.04)}
                style={selfCenter}
              >
                <rect x="488" y={y} width="172" height="9.8" fill="url(#ss-siding)" />
                <rect x="488" y={y + 8.6} width="172" height="1.2" fill="#9ea6a3" />
              </motion.g>
            );
          })}
          {[504, 606].map((wx) => (
            <g key={wx}>
              <rect x={wx - 3} y="343" width="46" height="42" rx="2" fill="#f3f4f2" />
              <rect
                x={wx}
                y="346"
                width="40"
                height="36"
                fill={lit ? 'url(#ss-window)' : '#151a24'}
              />
              <line x1={wx + 20} x2={wx + 20} y1="346" y2="382" stroke="#f3f4f2" strokeWidth="2" />
              <line x1={wx} x2={wx + 40} y1="364" y2="364" stroke="#f3f4f2" strokeWidth="2" />
              {lit && (
                <rect
                  x={wx}
                  y="346"
                  width="40"
                  height="36"
                  fill="#ffd27a"
                  opacity="0.35"
                  filter="url(#ss-blur4)"
                />
              )}
            </g>
          ))}
          <rect x="558" y="352" width="34" height={GROUND - 352} rx="2" fill="#3d5f78" />
          <circle cx="586" cy="394" r="2" fill="#e6e9ec" />
          {lit && (
            <circle cx="600" cy="356" r="9" fill="#ffd27a" opacity="0.5" filter="url(#ss-blur4)" />
          )}
        </motion.g>

        {/* Debris pile when the walls collapse */}
        <motion.g
          animate={{ opacity: h >= 5 ? 1 : 0, y: h >= 5 ? 0 : 8 }}
          transition={{ duration: 0.5, delay: 0.35 }}
        >
          <path
            d="M486 432 L510 404 L540 416 L566 396 L604 414 L640 398 L676 420 L700 410 L716 428 L716 434 L486 434 Z"
            fill="#7d7a70"
          />
          <rect
            x="520"
            y="404"
            width="70"
            height="7"
            rx="1"
            fill="#d8ddd9"
            transform="rotate(-12 555 407)"
          />
          <rect
            x="600"
            y="400"
            width="60"
            height="7"
            rx="1"
            fill="#b89a6e"
            transform="rotate(16 630 403)"
          />
          <rect
            x="560"
            y="416"
            width="46"
            height="6"
            rx="1"
            fill="#3d5f78"
            transform="rotate(6 583 419)"
          />
        </motion.g>

        {/* Roof: decking panels, then shingles, then the gutter */}
        <motion.g {...fly(h >= 4, 380, -260, 36)} style={pivot(584, 288)}>
          <g clipPath="url(#ss-roof-clip)">
            {Array.from({ length: 6 }, (_, i) => {
              const x = 474 + i * 38;
              const goneAt = i === 1 || i === 4 ? 3 : 4;
              return (
                <motion.path
                  key={i}
                  d={`M${x} 332 L${x + 40} 332 L${x + 62} 244 L${x + 22} 244 Z`}
                  fill="#b89a6e"
                  stroke="#94795a"
                  strokeWidth="1"
                  {...fly(h >= goneAt, 300 + i * 30, -200 - i * 20, 60 + i * 20, i * 0.05)}
                  style={selfCenter}
                />
              );
            })}
            {Array.from({ length: 6 }, (_, row) =>
              Array.from({ length: 10 }, (_, col) => {
                const y = 318 - row * 14;
                const shift = (row * 14 * 24) / 84;
                const x = 470 + shift + col * 22 + (row % 2) * 11;
                const n = row * 10 + col;
                // About one in six shingles goes at Category 1, most by Category 2, the rest at 3.
                const goneAt = n % 7 === 3 || n % 11 === 0 ? 1 : n % 4 === 0 ? 3 : 2;
                return (
                  <motion.rect
                    key={n}
                    x={x}
                    y={y}
                    width="21"
                    height="13"
                    rx="1"
                    fill={(row + col) % 3 ? '#4d4f57' : '#5a5c64'}
                    {...fly(
                      h >= goneAt,
                      160 + ((n * 37) % 140),
                      -110 - ((n * 23) % 110),
                      140 + ((n * 41) % 220),
                      (n % 9) * 0.025,
                    )}
                    style={selfCenter}
                  />
                );
              }),
            )}
          </g>
          <path
            d="M474 330 L512 246 M670 330 L694 246"
            stroke="#e8ebe8"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="512"
            y1="246"
            x2="694"
            y2="246"
            stroke="#3a3c43"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </motion.g>
        <motion.g {...fly(h >= 1, 240, 40, 30, 0.1)} style={pivot(572, 333)}>
          <rect x="472" y="330" width="200" height="5" rx="2" fill="#e8ebe8" />
        </motion.g>
      </g>

      {/* Power pole and lines */}
      <g>
        <rect
          x={POLE.x - 4}
          y={POLE.snap}
          width="8"
          height={POLE.base - POLE.snap}
          rx="2"
          fill="#6e5a46"
        />
        <g ref={poleTop}>
          <rect
            x={POLE.x - 4}
            y={POLE.top}
            width="8"
            height={POLE.snap - POLE.top + 2}
            rx="2"
            fill="#6e5a46"
          />
          <rect x={POLE.x - 26} y={POLE.top + 10} width="52" height="5" rx="2" fill="#56463a" />
          <rect x={POLE.x + 6} y={POLE.top + 44} width="14" height="20" rx="3" fill="#7d848e" />
          {[POLE.x - 20, POLE.x + 20].map((x) => (
            <rect key={x} x={x - 2} y={POLE.top + 4} width="4" height="7" rx="1" fill="#c9d2e3" />
          ))}
        </g>
        {damage.pole === 1 && (
          <path
            d={`M${POLE.x - 4} ${POLE.snap} L${POLE.x - 2} ${POLE.snap - 8} L${POLE.x + 1} ${POLE.snap - 3} L${POLE.x + 4} ${POLE.snap - 9} L${POLE.x + 4} ${POLE.snap} Z`}
            fill="#6e5a46"
          />
        )}
        <path ref={lineToHouse} stroke="#0b0d12" strokeWidth="1.6" fill="none" />
        <path ref={lineOut} stroke="#0b0d12" strokeWidth="1.6" fill="none" />
      </g>

      {/* Boats */}
      {BOATS.map((b, i) => (
        <g
          key={b.id}
          ref={(el) => {
            boats.current[i] = el;
          }}
          transform={`translate(${b.x} ${GROUND - SEA_LEVEL_FT * FT})`}
        >
          {b.id === 'sail' ? (
            <>
              <line x1="-2" y1="-6" x2="-2" y2="-118" stroke="#d9dde2" strokeWidth="2.2" />
              <line x1="-2" y1="-28" x2="34" y2="-24" stroke="#c4c9cf" strokeWidth="2" />
              <path d="M-1 -30 L30 -26 L28 -20 L-1 -24 Z" fill="#2f5f8a" />
              <path d="M-50 -8 L50 -8 L38 8 L-40 8 Z" fill="#eef0f2" />
              <path d="M-46 0 L44 0 L38 8 L-40 8 Z" fill="#2f5f8a" />
              <rect x="-22" y="-16" width="30" height="9" rx="3" fill="#d9dde2" />
            </>
          ) : (
            <>
              <path d="M-32 -7 L30 -7 L22 7 L-28 7 Z" fill="#e6e8ea" />
              <path d="M-30 1 L26 1 L22 7 L-28 7 Z" fill="#b5463a" />
              <path d="M-6 -7 L4 -18 L14 -18 L14 -7 Z" fill="#9fb8cc" opacity="0.9" />
              <rect x="-24" y="-11" width="10" height="4" rx="1" fill="#c9cdd2" />
            </>
          )}
        </g>
      ))}

      {/* Sea and storm surge, in front of everything it floods */}
      <path ref={water} fill="url(#ss-water)" />
      <path
        ref={foam}
        fill="none"
        stroke="#dfe8ea"
        strokeOpacity="0.55"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <g ref={gaugeMark} opacity="0">
        <path d="M462 0 L472 -6 L472 6 Z" fill="#f2f5f8" />
      </g>

      {/* Rain and flying debris */}
      <g stroke="#cfd8e3" strokeWidth="1.2" strokeLinecap="round">
        {rainSeeds.map((_, i) => (
          <line
            key={i}
            ref={(el) => {
              rain.current[i] = el;
            }}
            opacity="0"
          />
        ))}
      </g>
      <g>
        {debrisSeeds.map((s, i) => (
          <rect
            key={i}
            ref={(el) => {
              debris.current[i] = el;
            }}
            width={s.size * 2}
            height={s.size}
            fill={s.tone}
            opacity="0"
          />
        ))}
      </g>
    </svg>
  );
}

/** A stable pseudo random number in [0, 1) for seed n. */
function rand01(n: number) {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Small deterministic jitter for the dune grass. */
function w2(i: number) {
  return ((i * 7) % 5) - 2;
}
