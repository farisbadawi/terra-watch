import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'flood-depth',
  hazard: 'flood',
  title: 'Why moving water is so dangerous',
  hook: 'Raise the water on a city street and turn on the current: a few inches can knock you down.',
  concepts: ['flood-depth'],
  minutes: 4,
  order: 10,
  load: () => import('./FloodDepthModule'),
  quiz: [
    {
      prompt:
        'According to the National Weather Service, how much fast-moving water can knock over an adult?',
      options: ['6 inches', '2 feet', '3 feet', 'Waist deep'],
      answer: 0,
      explanation:
        'Just 6 inches of fast-moving flood water can knock over an adult. Moving water is far stronger than it looks.',
    },
    {
      prompt: 'Where do more than half of flood-related drownings happen?',
      options: [
        'In basements',
        'In vehicles driven into flood water',
        'While swimming in rivers',
        'In homes near the coast',
      ],
      answer: 1,
      explanation:
        'More than half of flood-related drownings happen when a vehicle is driven into hazardous flood water. 12 inches of rushing water can carry away most cars.',
    },
    {
      prompt: 'What makes a flood a flash flood?',
      options: [
        'It happens at night',
        'It is caused by a river overflowing',
        'It starts within about six hours of heavy rain or a dam failure',
        'Lightning is involved',
      ],
      answer: 2,
      explanation:
        'A flash flood is a rapid rise of water that begins within about six hours of its cause, such as intense rain or a dam or levee failure. River floods build more slowly as water drains from a wide area.',
    },
  ],
  sources: [
    {
      label: "NWS: Turn Around Don't Drown",
      url: 'https://www.weather.gov/safety/flood-turn-around-dont-drown',
    },
    {
      label: "NWS Tulsa: Turn Around Don't Drown",
      url: 'https://www.weather.gov/tsa/hydro_tadd',
    },
    {
      label: 'NWS Mount Holly: Physics of stream forces',
      url: 'https://www.weather.gov/media/phi/WaterPhysics.pdf',
    },
    {
      label: 'CDC MMWR: Storm-related mortality, central Texas, 1998',
      url: 'https://www.cdc.gov/mmwr/preview/mmwrhtml/mm4907a1.htm',
    },
    {
      label: 'NWS glossary: Flash flood',
      url: 'https://forecast.weather.gov/glossary.php?word=flash+flood',
    },
    {
      label: 'NOAA NSSL: Types of floods',
      url: 'https://www.nssl.noaa.gov/education/svrwx101/floods/types/',
    },
    {
      label: 'NWS Birmingham: Flood watches and warnings',
      url: 'https://www.weather.gov/bmx/outreach_flw',
    },
    {
      label: 'Ashley and Ashley (2008), Journal of Applied Meteorology and Climatology',
      url: 'https://doi.org/10.1175/2007JAMC1611.1',
    },
  ],
};
