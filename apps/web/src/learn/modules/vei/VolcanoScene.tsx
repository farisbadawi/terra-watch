import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useInView } from '../../kit';
import { altY, GROUND_Y, VENT_KM, VENT_X, VENT_Y, VIEW_H, VIEW_W } from './geometry';
import { DRAWN_COLUMN_KM, JET_ALTITUDE_KM, type Vei } from './science';

/**
 * A stratovolcano erupting at the chosen VEI. Heights use a square root scale
 * so a 2 km mountain and a 40 km eruption column both fit; the axis is labeled
 * in real kilometers. The column is a stream of ash puffs from one animation
 * loop: they rise to the column top, then spread into an umbrella cloud whose
 * width grows with the volume erupted. VEI 0 and 1 show lava instead.
 */

/** Half width of the umbrella cloud by VEI, in px: about a doubling per step. */
const UMBRELLA: Record<Vei, number> = {
  0: 0,
  1: 10,
  2: 34,
  3: 70,
  4: 120,
  5: 190,
  6: 290,
  7: 430,
  8: 640,
};
const PUFFS = 130;
/** Always in [0, 1), even for the tiny negative times a first frame can report. */
const frac = (x: number) => ((x % 1) + 1) % 1;

interface SceneProps {
  vei: Vei;
  /** Changing this restarts the eruption from the vent. */
  eruptKey: number;
  reducedMotion: boolean;
}

