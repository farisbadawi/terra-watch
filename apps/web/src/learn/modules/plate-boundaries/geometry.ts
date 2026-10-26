import type { BoundaryKind } from './science';

/** Block diagram layout shared by the scene and its overlay labels, in view box units. */

export const VIEW_W = 960;
export const VIEW_H = 540;
/** Front face. */
export const FX0 = 48;
export const FX1 = 852;
export const SY = 172;
/** Pixels per km, both across and down: the cross section is true to scale. */
export const KM = 0.44;
export const FY1 = SY + 740 * KM;
/** Top face: how far the back edge is shifted. */
export const DX = 70;
export const DY = 58;

export const boundaryX = (kind: BoundaryKind) => (kind === 'convergent' ? 300 : 450);
export const depthToY = (km: number) => SY + km * KM;

export type Layer = 'motion' | 'quakes' | 'volcanoes';

/** Top face point: u is x on the front edge, v from 0 (front) to 1 (back). */
export const top = (x: number, v: number) => ({ x: x + DX * v, y: SY - DY * v });
