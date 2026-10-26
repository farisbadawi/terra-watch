/**
 * Flood depth facts for the "why moving water is so dangerous" explainer.
 *
 * Depth rules for moving water: NWS, "Turn Around Don't Drown"
 * (weather.gov/safety/flood-turn-around-dont-drown):
 *   "A mere 6 inches of fast-moving flood water can knock over an adult."
 *   "It takes just 12 inches of rushing water to carry away most cars"
 *   "just 2 feet of rushing water can carry away SUVs and trucks."
 * Depth effects on cars in any water: NWS Tulsa, "Turn Around Don't Drown":
 *   "Six inches of water will reach the bottom of most passenger cars causing
 *   loss of control and possible stalling." "A foot of water will float many vehicles."
 * Vehicles: CDC (MMWR 2000), quoted by NWS: more than half of flood related
 * drownings occur when a vehicle is driven into hazardous flood water.
 * Physics: NWS Mount Holly, "Physics of stream forces": the pressure of
 * moving water grows with the square of its speed, and water weighs 62.4
 * pounds per cubic foot.
 *
 * These are safety rules of thumb, not predictions. Real floods vary.
 */

export type Current = 'still' | 'moving';

export interface DepthStep {
  inches: number;
  label: string;
  cm: number;
}

export const DEPTHS: readonly DepthStep[] = [
  { inches: 0, label: 'Dry', cm: 0 },
  { inches: 3, label: '3 in', cm: 8 },
  { inches: 6, label: '6 in', cm: 15 },
  { inches: 12, label: '1 ft', cm: 30 },
  { inches: 18, label: '18 in', cm: 46 },
  { inches: 24, label: '2 ft', cm: 61 },
];

/** Blue ordinal ramp, dry to 2 ft: one hue, monotone lightness, 2.8:1 at the low end. */
export const DEPTH_COLORS = [
  '#486079',
  '#587797',
  '#688fb7',
  '#79a7d7',
  '#8ac0f8',
  '#b4d8ff',
] as const;

/** NWS rules of thumb for fast moving ("rushing") water, in inches. */
export const NWS = {
  knocksOverAdult: 6,
  carriesAwayMostCars: 12,
  carriesAwayTrucks: 24,
} as const;

/** NWS rules for cars in water of any kind, in inches. */
export const CAR = {
  /** Reaches the bottom of most passenger cars: loss of control, possible stalling. */
  stalls: 6,
  /** Floats many vehicles. */
  floats: 12,
} as const;

/** More than half of flood related drownings involve a vehicle driven into flood water (CDC). */
export const VEHICLE_DROWNING_SHARE = 'More than half';

export const WATER_LB_PER_FT3 = 62.4;

/**
 * NWS worked example: a small car 5.5 ft wide, 14 ft long, weighing 3,400 lb.
 * One foot of water around its body weighs 5.5 x 14 x 62.4 = 4,805 lb.
 */
export const SMALL_CAR = { widthFt: 5.5, lengthFt: 14, weightLb: 3400 } as const;

export const displacedPerFoot = (car = SMALL_CAR) =>
  Math.round(car.widthFt * car.lengthFt * WATER_LB_PER_FT3);

/** The push of moving water grows with the square of its speed. */
export const relativePush = (speedRatio: number) => speedRatio * speedRatio;

export type PersonState = 'dry' | 'wading' | 'swept';
export type CarState = 'dry' | 'wet' | 'stalled' | 'floating' | 'swept';
export type TruckState = 'dry' | 'wet' | 'swept';

export function personState(inches: number, current: Current): PersonState {
  if (inches <= 0) return 'dry';
  if (current === 'moving' && inches >= NWS.knocksOverAdult) return 'swept';
  return 'wading';
}

export function carState(inches: number, current: Current): CarState {
  if (inches <= 0) return 'dry';
  if (inches >= CAR.floats) return current === 'moving' ? 'swept' : 'floating';
  if (inches >= CAR.stalls) return 'stalled';
  return 'wet';
}

export function truckState(inches: number, current: Current): TruckState {
  if (inches <= 0) return 'dry';
  if (current === 'moving' && inches >= NWS.carriesAwayTrucks) return 'swept';
  return 'wet';
}

export const PERSON_NOTES: Record<PersonState, (c: Current, inches: number) => string> = {
  dry: () => 'Dry pavement.',
  wading: (c, inches) =>
    c === 'moving'
      ? `Standing in ${inches} inches of moving water, for now. Just 6 inches of fast-moving water can knock over an adult.`
      : 'Standing in still water. Still not safe: you cannot see whether the road underneath has washed away.',
  swept: () => 'Knocked off their feet and carried downstream.',
};

export const CAR_NOTES: Record<CarState, (c: Current) => string> = {
  dry: () => 'Parked on a dry road.',
  wet: () => 'Water around the tires. It is already hard to tell how deep it gets ahead.',
  stalled: () =>
    'Water reaches the bottom of most passenger cars: loss of control and possible stalling.',
  floating: () => 'A foot of water will float many vehicles. With no current, it bobs in place.',
  swept: () =>
    'Floating, and the current carries it away. 12 inches of rushing water can carry away most cars.',
};

export const TRUCK_NOTES: Record<TruckState, (c: Current) => string> = {
  dry: () => 'Parked on a dry road.',
  wet: (c) =>
    c === 'moving'
      ? 'It sits higher, but 2 feet of rushing water can carry away SUVs and trucks.'
      : 'It sits higher, but nobody can see the road under the water.',
  swept: () => 'Carried away. 2 feet of rushing water can carry away SUVs and trucks.',
};

/**
 * Reads a focus value: a depth ('6', '6in', '12', '1ft', '2ft') and/or a
 * current ('still', 'moving'). Defaults to 6 inches of moving water.
 */
export function parseFocus(focus: string | undefined): { inches: number; current: Current } {
  const f = (focus ?? '').toLowerCase().replace(/\s+/g, '');
  const current: Current = f.includes('still') ? 'still' : 'moving';
  const ft = /(\d+(?:\.\d+)?)ft/.exec(f);
  const inch = /(\d+(?:\.\d+)?)(?:in)?/.exec(f);
  const raw = ft ? Number(ft[1]) * 12 : inch ? Number(inch[1]) : NaN;
  if (Number.isNaN(raw)) return { inches: 6, current };
  // Snap to the nearest step on the depth scale.
  const nearest = DEPTHS.reduce((best, d) =>
    Math.abs(d.inches - raw) < Math.abs(best.inches - raw) ? d : best,
  );
  return { inches: nearest.inches, current };
}
