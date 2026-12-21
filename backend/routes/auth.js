const express = require('express');
const router = express.Router();
const { requireAuth, signSession } = require('../middleware/auth');
const {
  loadCredential,
  verifyPassword,
  changePassword,
  PasswordChangeError,
} = require('../services/credentials');

// --- Best-effort brute-force protection -------------------------------
// Counts wrong passwords per IP. On a serverless host each instance keeps its
// own counter, so this slows guessing down rather than making it impossible.
const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map(); // ip -> { count, first }

function clientKey(req) {
  return req.ip || req.headers['x-forwarded-for'] || 'unknown';
}
function isBlocked(key) {
  const f = failures.get(key);
  if (!f) return false;
  if (Date.now() - f.first > WINDOW_MS) { failures.delete(key); return false; }
  return f.count >= MAX_FAILURES;
}
function recordFailure(key) {
  const f = failures.get(key);
  if (!f || Date.now() - f.first > WINDOW_MS) failures.set(key, { count: 1, first: Date.now() });
  else f.count += 1;
  if (failures.size > 5000) failures.clear(); // keep memory bounded
}

// POST /api/auth/login { password } -> { token }
router.post('/login', async (req, res) => {
  const key = clientKey(req);
  if (isBlocked(key)) {
    return res.status(429).json({ error: 'Too many wrong attempts. Please wait a few minutes and try again.' });
  }

  const { password } = req.body || {};
  let cred;
  try {
    cred = await loadCredential({ force: true });
  } catch (err) {
    console.error('Login: could not read credentials from Firestore:', err.message);
    return res.status(503).json({
      error: 'Could not reach the database to check the password. Check the Firebase settings on the server and try again.',
    });
  }

  if (!(await verifyPassword(password, cred))) {
    recordFailure(key);
    return res.status(401).json({ error: 'Incorrect password.', code: 'BAD_PASSWORD' });
  }

  failures.delete(key);
  try {
    res.json({ token: signSession(cred.version) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// GET /api/auth/verify -> { ok: true, token }
// Called when the app opens. Confirms the saved session is still good AND
// hands back a fresh 30-day token, so regular users stay signed in.
router.get('/verify', requireAuth, (req, res) => {
  try {
    res.json({ ok: true, token: signSession(req.auth.pv) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

// POST /api/auth/change-password { oldPassword, newPassword } -> { token }
// The caller must be logged in AND must know the current password.
router.post('/change-password', requireAuth, async (req, res) => {
  const key = clientKey(req);
  if (isBlocked(key)) {
    return res.status(429).json({ error: 'Too many wrong attempts. Please wait a few minutes and try again.' });
  }

  const { oldPassword, newPassword } = req.body || {};
  try {
    const version = await changePassword(oldPassword, newPassword);
    failures.delete(key);
    // Fresh token for THIS device, so the person changing it stays logged in.
    res.json({ ok: true, token: signSession(version) });
  } catch (err) {
    if (err instanceof PasswordChangeError) {
      if (err.status === 403) recordFailure(key);
      return res.status(err.status).json({ error: err.message });
    }
    console.error('change-password failed:', err);
    res.status(500).json({ error: 'Could not change the password.' });
  }
});

module.exports = router;
