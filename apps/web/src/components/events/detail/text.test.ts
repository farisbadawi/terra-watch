import type { HazardEvent } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import {
  agencyName,
  alertZone,
  basinName,
  clockAt,
  findSuccessor,
  hazardFromId,
  isoOffset,
  keepTogether,
  officePlace,
  reportPlace,
  splitTitle,
  tidyName,
  tidyOffice,
  utcOffsetLabel,
} from './text';

const NBSP = '\u00a0';

describe('panel titles', () => {
  it('drops a leading type the kicker already says', () => {
    expect(splitTitle('Tornado report: 3 SE Danbury, WI', ['Tornado report'])).toEqual({
      prefix: 'Tornado report: ',
      rest: '3 SE Danbury, WI',
    });
    expect(splitTitle('Tropical Storm Vance', ['Tropical Storm']).rest).toBe('Vance');
    expect(
      splitTitle('Severe Thunderstorm Warning: Lincoln, NM', ['Severe Thunderstorm Warning']).rest,
    ).toBe('Lincoln, NM');
    expect(splitTitle('Prescribed Fire Brie Piles RX, Coconino', ['Prescribed fire']).rest).toBe(
      'Brie Piles RX, Coconino',
    );
  });

  it('keeps titles whole when the type is part of a phrase', () => {
    expect(splitTitle('Flood in Peru', ['Flood'])).toEqual({ prefix: 'Flood in ', rest: 'Peru' });
    expect(splitTitle('Flood risk rising', ['Flood']).rest).toBe('Flood risk rising');
    expect(splitTitle('Iceberg B52', ['Sea and lake ice']).rest).toBe('Iceberg B52');
    expect(splitTitle('Cyclone', ['Cyclone']).rest).toBe('Cyclone');
  });

  it('writes NWS offsets out and keeps them on one line', () => {
    expect(reportPlace('2 SW Grove City', true)).toBe(`2${NBSP}mi${NBSP}SW of Grove City`);
    expect(reportPlace('2 SW Grove City', false)).toBe(`2${NBSP}SW Grove City`);
    expect(reportPlace('Granite Falls', true)).toBe('Granite Falls');
    expect(reportPlace('22 W Holloman Afb', true)).toBe(`22${NBSP}mi${NBSP}W of Holloman AFB`);
    expect(keepTogether('197 km WNW of Port-Olry')).toBe(`197${NBSP}km WNW of Port-Olry`);
  });

  it('tidies names typed into upstream systems', () => {
    expect(tidyName('BEE HAVEN (2) (24-06), Hamilton, Florida')).toBe(
      'Bee Haven (2) (24-06), Hamilton, Florida',
    );
    expect(tidyName('Range  47B, Forrest, Mississippi')).toBe('Range 47B, Forrest, Mississippi');
    expect(tidyName('Lincoln, NM')).toBe('Lincoln, NM');
    expect(tidyOffice('NWS El Paso Tx/Santa Teresa NM')).toBe('NWS El Paso TX/Santa Teresa NM');
    expect(officePlace('NWS El Paso Tx/Santa Teresa NM')).toBe(`El Paso,${NBSP}TX`);
    expect(officePlace('NWS Honolulu HI')).toBe(`Honolulu,${NBSP}HI`);
  });

  it('names basins and agencies in plain words', () => {
    expect(basinName('EP')).toBe('Eastern Pacific');
    expect(basinName('XX')).toBe('XX');
    expect(agencyName('NATICE', true)).toBe('U.S. National Ice Center');
    expect(agencyName('IRWIN', true)).toBeNull();
    expect(agencyName('IRWIN', false)).toMatch(/Wildland Fire/);
  });
});

describe('alert times', () => {
  const base = { headline: null, description: '', ends: null };

  it('reads the offset NWS wrote into its ISO times', () => {
    expect(isoOffset('2026-10-26T19:35:00-06:00')).toBe(-360);
    expect(isoOffset('2026-10-26T19:35:00.000Z')).toBeNull();
    expect(alertZone({ ...base, expires: '2026-10-26T14:15:00-06:00' })).toEqual({
      offsetMin: -360,
      label: 'UTC\u22126',
    });
  });

  it('falls back to the zone named in the headline', () => {
    const zone = alertZone({
      ...base,
      expires: '2026-10-29T21:45:00.000Z',
      headline:
        'Flash Flood Warning issued October 29 at 8:55AM HST until October 29 at 11:45AM HST by NWS Honolulu HI',
    });
    expect(zone).toEqual({ offsetMin: -600, label: 'HST' });
    // The wall clock in Honolulu, in whatever 12 or 24 hour style the locale uses.
    expect(clockAt('2026-10-29T21:45:00.000Z', zone!.offsetMin)).toMatch(/^11:45\b/);
    expect(alertZone({ ...base, expires: '2026-10-29T21:45:00.000Z' })).toBeNull();
    expect(utcOffsetLabel(330)).toBe('UTC+5:30');
  });
});

describe('links to events that left the feed', () => {
  const alert = (id: string, title: string, event: string, updated: string) =>
    ({
      id,
      title,
      hazardType: 'tornado',
      startTime: updated,
      updatedTime: updated,
      details: { kind: 'alert', event },
    }) as unknown as HazardEvent;
  const storm = (id: string, name: string) =>
    ({
      id,
      title: `Hurricane ${name}`,
      hazardType: 'tropical-cyclone',
      startTime: '2026-10-20T00:00:00Z',
      updatedTime: null,
      details: { kind: 'cyclone', name },
    }) as unknown as HazardEvent;

  it('infers the hazard from the id where it can', () => {
    expect(hazardFromId('gdacs:WF1033134')).toBe('wildfire');
    expect(hazardFromId('nhc:ep222026')).toBe('tropical-cyclone');
    expect(hazardFromId('spc:t261028')).toBe('tornado');
    expect(hazardFromId('nws:abc')).toBeNull();
  });

  it('finds the warning that replaced it over the same county', () => {
    const events = [
      alert('nws:a', 'Tornado Warning: Hudspeth, TX', 'Tornado Warning', '2026-10-26T21:20:00Z'),
      alert('nws:b', 'Tornado Warning: Hudspeth, TX', 'Tornado Warning', '2026-10-26T21:30:00Z'),
      alert('nws:c', 'Tornado Watch: Hudspeth, TX', 'Tornado Watch', '2026-10-26T21:40:00Z'),
    ];
    const gone = { id: 'nws:old', title: 'Tornado Warning: Hudspeth, TX', hazardType: null };
    expect(findSuccessor(events, gone)?.id).toBe('nws:b');
    expect(findSuccessor(events, { ...gone, title: 'Tornado Warning: Otero, NM' })).toBeNull();
  });

  it('finds a storm by name and only unique titles otherwise', () => {
    expect(
      findSuccessor([storm('gdacs:TC1', 'Vance')], {
        id: 'nhc:ep222026',
        title: 'Tropical Storm Vance',
        hazardType: 'tropical-cyclone',
      })?.id,
    ).toBe('gdacs:TC1');
    const fires = ['a', 'b'].map(
      (k) =>
        ({
          id: `gdacs:WF${k}`,
          title: 'Forest fires in Australia',
          hazardType: 'wildfire',
          startTime: '2026-10-20T00:00:00Z',
          updatedTime: null,
          details: { kind: 'natural-event' },
        }) as unknown as HazardEvent,
    );
    expect(
      findSuccessor(fires, {
        id: 'gdacs:WFold',
        title: 'Forest fires in Australia',
        hazardType: 'wildfire',
      }),
    ).toBeNull();
  });
});
