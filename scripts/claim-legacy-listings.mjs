/**
 * Sets sellerUid on legacy plate-listings so they show under the seller's
 * My Listings and they can edit price and meanings.
 *
 * A listing is claimed when its private/contact lCEmail belongs to an Auth
 * account with a verified email (or any account, for Google/Facebook
 * sign-ins). Listings on the shared admin inbox are never matched by email;
 * MANUAL_CLAIMS hands specific ones to a named account instead. Listings
 * that already have a sellerUid are left alone. Safe to re-run.
 *
 * Usage:
 *   1. Ensure scripts/service-account.json is present
 *   2. node scripts/claim-legacy-listings.mjs [--dry-run]
 */

import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const serviceAccount = require('./service-account.json');

const COLLECTION = 'plate-listings';
const ADMIN_INBOX_EMAIL = 'guv.mr.valuations+apnaplates@gmail.com';

/** Legacy listing id -> the email of the account that owns it. */
const MANUAL_CLAIMS = {
  Adz3AuKbV6xwGuFBYBbh: 'gurvinder.singh.sandhu@gmail.com', // 1 6UV
};

const dryRun = process.argv.includes('--dry-run');

async function main() {
  initializeApp({ credential: cert(serviceAccount) });
  const db = getFirestore();
  const auth = getAuth();

  const uidByEmail = new Map();
  async function uidFor(email) {
    if (!uidByEmail.has(email)) {
      const user = await auth.getUserByEmail(email).catch(() => null);
      const trusted = user && (user.emailVerified ||
        user.providerData.some((p) => ['google.com', 'facebook.com'].includes(p.providerId)));
      uidByEmail.set(email, trusted ? user.uid : null);
    }
    return uidByEmail.get(email);
  }

  const snapshot = await db.collection(COLLECTION).get();
  const claims = [];
  for (const listing of snapshot.docs) {
    if (listing.get('sellerUid')) continue;

    let email = MANUAL_CLAIMS[listing.id];
    if (!email) {
      const contact = await listing.ref.collection('private').doc('contact').get();
      email = String(contact.get('lCEmail') ?? '').trim().toLowerCase();
      if (!email || email === ADMIN_INBOX_EMAIL) continue;
    }

    const uid = await uidFor(email);
    if (!uid) continue;
    claims.push({ ref: listing.ref, uid, email, plate: listing.get('plateCharacters') });
  }

  for (const c of claims) {
    console.log(`${dryRun ? '[dry-run] ' : ''}${c.ref.id}  ${c.plate}  -> ${c.email} (${c.uid})`);
  }

  if (!dryRun) {
    for (let i = 0; i < claims.length; i += 400) {
      const batch = db.batch();
      claims.slice(i, i + 400).forEach((c) => batch.update(c.ref, { sellerUid: c.uid }));
      await batch.commit();
    }
  }
  console.log(`${dryRun ? 'Would claim' : 'Claimed'} ${claims.length} of ${snapshot.size} legacy listings`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
