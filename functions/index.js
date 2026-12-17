'use strict';

const admin = require('firebase-admin');
const crypto = require('node:crypto');
const { onCall, onRequest, HttpsError } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');

if (!admin.apps.length) admin.initializeApp();

const region = 'asia-south1';
const volunteerFormSecret = defineSecret('VOLUNTEER_FORM_SECRET');

function roleOf(user) {
  const role = user && user.customClaims && user.customClaims.role;
  return ['main-admin', 'volunteer-host', 'player'].includes(role) ? role : '';
}

function approvalKey(email) {
  return Buffer.from(String(email || '').trim().toLowerCase()).toString('base64url');
}

exports.ensureCurrentUserRole = onCall({ region }, async (request) => {
  if (!request.auth || !request.auth.uid) {
    throw new HttpsError('unauthenticated', 'Sign in with Google first.');
  }

  const user = await admin.auth().getUser(request.auth.uid);
  const existingRole = roleOf(user);
  if (existingRole) return { role: existingRole };

  const isGoogleAccount = (user.providerData || []).some((provider) => provider.providerId === 'google.com');
  if (!isGoogleAccount || !user.email || user.emailVerified !== true) {
    throw new HttpsError('failed-precondition', 'Use a verified Google account.');
  }

  const email = user.email.trim().toLowerCase();
  const approvalRef = admin.database().ref('volunteerApprovals/' + approvalKey(email));
  const approval = await approvalRef.once('value');
  const role = approval.exists() ? 'volunteer-host' : 'player';
  await admin.auth().setCustomUserClaims(user.uid, Object.assign({}, user.customClaims || {}, { role }));
  if (approval.exists()) await approvalRef.remove();
  return { role };
});

exports.assignVolunteerToMatch = onCall({ region }, async (request) => {
  if (!request.auth || request.auth.token.role !== 'main-admin') {
    throw new HttpsError('permission-denied', 'Only the Main Admin can assign match hosts.');
  }
  const email = String((request.data && request.data.email) || '').trim().toLowerCase();
  const matchId = String((request.data && request.data.matchId) || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !matchId || /[.#$\/\[\]]/.test(matchId)) {
    throw new HttpsError('invalid-argument', 'Enter a valid Volunteer Host email and match ID.');
  }
  let volunteer;
  try {
    volunteer = await admin.auth().getUserByEmail(email);
  } catch (err) {
    if (err.code === 'auth/user-not-found') throw new HttpsError('not-found', 'This account must sign in with Google after applying first.');
    throw err;
  }
  if (roleOf(volunteer) !== 'volunteer-host') {
    throw new HttpsError('failed-precondition', 'This account is not an approved Volunteer Host yet.');
  }
  await admin.database().ref('matchAssignments/' + volunteer.uid + '/' + matchId).set(true);
  return { ok: true, email, matchId };
});

exports.approveVolunteerFromForm = onRequest({ region, secrets: [volunteerFormSecret] }, async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST required.' });
  const expected = Buffer.from(volunteerFormSecret.value());
  const provided = Buffer.from(String(req.get('authorization') || '').replace(/^Bearer\s+/i, ''));
  if (!expected.length || provided.length !== expected.length || !crypto.timingSafeEqual(provided, expected)) {
    return res.status(401).json({ error: 'Unauthorized form request.' });
  }

  const email = String((req.body && req.body.email) || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'A valid Google account email is required.' });
  }

  try {
    const user = await admin.auth().getUserByEmail(email);
    const existingRole = roleOf(user);
    if (existingRole === 'main-admin') return res.status(409).json({ error: 'Main Admin role cannot be changed by a form.' });
    const isGoogleAccount = (user.providerData || []).some((provider) => provider.providerId === 'google.com');
    if (!isGoogleAccount) return res.status(409).json({ error: 'The submitted email must sign in through Google.' });
    await admin.auth().setCustomUserClaims(user.uid, Object.assign({}, user.customClaims || {}, { role: 'volunteer-host' }));
    return res.status(200).json({ status: 'role-assigned', next: 'Sign out and sign in again to refresh the account role.' });
  } catch (err) {
    if (err.code !== 'auth/user-not-found') throw err;
    await admin.database().ref('volunteerApprovals/' + approvalKey(email)).set({ email, approvedAt: Date.now() });
    return res.status(200).json({ status: 'approved', next: 'Sign in with this Google account to finish account setup.' });
  }
});
