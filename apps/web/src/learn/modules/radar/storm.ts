/**
 * The one storm the module follows from first echo to tornado, shared by the
 * growth timeline, the debris close up, and the forecaster's console.
 */

import {
  createField,
  supercellFeatures,
  SupercellModel,
  sweep,
  type Box,
  type PolarField,
  type SupercellSpec,
} from './field';
import { SCAN_MINUTES } from './science';

export const STORM: Omit<SupercellSpec, 'minute'> = {
  start: [20, 14],
  headingDeg: 62,
  speed: 0.62,
  seed: 11,
  environment: true,
};

export const stormAt = (minute: number): SupercellSpec => ({ ...STORM, minute });

/** The whole life of the storm, with the radar just off the bottom left corner. */
export const GROWTH_ROI: Box = { x0: 7, y0: 5, x1: 67, y1: 43 };

/** Close on the hook at the end, for the debris section. */
export const HOOK_ROI: Box = (() => {
  const t = supercellFeatures(stormAt(40)).tornado;
  return { x0: t[0] - 12, y0: t[1] - 7, x1: t[0] + 11, y1: t[1] + 7.5 };
})();

/** Which volume scan a minute falls in: the gate noise changes once per scan. */
export const scanOf = (minute: number) => Math.floor(minute / SCAN_MINUTES);

/** Sweep the storm at a minute into a field. */
export function sweepStorm(field: PolarField, minute: number): void {
  sweep(field, new SupercellModel(stormAt(minute)), scanOf(minute));
}

export const newStormField = () => createField(92);
