import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'spc-outlooks',
  hazard: 'tornado',
  title: 'Reading an SPC outlook',
  hook: 'What does a 15% tornado risk really mean? Stand on the map and live through 100 days of it.',
  concepts: ['spc-risk', 'spc-probability', 'cig'],
  minutes: 5,
  order: 20,
  load: () => import('./SpcOutlooksModule'),
  quiz: [
    {
      prompt: 'Your area is inside a 15% tornado line on the SPC outlook. What does the 15% mean?',
      options: [
        'A 15% chance a tornado hits your house',
        'About a 15% chance of a tornado within 25 miles of you',
        'Tornadoes will cover 15% of the area',
        '15% of storms today will make tornadoes',
      ],
      answer: 1,
      explanation:
        'SPC probabilities are the chance of the event within 25 miles of a point. Over many days with that forecast, about 15 in 100 would bring a tornado that close.',
    },
    {
      prompt: 'Your area is also inside an Intensity Level 2 (CIG2) area. What does that add?',
      options: [
        'Tornadoes are twice as likely',
        'Storms will arrive around 2 PM',
        'If a tornado happens, it is more likely to be strong',
        'Any tornado will be exactly EF2',
      ],
      answer: 2,
      explanation:
        'Intensity levels are conditional: if a tornado occurs, how strong it is likely to be. About 30% of tornadoes in CIG2 areas have been EF2 or stronger, compared with 7% where no area is drawn.',
    },
    {
      prompt: 'Which of these is the highest risk category?',
      options: ['Slight (SLGT)', 'Enhanced (ENH)', 'Moderate (MDT)', 'Marginal (MRGL)'],
      answer: 2,
      explanation:
        'The levels run TSTM, Marginal, Slight, Enhanced, Moderate, High. Moderate is level 4 of 5, second only to High.',
    },
  ],
  sources: [
    {
      label: 'NOAA SPC: About the convective outlooks',
      url: 'https://www.spc.noaa.gov/misc/about.html',
    },
    {
      label: 'NOAA SPC: Conditional intensity in convective outlooks (March 2026)',
      url: 'https://www.spc.noaa.gov/exper/conditional-intensity-information',
    },
    {
      label: 'NOAA SPC: Outlooks in GIS formats (category colors)',
      url: 'https://www.spc.noaa.gov/gis/',
    },
  ],
};
