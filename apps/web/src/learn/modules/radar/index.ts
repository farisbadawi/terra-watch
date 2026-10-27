import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'radar',
  hazard: 'tornado',
  title: 'Read radar like a meteorologist',
  hook: 'Learn what the radar colors mean, watch a storm grow a hook, spin up a velocity couplet, and spot a tornado yourself.',
  concepts: ['radar-reflectivity', 'radar-velocity', 'hook-echo', 'debris-signature'],
  minutes: 9,
  order: 7,
  load: () => import('./RadarModule'),
  quiz: [
    {
      prompt: 'On a velocity image, what does green mean?',
      options: [
        'Wind blowing toward the radar',
        'Wind blowing away from the radar',
        'Light rain',
        'No wind at all',
      ],
      answer: 0,
      explanation:
        'By convention green is motion toward the radar and red is motion away. The radar only measures that part of the wind, along its beam.',
    },
    {
      prompt: 'Which pattern on velocity is the strongest sign of a tornado?',
      options: [
        'A wide area of bright green',
        'Bright green right next to bright red',
        'Gray, near zero velocity',
        'Green and red far apart',
      ],
      answer: 1,
      explanation:
        'A tight couplet, strong inbound beside strong outbound, means intense rotation in a small space. Green and red miles apart is broad rotation, and a wide stream of one color is straight line wind.',
    },
    {
      prompt:
        'A small spot of low correlation coefficient sits right on a tight couplet at the tip of a hook. What is the radar most likely seeing?',
      options: ['Large hail', 'Heavy rain', 'Debris lofted by a tornado', 'Snow'],
      answer: 2,
      explanation:
        'Rain and snow give CC near 1, and hail lowers it a little. A sharp drop collocated with a strong couplet is a tornado debris signature: a tornado on the ground, throwing debris into the beam.',
    },
    {
      prompt: 'Why can radar miss rotation near the ground in a storm far from the radar?',
      options: [
        'Radar cannot see at night',
        'The beam climbs higher and spreads wider with distance',
        'Rain blocks velocity data',
        'Far storms do not rotate',
      ],
      answer: 1,
      explanation:
        'The Earth curves away beneath the beam and the beam widens as it travels, nearly 2 miles wide at 100 miles. Far from the radar it can pass over low rotation and blur small features.',
    },
  ],
  sources: [
    {
      label: 'NOAA JetStream: Radar images, reflectivity',
      url: 'https://www.noaa.gov/jetstream/reflectivity',
    },
    {
      label: 'NOAA JetStream: Radar images, velocity',
      url: 'https://www.noaa.gov/jetstream/velocity',
    },
    {
      label: 'NOAA JetStream: Dual polarization',
      url: 'https://www.noaa.gov/jetstream/dual-polarization',
    },
    { label: 'NOAA JetStream: Radar beams', url: 'https://www.noaa.gov/jetstream/radar-beams' },
    {
      label: 'NOAA JetStream: How radar works',
      url: 'https://www.noaa.gov/jetstream/doppler/how-radar-works',
    },
    {
      label: 'NWS Warning Decision Training Division: Radar and Applications Course glossary',
      url: 'https://training.weather.gov/wdtd/courses/rac/documentation/rac25-conv-storms-glossary.pdf',
    },
    {
      label: 'NOAA NSSL: Tornado detection',
      url: 'https://www.nssl.noaa.gov/education/svrwx101/tornadoes/detection/',
    },
    {
      label: 'NOAA NSSL: Dual polarization radar',
      url: 'https://www.nssl.noaa.gov/tools/radar/dualpol/',
    },
    {
      label: 'NOAA NSSL: Interpreting Doppler velocity patterns',
      url: 'https://www.nssl.noaa.gov/publications/dopplerguide/chapter4.php',
    },
    {
      label: 'NWS Louisville: Dual pol tornado debris',
      url: 'https://www.weather.gov/lmk/nws_radar_dualpol_tordebris',
    },
    {
      label: 'NWS Wilmington, Ohio: Roosting birds on radar',
      url: 'https://www.weather.gov/iln/birds',
    },
    { label: 'NWS: Understand tornado alerts', url: 'https://www.weather.gov/safety/tornado-ww' },
  ],
};
