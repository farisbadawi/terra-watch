// Builds apps/web/src/lib/zones.json: IANA time zone -> [lat, lon] of its principal city.
// Source: the tz database zone.tab shipped with the OS (public domain).
import { readFileSync, writeFileSync } from 'node:fs';

const tab = readFileSync(process.argv[2] ?? '/usr/share/zoneinfo/zone.tab', 'utf8');
const out = new URL('../apps/web/src/lib/zones.json', import.meta.url);

const parse = (s, degDigits) => {
  const sign = s[0] === '-' ? -1 : 1;
  const body = s.slice(1);
  const deg = Number(body.slice(0, degDigits));
  const min = Number(body.slice(degDigits, degDigits + 2));
  const sec = body.length > degDigits + 2 ? Number(body.slice(degDigits + 2, degDigits + 4)) : 0;
  return sign * (deg + min / 60 + sec / 3600);
};

const zones = {};
for (const line of tab.split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [, coords, zone] = line.split('\t');
  const m = /^([+-]\d+)([+-]\d+)$/.exec(coords);
  if (!m) continue;
  const [lat, lon] = [parse(m[1], 2), parse(m[2], 3)];
  zones[zone] = [Number(lat.toFixed(1)), Number(lon.toFixed(1))];
}

// Legacy names that some browsers (ICU) still report.
const aliases = {
  'Asia/Calcutta': 'Asia/Kolkata',
  'Asia/Katmandu': 'Asia/Kathmandu',
  'Asia/Saigon': 'Asia/Ho_Chi_Minh',
  'Europe/Kiev': 'Europe/Kyiv',
  'Asia/Rangoon': 'Asia/Yangon',
  'America/Buenos_Aires': 'America/Argentina/Buenos_Aires',
  'Atlantic/Faeroe': 'Atlantic/Faroe',
  'Asia/Ulan_Bator': 'Asia/Ulaanbaatar',
  'Asia/Dacca': 'Asia/Dhaka',
  'America/Godthab': 'America/Nuuk',
  'America/Indianapolis': 'America/Indiana/Indianapolis',
  'America/Louisville': 'America/Kentucky/Louisville',
  'Pacific/Truk': 'Pacific/Chuuk',
  'Pacific/Ponape': 'Pacific/Pohnpei',
  'Asia/Thimbu': 'Asia/Thimphu',
  'Asia/Macao': 'Asia/Macau',
  'America/Montreal': 'America/Toronto',
  'Australia/ACT': 'Australia/Sydney',
  'US/Eastern': 'America/New_York',
  'US/Central': 'America/Chicago',
  'US/Mountain': 'America/Denver',
  'US/Pacific': 'America/Los_Angeles',
  'Europe/Belfast': 'Europe/London',
};
for (const [alias, target] of Object.entries(aliases))
  if (zones[target]) zones[alias] = zones[target];

writeFileSync(out, JSON.stringify(zones) + '\n');
console.log(`Wrote ${Object.keys(zones).length} zones to ${out.pathname}`);
