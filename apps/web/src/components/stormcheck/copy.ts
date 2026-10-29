import type { SpcCategory } from '@terra/shared';

/**
 * The teaching on each storm check card: what the product is, how
 * forecasters use it, and what to do at each level. Facts follow NOAA SPC
 * and NWS public guidance (spc.noaa.gov/misc/about.html, weather.gov/safety).
 */

export interface Lesson {
  what: string;
  how: string;
}

export const LESSONS: Record<'days' | 'hours' | 'model' | 'minutes', Lesson> = {
  days: {
    what: 'The Storm Prediction Center in Norman, Oklahoma maps where severe thunderstorms could form over the next three days, several times a day. Each area is a level from 1 (marginal) to 5 (high), and the percentages are the chance of a tornado, damaging wind, or large hail within 25 miles of a point.',
    how: 'Forecasters read the outlook first: it tells them which days and regions to watch. The levels grow sharper as the day nears, so a Day 3 risk is a heads up, not a promise.',
  },
  hours: {
    what: 'A watch means the ingredients for severe storms are in place over a large area for the next few hours. SPC issues it, and local NWS offices list the counties. Before a watch, SPC often writes a mesoscale discussion: a short note on what forecasters are seeing and how likely a watch is.',
    how: 'Forecasters watch the sky change hour by hour: moisture, instability, lift, and wind shear. Computer models like the GFS show how those ingredients may evolve, but no model can place a single thunderstorm.',
  },
  model: {
    what: 'NOAA’s Global Forecast System is a computer model of the whole atmosphere, run four times a day. Here it is sampled every 3 hours on a grid about 100 km wide, so it shows the broad pattern: a front, a soaking rain, a windy afternoon.',
    how: 'Treat it as guidance, not a forecast. It cannot see individual storms, and official outlooks and warnings always come first.',
  },
  minutes: {
    what: 'A warning means severe weather is happening or about to happen: a tornado seen by spotters or shown by radar, or a storm with damaging wind or hail. Your local NWS office draws it around the storm itself, usually for 30 to 60 minutes, and moves it with the storm.',
    how: 'Forecasters issue warnings from radar, minute by minute. Velocity data shows rotation, reflectivity shows hail cores and the hook of a supercell, and spotter reports confirm what is on the ground.',
  },
};

/** What to do at each outlook level, in the spirit of NWS preparedness guidance. */
export const OUTLOOK_ACTION: Record<SpcCategory | 'none', string> = {
  none: 'Nothing to do. Outlooks are updated several times a day, so a quick look each morning is enough.',
  TSTM: 'Thunder means lightning is close enough to strike: when thunder roars, go indoors and wait 30 minutes after the last rumble.',
  MRGL: 'Isolated strong storms are possible. Keep an eye on the sky and have a way to get warnings.',
  SLGT: 'Know where you would shelter, and make sure warnings can reach you, for example on your phone.',
  ENH: 'Plan your day around the storms: know your shelter, charge your phone, and check the forecast before heading out.',
  MDT: 'A dangerous day is likely. Review your plan with everyone at home and be ready to act quickly on a warning.',
  HIGH: 'A rare, dangerous day. Change plans that would leave you outdoors or in a vehicle or mobile home, and be ready to shelter.',
};

export const WATCH_ACTION =
  'Be prepared: know where you would shelter, keep your phone charged and alerts on, and check in on people nearby.';

export const WARNING_ACTION: Record<string, string> = {
  'Tornado Warning':
    'Take shelter now in a basement or an interior room on the lowest floor, away from windows. Cover your head. Mobile homes and vehicles are not safe.',
  'Severe Thunderstorm Warning':
    'Go indoors to a sturdy building and stay away from windows. Large hail and wind can break glass and bring down trees.',
  'Flash Flood Warning':
    'Move to higher ground. Turn around, don’t drown: never drive or walk into flood water.',
  default: 'Follow the instructions of the National Weather Service and your local officials.',
};

/** Who issues warnings where the NWS does not, for the countries people ask about most. */
export const WEATHER_SERVICES: Record<string, { name: string; url: string }> = {
  CA: { name: 'Environment and Climate Change Canada', url: 'https://weather.gc.ca/' },
  MX: { name: 'Servicio Meteorológico Nacional', url: 'https://smn.conagua.gob.mx/' },
  GB: { name: 'the Met Office', url: 'https://www.metoffice.gov.uk/' },
  IE: { name: 'Met Éireann', url: 'https://www.met.ie/' },
  FR: { name: 'Météo-France', url: 'https://meteofrance.com/' },
  DE: { name: 'Deutscher Wetterdienst', url: 'https://www.dwd.de/' },
  ES: { name: 'AEMET', url: 'https://www.aemet.es/' },
  PT: { name: 'IPMA', url: 'https://www.ipma.pt/' },
  NL: { name: 'KNMI', url: 'https://www.knmi.nl/' },
  BE: { name: 'the Royal Meteorological Institute', url: 'https://www.meteo.be/' },
  CH: { name: 'MeteoSwiss', url: 'https://www.meteoswiss.admin.ch/' },
  AT: { name: 'GeoSphere Austria', url: 'https://www.geosphere.at/' },
  NO: { name: 'the Norwegian Meteorological Institute', url: 'https://www.met.no/' },
  SE: { name: 'SMHI', url: 'https://www.smhi.se/' },
  FI: { name: 'the Finnish Meteorological Institute', url: 'https://en.ilmatieteenlaitos.fi/' },
  DK: { name: 'DMI', url: 'https://www.dmi.dk/' },
  PL: { name: 'IMGW', url: 'https://www.imgw.pl/' },
  JP: { name: 'the Japan Meteorological Agency', url: 'https://www.jma.go.jp/' },
  KR: { name: 'the Korea Meteorological Administration', url: 'https://www.kma.go.kr/' },
  CN: { name: 'the China Meteorological Administration', url: 'https://www.cma.gov.cn/' },
  HK: { name: 'the Hong Kong Observatory', url: 'https://www.hko.gov.hk/' },
  TW: { name: 'the Central Weather Administration', url: 'https://www.cwa.gov.tw/' },
  PH: { name: 'PAGASA', url: 'https://www.pagasa.dost.gov.ph/' },
  IN: { name: 'the India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
  AU: { name: 'the Bureau of Meteorology', url: 'https://www.bom.gov.au/' },
  NZ: { name: 'MetService', url: 'https://www.metservice.com/' },
  BR: { name: 'INMET', url: 'https://portal.inmet.gov.br/' },
  AR: { name: 'the Servicio Meteorológico Nacional', url: 'https://www.smn.gob.ar/' },
  ZA: { name: 'the South African Weather Service', url: 'https://www.weathersa.co.za/' },
  SG: { name: 'the Meteorological Service Singapore', url: 'https://www.weather.gov.sg/' },
};

/** The WMO's map of official warnings from every national service. */
export const WMO_WARNINGS = 'https://severeweather.wmo.int/';
