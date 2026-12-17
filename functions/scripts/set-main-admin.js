'use strict';

const admin = require('firebase-admin');

async function main() {
  const email = String(process.env.MAIN_ADMIN_EMAIL || '').trim().toLowerCase();
  if (!email) throw new Error('Set MAIN_ADMIN_EMAIL to the Main Admin Google account email.');
  if (!admin.apps.length) admin.initializeApp();
  const user = await admin.auth().getUserByEmail(email);
  await admin.auth().setCustomUserClaims(user.uid, Object.assign({}, user.customClaims || {}, { role: 'main-admin' }));
  process.stdout.write('Main Admin role assigned to ' + email + '.\nSign out and sign in again to refresh the role.\n');
}

main().then(() => process.exit(0)).catch((err) => {
  process.stderr.write(err.message + '\n');
  process.exit(1);
});
