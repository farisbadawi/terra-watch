import { describe, expect, it } from 'vitest';
import { SOURCE_IDS, SOURCES } from '../src/sources';

describe('source registry', () => {
  it('has an entry for every source id', () => {
    expect(Object.keys(SOURCES).sort()).toEqual([...SOURCE_IDS].sort());
  });

  it('only registers sources that allow commercial use', () => {
    const blocked = Object.values(SOURCES).filter((s) => s.commercialUse === 'non-commercial');
    expect(blocked.map((s) => s.id)).toEqual([]);
  });

  it('explains the terms for every source with conditions', () => {
    for (const source of Object.values(SOURCES)) {
      if (source.commercialUse === 'conditions')
        expect(source.commercialNote, source.id).toBeTruthy();
    }
  });

  it('gives every source an attribution and a license', () => {
    for (const source of Object.values(SOURCES)) {
      expect(source.attribution.length, source.id).toBeGreaterThan(10);
      expect(source.license.length, source.id).toBeGreaterThan(3);
    }
  });
});