export function VolcanoScene({ vei, eruptKey, reducedMotion }: SceneProps) {
  const root = useRef<SVGSVGElement>(null);
  const inView = useInView(root);
  const puffs = useRef<(SVGCircleElement | null)[]>([]);
  const ash = useRef<(SVGLineElement | null)[]>([]);
  const lava = useRef<(SVGPathElement | null)[]>([]);
  const fountain = useRef<(SVGCircleElement | null)[]>([]);
  const haze = useRef<SVGRectElement>(null);
  const body = useRef<SVGPathElement>(null);
  const glow = useRef<SVGEllipseElement>(null);

  const target = { top: altY(VENT_KM + DRAWN_COLUMN_KM[vei]), width: UMBRELLA[vei] };
  const state = useRef({ top: VENT_Y, width: 0, onset: -1, t: 0 });
  useEffect(() => {
    if (!reducedMotion) state.current.onset = -1;
  }, [eruptKey, reducedMotion]);

  const seeds = useMemo(
    () =>
      Array.from({ length: PUFFS }, (_, i) => ({
        offset: i / PUFFS,
        side: i % 2 === 0 ? -1 : 1,
        layer: ((i * 7) % 5) - 2,
        wobble: ((i * 13) % 17) / 17,
        tone: ['#6f655f', '#8b7f78', '#a39891', '#5d5450', '#b9aea6'][i % 5]!,
      })),
    [],
  );
  const ashSeeds = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => ({
        x: ((i * 97) % 200) / 200,
        speed: 0.5 + ((i * 31) % 10) / 12,
      })),
    [],
  );

  /** Place everything for time t with the column at `top` and umbrella half width `width`. */
  const draw = (t: number, top: number, width: number, grow: number) => {
    const explosive = vei >= 1;
    const height = VENT_Y - top;
    const life = 7;
    const rise = 0.5;
    const fat = 0.5 + vei * 0.18;
    seeds.forEach((s, i) => {
      const c = puffs.current[i];
      if (!c) return;
      if (!explosive || (vei === 1 && i % 3 !== 0)) {
        c.setAttribute('opacity', '0');
        return;
      }
      const a = frac(t / life + s.offset);
      let x: number;
      let y: number;
      let r: number;
      let o: number;
      if (a < rise || width < 4) {
        const p = Math.min(1, a / rise);
        y = VENT_Y - height * p ** 0.85 * grow;
        x = VENT_X + Math.sin(s.wobble * 12 + t * 0.9 + p * 4) * (3 + 14 * p * fat);
        r = (5 + 16 * p ** 1.3) * fat;
        o = Math.min(1, p * 6) * (width < 4 ? 1 - p : 1);
      } else {
        const p = (a - rise) / (1 - rise);
        const spread = width * p ** 0.65 * grow;
        y = top + s.layer * 7 * fat + p * 10;
        x = VENT_X + s.side * spread + Math.sin(t * 0.6 + i) * 6;
        r = (20 + 20 * p) * fat;
        o = (1 - p) ** 1.4;
      }
      c.setAttribute('cx', x.toFixed(1));
      c.setAttribute('cy', y.toFixed(1));
      c.setAttribute('r', r.toFixed(1));
      c.setAttribute('opacity', (o * 0.85).toFixed(2));
    });

    // Ash falling out of a big umbrella cloud.
    ash.current.forEach((line, i) => {
      const s = ashSeeds[i];
      if (!line || !s) return;
      if (vei < 4 || grow < 1) {
        line.setAttribute('opacity', '0');
        return;
      }
      const x = VENT_X + (s.x * 2 - 1) * width * 0.9;
      const fall = frac(t * s.speed * 0.35 + s.x) * (GROUND_Y - top - 20);
      const y = top + 26 + fall;
      line.setAttribute('x1', x.toFixed(1));
      line.setAttribute('x2', (x - 6).toFixed(1));
      line.setAttribute('y1', y.toFixed(1));
      line.setAttribute('y2', (y + 14).toFixed(1));
      line.setAttribute('opacity', (0.22 * (1 - fall / (GROUND_Y - top))).toFixed(2));
    });

    // Lava for gentle eruptions.
    lava.current.forEach((p) => {
      p?.setAttribute('stroke-dashoffset', (-(t * 12) % 44).toFixed(1));
    });
    fountain.current.forEach((c, i) => {
      if (!c) return;
      if (vei > 1) {
        c.setAttribute('opacity', '0');
        return;
      }
      const a = frac(t * 0.9 + i / fountain.current.length);
      const vx = (((i * 37) % 11) / 11 - 0.5) * 50;
      const h = vei === 1 ? 46 : 26;
      c.setAttribute('cx', (VENT_X + vx * a).toFixed(1));
      c.setAttribute('cy', (VENT_Y - h * 4 * a * (1 - a)).toFixed(1));
      c.setAttribute('opacity', (1 - a).toFixed(2));
    });

    // The column itself: a tapered plume that fills the gaps between puffs.
    if (body.current) {
      const show = vei >= 2 && height > 4;
      const reach = height * grow;
      const w0 = 5 * fat;
      const w1 = 22 * fat;
      const sway = Math.sin(t * 0.7) * 4;
      body.current.setAttribute(
        'd',
        show
          ? `M${VENT_X - w0},${VENT_Y} C${VENT_X - w0 - 2},${VENT_Y - reach * 0.5} ${VENT_X - w1 + sway},${VENT_Y - reach * 0.7} ${VENT_X - w1 + sway},${VENT_Y - reach} L${VENT_X + w1 + sway},${VENT_Y - reach} C${VENT_X + w1 + sway},${VENT_Y - reach * 0.7} ${VENT_X + w0 + 2},${VENT_Y - reach * 0.5} ${VENT_X + w0},${VENT_Y} Z`
          : '',
      );
    }
    haze.current?.setAttribute('opacity', (Math.max(0, vei - 3) * 0.1 * grow).toFixed(2));
    glow.current?.setAttribute('opacity', (0.35 + 0.1 * vei + Math.sin(t * 7) * 0.05).toFixed(2));
  };

  useFrame((dt, t) => {
    const st = state.current;
    st.t = t;
    if (st.onset < 0) {
      st.onset = t;
      st.top = VENT_Y;
      st.width = 0;
    }
    // The column climbs from the vent, then the umbrella spreads; slider changes ease in.
    const since = t - st.onset;
    const grow = Math.min(1, since / 2.4);
    const k = 1 - Math.exp(-dt * 2.2);
    st.top += (target.top - st.top) * k;
    st.width += (target.width - st.width) * k * (grow >= 1 ? 1 : 0.15);
    draw(t, st.top, st.width, 1 - (1 - grow) ** 2);
  }, inView && !reducedMotion);

  useEffect(() => {
    if (reducedMotion) draw(3.1, target.top, target.width, 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion, vei]);

  const jetY = altY(JET_ALTITUDE_KM);

  return (
    <svg
      ref={root}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id="vei-sky" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0a1024" />
          <stop offset="0.55" stopColor="#1f2d52" />
          <stop offset="0.9" stopColor="#5a5a78" />
          <stop offset="1" stopColor="#8a7468" />
        </linearGradient>
        <linearGradient id="vei-rock" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#5e4c45" />
          <stop offset="1" stopColor="#2c2426" />
        </linearGradient>
        <linearGradient id="vei-lava" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#ffd27a" />
          <stop offset="1" stopColor="#ff5a1f" />
        </linearGradient>
        <radialGradient id="vei-vent" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#ffb347" stopOpacity="0.95" />
          <stop offset="1" stopColor="#ff5a1f" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="vei-column" x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="#5d5450" />
          <stop offset="0.6" stopColor="#8b7f78" />
          <stop offset="1" stopColor="#a39891" />
        </linearGradient>
        <linearGradient id="vei-rim" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#ffb98a" stopOpacity="0.16" />
        </linearGradient>
        <filter id="vei-soft" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
        <filter id="vei-blur" x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>

      <rect width={VIEW_W} height={VIEW_H} fill="url(#vei-sky)" />
      {/* Height guides: where jets fly, and 25 km, the top of the VEI 4 range */}
      {[
        { km: JET_ALTITUDE_KM, y: jetY },
        { km: 25, y: altY(25) },
      ].map((g) => (
        <line
          key={g.km}
          x1="0"
          x2={VIEW_W}
          y1={g.y}
          y2={g.y}
          stroke="#dfe6f2"
          strokeOpacity="0.18"
          strokeDasharray="6 8"
        />
      ))}
      <g transform={`translate(${VIEW_W - 130} ${jetY - 9})`} opacity="0.75">
        <path
          d="M0 9 L34 7 L44 0 L48 0 L42 7 L58 6 L62 9 L58 12 L42 11 L48 18 L44 18 L34 11 Z"
          fill="#dfe6f2"
        />
      </g>

      {/* Distant ranges */}
      <path
        d={`M0 ${GROUND_Y - 30} L120 ${GROUND_Y - 62} L220 ${GROUND_Y - 38} L330 ${GROUND_Y - 70} L470 ${GROUND_Y - 40} L620 ${GROUND_Y - 76} L760 ${GROUND_Y - 44} L860 ${GROUND_Y - 66} L960 ${GROUND_Y - 40} L960 ${GROUND_Y} L0 ${GROUND_Y} Z`}
        fill="#262a3c"
      />

      <rect ref={haze} width={VIEW_W} height={GROUND_Y} fill="#3b2f2b" opacity="0" />

      {/* Ash column and umbrella cloud */}
      <path ref={body} fill="url(#vei-column)" opacity="0.9" filter="url(#vei-soft)" />
      <g filter="url(#vei-soft)">
        {seeds.map((s, i) => (
          <circle
            key={i}
            ref={(el) => {
              puffs.current[i] = el;
            }}
            cx={VENT_X}
            cy={VENT_Y}
            r="4"
            fill={s.tone}
            opacity="0"
          />
        ))}
      </g>
      {ashSeeds.map((_, i) => (
        <line
          key={i}
          ref={(el) => {
            ash.current[i] = el;
          }}
          stroke="#9b8f88"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0"
        />
      ))}

      {/* The volcano */}
      <ellipse
        ref={glow}
        cx={VENT_X}
        cy={VENT_Y - 4}
        rx="46"
        ry="20"
        fill="url(#vei-vent)"
        opacity="0.4"
      />
      <path
        d={`M120 ${GROUND_Y} C230 ${GROUND_Y - 12} 300 ${VENT_Y + 64} 372 ${VENT_Y + 4} L386 ${VENT_Y - 2} L414 ${VENT_Y - 2} L428 ${VENT_Y + 4} C500 ${VENT_Y + 64} 570 ${GROUND_Y - 12} 700 ${GROUND_Y} Z`}
        fill="url(#vei-rock)"
      />
      <path
        d={`M414 ${VENT_Y - 2} L428 ${VENT_Y + 4} C500 ${VENT_Y + 64} 570 ${GROUND_Y - 12} 700 ${GROUND_Y} L560 ${GROUND_Y} C480 ${GROUND_Y - 30} 440 ${VENT_Y + 60} 414 ${VENT_Y - 2} Z`}
        fill="url(#vei-rim)"
      />
      <path
        d={`M386 ${VENT_Y - 2} L376 ${VENT_Y + 30} M414 ${VENT_Y - 2} L430 ${VENT_Y + 40} M400 ${VENT_Y + 2} L392 ${VENT_Y + 60}`}
        stroke="#5d504b"
        strokeWidth="2"
        opacity="0.6"
      />
      <path d={`M386 ${VENT_Y - 2} Q400 ${VENT_Y + 6} 414 ${VENT_Y - 2}`} fill="#ff8a3d" />
      {/* Lava flows for VEI 0 and 1 */}
      {[
        `M392 ${VENT_Y + 2} C370 ${VENT_Y + 40} 330 ${VENT_Y + 70} 300 ${GROUND_Y - 30} S240 ${GROUND_Y - 8} 220 ${GROUND_Y - 4}`,
        `M410 ${VENT_Y + 2} C430 ${VENT_Y + 50} 470 ${VENT_Y + 80} 520 ${GROUND_Y - 20}`,
      ].map((d, i) => (
        <g key={i} opacity={vei <= 1 ? 1 : 0} style={{ transition: 'opacity 600ms' }}>
          <path
            d={d}
            fill="none"
            stroke="#ff6a2b"
            strokeWidth="12"
            strokeLinecap="round"
            opacity="0.35"
            filter="url(#vei-soft)"
          />
          <path d={d} fill="none" stroke="#b8401a" strokeWidth="6" strokeLinecap="round" />
          <path
            ref={(el) => {
              lava.current[i] = el;
            }}
            d={d}
            fill="none"
            stroke="url(#vei-lava)"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeDasharray="34 10"
          />
        </g>
      ))}
      {Array.from({ length: 16 }, (_, i) => (
        <circle
          key={i}
          ref={(el) => {
            fountain.current[i] = el;
          }}
          cx={VENT_X}
          cy={VENT_Y}
          r="2.6"
          fill="#ffc46b"
          opacity="0"
        />
      ))}
      <rect x="0" y={GROUND_Y} width={VIEW_W} height={VIEW_H - GROUND_Y} fill="#1a1719" />
    </svg>
  );
}
