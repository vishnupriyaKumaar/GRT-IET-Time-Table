const { getDb, getAdmin } = require('../config/firebase');
const { buildRecord, unpack } = require('../utils/compactStore');

// Firestore-backed store for saved timetables. Small surface
// (create / find / findById / deleteById) used by routes/timetable.js.
const COLLECTION = 'timetables';

function toDate(ts) {
  return ts && typeof ts.toDate === 'function' ? ts.toDate() : null;
}

function toFullDoc(snap) {
  if (!snap.exists) return null;
  const data = snap.data();
  return {
    _id: snap.id,
    name: data.name,
    // New records keep a compressed setup in `packed`; records saved by older
    // versions still hold `config` directly - both open fine.
    config: data.packed ? unpack(data.packed) : data.config,
    sizeBytes: data.sizeBytes || null,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

const Timetable = {
  // Stores the compact setup only (max 100 KB). Returns size info too.
  async create({ name, config }) {
    const rec = buildRecord(name, config);
    const now = getAdmin().firestore.FieldValue.serverTimestamp();
    const ref = await getDb().collection(COLLECTION).add({
      name: rec.name,
      packed: rec.packed,
      format: 2,
      sizeBytes: rec.sizeBytes,
      createdAt: now,
      updatedAt: now,
    });
    return { _id: ref.id, sizeBytes: rec.sizeBytes, logoDropped: rec.logoDropped };
  },

  // Newest first, only the fields the "Saved timetables" list needs.
  async find() {
    const snap = await getDb().collection(COLLECTION).orderBy('createdAt', 'desc').get();
    return snap.docs.map((d) => {
      const data = d.data();
      return { _id: d.id, name: data.name, createdAt: toDate(data.createdAt) };
    });
  },

  async findById(id) {
    const snap = await getDb().collection(COLLECTION).doc(id).get();
    return toFullDoc(snap);
  },

  async deleteById(id) {
    const ref = getDb().collection(COLLECTION).doc(id);
    const snap = await ref.get();
    if (!snap.exists) return false;
    await ref.delete();
    return true;
  },
};

module.exports = Timetable;
