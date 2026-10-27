/**
 * Real tornado damage photos for the EF scale lesson, verified 2026-10-27.
 *
 * Every photo is an NWS damage survey photo from the NOAA NWS Damage Assessment
 * Toolkit (DAT). Each one is attached to a single surveyed damage point, and that
 * point carries the rating shown here, its damage indicator (DI), degree of damage
 * (DOD) and estimated wind. The rating belongs to that spot, not to the whole
 * tornado: the Mayfield tornado was EF4 overall but also left EF0 to EF3 damage.
 *
 * Files were resized, recompressed and stripped of EXIF and GPS. One file
 * (ef3-rolling-fork-2023-1) was also cropped to remove a bystander. Captions are
 * our own wording. Full provenance table: docs/DATA_SOURCES.md, section
 * "EF damage photos (verified 2026-10-27)".
 */

export interface DamagePhoto {
  rating: 'EF0' | 'EF1' | 'EF2' | 'EF3' | 'EF4' | 'EF5';
  src: string;
  width: number;
  height: number;
  event: string;
  date: string;
  place: string;
  indicator: string;
  caption: string;
  credit: string;
  sourceUrl: string;
  license: string;
}

/** DAT damage point records. Photo URL: `${DAT_POINTS}/<point>/attachments/<attachment>`. */
const DAT_POINTS =
  'https://services.dat.noaa.gov/arcgis/rest/services/nws_damageassessmenttoolkit/DamageViewer/FeatureServer/0';

const dat = (point: number) => `${DAT_POINTS}/${point}`;

const DAT_LICENSE =
  'Public domain: work of US federal government employees (17 U.S.C. 105). NWS damage survey photo in the NOAA NWS Damage Assessment Toolkit, whose service description states: "Data on this interface is collected during NWS Post-Event Damage Assessments." NWS disclaimer (weather.gov/disclaimer): NWS information is "in the public domain, unless specifically noted otherwise." No other notice on the record or in the file metadata.';

const EVENTS = {
  buffaloValley: 'Buffalo Valley, Tennessee tornado (EF0 overall)',
  nashville: 'Nashville, Tennessee tornado (EF3 overall)',
  mayfield: 'Mayfield, Kentucky tornado (EF4 overall)',
  rollingFork: 'Rolling Fork, Mississippi tornado (EF4 overall)',
  moore: 'Moore, Oklahoma tornado (EF5 overall)',
} as const;

