// Keeps every saved timetable under a fixed storage budget (default 100 KB).
//
// What is stored: only the timetable SETUP (days, periods, classes, subjects,
// faculty ...). The generated grids are NOT stored - "Open" rebuilds them from
// the setup in about a second, so storing them only wasted space.
// The setup is JSON-compressed (gzip) and kept as one base64 string.
// If it is still over the budget (usually because of a big custom logo), the
// custom logo is dropped (the default crest is used) and the user is told.
const zlib = require('zlib');

const MAX_BYTES = 100 * 1024; // 100 KB per saved timetable

function byteSize(str) {
  return Buffer.byteLength(str, 'utf8');
}

function pack(config) {
  return zlib.gzipSync(Buffer.from(JSON.stringify(config), 'utf8'), { level: 9 }).toString('base64');
}

function unpack(packed) {
  return JSON.parse(zlib.gunzipSync(Buffer.from(packed, 'base64')).toString('utf8'));
}

// Returns { packed, sizeBytes, logoDropped } or throws an Error with .status = 413
function buildRecord(name, config) {
  const cleanName = String(name || 'Untitled timetable').slice(0, 120);
  let cfg = config;
  let logoDropped = false;
  let packed = pack(cfg);
  let size = byteSize(packed) + byteSize(cleanName);

  if (size > MAX_BYTES && cfg && cfg.brand && cfg.brand.logoDataUrl) {
    cfg = { ...cfg, brand: { ...cfg.brand, logoDataUrl: null } };
    logoDropped = true;
    packed = pack(cfg);
    size = byteSize(packed) + byteSize(cleanName);
  }
  if (size > MAX_BYTES) {
    const err = new Error(
      `This timetable setup needs ${(size / 1024).toFixed(0)} KB but each saved timetable may use only ${MAX_BYTES / 1024} KB. ` +
      'Please split it into smaller timetables (for example, one department at a time).'
    );
    err.status = 413;
    throw err;
  }
  return { name: cleanName, packed, sizeBytes: size, logoDropped };
}

module.exports = { MAX_BYTES, buildRecord, unpack, pack };
