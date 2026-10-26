import type { LearnModuleDef } from '../../types';

export const module: LearnModuleDef = {
  id: 'watch-warning',
  hazard: 'tornado',
  title: 'Watch vs warning',
  hook: 'Follow one storm from a watch to a warning at your door, and learn what the damage threat tags mean.',
  concepts: ['watch-warning', 'damage-threat'],
  minutes: 4,
  order: 30,
  load: () => import('./WatchWarningModule'),
  quiz: [
    {
      prompt: 'A Tornado Watch is in effect for your county. What does that mean?',
      options: [
        'A tornado has been spotted nearby',
        'Tornadoes are possible, so be prepared',
        'A tornado will hit within the hour',
        'Only part of the county is at risk',
      ],
      answer: 1,
      explanation:
        'A watch means tornadoes are possible in and near the area over the next few hours. A warning means one has been sighted or indicated by radar.',
    },
    {
      prompt: 'Who issues the Tornado Warning for your town?',
      options: [
        'The Storm Prediction Center',
        'Your local National Weather Service office',
        'Your county government',
        'Weather apps, using radar',
      ],
      answer: 1,
      explanation:
        'Watches come from the Storm Prediction Center. Warnings come from your local NWS forecast office, which follows the storm on radar and through spotter reports.',
    },
    {
      prompt: 'A warning carries the tag TORNADO DAMAGE THREAT...CATASTROPHIC. What is it called?',
      options: [
        'A Particularly Dangerous Situation',
        'A Tornado Emergency',
        'A Tornado Watch',
        'A routine warning',
      ],
      answer: 1,
      explanation:
        'The catastrophic tag marks a Tornado Emergency, used in exceedingly rare cases when a violent tornado is ongoing. The considerable tag marks a Particularly Dangerous Situation.',
    },
  ],
  sources: [
    { label: 'NWS: Understand tornado alerts', url: 'https://www.weather.gov/safety/tornado-ww' },
    {
      label: 'NWS: Impact based tornado warnings',
      url: 'https://www.weather.gov/media/impacts/Tornado-IBW.pdf',
    },
    {
      label: 'NWS: What to do during a tornado',
      url: 'https://www.weather.gov/safety/tornado-during',
    },
    { label: 'NOAA SPC: Frequently asked questions', url: 'https://www.spc.noaa.gov/faq/' },
    {
      label: 'NWS Birmingham: Storm based warnings',
      url: 'https://www.weather.gov/media/bmx/aware/swaw_2013/Page5.pdf',
    },
    { label: 'NWS: Hazard map colors', url: 'https://www.weather.gov/help-map' },
  ],
};
