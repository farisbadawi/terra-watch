import { motion, type MotionStyle, type TargetAndTransition, type Transition } from 'motion/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useFrame, useInView } from '../../kit';
import { INTACT, type DamageState } from './science';

/**
 * A suburban block under a tornadic sky: a frame house, a tree, a power pole,
 * a car, and a mobile home. Each one is a "damage indicator" that fails at the
 * wind speeds the EF scale describes. The funnel, debris, and wind streaks are
 * driven by one animation loop that writes straight to the SVG; the damage
 * itself is declarative (Motion animates each part between states).
 */

export type ObjectId = keyof DamageState;

/** Horizontal center of each object, used to time damage as the funnel passes. */
const OBJECT_X: Record<ObjectId, number> = {
  tree: 150,
  pole: 262,
  house: 445,
  car: 646,
  mobileHome: 815,
};

const GROUND = 432;
const PASS_SECONDS = 5.6;
const START_X = -240;
const END_X = 1220;

interface SceneProps {
  rating: number;
  damage: DamageState;
  /** Changing this number starts a fresh pass of the tornado across the block. */
  passKey: number;
  reducedMotion: boolean;
  highlight: ObjectId | null;
  onPassEnd?: () => void;
}

const VIEW_W = 960;
const VIEW_H = 540;

/**
 * Rotations use a fixed pivot in scene coordinates. A pivot taken from an
 * element's bounding box would drift as its children fly away. Motion owns
 * transform-origin, so the pivot is given as its origin values, relative to the view box.
 */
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
    ? { duration: 1.15, ease: [0.2, 0.7, 0.3, 1], delay }
    : { duration: 0.5, ease: [0.2, 0, 0, 1] },
});

