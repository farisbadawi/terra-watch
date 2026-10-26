import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'tsunami',
  hazard: 'tsunami',
  title: 'How a tsunami moves',
  hook: 'As fast as a jet in the open ocean, slow and towering at the coast. Change the depth and see why.',
  concepts: ['tsunami'],
  minutes: 4,
  order: 10,
  load: () => import('./TsunamiModule'),
  quiz: [
    {
      prompt: 'Where does a tsunami travel fastest?',
      options: [
        'In the deep ocean',
        'Over the continental shelf',
        'Right at the beach',
        'The same everywhere',
      ],
      answer: 0,
      explanation:
        'Its speed is the square root of gravity times the depth. In about 4,600 m of water that is almost 765 km/h; at the shore it slows to car speeds.',
    },
    {
      prompt: 'As a tsunami moves into shallow water, what happens to its height?',
      options: ['It grows', 'It shrinks', 'It stays the same', 'It disappears'],
      answer: 0,
      explanation:
        'The front slows while the water behind keeps coming, so the wave gets shorter and taller. Out at sea it is rarely more than about a meter high.',
    },
    {
      prompt:
        'You are at the beach, feel a strong earthquake, and then see the sea pull back. What should you do?',
      options: [
        'Wait for an official warning',
        'Go to high ground or inland right away',
        'Walk out to look at the sea floor',
        'Stay where you are',
      ],
      answer: 1,
      explanation:
        'Strong shaking and a receding sea are natural warnings. Do not wait for officials: get as high or as far inland as you can.',
    },
  ],
  sources: [
    {
      label: 'NOAA JetStream: Tsunami propagation',
      url: 'https://www.noaa.gov/jetstream/tsunamis/tsunami-propagation',
    },
    {
      label: 'tsunami.gov: Frequently asked questions',
      url: 'https://www.tsunami.gov/?page=tsunamiFAQ',
    },
    {
      label: 'USGS Hawaiian Volcano Observatory: The 1960 Chilean earthquake, 50 years on',
      url: 'https://www.usgs.gov/center-news/golden-anniversary-chilean-earthquake-comes-early',
    },
    {
      label: 'USGS: M 9.5, 1960 Great Chilean Earthquake',
      url: 'https://earthquake.usgs.gov/earthquakes/eventpage/official19600522191120_30/executive',
    },
    {
      label:
        "Japan Meteorological Agency: Estimation of tsunami arrival time and amplitude (Green's law)",
      url: 'https://www.data.jma.go.jp/svd/eqev/data/nwptac/tech3.html',
    },
    {
      label:
        'Didenkulova, Pelinovsky and Soomere (2009): Long surface wave dynamics along a convex bottom',
      url: 'https://doi.org/10.1029/2008JC005027',
    },
    {
      label: 'NASA Glenn Research Center: Velocity data sheet (Boeing 747 cruise)',
      url: 'https://www.grc.nasa.gov/www/k-12/aerosim/LessonHS97/velocity.html',
    },
    {
      label: 'World Athletics: 9.58 world record in Berlin, 2009',
      url: 'https://worldathletics.org/news/news/bolt-again-958-world-record-in-berlin-updat',
    },
  ],
};
