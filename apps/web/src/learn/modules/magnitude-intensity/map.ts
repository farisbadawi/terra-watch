/** Map layout shared by the scene, its overlay, and the module, in view box units and km. */

export const VIEW_W = 960;
export const VIEW_H = 600;
export const EX = VIEW_W / 2;
export const EY = VIEW_H / 2;
export const PX_PER_KM = 2.4;
/** How far the pin can go from the epicenter, in km east and north. */
export const PIN_LIMIT = { x: 188, y: 112 } as const;

export interface Point {
  /** km east of the epicenter */
  x: number;
  /** km north of the epicenter */
  y: number;
}

export interface Town extends Point {
  id: string;
  name: string;
}

export const TOWNS: readonly Town[] = [
  { id: 'hill', name: 'Hill town', x: -26, y: 17 },
  { id: 'valley', name: 'Valley town', x: 82, y: -48 },
  { id: 'coast', name: 'Coastal city', x: -150, y: 64 },
];

export const epicentralKm = (p: Point) => Math.hypot(p.x, p.y);
export const toView = (p: Point) => ({ x: EX + p.x * PX_PER_KM, y: EY - p.y * PX_PER_KM });
export const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;

export const clampPin = (p: Point): Point => ({
  x: Math.max(-PIN_LIMIT.x, Math.min(PIN_LIMIT.x, Math.round(p.x))),
  y: Math.max(-PIN_LIMIT.y, Math.min(PIN_LIMIT.y, Math.round(p.y))),
});

/** A pointer position over the map (any element covering it exactly) in km. */
export function clientToKm(el: Element, clientX: number, clientY: number): Point {
  const rect = el.getBoundingClientRect();
  const vx = ((clientX - rect.left) / rect.width) * VIEW_W;
  const vy = ((clientY - rect.top) / rect.height) * VIEW_H;
  return clampPin({ x: (vx - EX) / PX_PER_KM, y: (EY - vy) / PX_PER_KM });
}
