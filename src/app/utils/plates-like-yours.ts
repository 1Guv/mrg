import { PlateListing } from '../models/plate-listing.model';
import { normalisePlate } from './normalise-plate';
import { plateFormat } from './plate-format';

export type MatchTier = 1 | 2;

export interface PlateMatch {
  listing: PlateListing;
  tier: MatchTier;
}

const DIGIT_AS_LETTER: Record<string, string> = {
  '0': 'O', '1': 'I', '2': 'Z', '3': 'E', '4': 'A',
  '5': 'S', '6': 'G', '7': 'T', '8': 'B', '9': 'G',
};

/** How a plate reads, with digits as the letters they stand in for: S1 NGH → SINGH. */
export function readsAs(reg: string): string {
  return normalisePlate(reg ?? '').replace(/[0-9]/g, d => DIGIT_AS_LETTER[d]);
}

function sharesRun(a: string, b: string, length: number): boolean {
  for (let i = 0; i + length <= a.length; i++) {
    if (b.includes(a.slice(i, i + length))) return true;
  }
  return false;
}

/**
 * How closely a candidate plate matches the valued one:
 * 1 = shares a run of 4+ letters (the same word or name),
 * 2 = same first 2 letters (initials), null = no match.
 * Initials don't count on current-style plates, where the first two
 * letters are just an area code. Format alone is never a match, so
 * unrelated plates are not shown as padding.
 */
export function matchTier(valued: string, candidate: string): MatchTier | null {
  const a = readsAs(valued);
  const b = readsAs(candidate);
  if (!a || !b) return null;
  if (sharesRun(a, b, 4)) return 1;
  const isCurrent = (reg: string) => plateFormat(reg) === 'current';
  if (a.length >= 2 && a.slice(0, 2) === b.slice(0, 2) && !isCurrent(valued) && !isCurrent(candidate)) return 2;
  return null;
}

/**
 * Up to `max` unsold plates for sale that match the valued registration,
 * strongest tier first. Within a tier, free (pay-to-unlock) listings come
 * before the others; otherwise the input order is kept (getAll() is newest-first).
 */
export function platesLikeYours(registration: string, listings: PlateListing[], max = 4): PlateMatch[] {
  const seen = new Set([normalisePlate(registration ?? '')]);
  const matches: PlateMatch[] = [];
  for (const listing of listings) {
    const plate = normalisePlate(listing.plateCharacters ?? '');
    if (!plate || listing.isSold || seen.has(plate)) continue;
    const tier = matchTier(registration, plate);
    if (tier === null) continue;
    seen.add(plate);
    matches.push({ listing, tier });
  }
  const freeFirst = (m: PlateMatch) => (m.listing.pricingModel === 'enquiry' ? 0 : 1);
  return matches
    .sort((x, y) => x.tier - y.tier || freeFirst(x) - freeFirst(y))
    .slice(0, max);
}
