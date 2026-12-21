// Client-side helpers that mirror backend/utils/generator.js's
// buildFacultyGrid / buildLabGrid, so the editable timetable can show
// live faculty/lab views immediately after a manual drag-and-drop swap,
// without a round-trip to the server.

export function buildFacultyGridClient(config, grids) {
  const fg = {};
  const record = (fac, day, period, cls, code) => {
    if (!fac || !fac.trim()) return;
    fac = fac.trim();
    fg[fac] = fg[fac] || {};
    fg[fac][day] = fg[fac][day] || new Array(config.periodsPerDay).fill(null);
    fg[fac][day][period] = { cls, code };
  };
  config.classes.forEach(c => {
    config.days.forEach(day => {
      (grids[c.id]?.[day] || []).forEach((cell, period) => {
        if (!cell) return;
        if (cell.pair) {
          cell.parts.forEach(p => record(p.faculty, day, period, c.name, p.code));
        } else {
          record(cell.faculty, day, period, c.name, cell.code);
        }
      });
    });
  });
  return fg;
}

export function buildLabGridClient(config, grids) {
  const lg = {};
  const record = (dept, room, day, period, cls, code, faculty) => {
    if (!room) return;
    const roomLabel = dept ? `${dept} \u00b7 ${room}` : room;
    lg[roomLabel] = lg[roomLabel] || {};
    lg[roomLabel][day] = lg[roomLabel][day] || new Array(config.periodsPerDay).fill(null);
    lg[roomLabel][day][period] = { cls, dept, code, faculty };
  };
  config.classes.forEach(c => {
    const dept = c.department || '';
    config.days.forEach(day => {
      (grids[c.id]?.[day] || []).forEach((cell, period) => {
        if (!cell || !cell.lab) return;
        if (cell.pair) {
          cell.parts.forEach(p => record(dept, p.room, day, period, c.name, p.code, p.faculty));
        } else {
          record(dept, cell.room, day, period, c.name, cell.code, cell.faculty);
        }
      });
    });
  });
  return lg;
}

/** Deep-clones a { classId: { day: [cell,...] } } grid structure. */
export function cloneGrids(grids) {
  const out = {};
  Object.keys(grids || {}).forEach(clsId => {
    out[clsId] = {};
    Object.keys(grids[clsId] || {}).forEach(day => {
      out[clsId][day] = (grids[clsId][day] || []).map(cell => (cell ? { ...cell } : null));
    });
  });
  return out;
}

/**
 * True if placing `faculty` (already trimmed/lowercased) into
 * config-day/period would clash with some OTHER class's occupant at
 * that same slot. `excludeCells` is a list of { classId, day, period }
 * slots to ignore while checking - i.e. the slot(s) being vacated as
 * part of the very move/swap under consideration.
 */
export function wouldConflict(config, grids, day, period, facultyLower, excludeCells) {
  if (!facultyLower) return false;
  for (const c of config.classes) {
    const isExcluded = excludeCells.some(e => e.classId === c.id && e.day === day && e.period === period);
    if (isExcluded) continue;
    const cell = grids[c.id]?.[day]?.[period];
    if (!cell) continue;
    if (cell.pair) {
      if (cell.parts.some(p => (p.faculty || '').trim().toLowerCase() === facultyLower)) return true;
      continue;
    }
    if (!cell.faculty) continue;
    if (cell.faculty.trim().toLowerCase() === facultyLower) return true;
  }
  return false;
}

// Only lab blocks are locked. The combined activity period can be swapped
// like any other period.
export function isLocked(cell) {
  return !!(cell && cell.lab);
}
