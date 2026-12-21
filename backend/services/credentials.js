const crypto = require('crypto');
const { promisify } = require('util');
const { getDb, getAdmin, isFirebaseConfigured } = require('../config/firebase');

const scrypt = promisify(crypto.scrypt);

// Where the app's password lives:
//   * Before anyone changes it in the app -> the APP_PASSWORD environment
//     variable ("env" source).
//   * After the first "Change Password"    -> a salted scrypt hash stored in
//     Firestore at settings/auth ("db" source). From then on the environment
//     variable is ignored, so the old password stops working everywhere.
const COLLECTION = 'settings';
const DOC_ID = 'auth';
const CACHE_TTL_MS = 30 * 1000;

const MIN_LENGTH = 8;
const MAX_LENGTH = 128;

let cache = null; // { value, at }

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest();

function envPassword() {
  return process.env.APP_PASSWORD || 'grtcse@1234';
}

function envCredential() {
  // The version changes if APP_PASSWORD itself is rotated, which signs
  // everyone out - exactly what you'd expect after rotating a password.
  return { source: 'env', version: 'env:' + sha256(envPassword()).toString('hex').slice(0, 10) };
}

// Reads the current credential. Cached briefly so a burst of requests does
// not hit Firestore every time. Throws if Firestore is configured but
// cannot be read.
async function loadCredential({ force = false } = {}) {
  if (!force && cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.value;

  let value;
  if (!isFirebaseConfigured()) {
    value = envCredential();
  } else {
    const snap = await getDb().collection(COLLECTION).doc(DOC_ID).get();
    const data = snap.exists ? snap.data() : null;
    value = data && data.hash && data.salt && data.version
      ? { source: 'db', version: data.version, salt: data.salt, hash: data.hash }
      : envCredential();
  }
  cache = { value, at: Date.now() };
  return value;
}

// Last value we successfully read (even if stale). Lets requests keep
// working through a brief Firestore hiccup instead of logging people out.
function lastKnownCredential() {
  return cache ? cache.value : null;
}

async function verifyPassword(candidate, cred) {
  if (typeof candidate !== 'string' || candidate.length === 0 || candidate.length > 1024) return false;

  if (cred.source === 'db') {
    const derived = await scrypt(candidate, cred.salt, 64);
    const stored = Buffer.from(cred.hash, 'hex');
    return derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
  }
  // env: compare fixed-length digests so the comparison is constant-time
  return crypto.timingSafeEqual(sha256(candidate), sha256(envPassword()));
}

class PasswordChangeError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Verifies the OLD password, then stores the new one. Returns the new
// credential version so the caller can issue a fresh login token.
async function changePassword(oldPassword, newPassword) {
  if (typeof oldPassword !== 'string' || typeof newPassword !== 'string') {
    throw new PasswordChangeError('Old password and new password are required.');
  }
  if (!isFirebaseConfigured()) {
    throw new PasswordChangeError(
      'The password can only be changed when Firebase is configured (it is stored in Firestore). ' +
      'Set FIREBASE_SERVICE_ACCOUNT_JSON and redeploy.',
      503
    );
  }

  let cred;
  try {
    cred = await loadCredential({ force: true });
  } catch (err) {
    console.error('Could not read credentials from Firestore:', err.message);
    throw new PasswordChangeError('Could not reach the database. Please try again in a moment.', 503);
  }

  if (!(await verifyPassword(oldPassword, cred))) {
    throw new PasswordChangeError('Your current password is incorrect.', 403);
  }
  if (newPassword.length < MIN_LENGTH) {
    throw new PasswordChangeError(`The new password must be at least ${MIN_LENGTH} characters long.`);
  }
  if (newPassword.length > MAX_LENGTH) {
    throw new PasswordChangeError(`The new password must be at most ${MAX_LENGTH} characters long.`);
  }
  if (newPassword === oldPassword) {
    throw new PasswordChangeError('The new password must be different from the current one.');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const hash = (await scrypt(newPassword, salt, 64)).toString('hex');
  const version = 'db:' + crypto.randomBytes(8).toString('hex');

  try {
    await getDb().collection(COLLECTION).doc(DOC_ID).set({
      salt,
      hash,
      version,
      updatedAt: getAdmin().firestore.FieldValue.serverTimestamp(),
    });
  } catch (err) {
    console.error('Could not save the new password to Firestore:', err.message);
    throw new PasswordChangeError('Could not save the new password. Please try again.', 503);
  }

  cache = { value: { source: 'db', version, salt, hash }, at: Date.now() };
  return version;
}

module.exports = {
  loadCredential,
  lastKnownCredential,
  verifyPassword,
  changePassword,
  PasswordChangeError,
  MIN_LENGTH,
};
