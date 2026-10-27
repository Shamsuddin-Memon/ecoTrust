/**
 * One-off helper: copy user accounts from a legacy EcoTrust database on the
 * same cluster into the current database so existing logins keep working.
 *
 * Only the `users` collection is copied (password hashes, roles, verification
 * flags). Legacy NGO / project / plantation documents use an older schema and
 * are intentionally left where they are.
 *
 * Usage (from backend/):
 *   LEGACY_DB=ecotrust node scripts/migrate-legacy-users.js
 */
require('dotenv').config();
const mongoose = require('mongoose');

const TARGET_URI = process.env.MONGO_URI;
const LEGACY_DB = process.env.LEGACY_DB || 'ecotrust';

function withDb(uri, dbName) {
  // replace the database segment of a mongodb:// URI
  return uri.replace(/\/([^/?]+)(\?|$)/, `/${dbName}$2`);
}

(async () => {
  if (!TARGET_URI) throw new Error('MONGO_URI is not set');
  const legacy = await mongoose.createConnection(withDb(TARGET_URI, LEGACY_DB)).asPromise();
  const target = await mongoose.createConnection(TARGET_URI).asPromise();
  console.log(`legacy: ${legacy.name}  ->  target: ${target.name}`);

  const legacyUsers = await legacy.db.collection('users').find().toArray();
  const targetUsers = target.db.collection('users');
  let copied = 0; let skipped = 0;
  for (const u of legacyUsers) {
    const exists = await targetUsers.findOne({ email: u.email });
    if (exists) { skipped++; continue; }
    await targetUsers.insertOne({
      _id: u._id,
      name: u.name,
      email: String(u.email).toLowerCase(),
      password: u.password,
      role: ['donor', 'ngo', 'admin'].includes(u.role) ? u.role : 'donor',
      googleId: u.googleId || null,
      avatar: u.avatar || '',
      isVerified: u.isVerified !== false,
      isActive: true,
      notificationPrefs: { email: true, approvals: true, alerts: true, milestones: true, updates: false },
      savedSearches: [],
      createdAt: u.createdAt || new Date(),
      updatedAt: new Date(),
    });
    copied++;
    console.log(`  copied ${u.email} (${u.role})`);
  }
  console.log(`done: ${copied} copied, ${skipped} already existed`);
  await legacy.close(); await target.close();
})().catch((err) => { console.error(err); process.exit(1); });
