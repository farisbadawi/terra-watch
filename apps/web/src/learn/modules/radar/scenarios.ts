/**
 * Spot the tornado: each round is generated from a seed, so a new set puts
 * the storms in new places, moving new ways. Velocity colors flip with where
 * the radar sits, which is the point: you have to read them, not memorize.
 */

import {
  BirdsModel,
  BowModel,
  HailModel,
  ShowerModel,
  supercellFeatures,
  SupercellModel,
  toWorld,
  frame,
  type Box,
  type SceneModel,
  type SupercellSpec,
} from './field';
import { mulberry32 } from './noise';
import { SCENARIO_ORDER, type Product, type ScenarioId } from './science';

export interface Mark {
  product: Product | 'all';
  at: [number, number];
  /** Radius in km, or a ring of that radius when `ring` is set. */
  r: number;
  label: string;
  ring?: boolean;
}

export interface Scenario {
  id: ScenarioId;
  model: SceneModel;
  roi: Box;
  scan: number;
  /** Where the tornado is, for the bonus tap. */
  tornado?: [number, number];
  marks: Mark[];
}

const DEG = Math.PI / 180;
const polar = (bearing: number, km: number): [number, number] => [
  km * Math.sin(bearing * DEG),
  km * Math.cos(bearing * DEG),
];

function around(c: [number, number], w: number, h: number): Box {
  return { x0: c[0] - w / 2, y0: c[1] - h / 2, x1: c[0] + w / 2, y1: c[1] + h / 2 };
}

/** The rounds for one game: four in a shuffled order, then broad rotation, then the tornado. */
export function roundOrder(seed: number): ScenarioId[] {
  const rand = mulberry32(seed * 7919 + 3);
  const first = SCENARIO_ORDER.filter((s) => s !== 'broad' && s !== 'tornadic');
  for (let i = first.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [first[i], first[j]] = [first[j]!, first[i]!];
  }
  return [...first, 'broad', 'tornadic'];
}

export function buildScenario(id: ScenarioId, seed: number): Scenario {
  const rand = mulberry32(seed * 104729 + id.length * 31 + id.charCodeAt(0));
  const pick = (a: number, b: number) => a + (b - a) * rand();
  const bearing = pick(0, 360);
  const s = Math.floor(pick(1, 9999));
  const scan = Math.floor(pick(0, 50));

  if (id === 'shower') {
    const at = polar(bearing, pick(30, 42));
    const heading = pick(30, 100);
    const f = frame(at[0], at[1], heading);
    return {
      id,
      model: new ShowerModel({ at, headingDeg: heading, seed: s }),
      roi: around(at, 48, 34),
      scan,
      marks: [
        { product: 'dbz', at, r: 5.5, label: 'Low 50s at most: heavy rain' },
        { product: 'vel', at: toWorld(f, 0, 0), r: 7, label: 'No green and red pair' },
        { product: 'cc', at, r: 5.5, label: 'CC near 1: all rain' },
      ],
    };
  }

  if (id === 'hail') {
    const at = polar(bearing, pick(28, 40));
    const heading = pick(30, 100);
    const m = new HailModel({ at, headingDeg: heading, seed: s });
    const [hx, hy] = m.hailAt;
    const r = Math.hypot(hx, hy);
    const spike: [number, number] = [(hx / r) * (r + 15), (hy / r) * (r + 15)];
    const mid: [number, number] = [(hx + spike[0]) / 2, (hy + spike[1]) / 2];
    return {
      id,
      model: m,
      roi: around(mid, 54, 38),
      scan,
      marks: [
        { product: 'dbz', at: m.hailAt, r: 3.2, label: '65+ dBZ: hail core' },
        { product: 'dbz', at: spike, r: 4, label: 'Hail spike, pointing away from the radar' },
        { product: 'cc', at: m.hailAt, r: 3.2, label: 'CC dips: hail mixed with rain' },
        { product: 'cc', at: spike, r: 4, label: 'Very low CC in the spike' },
        { product: 'vel', at: m.hailAt, r: 6, label: 'No tight couplet' },
      ],
    };
  }

  if (id === 'birds') {
    const at = polar(bearing, pick(15, 22));
    const ringKm = pick(8.5, 11);
    return {
      id,
      model: new BirdsModel({ at, headingDeg: 0, seed: s, ringKm }),
      roi: around([at[0] * 0.55, at[1] * 0.55], 66, 46),
      scan,
      marks: [
        { product: 'all', at, r: ringKm, ring: true, label: 'A ring spreading from one spot' },
      ],
    };
  }

  if (id === 'bow') {
    const at = polar(bearing, pick(36, 44));
    // Racing roughly toward or away from the radar, so the wind shows up strongly.
    const toward = rand() < 0.65;
    const heading = (bearing + (toward ? 180 : 0) + pick(-25, 25) + 360) % 360;
    const m = new BowModel({ at, headingDeg: heading, seed: s });
    const f = frame(at[0], at[1], heading);
    const behind = toWorld(f, BowModel.arc(0) - 7, 0);
    return {
      id,
      model: m,
      roi: around(toWorld(f, -6, 0), 78, 54),
      scan,
      marks: [
        { product: 'dbz', at: m.apex, r: 5, label: 'The line bows out here' },
        {
          product: 'dbz',
          at: toWorld(f, BowModel.arc(0) - 13, 0),
          r: 5,
          label: 'Notch behind the bow',
        },
        { product: 'vel', at: behind, r: 8, label: 'A wide stream of strong wind, one color' },
        { product: 'cc', at: behind, r: 8, label: 'High CC: rain' },
      ],
    };
  }

  // Supercells, broad and tornadic.
  const at = polar(bearing, pick(30, 44));
  const heading = pick(25, 95);
  const spec: SupercellSpec = {
    start: at,
    headingDeg: heading,
    speed: 0,
    minute: id === 'broad' ? 31 : 40,
    seed: s,
    variant: id === 'broad' ? 'broad' : 'tornadic',
    environment: true,
  };
  const ft = supercellFeatures(spec);
  const roi = around(toWorld(ft.frame, 4, 3), 40, 28);
  if (id === 'broad') {
    return {
      id,
      model: new SupercellModel(spec),
      roi,
      scan,
      marks: [
        { product: 'dbz', at: ft.pendant, r: 3, label: 'Rain starting to wrap' },
        { product: 'vel', at: ft.meso, r: 5.5, label: 'Green and red, miles apart' },
        { product: 'cc', at: ft.tornado, r: 2.5, label: 'No CC drop: no debris' },
      ],
    };
  }
  return {
    id,
    model: new SupercellModel(spec),
    roi,
    scan,
    tornado: ft.tornado,
    marks: [
      { product: 'dbz', at: ft.hookTip, r: 2.2, label: 'Hook echo' },
      { product: 'vel', at: ft.tornado, r: 2, label: 'Tight couplet' },
      { product: 'cc', at: ft.tornado, r: 2, label: 'CC drop: debris' },
    ],
  };
}
