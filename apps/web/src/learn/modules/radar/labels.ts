/** Words, colors, and formatting shared by the radar views and sections. */

import {
  CC_STOPS,
  ccClass,
  DBZ_COLORS,
  kmToMiles,
  VEL_COLORS,
  velDirection,
  type Product,
} from './science';

export const PRODUCT_NAME: Record<Product, string> = {
  dbz: 'Reflectivity',
  vel: 'Velocity',
  cc: 'Correlation coefficient',
};

export const PRODUCT_SHORT: Record<Product, string> = {
  dbz: 'Reflectivity',
  vel: 'Velocity',
  cc: 'CC',
};

export const PRODUCT_WHAT: Record<Product, string> = {
  dbz: 'How much energy bounces back: rain, hail, anything in the air',
  vel: 'Green is toward the radar, red is away',
  cc: 'Near 1 when the targets all look alike, low when they do not',
};

/** Stepped, like the radar itself: one flat color per 5 dBZ. */
const dbzGradient = `linear-gradient(90deg, ${DBZ_COLORS.map((c, i) => {
  const a = ((i / DBZ_COLORS.length) * 100).toFixed(2);
  const b = (((i + 1) / DBZ_COLORS.length) * 100).toFixed(2);
  return `${c.color} ${a}%, ${c.color} ${b}%`;
}).join(', ')})`;
const velGradient = `linear-gradient(90deg, ${VEL_COLORS.map((c) => c.color).join(', ')})`;
const ccGradient = `linear-gradient(90deg, ${CC_STOPS.filter((s) => s.cc >= 0.4)
  .map((s) => `${s.color} ${(((s.cc - 0.4) / 0.65) * 100).toFixed(1)}%`)
  .join(', ')})`;

export const PRODUCT_GRADIENT: Record<Product, string> = {
  dbz: dbzGradient,
  vel: velGradient,
  cc: ccGradient,
};

const COMPASS = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
];

/** "21 mi northeast", from the radar to a point. */
export function bearingText(x: number, y: number): string {
  const mi = kmToMiles(Math.hypot(x, y));
  let az = (Math.atan2(x, y) * 180) / Math.PI;
  if (az < 0) az += 360;
  return `${Math.round(mi)} mi ${COMPASS[Math.round(az / 45) % 8]}`;
}

export function formatValue(product: Product, v: number): string {
  if (!Number.isFinite(v)) return 'No echo';
  if (product === 'dbz') return `${Math.round(v)} dBZ`;
  if (product === 'cc') return `CC ${v.toFixed(2)}`;
  const kt = Math.round(v);
  const dir = velDirection(v);
  return dir === 'across' ? '0 kt, across the beam' : `${Math.abs(kt)} kt ${dir}`;
}

export function valueHint(product: Product, v: number): string {
  if (!Number.isFinite(v)) return '';
  if (product === 'cc') {
    const c = ccClass(v);
    return c === 'uniform' ? 'all alike: rain' : c === 'mixed' ? 'mixed: hail?' : 'not weather';
  }
  return '';
}

export const clockText = (minute: number) => {
  // The storm's first echo shows up at 4:10 PM.
  const total = 16 * 60 + 10 + Math.floor(minute);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${h > 12 ? h - 12 : h}:${String(m).padStart(2, '0')} PM`;
};
