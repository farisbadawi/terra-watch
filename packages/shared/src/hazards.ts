/**
 * Hazard registry. Every hazard type the app knows about, with the copy and the
 * visual identity (signature color token + glyph) used everywhere it appears.
 * Colors live in the web design tokens; this file only names the token.
 */

export const HAZARD_TYPES = [
  'earthquake',
  'wildfire',
  'volcano',
  'tornado',
  'severe-storm',
  'tropical-cyclone',
  'flood',
  'tsunami',
  'landslide',
  'drought',
  'dust-haze',
  'sea-lake-ice',
  'snow',
  'temperature-extreme',
  'other',
] as const;

export type HazardType = (typeof HAZARD_TYPES)[number];

/** The six groups shown as toggles in Explorer mode. Everything else folds into "other". */
export const HAZARD_GROUPS = [
  'earthquakes',
  'tornadoes',
  'fires',
  'storms',
  'volcanoes',
  'floods',
] as const;

export type HazardGroup = (typeof HAZARD_GROUPS)[number] | 'other';

/** Pictograms drawn for hazards (and for storm report types). The shapes live in the web app. */
export const PICTOGRAM_IDS = [
  'quake',
  'fire',
  'volcano',
  'tornado',
  'storm',
  'hail',
  'wind',
  'cyclone',
  'flood',
  'tsunami',
  'landslide',
  'drought',
  'dust',
  'ice',
  'snow',
  'heat',
  'other',
] as const;

export type PictogramId = (typeof PICTOGRAM_IDS)[number];

export interface HazardMeta {
  type: HazardType;
  label: string;
  plural: string;
  group: HazardGroup;
  /** Name of the CSS custom property that holds the signature color, e.g. `--color-hazard-earthquake`. */
  colorToken: string;
  /** Pictogram id, so identity never relies on color alone. */
  glyph: PictogramId;
}

const meta = (
  type: HazardType,
  label: string,
  plural: string,
  group: HazardGroup,
  color: string,
  glyph: HazardMeta['glyph'],
): HazardMeta => ({ type, label, plural, group, colorToken: `--color-hazard-${color}`, glyph });

export const HAZARDS: Record<HazardType, HazardMeta> = {
  earthquake: meta('earthquake', 'Earthquake', 'Earthquakes', 'earthquakes', 'earthquake', 'quake'),
  wildfire: meta('wildfire', 'Wildfire', 'Wildfires', 'fires', 'wildfire', 'fire'),
  volcano: meta('volcano', 'Volcano', 'Volcanoes', 'volcanoes', 'volcano', 'volcano'),
  tornado: meta('tornado', 'Tornado', 'Tornadoes', 'tornadoes', 'tornado', 'tornado'),
  'severe-storm': meta(
    'severe-storm',
    'Severe storm',
    'Severe storms',
    'tornadoes',
    'tornado',
    'storm',
  ),
  'tropical-cyclone': meta(
    'tropical-cyclone',
    'Tropical cyclone',
    'Tropical cyclones',
    'storms',
    'cyclone',
    'cyclone',
  ),
  flood: meta('flood', 'Flood', 'Floods', 'floods', 'flood', 'flood'),
  tsunami: meta('tsunami', 'Tsunami', 'Tsunamis', 'floods', 'flood', 'tsunami'),
  landslide: meta('landslide', 'Landslide', 'Landslides', 'other', 'other', 'landslide'),
  drought: meta('drought', 'Drought', 'Droughts', 'other', 'other', 'drought'),
  'dust-haze': meta('dust-haze', 'Dust and haze', 'Dust and haze', 'other', 'other', 'dust'),
  'sea-lake-ice': meta(
    'sea-lake-ice',
    'Sea and lake ice',
    'Sea and lake ice',
    'other',
    'other',
    'ice',
  ),
  snow: meta('snow', 'Snow', 'Snow events', 'other', 'other', 'snow'),
  'temperature-extreme': meta(
    'temperature-extreme',
    'Temperature extreme',
    'Temperature extremes',
    'other',
    'other',
    'heat',
  ),
  other: meta('other', 'Other', 'Other events', 'other', 'other', 'other'),
};