export function Scene({
  rating,
  damage,
  passKey,
  reducedMotion,
  highlight,
  onPassEnd,
}: SceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const funnel = useRef<SVGGElement>(null);
  const funnelPath = useRef<SVGPathElement>(null);
  const funnelCore = useRef<SVGPathElement>(null);
  const bands = useRef<(SVGEllipseElement | null)[]>([]);
  const debris = useRef<(SVGRectElement | null)[]>([]);
  const streaks = useRef<(SVGLineElement | null)[]>([]);

  const animated = !reducedMotion && passKey > 0;
  // During a pass, objects stay intact until the funnel reaches them.
  const [hit, setHit] = useState<Set<ObjectId> | null>(() => (animated ? new Set() : null));
  const [seenPass, setSeenPass] = useState(passKey);
  if (seenPass !== passKey) {
    setSeenPass(passKey);
    setHit(reducedMotion ? null : new Set());
  }
  const pass = useRef({ start: -1, x: START_X, done: !animated });
  useEffect(() => {
    if (passKey > 0 && !reducedMotion) pass.current = { start: -1, x: START_X, done: false };
  }, [passKey, reducedMotion]);

  const particles = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        angle: (i / 40) * Math.PI * 2 + i * 0.37,
        radius: 20 + ((i * 53) % 80),
        height: 4 + ((i * 29) % 150),
        speed: 2.2 + ((i * 17) % 10) / 4,
        size: 2 + (i % 4),
        tone: ['#8a7a64', '#5b4636', '#d8c9ae', '#7c818b', '#4f423f'][i % 5]!,
      })),
    [],
  );
  const streakSeeds = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => ({
        y: 110 + ((i * 97) % 320),
        len: 40 + ((i * 31) % 100),
        offset: (i * 137) % 960,
        speed: 0.7 + (i % 5) * 0.18,
      })),
    [],
  );

  const strength = rating / 5;

  useFrame((dt, t) => {
    const p = pass.current;
    if (!p.done) {
      if (p.start < 0) p.start = t;
      const progress = Math.min(1, (t - p.start) / PASS_SECONDS);
      const eased = progress < 0.5 ? 2 * progress * progress : 1 - (-2 * progress + 2) ** 2 / 2;
      p.x = START_X + (END_X - START_X) * eased;
      const reached = (Object.keys(OBJECT_X) as ObjectId[]).filter(
        (id) => p.x >= OBJECT_X[id] - 30,
      );
      setHit((prev) => (prev && reached.length !== prev.size ? new Set(reached) : prev));
      if (progress >= 1) {
        p.done = true;
        setHit(null);
        onPassEnd?.();
      }
    }

    const x = p.x;
    funnel.current?.setAttribute('opacity', x > END_X - 5 || x < START_X + 5 ? '0' : '1');
    funnel.current?.setAttribute(
      'transform',
      `translate(${(x + Math.sin(t * 0.9) * 4).toFixed(1)} 0)`,
    );

    // Silhouette: wide under the cloud base, narrowing to the ground, with a lazy wobble.
    const top = 58;
    const bottomW = 18 + rating * 14;
    const topW = 250;
    const steps = 16;
    const left: string[] = [];
    const right: string[] = [];
    const coreL: string[] = [];
    const coreR: string[] = [];
    for (let k = 0; k <= steps; k++) {
      const y = top + ((GROUND - top) * k) / steps;
      const f = ((GROUND - y) / (GROUND - top)) ** 0.6;
      const half = (bottomW + (topW - bottomW) * f) / 2;
      const wobble = Math.sin(t * 1.8 + y * 0.022) * (3 + 12 * (1 - f));
      left.push(`${(-half + wobble).toFixed(1)},${y.toFixed(1)}`);
      right.unshift(`${(half + wobble).toFixed(1)},${y.toFixed(1)}`);
      coreL.push(`${(-half * 0.35 + wobble).toFixed(1)},${y.toFixed(1)}`);
      coreR.unshift(`${(half * 0.35 + wobble).toFixed(1)},${y.toFixed(1)}`);
    }
    funnelPath.current?.setAttribute('d', `M${left.join(' L')} L${right.join(' L')} Z`);
    funnelCore.current?.setAttribute('d', `M${coreL.join(' L')} L${coreR.join(' L')} Z`);

    bands.current.forEach((band, i) => {
      if (!band) return;
      const y = top + 28 + i * 48;
      const f = ((GROUND - y) / (GROUND - top)) ** 0.6;
      const half = (bottomW + (topW - bottomW) * f) / 2;
      band.setAttribute('cx', (Math.sin(t * 1.8 + y * 0.022) * (3 + 12 * (1 - f))).toFixed(1));
      band.setAttribute('cy', y.toFixed(1));
      band.setAttribute('rx', Math.max(4, half * 0.94).toFixed(1));
      band.setAttribute('stroke-dashoffset', ((t * (70 + rating * 45) + i * 13) % 200).toFixed(1));
    });

    const spin = 1 + rating * 0.45;
    debris.current.forEach((rect, i) => {
      const d = particles[i];
      if (!rect || !d) return;
      const visible = i < 8 + rating * 6;
      rect.setAttribute('opacity', visible ? '0.95' : '0');
      if (!visible) return;
      d.angle += dt * d.speed * spin;
      const r = d.radius * (0.6 + strength * 0.9);
      const px = x + Math.cos(d.angle) * r;
      const py = GROUND - 8 - d.height * (0.35 + strength) - Math.sin(d.angle) * r * 0.25;
      rect.setAttribute('x', px.toFixed(1));
      rect.setAttribute('y', py.toFixed(1));
      rect.setAttribute(
        'transform',
        `rotate(${((d.angle * 180) / Math.PI) % 360} ${px.toFixed(1)} ${py.toFixed(1)})`,
      );
    });

    streaks.current.forEach((line, i) => {
      const s = streakSeeds[i];
      if (!line || !s) return;
      const sx = ((s.offset + t * 420 * s.speed * (0.4 + strength)) % 1160) - 100;
      const near = Math.max(0, 1 - Math.abs(sx - x) / 420);
      const visible = i < 3 + rating * 2 && !p.done;
      line.setAttribute('x1', sx.toFixed(1));
      line.setAttribute('x2', (sx + s.len).toFixed(1));
      line.setAttribute('opacity', visible ? (0.06 + near * 0.3).toFixed(2) : '0');
    });
  }, inView && !reducedMotion);

  const shown: DamageState = hit
    ? {
        house: hit.has('house') ? damage.house : INTACT.house,
        mobileHome: hit.has('mobileHome') ? damage.mobileHome : INTACT.mobileHome,
        tree: hit.has('tree') ? damage.tree : INTACT.tree,
        car: hit.has('car') ? damage.car : INTACT.car,
        pole: hit.has('pole') ? damage.pole : INTACT.pole,
      }
    : damage;

  const dim = (id: ObjectId): CSSProperties => ({
    opacity: highlight && highlight !== id ? 0.3 : 1,
    transition: 'opacity 200ms',
  });

  const poleTop = shown.pole >= 2 ? GROUND - 6 : 236;

  return (
    <svg
      ref={root}
      viewBox="0 0 960 540"
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="ef-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#1a2033" />
          <stop offset="0.5" stopColor="#3b4057" />
          <stop offset="0.8" stopColor="#6e6a7a" />
          <stop offset="1" stopColor="#a8927a" />
        </linearGradient>
        <linearGradient id="ef-ground" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#3f4e36" />
          <stop offset="1" stopColor="#242c1d" />
        </linearGradient>
        <linearGradient id="ef-funnel" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#6f7788" stopOpacity="0.7" />
          <stop offset="0.5" stopColor="#c9ced8" stopOpacity="0.92" />
          <stop offset="1" stopColor="#5f6778" stopOpacity="0.75" />
        </linearGradient>
        <linearGradient id="ef-siding" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#e3d6bd" />
          <stop offset="1" stopColor="#cdbd9f" />
        </linearGradient>
        <radialGradient id="ef-window" cx="0.5" cy="0.4" r="0.75">
          <stop offset="0" stopColor="#ffe8b0" />
          <stop offset="1" stopColor="#eaa84e" />
        </radialGradient>
        <radialGradient id="ef-horizon" cx="0.5" cy="1" r="0.6">
          <stop offset="0" stopColor="#d6c48f" stopOpacity="0.55" />
          <stop offset="1" stopColor="#d6c48f" stopOpacity="0" />
        </radialGradient>
        <filter id="ef-soft" x="-30%" y="-60%" width="160%" height="220%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
        <filter id="ef-blur4" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      {/* Sky: tornadic storm with warm light under the cloud deck */}
      <rect width="960" height="540" fill="url(#ef-sky)" />
      <ellipse cx="720" cy="420" rx="520" ry="140" fill="url(#ef-horizon)" />
      <g filter="url(#ef-soft)">
        <ellipse cx="120" cy="30" rx="360" ry="90" fill="#121726" />
        <ellipse cx="520" cy="18" rx="460" ry="96" fill="#151a2a" />
        <ellipse cx="900" cy="34" rx="320" ry="88" fill="#121726" />
        <ellipse cx="480" cy="84" rx="380" ry="34" fill="#232838" opacity="0.8" />
      </g>
      {/* Rain shafts in the distance */}
      <g opacity="0.16" filter="url(#ef-blur4)">
        {[40, 92, 150].map((x, i) => (
          <path
            key={x}
            d={`M${x} 90 L${x + 60 + i * 10} 90 L${x + 20 + i * 8} 400 L${x - 40} 400 Z`}
            fill="#b8c0cf"
          />
        ))}
      </g>
      <path d="M0 362 Q120 334 240 354 T480 348 T720 342 T960 354 V440 H0Z" fill="#3b4252" />
      <path d="M0 394 Q160 372 320 390 T640 386 T960 394 V440 H0Z" fill="#333a47" />

      {/* Tornado, behind the block */}
      <g ref={funnel} opacity={animated ? 1 : 0} transform={`translate(${START_X} 0)`}>
        <ellipse cx="0" cy="62" rx="190" ry="26" fill="#1b2030" filter="url(#ef-blur4)" />
        <path ref={funnelPath} fill="url(#ef-funnel)" />
        <path ref={funnelCore} fill="#e6e9ef" opacity="0.18" />
        {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
          <ellipse
            key={i}
            ref={(el) => {
              bands.current[i] = el;
            }}
            cx="0"
            cy={90 + i * 48}
            rx="40"
            ry="5"
            fill="none"
            stroke="#f1f3f7"
            strokeOpacity="0.2"
            strokeWidth="1.6"
            strokeDasharray="34 22"
          />
        ))}
        <ellipse
          cx="0"
          cy={GROUND - 10}
          rx={70 + rating * 28}
          ry={18 + rating * 5}
          fill="#7a6650"
          opacity={0.4 + strength * 0.35}
          filter="url(#ef-soft)"
        />
      </g>

      {/* Lawn, driveway, and road (US style yellow center line) */}
      <rect y={GROUND} width="960" height={540 - GROUND} fill="url(#ef-ground)" />
      <path
        d={`M470 ${GROUND} L520 ${GROUND} L560 ${GROUND + 40} L452 ${GROUND + 40} Z`}
        fill="#5b5f66"
        opacity="0.7"
      />
      <rect y={GROUND + 40} width="960" height="28" fill="#2b2e34" />
      <line
        x1="0"
        x2="960"
        y1={GROUND + 54}
        y2={GROUND + 54}
        stroke="#d1b04f"
        strokeOpacity="0.8"
        strokeWidth="2"
        strokeDasharray="24 24"
      />

      {/* Tree */}
      <g style={dim('tree')}>
        <motion.path
          d={`M141 ${GROUND} L144 300 L156 300 L159 ${GROUND} Z`}
          animate={{
            fill: shown.tree >= 4 ? '#d6c3a0' : '#5b4636',
            scaleY: shown.tree >= 3 ? 0.4 : 1,
          }}
          style={pivot(150, GROUND)}
          transition={{ duration: 0.6 }}
        />
        {shown.tree >= 3 && (
          <path
            d={`M141 ${GROUND - 52} L146 ${GROUND - 60} L150 ${GROUND - 50} L155 ${GROUND - 62} L159 ${GROUND - 52} Z`}
            fill={shown.tree >= 4 ? '#d6c3a0' : '#5b4636'}
          />
        )}
        <motion.g {...fly(shown.tree >= 3, 280, -180, 70, 0.05)} style={selfCenter}>
          <path
            d="M150 300 L118 262 M150 312 L190 270"
            stroke="#5b4636"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <circle cx="150" cy="248" r="56" fill="#2f4b33" />
          <circle cx="110" cy="272" r="34" fill="#36553b" />
          <circle cx="186" cy="262" r="30" fill="#2b4430" />
        </motion.g>
        <motion.g {...fly(shown.tree >= 2, 230, -120, 120)} style={selfCenter}>
          <circle cx="204" cy="290" r="26" fill="#3b5c41" />
        </motion.g>
        <motion.g {...fly(shown.tree >= 1, 190, -80, 200)} style={selfCenter}>
          <circle cx="128" cy="206" r="18" fill="#466b4b" />
          <circle cx="176" cy="214" r="15" fill="#466b4b" />
          <circle cx="152" cy="196" r="13" fill="#4e7553" />
        </motion.g>
      </g>

      {/* Power pole and wires */}
      <g style={dim('pole')}>
        <motion.path
          animate={{ d: `M0 240 Q130 ${shown.pole >= 2 ? 400 : 262} 262 ${poleTop}` }}
          transition={{ duration: 0.8 }}
          stroke="#0b0d12"
          strokeWidth="1.6"
          fill="none"
        />
        <motion.path
          animate={{
            d: `M262 ${poleTop} Q610 ${shown.pole >= 2 ? 420 : 266} 960 ${shown.pole >= 2 ? 380 : 242}`,
          }}
          transition={{ duration: 0.8 }}
          stroke="#0b0d12"
          strokeWidth="1.6"
          fill="none"
        />
        <motion.g
          animate={{ rotate: shown.pole === 1 ? 12 : 0 }}
          transition={{ type: 'spring', stiffness: 80, damping: 12 }}
          style={pivot(262, GROUND)}
        >
          <rect x="258" y="332" width="8" height={GROUND - 332} rx="2" fill="#7a6048" />
          {shown.pole >= 2 && (
            <path d="M258 332 L261 324 L263 330 L266 322 L266 332 Z" fill="#7a6048" />
          )}
          {/* Upper pole: falls to the ground when snapped */}
          <motion.g
            animate={shown.pole >= 2 ? { rotate: 84, y: 92 } : { rotate: 0, y: 0 }}
            transition={{ duration: 0.9, ease: [0.55, 0, 0.8, 0.3] }}
            style={pivot(262, 332)}
          >
            <rect x="258" y="232" width="8" height="100" rx="2" fill="#7a6048" />
            <rect x="238" y="244" width="48" height="5" rx="2" fill="#5f4a38" />
            {[244, 262, 280].map((x) => (
              <rect key={x} x={x - 2} y="238" width="4" height="7" rx="1" fill="#c9d2e3" />
            ))}
            <rect x="266" y="270" width="14" height="20" rx="3" fill="#8a919c" />
          </motion.g>
        </motion.g>
      </g>

      {/* Frame house */}
      <g style={dim('house')}>
        <rect x="322" y={GROUND - 10} width="246" height="12" rx="2" fill="#9a9ca2" />
        {shown.house >= 6 &&
          [340, 392, 445, 498, 548].map((x) => (
            <rect key={x} x={x} y={GROUND - 16} width="3" height="7" rx="1" fill="#d3d7dd" />
          ))}

        {/* Debris pile when leveled */}
        <motion.g
          animate={{ opacity: shown.house === 5 ? 1 : 0, y: shown.house === 5 ? 0 : 8 }}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          <path
            d={`M334 ${GROUND - 10} L360 ${GROUND - 36} L392 ${GROUND - 24} L420 ${GROUND - 46} L470 ${GROUND - 28} L505 ${GROUND - 42} L552 ${GROUND - 10} Z`}
            fill="#8c7d66"
          />
          <rect
            x="372"
            y={GROUND - 42}
            width="64"
            height="6"
            rx="1"
            fill="#b48a5a"
            transform={`rotate(-14 404 ${GROUND - 39})`}
          />
          <rect
            x="456"
            y={GROUND - 50}
            width="52"
            height="6"
            rx="1"
            fill="#e3d6bd"
            transform={`rotate(18 482 ${GROUND - 47})`}
          />
          <rect
            x="410"
            y={GROUND - 30}
            width="40"
            height="5"
            rx="1"
            fill="#5e4e4a"
            transform={`rotate(8 430 ${GROUND - 28})`}
          />
        </motion.g>

        {/* Interior room left standing at EF3: why shelter advice says interior room, lowest floor */}
        <motion.g
          animate={{ opacity: shown.house === 4 ? 1 : 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
        >
          <path
            d={`M404 ${GROUND - 10} L404 366 L414 360 L426 368 L440 358 L452 366 L466 362 L476 368 L476 ${GROUND - 10} Z`}
            fill="#e9dfcd"
          />
          <rect x="420" y="382" width="22" height={GROUND - 392} fill="#cbbda5" />
          <path
            d="M404 366 L414 360 L426 368 L440 358 L452 366 L466 362 L476 368"
            stroke="#b9aa90"
            strokeWidth="2"
            fill="none"
          />
        </motion.g>

        {/* Outer shell: leveled at EF4 */}
        <motion.g {...fly(shown.house >= 5, 140, -40, 20, 0.1)} style={pivot(445, 380)}>
          <motion.g {...fly(shown.house >= 4, 320, -150, 40)} style={pivot(445, 380)}>
            <rect x="334" y="330" width="222" height={GROUND - 340} fill="url(#ef-siding)" />
            {[346, 362, 378, 394, 410].map((y) => (
              <line key={y} x1="334" x2="556" y1={y} y2={y} stroke="#b9a98d" strokeOpacity="0.5" />
            ))}
            <rect x="334" y="330" width="222" height="7" fill="#f2e9d8" />
            {/* Windows: warm light inside until they break at EF1 */}
            {[350, 488].map((wx) => (
              <g key={wx}>
                <rect x={wx} y="350" width="50" height="40" rx="2" fill="#f2e9d8" />
                <rect
                  x={wx + 4}
                  y="354"
                  width="42"
                  height="32"
                  fill={shown.house >= 2 ? '#151a26' : 'url(#ef-window)'}
                />
                {shown.house >= 2 ? (
                  <path
                    d={`M${wx + 8} 358 L${wx + 26} 372 L${wx + 42} 362 M${wx + 26} 372 L${wx + 20} 384`}
                    stroke="#c9d2e3"
                    strokeWidth="1"
                    fill="none"
                  />
                ) : (
                  <>
                    <line
                      x1={wx + 25}
                      x2={wx + 25}
                      y1="354"
                      y2="386"
                      stroke="#f2e9d8"
                      strokeWidth="2"
                    />
                    <rect
                      x={wx + 4}
                      y="354"
                      width="42"
                      height="32"
                      fill="#ffd27a"
                      opacity="0.4"
                      filter="url(#ef-blur4)"
                    />
                  </>
                )}
              </g>
            ))}
          </motion.g>
          {/* Door and porch light */}
          <motion.g {...fly(shown.house >= 2, 320, -60, 140, 0.15)} style={selfCenter}>
            <rect x="428" y="362" width="34" height={GROUND - 372} rx="2" fill="#7a4f3a" />
            <circle cx="455" cy="397" r="2" fill="#f2e9d8" />
          </motion.g>
          {shown.house < 2 && (
            <circle cx="470" cy="366" r="10" fill="#ffd27a" opacity="0.5" filter="url(#ef-blur4)" />
          )}
          {/* Shrubs */}
          <motion.g {...fly(shown.house >= 2, 260, -40, 160, 0.05)} style={selfCenter}>
            <circle cx="346" cy={GROUND - 16} r="12" fill="#3f5c3c" />
            <circle cx="540" cy={GROUND - 15} r="13" fill="#3a5638" />
          </motion.g>
        </motion.g>

        {/* Roof structure: torn off at EF2 */}
        <motion.g {...fly(shown.house >= 3, 380, -240, 32)} style={pivot(445, 300)}>
          <path d="M318 334 L445 252 L572 334 Z" fill="#b48a5a" />
          <rect x="512" y="248" width="22" height="48" fill="#8a5a48" />
          <rect x="509" y="244" width="28" height="7" fill="#6f4a3c" />
          {/* Shingles peel off in rows, the windward side first */}
          {Array.from({ length: 4 }, (_, row) =>
            Array.from({ length: 9 - row * 2 }, (_, col) => {
              const y = 320 - row * 18;
              const half = ((572 - 318) / 2) * (1 - (row * 18 + 6) / 82);
              const width = (2 * half) / (9 - row * 2);
              const x = 445 - half + col * width;
              const index = row * 9 + col;
              const early = index % 5 < 2;
              const gone = shown.house >= 2 || (shown.house >= 1 && early);
              return (
                <motion.rect
                  key={`${row}-${col}`}
                  x={x + 1}
                  y={y}
                  width={width - 2}
                  height="15"
                  rx="1"
                  fill={(row + col) % 2 ? '#4f423f' : '#5e4e4a'}
                  {...fly(
                    gone,
                    140 + ((index * 37) % 120),
                    -90 - ((index * 23) % 90),
                    120 + ((index * 41) % 200),
                    (index % 7) * 0.03,
                  )}
                  style={selfCenter}
                />
              );
            }),
          )}
        </motion.g>
        <motion.rect
          x="330"
          y="333"
          width="230"
          height="4"
          rx="2"
          fill="#dfe3e8"
          {...fly(shown.house >= 1, 120, 60, 25)}
          style={selfCenter}
        />
      </g>

      {/* Car */}
      <g style={dim('car')}>
        <motion.g
          animate={
            [
              { x: 0, y: 0, rotate: 0, opacity: 1 },
              { x: 24, y: 0, rotate: 0, opacity: 1 },
              { x: 72, y: -10, rotate: 9, opacity: 1 },
              { x: 168, y: -6, rotate: 180, opacity: 1 },
              { x: 640, y: -320, rotate: 720, opacity: 0 },
            ][shown.car]
          }
          transition={{ duration: shown.car === 4 ? 1.4 : 0.9, ease: [0.25, 0.6, 0.3, 1] }}
          style={pivot(646, GROUND + 16)}
        >
          <path
            d={`M600 ${GROUND + 28} L603 ${GROUND + 10} L624 ${GROUND - 2} L664 ${GROUND - 2} L682 ${GROUND + 8} L694 ${GROUND + 12} L694 ${GROUND + 28} Z`}
            fill="#c0473b"
          />
          <path
            d={`M628 ${GROUND + 2} L662 ${GROUND + 2} L674 ${GROUND + 10} L620 ${GROUND + 10} Z`}
            fill="#a8c8ea"
            opacity="0.9"
          />
          {[622, 674].map((cx) => (
            <g key={cx}>
              <circle cx={cx} cy={GROUND + 30} r="8.5" fill="#121418" />
              <circle cx={cx} cy={GROUND + 30} r="3.5" fill="#8a909a" />
            </g>
          ))}
        </motion.g>
      </g>

      {/* Mobile home */}
      <g style={dim('mobileHome')}>
        {[742, 800, 862].map((x) => (
          <rect key={x} x={x} y={GROUND - 14} width="14" height="14" fill="#6d6f74" />
        ))}
        <motion.g {...fly(shown.mobileHome >= 1, 170, -24, 60)} style={selfCenter}>
          <rect x="732" y={GROUND - 14} width="164" height="6" fill="#a5abb5" />
        </motion.g>
        <motion.g
          animate={
            shown.mobileHome >= 2 ? { rotate: 180, x: 26, y: 20 } : { rotate: 0, x: 0, y: 0 }
          }
          transition={{ duration: 1, ease: [0.5, 0, 0.3, 1] }}
          style={pivot(815, GROUND - 62)}
        >
          <motion.g {...fly(shown.mobileHome >= 3, 140, -60, 30, 0.2)} style={selfCenter}>
            <rect x="736" y={GROUND - 32} width="158" height="6" fill="#3a3c42" />
          </motion.g>
          {[
            { x: 736, w: 52 },
            { x: 788, w: 54 },
            { x: 842, w: 52 },
          ].map((panel, i) => (
            <motion.g
              key={panel.x}
              {...fly(shown.mobileHome >= 3, 280 + i * 90, -190 - i * 40, 60 + i * 50, i * 0.08)}
              style={selfCenter}
            >
              <rect x={panel.x} y={GROUND - 94} width={panel.w} height="62" fill="#e3e5e9" />
              <rect x={panel.x} y={GROUND - 72} width={panel.w} height="6" fill="#6f86a8" />
              <rect
                x={panel.x + 12}
                y={GROUND - 88}
                width="24"
                height="14"
                rx="1"
                fill={shown.mobileHome >= 2 ? '#151a26' : 'url(#ef-window)'}
              />
            </motion.g>
          ))}
        </motion.g>
      </g>

      {/* Scattered mobile home panels once it is destroyed */}
      <motion.g
        animate={{ opacity: shown.mobileHome >= 3 ? 1 : 0 }}
        transition={{ duration: 0.5, delay: 0.4 }}
      >
        <rect
          x="760"
          y={GROUND - 6}
          width="46"
          height="6"
          rx="1"
          fill="#d6d9de"
          transform={`rotate(-6 783 ${GROUND - 3})`}
        />
        <rect
          x="846"
          y={GROUND - 5}
          width="36"
          height="5"
          rx="1"
          fill="#6f86a8"
          transform={`rotate(9 864 ${GROUND - 2})`}
        />
        <rect x="905" y={GROUND - 4} width="30" height="4" rx="1" fill="#c9ccd2" />
      </motion.g>

      {/* Flying debris and wind, in front of everything */}
      <g>
        {particles.map((p, i) => (
          <rect
            key={i}
            ref={(el) => {
              debris.current[i] = el;
            }}
            width={p.size * 2.2}
            height={p.size}
            fill={p.tone}
            opacity="0"
          />
        ))}
        {streakSeeds.map((s, i) => (
          <line
            key={i}
            ref={(el) => {
              streaks.current[i] = el;
            }}
            x1="-200"
            x2="-100"
            y1={s.y}
            y2={s.y - 6}
            stroke="#e6ebf2"
            strokeWidth="1.2"
            strokeLinecap="round"
            opacity="0"
          />
        ))}
      </g>
    </svg>
  );
}
