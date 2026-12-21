const jwt = require('jsonwebtoken');
const { loadCredential, lastKnownCredential } = require('../services/credentials');

// Sessions last 30 days, and every time the app is opened it asks the server
// for a fresh token (GET /api/auth/verify), so an active user is never
// signed out. (It used to be 12 hours, which is why the app would open
// normally after a night and then bounce you to the login page on your very
// first click.)
const SESSION_DAYS = 30;

const isProduction = !!process.env.VERCEL || process.env.NODE_ENV === 'production';

// In production the secret MUST come from the environment - a fallback that
// is written in the source code would let anyone forge a login token.
function getSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (isProduction) return null;
  return 'grt-cse-timetable-dev-secret-change-me'; // local development only
}

function signSession(version) {
  const secret = getSecret();
  if (!secret) {
    const err = new Error('JWT_SECRET is not set on the server. Add it in the Vercel environment variables and redeploy.');
    err.status = 500;
    throw err;
  }
  return jwt.sign({ app: 'timetable-generator', pv: version }, secret, { expiresIn: `${SESSION_DAYS}d` });
}

function unauthorized(res, code, error) {
  return res.status(401).json({ error, code });
}

// Protects the API: the request must carry a valid, unexpired token from
// /api/auth/login, issued for the CURRENT password.
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return unauthorized(res, 'NO_SESSION', 'Not signed in. Please log in.');

  const secret = getSecret();
  if (!secret) {
    return res.status(500).json({ error: 'JWT_SECRET is not set on the server.', code: 'SERVER_MISCONFIGURED' });
  }

  let payload;
  try {
    payload = jwt.verify(token, secret);
  } catch (err) {
    return err.name === 'TokenExpiredError'
      ? unauthorized(res, 'SESSION_EXPIRED', 'Your session expired. Please log in again.')
      : unauthorized(res, 'INVALID_SESSION', 'Your session is not valid. Please log in again.');
  }

  // The token is tied to the password it was issued for: once the password
  // is changed, old tokens (on other devices) stop working. If this server
  // instance has a stale copy of the password version, re-read it before
  // deciding - otherwise a brand-new token could be rejected by a server that
  // has not noticed the change yet.
  try {
    let cred = await loadCredential();
    if (payload.pv !== cred.version) cred = await loadCredential({ force: true });
    if (payload.pv !== cred.version) {
      return unauthorized(res, 'PASSWORD_CHANGED', 'The password was changed. Please log in with the new password.');
    }
  } catch (err) {
    // Firestore hiccup: never sign someone out because of it. Use the last
    // version we knew about if we have one; the token signature has already
    // been verified above.
    const known = lastKnownCredential();
    if (known && payload.pv !== known.version) {
      return unauthorized(res, 'PASSWORD_CHANGED', 'The password was changed. Please log in with the new password.');
    }
    console.warn('Skipping password-version check (database unreachable):', err.message);
  }

  req.auth = payload;
  next();
}

module.exports = { requireAuth, signSession, getSecret, SESSION_DAYS };
