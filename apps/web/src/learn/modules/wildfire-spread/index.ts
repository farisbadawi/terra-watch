import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'wildfire-spread',
  hazard: 'wildfire',
  title: 'How wildfires spread',
  hook: 'Set the wind, the slope, and how dry the land is, then light a fire and watch it run.',
  concepts: ['wildfire-spread', 'frp'],
  minutes: 5,
  order: 10,
  load: () => import('./WildfireModule'),
  quiz: [
    {
      prompt: 'A steady wind is blowing from the west. Which way will a new fire run fastest?',
      options: [
        'Toward the west',
        'Toward the east',
        'Equally in every direction',
        'Toward the north',
      ],
      answer: 1,
      explanation:
        'Wind pushes flames and hot air downwind, onto fresh fuel. A west wind blows toward the east, so the head of the fire runs east while the back creeps slowly into the wind.',
    },
    {
      prompt:
        'Crews clear a strip of land down to bare soil ahead of a fire. Which side of the fire triangle does that remove?',
      options: ['Heat', 'Oxygen', 'Fuel', 'Wind'],
      answer: 2,
      explanation:
        'A fire line takes away the fuel. When the flames reach it there is nothing left to burn, just like the road and the lake on the map.',
    },
    {
      prompt: 'A VIIRS fire detection appears on a map. What does it tell you?',
      options: [
        'A 375 m square is completely on fire',
        'At least one fire was inside that pixel when the satellite passed',
        'The exact edge of the fire',
        'Which way the fire will spread next',
      ],
      answer: 1,
      explanation:
        'A detection marks the center of a pixel, about 375 m across for VIIRS, that held one or more fires. The fire could be far smaller than the pixel, and a detection says nothing about where it will go.',
    },
  ],
  sources: [
    {
      label: 'NASA Earthdata: FIRMS frequently asked questions',
      url: 'https://www.earthdata.nasa.gov/data/tools/firms/faq',
    },
    {
      label: 'NASA Earthdata: VIIRS 375 m active fire data',
      url: 'https://www.earthdata.nasa.gov/data/instruments/viirs/viirs-i-band-375-m-active-fire-data',
    },
    {
      label: 'National Park Service: Wildland fire behavior',
      url: 'https://www.nps.gov/articles/wildland-fire-behavior.htm',
    },
    {
      label: 'National Park Service: Meeting the fire triangle',
      url: 'https://www.nps.gov/teachers/classrooms/meeting-the-fire-triangle-2.htm',
    },
  ],
};
