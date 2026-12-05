# Plates Like Yours Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show up to 4 relevant plates for sale (free listings first) under every valuation result.

**Architecture:** Pure matching functions in `src/app/utils/plates-like-yours.ts` rank `PlateListingService.getAll()` output against the valued registration. A standalone `PlatesLikeYoursComponent` renders them and fires a GA4 event on click. It is placed in both gate branches of `reg-plate-valuation-results`.

**Tech Stack:** Angular (standalone components, signals/async pipe), AngularFire, Karma/Jasmine.

**Spec:** `src/docs/superpowers/specs/2026-12-02-plates-like-yours-design.md`

## Global Constraints
- Max 4 matches. Hide the section entirely when there are 0.
- Digit map: 0→O, 1→I, 2→Z, 3→E, 4→A, 5→S, 6→G, 7→T, 8→B, 9→G.
- Tier 1 = shared run of ≥4 letters in `readsAs`. Tier 2 = same first 2 letters of `readsAs`. Tier 3 = same `plateFormat`.
- "Free listing" means `pricingModel === 'enquiry'`. Within a tier, free comes first, then the input order (`getAll()` is already newest-first).
- Exclude `isSold`, the valued plate itself (normalised), and duplicate normalised plates.
- Heading copy: "Plates for sale like yours". Link copy: "See all plates for sale".
- GA4 event: `valuation_match_click` with params `{ plate, source_collection, tier }`.
- No backend changes.

## Review Focus
- Valued plate with spaces or lower case (`s1 ngh`) still excludes the listing `S1NGH`: test in Task 1.
- A listing with an empty or missing `plateCharacters` must not throw or match: test in Task 1.
- A short plate (`A1`, under 4 letters) can't reach tier 1, but still matches on tiers 2–3: test in Task 1.
- `getAll()` still loading or erroring: the section is hidden and the result page is unaffected (`catchError(() => of([]))`): Task 2.
- The registration changes after Start Over and a new valuation: matches recompute (the input is a signal/setter, not read once in ngOnInit): Task 2.

---

### Task 1: Matching functions

**Files:**
- Create: `src/app/utils/plates-like-yours.ts`
- Test: `src/app/utils/plates-like-yours.spec.ts`

**Interfaces:**
- Produces:
  - `readsAs(reg: string): string`
  - `matchTier(valued: string, candidate: string): 1 | 2 | 3 | null`
  - `interface PlateMatch { listing: PlateListing; tier: 1 | 2 | 3 }`
  - `platesLikeYours(registration: string, listings: PlateListing[], max = 4): PlateMatch[]`

- [ ] **Step 1: Write failing tests** (build listings with a small `listing(plate, extra?)` factory that fills the required `PlateListing` fields)

```ts
expect(readsAs('s1 ngh')).toBe('SINGH');
expect(readsAs('MR 18RAR')).toBe('MRIBRAR');
expect(matchTier('S1NGH', 'MR51NGH')).toBe(1);
expect(matchTier('AB12CDE', 'AB65XYZ')).toBe(2);
expect(matchTier('AB12CDE', 'XY65ZZZ')).toBe(3);
expect(matchTier('S1NGH', '')).toBeNull();
expect(matchTier('A1', 'A1B')).not.toBe(1);

// excludes sold, self (normalised) and duplicates; max 4
const r = platesLikeYours('s1 ngh', [listing('S1NGH'), listing('MR51NGH', { isSold: true }), listing('51NGH'), listing('51 NGH'), ...]);
expect(r.map(m => m.listing.plateCharacters)).not.toContain('S1NGH');
expect(r.filter(m => normalisePlate(m.listing.plateCharacters) === '51NGH').length).toBe(1);
expect(platesLikeYours('S1NGH', sixTier1Listings).length).toBe(4);

// free first within a tier, but a stronger tier beats free
const ordered = platesLikeYours('S1NGH', [listing('51NGHX'), listing('MR51NGH', { pricingModel: 'enquiry' }), listing('S1ABC', { pricingModel: 'enquiry' })]);
expect(ordered.map(m => m.listing.plateCharacters)).toEqual(['MR51NGH', '51NGHX', 'S1ABC']);

expect(platesLikeYours('S1NGH', [listing('ZZ99ZZZ')])).toEqual([]);   // no tier → empty
expect(() => platesLikeYours('S1NGH', [listing(undefined as any)])).not.toThrow();
```

- [ ] **Step 2: Run, expect FAIL** — `npx ng test --watch=false --include=src/app/utils/plates-like-yours.spec.ts` → "Cannot find module".

- [ ] **Step 3: Implement.** Tier 1 uses a longest-common-substring check (both strings ≤ ~10 chars, so O(n·m) is fine). Tier 3 compares `plateFormat()` of both and requires it to be non-null. Sort with a stable sort on `(tier, isFree ? 0 : 1)`.

- [ ] **Step 4: Run, expect PASS** (same command).

- [ ] **Step 5: Commit** — `feat(listings): match plates for sale to a valued plate`

### Task 2: Component, tracking event and placement

**Files:**
- Create: `src/app/shared/plates-like-yours/plates-like-yours.component.{ts,html,scss}`
- Test: `src/app/shared/plates-like-yours/plates-like-yours.component.spec.ts`
- Modify: `src/app/services/conversion-tracking.service.ts` (add a method next to `enquirySent`)
- Modify: `src/app/core/reg-plate-valuation-results/reg-plate-valuation-results.component.{ts,html}`

**Interfaces:**
- Consumes: `platesLikeYours`, `PlateMatch` (Task 1); `PlateListingService.getAll()`; `normalisePlate`.
- Produces:
  - `ConversionTrackingService.valuationMatchClicked(plate: string, sourceCollection: string, tier: 1 | 2 | 3): void` → `send('valuation_match_click', { plate, source_collection, tier })`
  - `<app-plates-like-yours [registration]="currentPlate" />`

- [ ] **Step 1: Write failing component tests** (stub `PlateListingService.getAll` with `of([...])` and spy `ConversionTrackingService`)
  - renders the heading "Plates for sale like yours" and ≤4 links to `/plates-for-sale/<NORMALISED>` showing plate and `£askingPrice`
  - renders nothing (no heading) when there are no matches
  - renders nothing when `getAll` errors (`throwError`)
  - clicking a link calls `valuationMatchClicked('MR51NGH', 'plate-listings-new', 1)`
  - changing the `registration` input re-renders different matches

- [ ] **Step 2: Run, expect FAIL** — `npx ng test --watch=false --include=src/app/shared/plates-like-yours/**/*.spec.ts`

- [ ] **Step 3: Implement.** Use `registration = input.required<string>()`, then `toObservable(registration)` → `combineLatest` with `getAll().pipe(catchError(() => of([])))` → `platesLikeYours`. Reuse the plate-detail `.similar-plates` markup and styling (copy the SCSS rules) and add a `routerLink="/plates-for-sale"` "See all plates for sale" link. Add the tracking method.

- [ ] **Step 4: Place the component** in `reg-plate-valuation-results.component.html`, directly after the `@if (gate.unlocked()) { … } @else { … }` block and before the Start Over `<p>`, so it shows in both states. Add it to `imports`.

- [ ] **Step 5: Run, expect PASS** — the component spec, then the full suite `npx ng test --watch=false` (no new failures compared with master).

- [ ] **Step 6: Check in the browser.** Run `npx ng serve --port 1234`, value `S1NGH`, and confirm the section appears before and after giving an email, and the links go to plate pages. Value `ZZ99ZZZ`-style junk and confirm the section is hidden.

- [ ] **Step 7: Commit** — `feat(valuation): show plates for sale like yours under the result`
