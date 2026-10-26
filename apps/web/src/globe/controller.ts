import type { GlobeEngine } from './GlobeEngine';

/** The live engine, for UI controls outside the globe view (zoom buttons, keyboard shortcuts). */
export const globeController: { current: GlobeEngine | null } = { current: null };
