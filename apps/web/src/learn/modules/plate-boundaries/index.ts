import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'plate-boundaries',
  hazard: 'earthquake',
  title: 'Plate boundaries',
  hook: 'Pull apart, dive under, or slide past: see where each kind of boundary makes earthquakes and volcanoes.',
  concepts: ['plate-boundaries'],
  minutes: 5,
  order: 20,
  load: () => import('./PlateBoundariesModule'),
  quiz: [
    {
      prompt: 'Where do the deepest earthquakes happen?',
      options: ['Mid-ocean ridges', 'Subduction zones', 'Transform faults', 'Anywhere at random'],
      answer: 1,
      explanation:
        'Only inside slabs of ocean plate sinking at subduction zones. The slabs stay cold and brittle, so they can break as deep as about 700 km.',
    },
    {
      prompt: 'What kind of boundary is the San Andreas Fault?',
      options: ['Divergent', 'Convergent', 'Transform', 'Not a plate boundary'],
      answer: 2,
      explanation:
        'The Pacific Plate slides northwest past the North American Plate along it, at an average of about 5 cm a year.',
    },
    {
      prompt: 'Why do volcanoes form above subduction zones?',
      options: [
        'Friction between the plates melts the rock',
        'Water released from the sinking plate melts the mantle above it',
        'The ocean heats the crust',
        'The plates are pulling apart',
      ],
      answer: 1,
      explanation:
        'Water lowers the melting point of hot mantle rock. The volcanoes line up above where the slab is about 100 km deep.',
    },
  ],
  sources: [
    {
      label: 'USGS This Dynamic Earth: Understanding plate motions',
      url: 'https://pubs.usgs.gov/gip/dynamic/understanding.html',
    },
    { label: 'USGS: Where earthquakes occur', url: 'https://pubs.usgs.gov/gip/earthq1/where.html' },
    {
      label: 'USGS: Where do earthquakes occur?',
      url: 'https://www.usgs.gov/faqs/where-do-earthquakes-occur',
    },
    {
      label: 'USGS: At what depth do earthquakes occur?',
      url: 'https://www.usgs.gov/faqs/what-depth-do-earthquakes-occur-what-significance-depth',
    },
    {
      label: 'USGS: Volcanism in a plate tectonics perspective (GIP 19)',
      url: 'https://pubs.usgs.gov/gip/19/downloads/Appendixes/I_Volcanism%20in%20a%20Plate%20Tectonics%20Perspective.pdf',
    },
    {
      label: 'USGS: M 9.1, 2011 Great Tohoku Earthquake',
      url: 'https://earthquake.usgs.gov/earthquakes/eventpage/official20110311054624120_30/executive',
    },
    {
      label: 'USGS: The San Andreas Fault',
      url: 'https://pubs.usgs.gov/gip/earthq3/safaultgip.html',
    },
    {
      label: 'NOAA JetStream: Plate tectonics and earthquakes',
      url: 'https://www.noaa.gov/jetstream/tsunamis/tsunami-generation-earthquakes/jetstream-max-plate-tectonics-and-earthquakes',
    },
    {
      label: 'USGS: Can you predict earthquakes?',
      url: 'https://www.usgs.gov/faqs/can-you-predict-earthquakes',
    },
  ],
};
