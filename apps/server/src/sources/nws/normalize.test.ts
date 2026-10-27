import { hazardEventSchema } from '@terra/shared';
import { describe, expect, it } from 'vitest';
import alerts from './fixtures/alerts.json';
import zone from './fixtures/zone-NMC003.json';
import {
  isEnded,
  normalizeNwsAlert,
  parseMotion,
  parseNwsAlerts,
  shortArea,
  zoneIds,
} from './normalize';
import type { AreaGeometry } from '@terra/shared';

const features = parseNwsAlerts(alerts);
const byVtec = (action: string) =>
  features.find((f) => f.properties.parameters.VTEC?.[0]?.includes(`/O.${action}.`))!;

describe('NWS alerts (real sample)', () => {
  it('drops messages that cancel or expire a warning', () => {
    expect(isEnded(byVtec('EXP'))).toBe(true);
    expect(isEnded(byVtec('CAN'))).toBe(true);
    expect(normalizeNwsAlert(byVtec('EXP'))).toBeNull();
  });

  it('normalizes a new tornado warning with its polygon and tags', () => {
    const warning = normalizeNwsAlert(byVtec('NEW'))!;
    expect(() => hazardEventSchema.parse(warning)).not.toThrow();
    expect(warning.hazardType).toBe('tornado');
    expect(warning.title).toBe('Tornado Warning: Hudspeth, TX');
    expect(warning.details.alertType).toBe('warning');
    expect(warning.details.tornadoDetection).toBe('RADAR INDICATED');
    expect(warning.details.maxHailIn).toBe(1);
    // From 252 degrees, so heading toward 72 (east northeast), with the storm's position at 04:45 UTC.
    expect(warning.details.motion).toEqual({
      dirDeg: 72,
      speedKt: 16,
      lat: 31.8,
      lon: -105.86,
      time: '2026-10-26T04:45:00.000Z',
    });
    expect(warning.details.pds).toBe(false);
    expect(warning.severity).toBe(3);
    expect(warning.sourceUrl).toMatch(/^https:\/\/forecast\.weather\.gov\/MapClick\.php\?lat=/);
  });

  it('reads the wind gust on a continuing severe thunderstorm warning', () => {
    const svr = normalizeNwsAlert(byVtec('CON'))!;
    expect(svr.hazardType).toBe('severe-storm');
    expect(svr.details.maxWindMph).toBe(60);
    expect(svr.severity).toBe(2);
  });

  it('needs zone geometry for watches, which arrive without a polygon', () => {
    const watch = features.find((f) => f.properties.event === 'Tornado Watch')!;
    const active = {
      ...watch,
      properties: {
        ...watch.properties,
        parameters: { VTEC: ['/O.NEW.KABQ.TO.A.0693.261022T2100Z-261023T0300Z/'] },
      },
    };
    expect(normalizeNwsAlert(active)).toBeNull();
    const withZone = normalizeNwsAlert(active, zone.geometry as AreaGeometry)!;
    expect(withZone.details.alertType).toBe('watch');
    expect(withZone.severity).toBe(2);
    expect(zoneIds(watch).map((z) => z.id)).toContain('NMC003');
  });

  it('flags a tornado emergency from the damage threat tag or the text', () => {
    const base = byVtec('NEW');
    const tagged = {
      ...base,
      properties: {
        ...base.properties,
        parameters: { ...base.properties.parameters, tornadoDamageThreat: ['CATASTROPHIC'] },
      },
    };
    const e = normalizeNwsAlert(tagged)!;
    expect(e.details.emergency).toBe(true);
    expect(e.details.damageThreat).toBe('catastrophic');
    expect(e.severity).toBe(4);
    const pds = {
      ...base,
      properties: {
        ...base.properties,
        parameters: { ...base.properties.parameters, tornadoDamageThreat: ['CONSIDERABLE'] },
      },
    };
    expect(normalizeNwsAlert(pds)!.details.pds).toBe(true);
    const text = {
      ...base,
      properties: { ...base.properties, description: 'This is a TORNADO EMERGENCY for Moore.' },
    };
    expect(normalizeNwsAlert(text)!.details.emergency).toBe(true);
  });
});

describe('NWS text helpers', () => {
  it('parses storm motion and shortens long area lists', () => {
    expect(parseMotion(null)).toBeNull();
    // 311 degrees is where the storm comes from; the warning text says "moving southeast".
    expect(parseMotion('2026-10-26T19:26:00-00:00...storm...311DEG...4KT...33.13,-105.31')).toEqual(
      {
        dirDeg: 131,
        speedKt: 4,
        lat: 33.13,
        lon: -105.31,
        time: '2026-10-26T19:26:00.000Z',
      },
    );
    expect(shortArea('A, NM; B, NM; C, NM; D, NM', 2)).toBe('A, NM; B, NM and 2 more');
  });
});
