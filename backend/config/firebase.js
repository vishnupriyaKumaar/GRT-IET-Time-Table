const path = require('path');
const fs = require('fs');

// Firebase Admin / Firestore is loaded LAZILY (only when something actually
// needs the database). That way a missing or wrong credential can never
// crash the whole server at start-up - generating and exporting timetables
// keeps working, and only Save / Load / Change-password report a clear error.
//
// Credentials can be provided in three ways (first one found wins):
//   1. FIREBASE_SERVICE_ACCOUNT_JSON        - the whole key file as ONE line
//                                             (use this on Vercel)
//   2. FIREBASE_SERVICE_ACCOUNT_BASE64      - the same JSON, base64-encoded
//   3. backend/serviceAccountKey.json       - local file, for your own PC only
const LOCAL_KEY_PATH = path.join(__dirname, '..', 'serviceAccountKey.json');

let cached = null; // { admin, db }

function fixPrivateKey(sa) {
  // When the JSON is pasted into an environment-variable box, the line breaks
  // inside private_key sometimes arrive as the two characters "\" + "n".
  if (sa && typeof sa.private_key === 'string') {
    sa.private_key = sa.private_key.replace(/\\n/g, '\n');
  }
  return sa;
}

function readServiceAccount() {
  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawJson) {
    try {
      return fixPrivateKey(JSON.parse(rawJson));
    } catch (err) {
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT_JSON is set but is not valid JSON. ' +
        'Paste the ENTIRE serviceAccountKey.json content as one single line ' +
        '(run "npm run firebase-env" to print it correctly).'
      );
    }
  }

  const b64 = (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || '').trim();
  if (b64) {
    try {
      return fixPrivateKey(JSON.parse(Buffer.from(b64, 'base64').toString('utf8')));
    } catch (err) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_BASE64 is set but could not be decoded into valid JSON.');
    }
  }

  if (fs.existsSync(LOCAL_KEY_PATH)) {
    return fixPrivateKey(JSON.parse(fs.readFileSync(LOCAL_KEY_PATH, 'utf8')));
  }

  return null;
}

// True if some credential source exists (does not connect to Firebase).
function isFirebaseConfigured() {
  return !!(
    (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim() ||
    (process.env.FIREBASE_SERVICE_ACCOUNT_BASE64 || '').trim() ||
    fs.existsSync(LOCAL_KEY_PATH)
  );
}

function init() {
  if (cached) return cached;

  const serviceAccount = readServiceAccount();
  if (!serviceAccount) {
    throw new Error(
      'No Firebase credentials found. Set FIREBASE_SERVICE_ACCOUNT_JSON in your ' +
      'environment variables (Vercel: Project -> Settings -> Environment Variables), ' +
      'or place serviceAccountKey.json in the backend/ folder for local development.'
    );
  }

  // Required lazily so that merely starting the server never loads the SDK.
  const admin = require('firebase-admin');
  if (!admin.apps.length) {
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    console.log(`Firebase Admin initialized (project: ${serviceAccount.project_id})`);
  }
  cached = { admin, db: admin.firestore() };
  return cached;
}

const getDb = () => init().db;
const getAdmin = () => init().admin;

module.exports = { getDb, getAdmin, isFirebaseConfigured };
