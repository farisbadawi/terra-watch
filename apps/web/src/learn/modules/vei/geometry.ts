import { JET_ALTITUDE_KM } from './science';

/** Scene layout shared by the volcano scene and its overlay labels, in view box units. */

export const VIEW_W = 960;
export const VIEW_H = 540;
export const GROUND_Y = 486;
export const ALT_H = 446;
export const ALT_MAX = 40;
export const VENT_KM = 2;
export const VENT_X = 400;

/** Screen y for an altitude above sea level, km. */
export const altY = (km: number) => GROUND_Y - ALT_H * Math.sqrt(Math.max(0, km) / ALT_MAX);
export const VENT_Y = altY(VENT_KM);

/** Axis ticks for the overlay, in real kilometers above sea level. */
export const ALTITUDE_TICKS = [5, 10, 25, 40].map((km) => ({
  km,
  top: `${(altY(km) / VIEW_H) * 100}%`,
}));
export const JET_LABEL_TOP = `${(altY(JET_ALTITUDE_KM) / VIEW_H) * 100}%`;
