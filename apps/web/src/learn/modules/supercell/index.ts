import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'supercell',
  hazard: 'tornado',
  title: 'How a supercell makes a tornado',
  hook: 'Watch wind shear set the air spinning, an updraft stand it up, and a rotating storm take shape.',
  concepts: ['supercell'],
  minutes: 5,
  order: 5,
  load: () => import('./SupercellModule'),
  quiz: [
    {
      prompt: 'Wind shear leaves a tube of air spinning on its side. What turns that spin upright?',
      options: [
        'The storm updraft tilts it',
        'The jet stream pulls it up',
        'Falling rain pushes it over',
        'The ground spins it',
      ],
      answer: 0,
      explanation:
        'Rising air in the storm tilts the spinning tube from horizontal to vertical. When the updraft itself rotates, the storm is a supercell.',
    },
    {
      prompt: 'About how many supercells go on to produce a tornado?',
      options: ['Nearly all of them', 'About 9 in 10', 'Only a minority', 'Exactly half'],
      answer: 2,
      explanation:
        'NOAA researchers say as few as 20 percent of supercells produce tornadoes. Why one storm does and its neighbor does not is still being studied.',
    },
    {
      prompt: 'Which of these is not one of the four ingredients forecasters look for?',
      options: ['Moisture', 'Instability', 'Lift', 'Hail'],
      answer: 3,
      explanation:
        'The four ingredients are moisture, instability, lift, and wind shear. Hail is something a strong storm can produce, not an ingredient.',
    },
  ],
  sources: [
    {
      label: 'NOAA NSSL: Tornado types and how they form',
      url: 'https://www.nssl.noaa.gov/education/svrwx101/tornadoes/types/',
    },
    {
      label: 'NOAA NSSL: Thunderstorm types',
      url: 'https://www.nssl.noaa.gov/education/svrwx101/thunderstorms/types/',
    },
    {
      label: 'NOAA NSSL: Thunderstorm basics',
      url: 'https://www.nssl.noaa.gov/education/svrwx101/thunderstorms/',
    },
    { label: 'NOAA SPC: The online tornado FAQ', url: 'https://www.spc.noaa.gov/faq/tornado/' },
    {
      label: 'NWS glossary: Mesocyclone',
      url: 'https://forecast.weather.gov/glossary.php?word=mesocyclone',
    },
    {
      label: 'NWS glossary: Rear flank downdraft',
      url: 'https://forecast.weather.gov/glossary.php?word=rear+flank+downdraft',
    },
    {
      label: 'NWS glossary: Supercell',
      url: 'https://forecast.weather.gov/glossary.php?word=supercell',
    },
    { label: 'NWS glossary: CAPE', url: 'https://forecast.weather.gov/glossary.php?word=CAPE' },
    {
      label: 'NOAA SPC: Surface to 6 km shear',
      url: 'https://www.spc.noaa.gov/exper/mesoanalysis/help/help_shr6.html',
    },
  ],
};
