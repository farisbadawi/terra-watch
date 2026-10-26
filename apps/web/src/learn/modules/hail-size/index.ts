import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'hail-size',
  hazard: 'severe-storm',
  title: 'How big is that hail?',
  hook: 'Hold each hailstone up to a penny, a golf ball, a softball, and the US record, and see how fast each one falls.',
  concepts: ['hail-size'],
  minutes: 3,
  order: 10,
  load: () => import('./HailSizeModule'),
  quiz: [
    {
      prompt: 'Since 2010, how big must hail be for the NWS to call a storm severe?',
      options: ['½ inch (small marble)', '¾ inch (penny)', '1 inch (quarter)', '2 inches (lime)'],
      answer: 2,
      explanation:
        'Since January 5, 2010, severe thunderstorm warnings use 1 inch hail, about a quarter. Before that the line was ¾ inch. Two inches is where SPC calls hail significant severe.',
    },
    {
      prompt: 'Golf ball hail is about 1¾ inches across. Roughly how fast does it fall?',
      options: ['Under 10 mph', '25 to 40 mph', '44 to 72 mph', 'Over 100 mph'],
      answer: 1,
      explanation:
        'NSSL estimates 25 to 40 mph for hail from 1 to 1¾ inches. Stones of 2 to 4 inches fall at about 44 to 72 mph, and the very largest can top 100 mph.',
    },
    {
      prompt: 'Why do many hailstones have layers of clear and cloudy ice?',
      options: [
        'They bounce up and down through the cloud',
        'Water freezes on them faster or slower as conditions change',
        'They melt and refreeze after landing',
        'Lightning heats them',
      ],
      answer: 1,
      explanation:
        'Fast freezing traps air bubbles (cloudy ice) and slow freezing lets them escape (clear ice). NSSL notes the layers come from changing temperature and water as a stone drifts near the updraft, not simply from up and down trips.',
    },
  ],
  sources: [
    {
      label: 'NWS Instruction 10-1605: Storm Data, hail conversion table',
      url: 'https://www.weather.gov/media/directives/010_pdfs/pd01016005curr.pdf',
    },
    {
      label: 'NWS Tampa Bay: 1 inch severe hail criterion (2010)',
      url: 'https://www.weather.gov/media/tbw/Observer/winter2009.pdf',
    },
    {
      label: 'NOAA SPC: About convective outlooks (significant severe)',
      url: 'https://www.spc.noaa.gov/misc/about.html',
    },
    {
      label: 'NOAA: South Dakota storm produces record hailstone',
      url: 'https://www.weather.gov/media/abr/vivian/073010RecordHailVivianSD.pdf',
    },
    {
      label: 'NWS Aberdeen: Record hail in Vivian, South Dakota',
      url: 'https://www.weather.gov/abr/vivianhailstone',
    },
    {
      label: 'NOAA NSSL: Severe Weather 101, Hail',
      url: 'https://www.nssl.noaa.gov/education/svrwx101/hail/',
    },
    {
      label: 'NOAA SPC: Tornado FAQ (supercells and hail)',
      url: 'https://www.spc.noaa.gov/faq/tornado/',
    },
  ],
};
