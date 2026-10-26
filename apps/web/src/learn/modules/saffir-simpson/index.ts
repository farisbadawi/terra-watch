import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'saffir-simpson',
  hazard: 'tropical-cyclone',
  title: 'Hurricane categories and storm surge',
  hook: 'See what each category of wind does to the same coast, then raise the surge the scale leaves out.',
  concepts: ['saffir-simpson', 'storm-surge'],
  minutes: 5,
  order: 10,
  load: () => import('./SaffirSimpsonModule'),
  quiz: [
    {
      prompt: 'A hurricane is forecast to make landfall as a Category 1. What does the 1 tell you?',
      options: [
        'How high the storm surge will be',
        'How much rain will fall',
        'Its strongest sustained wind',
        'How many people may be hurt',
      ],
      answer: 2,
      explanation:
        'The Saffir-Simpson scale is based only on maximum sustained wind. A Category 1 can still bring a deadly surge and flooding rain, which the number does not describe.',
    },
    {
      prompt:
        'From 1963 to 2012, what caused about half of the U.S. deaths directly caused by Atlantic hurricanes and tropical storms?',
      options: ['Wind', 'Storm surge', 'Tornadoes', 'Lightning'],
      answer: 1,
      explanation:
        'Storm surge caused 49% of those deaths and rain flooding another 27%. Wind, the thing the category measures, caused 8%.',
    },
    {
      prompt: 'What makes a hurricane a "major" hurricane?',
      options: [
        'Sustained winds of 111 mph or more (Category 3 and up)',
        'A storm surge over 10 feet',
        'Causing more than 100 deaths',
        'Any hurricane that makes landfall',
      ],
      answer: 0,
      explanation:
        'Category 3, 4, and 5 hurricanes, with sustained winds of 111 mph or more, are called major hurricanes. It is still a wind rating, not a measure of surge or rain.',
    },
  ],
  sources: [
    {
      label: 'NOAA NHC: Saffir-Simpson Hurricane Wind Scale',
      url: 'https://www.nhc.noaa.gov/aboutsshws.php',
    },
    { label: 'NOAA NHC: Glossary', url: 'https://www.nhc.noaa.gov/aboutgloss.shtml' },
    {
      label: 'NOAA JetStream: Tropical cyclone classification',
      url: 'https://www.noaa.gov/jetstream/tropical/tropical-cyclone-introduction/tropical-cyclone-classification',
    },
    { label: 'NOAA NHC: Storm surge overview', url: 'https://www.nhc.noaa.gov/surge/' },
    {
      label: 'NOAA NHC: Potential Storm Surge Flooding Map',
      url: 'https://www.nhc.noaa.gov/surge/inundation/',
    },
    {
      label: 'Rappaport (2014), Bulletin of the American Meteorological Society',
      url: 'https://doi.org/10.1175/BAMS-D-12-00074.1',
    },
    {
      label: 'Rappaport (2019), NHC: Causes of Atlantic tropical cyclone deaths',
      url: 'https://severeweather.wmo.int/TCFW/RAIV_Workshop2019/31_Loss-of-life_EdRappaport.pdf',
    },
    {
      label: 'Muller and others (2026), npj Natural Hazards',
      url: 'https://doi.org/10.1038/s44304-026-00178-8',
    },
    {
      label: "NWS: Turn Around Don't Drown",
      url: 'https://www.weather.gov/safety/flood-turn-around-dont-drown',
    },
  ],
};
