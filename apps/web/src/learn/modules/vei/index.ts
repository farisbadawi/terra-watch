import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'vei',
  hazard: 'volcano',
  title: 'The Volcanic Explosivity Index',
  hook: 'From a gentle lava flow to a super eruption: each step on the VEI is ten times more ash and rock.',
  concepts: ['vei'],
  minutes: 4,
  order: 10,
  load: () => import('./VeiModule'),
  quiz: [
    {
      prompt: 'Going from VEI 4 to VEI 5 means about how much more erupted material?',
      options: [
        'Twice as much',
        'Five times as much',
        'About ten times as much',
        'A hundred times as much',
      ],
      answer: 2,
      explanation:
        'The scale is logarithmic. From VEI 2 up, each step is a tenfold increase in erupted volume.',
    },
    {
      prompt: 'A long eruption in Hawaiʻi pours out lava with no explosions. What is its VEI?',
      options: ['VEI 0', 'VEI 3', 'VEI 6', 'It depends on how much lava'],
      answer: 0,
      explanation:
        'Eruptions that are only lava flows, with no explosions, rate VEI 0. Lava is not counted in the VEI at all.',
    },
    {
      prompt: 'Which of these does the VEI not tell you?',
      options: [
        'How much ash and rock came out',
        'How high the eruption column rose',
        'How many people were harmed',
        'How explosive it was',
      ],
      answer: 2,
      explanation:
        'The VEI measures explosivity and volume. Some of the most destructive eruptions in history were not especially large.',
    },
  ],
  sources: [
    {
      label:
        'USGS: Criteria for estimating the Volcanic Explosivity Index (after Newhall and Self, 1982)',
      url: 'https://www.usgs.gov/media/images/criteria-estimation-volcanic-explosivity-index-vei',
    },
    {
      label:
        'USGS Yellowstone Volcano Observatory: The VEI, a tool for comparing explosive eruptions',
      url: 'https://www.usgs.gov/observatories/yvo/news/volcanic-explosivity-index-a-tool-comparing-sizes-explosive-volcanic',
    },
    {
      label: 'Newhall, Self and Robock (2018), Geosphere: Anticipating future VEI 7 eruptions',
      url: 'https://doi.org/10.1130/GES01513.1',
    },
    {
      label: 'USGS: Mount St. Helens compared with other eruptions',
      url: 'https://pubs.usgs.gov/gip/msh/comparisons.html',
    },
    {
      label: 'USGS: Mount St. Helens, the 1980 cataclysmic eruption',
      url: 'https://www.usgs.gov/volcanoes/mount-st.-helens/science/1980-cataclysmic-eruption',
    },
    {
      label: 'USGS Fact Sheet 113-97: The cataclysmic 1991 eruption of Pinatubo',
      url: 'https://pubs.usgs.gov/fs/1997/fs113-97/',
    },
    {
      label: 'NASA Earth Observatory: Mount Tambora',
      url: 'https://science.nasa.gov/earth/earth-observatory/mount-tambora-volcano-sumbawa-island-indonesia-39412/',
    },
    {
      label: 'USGS: Summary of Yellowstone eruption history',
      url: 'https://www.usgs.gov/volcanoes/yellowstone/science/summary-yellowstone-eruption-history',
    },
    {
      label: 'NASA Earth Observatory: Tonga volcano plume reached the mesosphere',
      url: 'https://science.nasa.gov/earth/earth-observatory/tonga-volcano-plume-reached-the-mesosphere-149474',
    },
    {
      label: 'USGS Fact Sheet 030-97: Volcanic ash, danger to aircraft',
      url: 'https://pubs.usgs.gov/fs/fs030-97/',
    },
    {
      label: 'USGS: How can we tell when a volcano will erupt?',
      url: 'https://www.usgs.gov/faqs/how-can-we-tell-when-a-volcano-will-erupt',
    },
    {
      label: 'FINA Facilities Rules (Olympic pool dimensions)',
      url: 'https://resources.fina.org/fina/document/2022/02/08/77c3058d-b549-4543-8524-ad51a857864e/210805-Facilities-Rules_clean.pdf',
    },
  ],
};
