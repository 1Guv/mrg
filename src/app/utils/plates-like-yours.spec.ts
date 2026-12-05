import { matchTier, platesLikeYours, readsAs } from './plates-like-yours';
import { normalisePlate } from './normalise-plate';
import { PlateListing } from '../models/plate-listing.model';

function listing(plate: string, over: Partial<PlateListing> = {}): PlateListing {
  return {
    plateCharacters: plate,
    askingPrice: '1000',
    isSold: false,
    createdDate: '2026-11-01',
    ...over,
  } as PlateListing;
}

const plates = (r: { listing: PlateListing }[]) => r.map(m => m.listing.plateCharacters);

describe('readsAs', () => {
  it('reads digits as letters, ignoring spaces and case', () => {
    expect(readsAs('s1 ngh')).toBe('SINGH');
    expect(readsAs('MR 18RAR')).toBe('MRIBRAR');
  });

  it('copes with empty input', () => {
    expect(readsAs('')).toBe('');
  });
});

describe('matchTier', () => {
  it('is 1 when the plates share 4+ letters', () => {
    expect(matchTier('S1NGH', 'MR51NGH')).toBe(1);
  });

  it('is 2 when initials match on non-current plates', () => {
    expect(matchTier('S1ABC', 'S1XYZ')).toBe(2);
  });

  it('ignores the area code of current-style plates', () => {
    expect(matchTier('AB12CDE', 'AB65XYZ')).toBeNull();
    expect(matchTier('S1ABC', 'SI65XYZ')).toBeNull();
  });

  it('does not match on format alone', () => {
    expect(matchTier('AB12CDE', 'XY65ZZZ')).toBeNull();
  });

  it('is null for an empty candidate', () => {
    expect(matchTier('S1NGH', '')).toBeNull();
  });

  it('never gives a short plate tier 1', () => {
    expect(matchTier('A1', 'A1B')).toBe(2);
  });
});

describe('platesLikeYours', () => {
  it('excludes sold plates, the valued plate and duplicates', () => {
    const r = platesLikeYours('s1 ngh', [
      listing('S1NGH'),
      listing('MR51NGH', { isSold: true }),
      listing('51NGH'),
      listing('51 NGH'),
    ]);
    expect(plates(r)).not.toContain('S1NGH');
    expect(plates(r)).not.toContain('MR51NGH');
    expect(r.filter(m => normalisePlate(m.listing.plateCharacters) === '51NGH').length).toBe(1);
  });

  it('returns at most 4', () => {
    const six = ['A51NGH', 'B51NGH', 'C51NGH', 'D51NGH', 'E51NGH', 'F51NGH'].map(p => listing(p));
    expect(platesLikeYours('S1NGH', six).length).toBe(4);
  });

  it('puts free listings first within a tier, but a stronger tier wins', () => {
    const r = platesLikeYours('S1NGH', [
      listing('51NGHX'),
      listing('S1ABC', { pricingModel: 'enquiry' }),
      listing('MR51NGH', { pricingModel: 'enquiry' }),
    ]);
    expect(plates(r)).toEqual(['MR51NGH', '51NGHX', 'S1ABC']);
    expect(r.map(m => m.tier)).toEqual([1, 1, 2]);
  });

  it('keeps input order within a tier and price group', () => {
    const r = platesLikeYours('S1NGH', [listing('A51NGH'), listing('B51NGH')]);
    expect(plates(r)).toEqual(['A51NGH', 'B51NGH']);
  });

  it('is empty when nothing matches', () => {
    expect(platesLikeYours('S1NGH', [listing('ZZ99ZZZ')])).toEqual([]);
  });

  it('does not pad a current-style valuation with unrelated plates', () => {
    expect(platesLikeYours('ZZ99ZZZ', [listing('AB12CDE'), listing('ZZ65XYW'), listing('A1')])).toEqual([]);
  });

  it('skips listings with no plate characters', () => {
    expect(() => platesLikeYours('S1NGH', [listing(undefined as unknown as string)])).not.toThrow();
    expect(platesLikeYours('S1NGH', [listing(undefined as unknown as string)])).toEqual([]);
  });
});