export const DAMAGE_PHOTOS: DamagePhoto[] = [
  // EF0
  {
    rating: 'EF0',
    src: '/learn/ef/ef0-buffalo-valley-2020-1.jpg',
    width: 1280,
    height: 960,
    event: EVENTS.buffaloValley,
    date: '2020-03-03',
    place: 'Near Buffalo Valley, Putnam County, Tennessee',
    indicator:
      'One- or two-family residence (FR12), DOD 2: loss of roof covering under 20%, estimated 80 mph',
    caption:
      'Patches of shingles are missing, but the roof deck, walls and windows are intact: light surface damage like this is classic EF0.',
    credit: 'NWS Nashville storm survey',
    sourceUrl: dat(2047873),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF0',
    src: '/learn/ef/ef0-buffalo-valley-2020-2.jpg',
    width: 1280,
    height: 960,
    event: EVENTS.buffaloValley,
    date: '2020-03-03',
    place: 'Near Buffalo Valley, Putnam County, Tennessee',
    indicator: 'Hardwood trees (TH), DOD 3: trees uprooted, estimated 85 mph',
    caption:
      'A line of hardwoods on a hillside was uprooted and knocked flat while the fence beside it still stands, typical of the tree damage EF0 winds can do.',
    credit: 'NWS Nashville storm survey',
    sourceUrl: dat(2047878),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF0',
    src: '/learn/ef/ef0-mayfield-2021-1.jpg',
    width: 1600,
    height: 1200,
    event: EVENTS.mayfield,
    date: '2021-12-10',
    place: 'Mayfield, Graves County, Kentucky',
    indicator:
      'One- or two-family residence (FR12), DOD 2: loss of roof covering under 20%, estimated 75 mph',
    caption:
      'This house lost part of its shingles, exposing the underlayment, but the roof structure, porch and windows held, so this spot on the edge of a violent tornado rated only EF0.',
    credit: 'NWS Paducah storm survey',
    sourceUrl: dat(2659292),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF0',
    src: '/learn/ef/ef0-mayfield-2021-2.jpg',
    width: 1200,
    height: 1600,
    event: EVENTS.mayfield,
    date: '2021-12-10',
    place: 'Mayfield, Graves County, Kentucky',
    indicator: 'Hardwood trees (TH), DOD 2: large branches broken, estimated 85 mph',
    caption:
      'Big limbs were ripped out of mature hardwood trees but the trunks still stand, a common EF0 damage marker.',
    credit: 'NWS Paducah storm survey',
    sourceUrl: dat(2647857),
    license: DAT_LICENSE,
  },

  // EF1
  {
    rating: 'EF1',
    src: '/learn/ef/ef1-mayfield-2021-1.jpg',
    width: 1600,
    height: 1200,
    event: EVENTS.mayfield,
    date: '2021-12-10',
    place: 'Southwest of Mayfield, Graves County, Kentucky',
    indicator:
      'Double-wide manufactured home (MHDW), DOD 6: complete uplift of roof, most walls standing, estimated 100 mph',
    caption:
      'This manufactured home lost its whole roof while its walls stayed up; manufactured homes fail at lower wind speeds than houses, so this rates EF1.',
    credit: 'NWS Paducah storm survey',
    sourceUrl: dat(2638126),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF1',
    src: '/learn/ef/ef1-nashville-2020-1.jpg',
    width: 1280,
    height: 960,
    event: EVENTS.nashville,
    date: '2020-03-03',
    place: 'Hermitage, Nashville, Davidson County, Tennessee',
    indicator: 'Electrical transmission line (ETL), DOD 4: broken wood poles, estimated 100 mph',
    caption:
      'A wooden power pole snapped at the base and fell across the road, one of five broken here, while the brick houses behind it lost only patches of roofing: EF1 damage.',
    credit: 'NWS Nashville storm survey',
    sourceUrl: dat(2047657),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF1',
    src: '/learn/ef/ef1-nashville-2020-2.jpg',
    width: 1280,
    height: 960,
    event: EVENTS.nashville,
    date: '2020-03-03',
    place: 'Mount Juliet, Wilson County, Tennessee',
    indicator:
      'One- or two-family residence (FR12), DOD 4: roof deck uplift and over 20% of roof covering lost, estimated 110 mph',
    caption:
      'Shingles and roof decking were peeled off and part of the roof framing is open to the sky, but the walls and most of the roof remain, which fits EF1.',
    credit: 'NWS Nashville storm survey',
    sourceUrl: dat(2047632),
    license: DAT_LICENSE,
  },

  // EF2
  {
    rating: 'EF2',
    src: '/learn/ef/ef2-nashville-2020-1.jpg',
    width: 1280,
    height: 960,
    event: EVENTS.nashville,
    date: '2020-03-03',
    place: 'Donelson, Nashville, Davidson County, Tennessee',
    indicator:
      'One- or two-family residence (FR12), DOD 6: large sections of roof structure removed, most walls standing, estimated 135 mph',
    caption:
      'Most of the roof structure was torn away, leaving the walls standing with blown-out windows, the textbook sign of EF2 damage to a house.',
    credit: 'NWS Nashville storm survey',
    sourceUrl: dat(2046076),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF2',
    src: '/learn/ef/ef2-mayfield-2021-1.jpg',
    width: 1600,
    height: 1200,
    event: EVENTS.mayfield,
    date: '2021-12-10',
    place: 'Mayfield, Graves County, Kentucky',
    indicator:
      'One- or two-family residence (FR12), DOD 6: large sections of roof structure removed, most walls standing, estimated 125 mph',
    caption:
      'This two story brick house lost its roof and part of an upper wall, but its walls still stand, so surveyors rated it EF2.',
    credit: 'NWS Paducah storm survey',
    sourceUrl: dat(2659295),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF2',
    src: '/learn/ef/ef2-rolling-fork-2023-1.jpg',
    width: 1280,
    height: 960,
    event: EVENTS.rollingFork,
    date: '2023-03-24',
    place: 'Southwest of Rolling Fork, Sharkey County, Mississippi',
    indicator:
      'Single-wide manufactured home (MHSW), DOD 9: complete destruction, debris blown away, estimated 127 mph',
    caption:
      'Only the concrete block piers and a crushed truck are left where a single-wide manufactured home stood; the home was torn apart and blown away at EF2 wind speeds.',
    credit: 'NWS Jackson storm survey',
    sourceUrl: dat(3465426),
    license: DAT_LICENSE,
  },

  // EF3
  {
    rating: 'EF3',
    src: '/learn/ef/ef3-nashville-2020-1.jpg',
    width: 1280,
    height: 960,
    event: EVENTS.nashville,
    date: '2020-03-03',
    place: 'Donelson, Nashville, Davidson County, Tennessee',
    indicator:
      'One- or two-family residence (FR12), DOD 8: most walls collapsed except small interior rooms, estimated 160 mph',
    caption:
      'Most of this house has collapsed and only one small corner section still stands, the hallmark of EF3 damage.',
    credit: 'NWS Nashville storm survey',
    sourceUrl: dat(2046073),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF3',
    src: '/learn/ef/ef3-rolling-fork-2023-1.jpg',
    width: 1280,
    height: 1075,
    event: EVENTS.rollingFork,
    date: '2023-03-24',
    place: 'Rolling Fork, Sharkey County, Mississippi',
    indicator:
      'One- or two-family residence (FR12), DOD 8: most walls collapsed except small interior rooms, estimated 152 mph',
    caption:
      'This brick house is down to its floor, with only a few interior walls and closets left standing and its bricks strewn across the lawn: EF3 damage.',
    credit: 'NWS Jackson storm survey',
    sourceUrl: dat(3461331),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF3',
    src: '/learn/ef/ef3-mayfield-2021-1.jpg',
    width: 1600,
    height: 1200,
    event: EVENTS.mayfield,
    date: '2021-12-10',
    place: 'Downtown Mayfield, Graves County, Kentucky',
    indicator:
      'Large masonry church, rated with the elementary school indicator (ES), DOD 9: collapse of load-bearing walls, estimated 150 mph',
    caption:
      'The roof and several load-bearing walls of this large stone church fell in, leaving only the facade and side walls, which surveyors rated EF3.',
    credit: 'NWS Paducah storm survey',
    sourceUrl: dat(2659297),
    license: DAT_LICENSE,
  },

  // EF4
  {
    rating: 'EF4',
    src: '/learn/ef/ef4-mayfield-2021-1.jpg',
    width: 960,
    height: 1280,
    event: EVENTS.mayfield,
    date: '2021-12-10',
    place: 'Southwest side of Mayfield, Graves County, Kentucky',
    indicator:
      'One- or two-family residence (FR12), DOD 10: well built house destroyed, foundation swept clean, estimated 180 mph',
    caption:
      'Only the bare foundation is left where a house stood, and the big tree behind it was stripped of its limbs, damage surveyors placed in the EF4 range.',
    credit: 'NWS Paducah storm survey',
    sourceUrl: dat(2550623),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF4',
    src: '/learn/ef/ef4-mayfield-2021-2.jpg',
    width: 1200,
    height: 1600,
    event: EVENTS.mayfield,
    date: '2021-12-10',
    place: 'Cambridge Shores, Marshall County, Kentucky',
    indicator: 'One- or two-family residence (FR12), DOD 9: all walls collapsed, estimated 170 mph',
    caption:
      'Homes in this lakeside community were flattened into a field of splintered debris and the trees were snapped and stripped bare: EF4 damage.',
    credit: 'NWS Paducah storm survey',
    sourceUrl: dat(2556496),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF4',
    src: '/learn/ef/ef4-rolling-fork-2023-1.jpg',
    width: 1440,
    height: 1080,
    event: EVENTS.rollingFork,
    date: '2023-03-24',
    place: 'Rolling Fork, Sharkey County, Mississippi',
    indicator: 'One- or two-family residence (FR12), DOD 9: all walls collapsed, estimated 170 mph',
    caption:
      'Every wall of this brick home collapsed, leaving only low brick remnants around the floor, which is EF4 damage.',
    credit: 'NWS Jackson storm survey',
    sourceUrl: dat(3465460),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF4',
    src: '/learn/ef/ef4-rolling-fork-2023-2.jpg',
    width: 1600,
    height: 1200,
    event: EVENTS.rollingFork,
    date: '2023-03-24',
    place: 'Southwest Rolling Fork, Sharkey County, Mississippi',
    indicator:
      'Hardwood trees (TH), DOD 5: debarked, only stubs of the largest branches left, estimated 167 mph',
    caption:
      'These hardwood trees were debarked and stripped to bare stubs, with sheet metal and clothing wrapped around them, the most severe damage a tree can show.',
    credit: 'NWS Jackson storm survey',
    sourceUrl: dat(3465435),
    license: DAT_LICENSE,
  },

  // EF5
  {
    rating: 'EF5',
    src: '/learn/ef/ef5-moore-2013-1.jpg',
    width: 1024,
    height: 768,
    event: EVENTS.moore,
    date: '2013-05-20',
    place: 'Moore, Cleveland County, Oklahoma',
    indicator:
      'One- or two-family residence (FR12), DOD 10: well built house destroyed, slab swept clean, estimated 200 mph',
    caption:
      'A large two story house, bolted to its slab, was swept completely away, leaving only the bare foundation and a water heater: the defining damage of EF5.',
    credit: 'NWS Norman storm survey',
    sourceUrl: dat(142607),
    license: `${DAT_LICENSE} Also on Wikimedia Commons as File:EF5damageMoore2013.jpg under {{PD-USGov-DAT}}, author "National Weather Service (NWS) Norman, Oklahoma".`,
  },
  {
    rating: 'EF5',
    src: '/learn/ef/ef5-moore-2013-2.jpg',
    width: 1280,
    height: 960,
    event: EVENTS.moore,
    date: '2013-05-20',
    place: 'Moore, Cleveland County, Oklahoma',
    indicator:
      'One- or two-family residence (FR12), DOD 10: well built house destroyed, slab swept clean, estimated 200 mph',
    caption:
      'This well anchored house was scoured off its foundation, leaving bare slab, scattered bricks and little else, which surveyors rated EF5.',
    credit: 'NWS Norman storm survey',
    sourceUrl: dat(147018),
    license: DAT_LICENSE,
  },
  {
    rating: 'EF5',
    src: '/learn/ef/ef5-moore-2013-3.jpg',
    width: 1280,
    height: 960,
    event: EVENTS.moore,
    date: '2013-05-20',
    place: 'Oklahoma City, just west of Moore, Cleveland County, Oklahoma',
    indicator:
      'One- or two-family residence (FR12), DOD 10: well built house destroyed, slab swept clean, estimated 201 mph',
    caption:
      'Only the floor and a painted welcome step remain of this anchored brick home, surrounded by shattered brick and lumber, which surveyors rated EF5.',
    credit: 'NWS Norman storm survey',
    sourceUrl: dat(149024),
    license: DAT_LICENSE,
  },
];
