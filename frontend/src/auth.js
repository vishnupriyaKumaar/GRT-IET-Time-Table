// Login session handling for the browser.
//
// The session token lives in localStorage. Three things keep people from
// being bounced back to the login page unexpectedly:
//   1. verifySession() checks the saved token as soon as the app opens, so an
//      expired session is noticed BEFORE the main screen is shown (instead of
//      on the first button you press) - and it renews the token each visit.
//   2. If the server ever says "401" mid-use, we DON'T reload the page (that
//      would throw away the timetable being edited). We just show the login
//      screen; after logging in again the same work is still on screen.
//   3. Only a real 401 counts as "signed out" - network hiccups never do.
const TOKEN_KEY = 'timetable_auth_token';
const EXPIRED_EVENT = 'timetable:session-expired';

export function getToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
export function setToken(token) {
  try { localStorage.setItem(TOKEN_KEY, token); } catch { /* private mode etc. */ }
}
export function clearToken() {
  try { localStorage.removeItem(TOKEN_KEY); } catch { /* ignore */ }
}

export class SessionExpiredError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SessionExpiredError';
  }
}

// Tell the app to show the login screen (without reloading the page).
export function announceSessionExpired(message) {
  clearToken();
  window.dispatchEvent(new CustomEvent(EXPIRED_EVENT, { detail: { message } }));
}

// Subscribe to "session expired" events. Returns an unsubscribe function.
export function onSessionExpired(handler) {
  const listener = (e) => handler(e.detail && e.detail.message);
  window.addEventListener(EXPIRED_EVENT, listener);
  return () => window.removeEventListener(EXPIRED_EVENT, listener);
}

export function authHeaders() {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readJson(res) {
  try { return await res.json(); } catch { return {}; }
}

// Log in with the app password. Throws an Error with a readable message.
export async function login(password) {
  let res;
  try {
    res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
  } catch {
    throw new Error('Could not reach the server. Check your internet connection and try again.');
  }
  const data = await readJson(res);
  if (!res.ok) throw new Error(data.error || 'Could not log in. Please try again.');
  setToken(data.token);
  return data.token;
}

// Checks the saved token when the app opens.
//   'valid'   - good (and the token was renewed for another 30 days)
//   'invalid' - the server says it is expired / wrong -> show the login screen
//   'unknown' - server unreachable or erroring; don't log anyone out for that
export async function verifySession() {
  if (!getToken()) return { status: 'invalid' };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch('/api/auth/verify', { headers: authHeaders(), signal: controller.signal });
    if (res.status === 401) {
      const data = await readJson(res);
      return { status: 'invalid', message: data.error };
    }
    if (!res.ok) return { status: 'unknown' };
    const data = await readJson(res);
    if (data.token) setToken(data.token);
    return { status: 'valid' };
  } catch {
    return { status: 'unknown' };
  } finally {
    clearTimeout(timer);
  }
}

// Change the app password. Needs the CURRENT password. On success the server
// returns a new token for this device, so the person stays logged in.
export async function changePassword(oldPassword, newPassword) {
  let res;
  try {
    res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ oldPassword, newPassword }),
    });
  } catch {
    throw new Error('Could not reach the server. Check your internet connection and try again.');
  }
  const data = await readJson(res);
  if (res.status === 401) {
    const message = data.error || 'Your session expired. Please log in again.';
    announceSessionExpired(message);
    throw new SessionExpiredError(message);
  }
  if (!res.ok) throw new Error(data.error || 'Could not change the password.');
  if (data.token) setToken(data.token);
  return true;
}

export function logout() {
  clearToken();
}
