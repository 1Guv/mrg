# Plates like yours on the valuation result (short design)

## Intent
The 20 free listings (`plate-listings-new`, pay-to-unlock) have had no enquiries, and none of them is among the most-viewed plate pages. Most site traffic is people valuing a plate they own. Showing those visitors genuine, relevant plates for sale puts listings in front of an audience that is already interested in plates, with the aim of real buyer enquiries and paid unlocks. This is item 1 of the buyer-demand plan.

## Goals
- Below the valuation result, show up to 4 unsold plates for sale that match the plate just valued.
- Show it whether or not the visitor has given an email (both gate states).
- When matches are equally relevant, a free listing comes before a legacy one (option B).
- Measure it: a GA4 event when a match is clicked.

## Non-goals
- Articles. That is a later step, once this proves it gets clicks.
- Any backend change.

## Anti-goals
- Irrelevant "featured" padding, and fake demand signals (view counts, "people are looking").
- Showing the plate that was just valued, or sold plates.

## Approaches
1. **In the browser, using `PlateListingService.getAll()`** (chosen): no backend, the same pattern as the plate pages' "Similar plates", and new listings appear immediately. Costs about 1,470 reads per view, roughly $0.20 a week at current traffic.
2. A `listings_index` summary document kept up to date by a Cloud Function: cheaper reads, but another moving part. Not worth it at this traffic.
3. A JSON file written at build time: new listings would be missing until the next deploy. Rejected.

## Matching (builder's calls)
- `readsAs(reg)`: upper case, no spaces, digits read as letters (0→O, 1→I, 2→Z, 3→E, 4→A, 5→S, 6→G, 7→T, 8→B, 9→G). `S1NGH` → `SINGH`.
- Tiers, from strongest to weakest:
  1. **Same word.** The two `readsAs` strings share a run of 4 or more letters (e.g. `S1NGH` and `MR51NGH`).
  2. **Same initials.** The first 2 letters of `readsAs` match, and neither plate is current-style (on current-style plates those letters are only an area code).
  - There is no "same format" tier. After review it was dropped because format alone filled all 4 slots with unrelated plates for almost any valuation, which breaks the "no irrelevant padding" anti-goal.
- Within a tier: free listings first, then newest. Take up to 4, tier 1 first. If nothing matches, the section is hidden (most current-style valuations will show nothing unless a plate shares a word).
- Exclude sold listings, the valued plate itself, and duplicates by normalised plate.

## UI
- A new standalone `app-plates-like-yours` component with an input for `registration`. It renders a heading ("Plates for sale like yours"), up to 4 links styled like the plate pages' similar plates (plate, price), and a "See all plates for sale" link.
- Placed in `reg-plate-valuation-results` after the unlocked block or the email box (both branches), before Start Over.
- On click, call `ConversionTrackingService` with event `valuation_match_click` (params: plate, source collection, tier).

## Tests
Unit specs for `readsAs` and the matching/ordering function (pure functions in `utils/`).
