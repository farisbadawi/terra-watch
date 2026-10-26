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

export interface HazardMeta {
  type: HazardType;
  label: string;
  plural: string;
  group: HazardGroup;
  /** Name of the CSS custom property that holds the signature color, e.g. `--color-hazard-earthquake`. */
  colorToken: string;
  /** Glyph id, so identity never relies on color alone. */
  glyph:
    | 'ring'
    | 'diamond'
    | 'triangle'
    | 'funnel'
    | 'spiral'
    | 'bolt'
    | 'drop'
    | 'wave'
    | 'square'
    | 'dot';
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
  earthquake: meta('earthquake', 'Earthquake', 'Earthquakes', 'earthquakes', 'earthquake', 'ring'),
  wildfire: meta('wildfire', 'Wildfire', 'Wildfires', 'fires', 'wildfire', 'diamond'),
  volcano: meta('volcano', 'Volcano', 'Volcanoes', 'volcanoes', 'volcano', 'triangle'),
  tornado: meta('tornado', 'Tornado', 'Tornadoes', 'tornadoes', 'tornado', 'funnel'),
  'severe-storm': meta(
    'severe-storm',
    'Severe storm',
    'Severe storms',
    'tornadoes',
    'tornado',
    'bolt',
  ),
  'tropical-cyclone': meta(
    'tropical-cyclone',
    'Tropical cyclone',
    'Tropical cyclones',
    'storms',
    'cyclone',
    'spiral',
  ),
  flood: meta('flood', 'Flood', 'Floods', 'floods', 'flood', 'drop'),
  tsunami: meta('tsunami', 'Tsunami', 'Tsunamis', 'floods', 'flood', 'wave'),
  landslide: meta('landslide', 'Landslide', 'Landslides', 'other', 'other', 'square'),
  drought: meta('drought', 'Drought', 'Droughts', 'other', 'other', 'square'),
  'dust-haze': meta('dust-haze', 'Dust and haze', 'Dust and haze', 'other', 'other', 'dot'),
  'sea-lake-ice': meta(
    'sea-lake-ice',
    'Sea and lake ice',
    'Sea and lake ice',
    'other',
    'other',
    'dot',
  ),
  snow: meta('snow', 'Snow', 'Snow events', 'other', 'other', 'dot'),
  'temperature-extreme': meta(
    'temperature-extreme',
    'Temperature extreme',
    'Temperature extremes',
    'other',
    'other',
    'dot',
  ),
  other: meta('other', 'Other', 'Other events', 'other', 'other', 'dot'),
};
