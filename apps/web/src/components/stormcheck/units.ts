export type Units = 'metric' | 'imperial';

/** NWS rain intensity: light up to 0.10 in/h (2.5 mm/h), moderate to 0.30 in/h (7.6 mm/h), heavy above. */
export const rainWord = (mmh: number) =>
  mmh < 0.1 ? 'dry' : mmh < 2.5 ? 'light' : mmh < 7.6 ? 'moderate' : 'heavy';

export const fmt = {
  temp: (c: number, u: Units) => `${Math.round(u === 'imperial' ? (c * 9) / 5 + 32 : c)}°`,
  wind: (ms: number, u: Units) =>
    `${Math.round(u === 'imperial' ? ms * 2.236936 : ms * 3.6)} ${u === 'imperial' ? 'mph' : 'km/h'}`,
  rain: (mmh: number, u: Units) =>
    u === 'imperial'
      ? `${(mmh / 25.4).toFixed(mmh / 25.4 < 0.1 ? 2 : 1)} in/h`
      : `${mmh.toFixed(mmh < 10 ? 1 : 0)} mm/h`,
  snow: (cm: number, u: Units) =>
    u === 'imperial' ? `${Math.round(cm / 2.54)} in` : `${Math.round(cm)} cm`,
};
