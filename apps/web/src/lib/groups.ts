import type { HazardGroup, HazardType } from '@terra/shared';

/** Names for the hazard toggles: short for tiles, long for tooltips and screen readers. */
export const GROUP_LABELS: Record<
  HazardGroup,
  { short: string; tiny: string; long: string; hazard: HazardType }
> = {
  earthquakes: { short: 'Quakes', tiny: 'Quake', long: 'Earthquakes', hazard: 'earthquake' },
  tornadoes: {
    short: 'Storms',
    tiny: 'Storm',
    long: 'Tornadoes and severe storms',
    hazard: 'tornado',
  },
  fires: {
    short: 'Fires',
    tiny: 'Fire',
    long: 'Wildfires and satellite fire detections',
    hazard: 'wildfire',
  },
  storms: {
    short: 'Cyclones',
    tiny: 'Cyclone',
    long: 'Hurricanes, typhoons, and cyclones',
    hazard: 'tropical-cyclone',
  },
  volcanoes: { short: 'Volcanoes', tiny: 'Volcano', long: 'Volcanoes', hazard: 'volcano' },
  floods: { short: 'Floods', tiny: 'Flood', long: 'Floods and tsunamis', hazard: 'flood' },
  other: {
    short: 'Other',
    tiny: 'Other',
    long: 'Ice, dust, drought, and other events',
    hazard: 'other',
  },
};
