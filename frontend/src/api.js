import { authHeaders, announceSessionExpired, SessionExpiredError } from './auth.js';

const BASE = '/api/timetable';

// If the server says the session is no longer valid (401), show the login
// screen WITHOUT reloading the page, so the timetable being worked on is not
// lost - then stop the current action with a clear message.
async function ensureAuthorized(res) {
  if (res.status !== 401) return;
  let message = 'Your session expired. Please log in again.';
  try {
    const body = await res.clone().json();
    if (body && body.error) message = body.error;
  } catch { /* not JSON */ }
  announceSessionExpired(message);
  throw new SessionExpiredError(message);
}

// Turn a failed response into a readable message. Vercel answers oversized
// requests (413) and timeouts (504) with plain text instead of JSON, so those
// are handled explicitly.
async function errorMessage(res, fallback) {
  if (res.status === 413) {
    return 'The timetable data is too large to send. If you uploaded a big logo, use a smaller image.';
  }
  if (res.status === 504) {
    return 'The server took too long to respond. Please try again (pick fewer classes if you are exporting a lot at once).';
  }
  try {
    const body = await res.json();
    return body.error || body.detail || `${fallback} (HTTP ${res.status})`;
  } catch {
    // Not JSON = the reply did not come from the app's own API code. Say
    // what that usually means so the cause is obvious.
    if (res.status === 404) {
      return `${fallback}: the server has no /api here (HTTP 404). On Vercel, check that vercel.json was deployed; locally, run "npm run dev".`;
    }
    if (res.status >= 500) {
      return `${fallback}: the server did not answer properly (HTTP ${res.status}). Locally, the API is probably not running - stop everything and run "npm run dev" again. On Vercel, open the project's Logs to see the crash.`;
    }
    return `${fallback} (HTTP ${res.status}).`;
  }
}

// Generation is capped at ~7s on the server; an export of many classes can
// take longer. If nothing comes back after this, treat the server as
// unreachable instead of leaving a button spinning forever.
const REQUEST_TIMEOUT_MS = 55000;
// ZIP exports build one file per department in a single request.
const ZIP_REQUEST_TIMEOUT_MS = 120000;

async function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (e) {
    if (e.name === 'AbortError') {
      throw new Error('The server took too long to respond. Please try again.');
    }
    throw new Error('Could not reach the server. Check your internet connection and try again.');
  } finally {
    clearTimeout(timer);
  }
}

// Shared by every "generate a file on the server, then hand it to the
// browser as a download" call (single-file exports and ZIP exports alike).
async function downloadBlobResponse(res, fallbackFilename) {
  await ensureAuthorized(res);
  if (!res.ok) throw new Error(await errorMessage(res, 'Download failed'));
  const blob = await res.blob();
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="(.+)"/);
  const filename = match ? match[1] : fallbackFilename;
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export async function generateTimetable(config) {
  const res = await fetchWithTimeout(`${BASE}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ config }),
  });
  await ensureAuthorized(res);
  if (!res.ok) throw new Error(await errorMessage(res, 'Generation request failed'));
  return res.json();
}

// Only the setup is sent - the server stores it compressed (max 100 KB) and
// "Open" rebuilds the timetable from it.
export async function saveTimetable(name, config) {
  const res = await fetchWithTimeout(`${BASE}/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ name, config }),
  });
  await ensureAuthorized(res);
  if (!res.ok) throw new Error(await errorMessage(res, 'Save failed'));
  return res.json();
}

export async function listTimetables() {
  const res = await fetchWithTimeout(`${BASE}`, { headers: authHeaders() });
  await ensureAuthorized(res);
  if (!res.ok) throw new Error(await errorMessage(res, 'Could not load saved timetables'));
  return res.json();
}

export async function getTimetableById(id) {
  const res = await fetchWithTimeout(`${BASE}/${encodeURIComponent(id)}`, { headers: authHeaders() });
  await ensureAuthorized(res);
  if (!res.ok) {
    throw new Error(res.status === 404 ? 'No saved timetable has that ID.' : await errorMessage(res, 'Could not load that timetable.'));
  }
  return res.json();
}

export async function deleteTimetable(id) {
  const res = await fetchWithTimeout(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  await ensureAuthorized(res);
  if (!res.ok) throw new Error(await errorMessage(res, 'Delete failed'));
  return res.json();
}

// classIds is optional - when omitted (or empty) the server exports every
// class. When provided, only those classes are included, which also makes the
// export noticeably faster since there is less to build.
export async function exportTimetable(format, config, result, className, classIds) {
  const res = await fetchWithTimeout(`${BASE}/export/${format}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ config, result, className, classIds }),
  });
  return downloadBlobResponse(res, `timetable.${format}`);
}

// Downloads a ZIP containing one file per department (one CSV per class,
// for the csv format) - the "Download all" / multi-department flow.
export async function exportZip(format, config, result, classIds) {
  const res = await fetchWithTimeout(`${BASE}/export-zip/${format}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ config, result, classIds }),
  }, ZIP_REQUEST_TIMEOUT_MS);
  return downloadBlobResponse(res, `timetables-${format}.zip`);
}

// Downloads the complete project ZIP stored inside the app (User Guidelines
// window -> "Download project ZIP"). Needs the login, like everything else.
export async function downloadProjectZip() {
  const res = await fetchWithTimeout('/api/guide/download', { headers: authHeaders() }, ZIP_REQUEST_TIMEOUT_MS);
  return downloadBlobResponse(res, 'GRT-TimeTable-FIXED.zip');
}
