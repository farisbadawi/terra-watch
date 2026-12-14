/**
 * Hazard pictograms, drawn for Terra Watch as one set: a 24 unit grid, a single
 * line weight, round caps and joins. Each borrows from how the science itself
 * draws the hazard (a seismogram trace, the tropical cyclone symbol from
 * weather charts) rather than from a stock icon font. The interface (SVG) and
 * the map markers share these paths, so a hazard looks the same everywhere.
 */

export type { PictogramId } from '@terra/shared';
import type { PictogramId } from '@terra/shared';

/** The grid the paths are drawn on, and the line weight in grid units. */
export const PICTOGRAM_GRID = 24;
export const PICTOGRAM_STROKE = 1.75;

export interface PictogramPart {
  d: string;
  /** Filled instead of stroked: small solid details such as hailstones. */
  fill?: boolean;
}

const dot = (x: number, y: number, r: number): PictogramPart => ({
  d: `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`,
  fill: true,
});

const SNOWFLAKE: PictogramPart[] = [
  { d: 'M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5' },
  { d: 'M9.6 4.4 12 6.8l2.4-2.4M9.6 19.6 12 17.2l2.4 2.4' },
];

export const PICTOGRAMS: Record<PictogramId, PictogramPart[]> = {
  // A seismogram: quiet, the main shock, the coda.
  quake: [{ d: 'M2 12h3.5l2-4.5 3 10.5L13.5 4l3 13 1.8-5H22' }],
  fire: [
    {
      d: 'M12 2.5c.6 3.2 2.2 5 3.9 6.9 1.5 1.7 2.6 3.5 2.6 5.9a6.5 6.5 0 0 1-13 0c0-1.9.7-3.5 1.8-4.8.5 1.3 1.3 2.1 2.4 2.5-.4-3.6.3-7.4 2.3-10.5Z',
    },
    { d: 'M12 21.8a3 3 0 0 0 3-3c0-1.3-.8-2.2-1.6-3.1' },
  ],
  volcano: [
    { d: 'M2.5 20.5l6-9.5 1.8 1.5 1.7-1.5 1.7 1.5 1.8-1.5 6 9.5Z' },
    { d: 'M12 7.2V3M8.4 6.6 7 4.6M15.6 6.6 17 4.6' },
  ],
  tornado: [{ d: 'M3 4h18M5 8.25h13.5M8 12.5h9.5M11 16.75h6M13.5 21h2.5' }],
  storm: [{ d: 'M13.5 2.5 5 13.5h6l-1.5 8L19 10.5h-6.5Z' }],
  hail: [
    { d: 'M7 14a3.75 3.75 0 0 1-.5-7.47A5.25 5.25 0 0 1 16.7 7.4 3.3 3.3 0 0 1 17.2 14Z' },
    dot(8, 18, 1.15),
    dot(16, 18, 1.15),
    dot(12, 20.8, 1.15),
  ],
  wind: [
    { d: 'M2 8.5h10.5a2.75 2.75 0 1 0-2.75-2.75' },
    { d: 'M2 12.5h17a3 3 0 1 1-3 3' },
    { d: 'M2 16.5h8' },
  ],
  // The tropical cyclone symbol used on weather charts.
  cyclone: [
    { d: 'M12 6.5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 1 1 0-11Z' },
    { d: 'M12 6.5c3.2 0 6-1.2 7.6-4M12 17.5c-3.2 0-6 1.2-7.6 4' },
    dot(12, 12, 1.6),
  ],
  flood: [
    { d: 'M2 9c1.7-1.6 3.3-1.6 5 0s3.3 1.6 5 0 3.3-1.6 5 0 3.3 1.6 5 0' },
    { d: 'M2 15c1.7-1.6 3.3-1.6 5 0s3.3 1.6 5 0 3.3-1.6 5 0 3.3 1.6 5 0' },
  ],
  tsunami: [
    {
      d: 'M2 17.5c2.5-7 6.5-11.5 11-11.5 3.6 0 6 2.4 6 5.3 0 2.2-1.6 3.7-3.5 3.7-1.5 0-2.6-1-2.6-2.4',
    },
    { d: 'M2 21h20' },
  ],
  landslide: [
    { d: 'M2.5 7v13.5h19Z' },
    { d: 'M10.6 8.4a2.3 2.3 0 1 0 4.6 0a2.3 2.3 0 1 0-4.6 0Z' },
    dot(18.4, 13.6, 1.2),
  ],
  drought: [
    { d: 'M6.5 15a5.5 5.5 0 0 1 11 0' },
    { d: 'M2.5 15h19M12 5.5V3M5.6 8.6 3.9 6.9M18.4 8.6l1.7-1.7' },
    { d: 'M5 19h5M13.5 19H19' },
  ],
  dust: [{ d: 'M3 8h11M3 12h18M3 16h8' }, dot(18, 8, 1.15), dot(15, 16, 1.15), dot(19.5, 16, 1.15)],
  ice: SNOWFLAKE,
  snow: SNOWFLAKE,
  heat: [
    { d: 'M14 14.3V5a2 2 0 0 0-4 0v9.3a4 4 0 1 0 4 0Z' },
    { d: 'M12 8.5v6.5' },
    dot(12, 17.6, 1.5),
  ],
  other: [{ d: 'M12 2.8 21.2 12 12 21.2 2.8 12Z' }, { d: 'M12 8v5' }, dot(12, 16.3, 1.05)],
};
