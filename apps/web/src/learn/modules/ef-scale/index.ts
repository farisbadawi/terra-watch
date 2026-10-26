import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'ef-scale',
  hazard: 'tornado',
  title: 'The EF scale',
  hook: 'Watch what an EF0 to an EF5 does to the same block, and why ratings come from damage.',
  concepts: ['ef'],
  minutes: 4,
  order: 10,
  load: () => import('./EfScaleModule'),
  quiz: [
    {
      prompt:
        'Surveyors find a well built house with its whole roof torn off but its walls standing. Which rating fits best?',
      options: ['EF0', 'EF2', 'EF4', 'EF5'],
      answer: 1,
      explanation:
        'Losing the entire roof structure while the walls survive is classic EF2 damage. EF4 would level the house.',
    },
    {
      prompt: 'About how many US tornadoes since 2007 were rated EF4 or EF5?',
      options: ['About 1 in 2', 'About 1 in 10', 'About 1 in 200', 'About 1 in 20,000'],
      answer: 2,
      explanation:
        'Just under half a percent, roughly 1 in 200. Yet those few caused about 55% of tornado deaths.',
    },
    {
      prompt: 'How do meteorologists decide a tornado was an EF3?',
      options: [
        'Radar measures the wind directly',
        'Survey teams study the damage',
        'Wind sensors in the path',
        'From the width of the funnel',
      ],
      answer: 1,
      explanation:
        'EF ratings come from damage surveys. The wind speeds attached to each rating are estimates inferred from that damage.',
    },
  ],
  sources: [
    {
      label: 'NOAA SPC: The Enhanced Fujita scale',
      url: 'https://www.spc.noaa.gov/efscale/ef-scale.html',
    },
    {
      label: 'NOAA SPC: Severe Weather Database (tornadoes 1950 to 2025)',
      url: 'https://www.spc.noaa.gov/wcm/',
    },
    {
      label: 'NWS: Impact based tornado warnings',
      url: 'https://www.weather.gov/media/impacts/Tornado-IBW.pdf',
    },
    {
      label: 'NOAA SPC: Conditional intensity information',
      url: 'https://www.spc.noaa.gov/exper/conditional-intensity-information',
    },
    { label: 'NWS: Tornado safety', url: 'https://www.weather.gov/safety/tornado-during' },
  ],
};
