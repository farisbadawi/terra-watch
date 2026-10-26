import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'magnitude-intensity',
  hazard: 'earthquake',
  title: 'Magnitude and intensity',
  hook: 'One earthquake has one magnitude but a different shaking everywhere. Drop a pin and feel it.',
  concepts: ['magnitude', 'mmi', 'depth'],
  minutes: 5,
  order: 10,
  load: () => import('./MagnitudeIntensityModule'),
  quiz: [
    {
      prompt:
        'After a magnitude 6.8 earthquake, one person 10 km away and another 150 km away both report what they felt. What is the same for both of them?',
      options: ['The magnitude', 'The intensity', 'Both', 'Neither'],
      answer: 0,
      explanation:
        'An earthquake has one magnitude, worked out from seismograms. Intensity is the shaking at each place, so the person nearby reports a much higher value.',
    },
    {
      prompt: 'About how much more energy does a magnitude 7 release than a magnitude 5?',
      options: ['2 times', '20 times', 'About 64 times', 'About 1,000 times'],
      answer: 3,
      explanation:
        'Each whole step is about 32 times the energy, so two steps are about 32 times 32, roughly 1,000 times.',
    },
    {
      prompt:
        'Two magnitude 6.5 earthquakes: one 10 km deep, one 300 km deep. Which usually shakes the ground right above it harder?',
      options: [
        'The 10 km deep one',
        'The 300 km deep one',
        'They shake the same',
        'Only the magnitude matters',
      ],
      answer: 0,
      explanation:
        'Shaking fades with distance from the source. Above the shallow one you are about 10 km from it; above the deep one you are still 300 km away.',
    },
  ],
  sources: [
    {
      label: 'USGS: The severity of an earthquake (magnitude, intensity, MMI scale)',
      url: 'https://pubs.usgs.gov/gip/earthq4/severitygip.html',
    },
    {
      label: 'USGS: Earthquake magnitude, energy release, and shaking intensity',
      url: 'https://www.usgs.gov/programs/earthquake-hazards/earthquake-magnitude-energy-release-and-shaking-intensity',
    },
    {
      label: 'USGS: The Modified Mercalli Intensity scale',
      url: 'https://www.usgs.gov/programs/earthquake-hazards/modified-mercalli-intensity-scale',
    },
    {
      label: 'USGS: Determining the depth of an earthquake',
      url: 'https://www.usgs.gov/programs/earthquake-hazards/determining-depth-earthquake',
    },
    {
      label: 'USGS: At what depth do earthquakes occur?',
      url: 'https://www.usgs.gov/faqs/what-depth-do-earthquakes-occur-what-significance-depth',
    },
    {
      label: 'USGS: Can you predict earthquakes?',
      url: 'https://www.usgs.gov/faqs/can-you-predict-earthquakes',
    },
    {
      label: 'Allen, Wald and Worden (2012): Intensity attenuation for active crustal regions',
      url: 'https://doi.org/10.1007/s10950-012-9278-7',
    },
    {
      label: 'OpenQuake hazard library: Allen et al. 2012 equation and coefficients',
      url: 'https://github.com/gem/oq-engine/blob/master/openquake/hazardlib/gsim/allen_2012_ipe.py',
    },
    { label: 'USGS ShakeMap software', url: 'https://code.usgs.gov/ghsc/esi/shakemap' },
  ],
};
