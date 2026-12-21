import React, { useState, useMemo, useEffect } from 'react';
import { exportTimetable, exportZip } from '../api.js';

const FORMATS = [
  { id: 'excel', label: 'Excel (.xlsx)', icon: '📊', hint: 'GRT master-TT format \u00b7 one sheet per class \u00b7 fully editable' },
  { id: 'pdf', label: 'PDF', icon: '📄', hint: 'One printable page per class' },
  { id: 'word', label: 'Word (.docx)', icon: '📝', hint: 'One table per class' },
  { id: 'csv', label: 'CSV', icon: '📋', hint: 'Currently selected class only' },
];

// Lab View is its own combined workbook (one sheet per lab room, colour-coded
// by class) rather than one-file-per-class/department, so it doesn't fit the
// ZIP flow and is offered as a single extra button instead of a 5th tile in
// the FORMATS grid above.
const LAB_EXCEL_FORMAT = { id: 'lab-excel', label: 'Lab View (Excel)', icon: '\ud83e\uddea', hint: 'One sheet per lab room \u00b7 same logo & header \u00b7 each class in its own colour' };

function zipHint(format) {
  if (format.id === 'csv') return 'ZIP \u00b7 one CSV file per class';
  return `ZIP \u00b7 one ${format.label.split(' ')[0]} file per department`;
}

// Sensible default academic-year string ("2025-26" style), matching the
// same Jun-Dec = current-year / Jan-May = previous-year rule the backend
// already falls back to if this is ever left blank - so the box the user
// sees pre-filled already matches what would print anyway.
function defaultAcademicYear() {
  const today = new Date();
  const start = today.getMonth() >= 5 ? today.getFullYear() : today.getFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export default function ExportModal({ open, onClose, config, result }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [className, setClassName] = useState(config.classes[0]?.name || '');
  const [zipMode, setZipMode] = useState(false);
  const [selected, setSelected] = useState(() => new Set(config.classes.map(c => c.id)));
  const [academicYear, setAcademicYear] = useState(config.academicYear || defaultAcademicYear());
  const [semester, setSemester] = useState(
    config.semesterLabel && /even/i.test(config.semesterLabel) ? 'EVEN' : 'ODD'
  );

  // Departments -> classes, grouped fresh from config so a class or
  // department added after the modal first mounted still shows up.
  const departments = useMemo(() => {
    const map = new Map();
    config.classes.forEach(cls => {
      const dept = cls.department || 'General';
      if (!map.has(dept)) map.set(dept, []);
      map.get(dept).push(cls);
    });
    return [...map.entries()];
  }, [config.classes]);

  // Reset to "everything selected" / combined-file mode each time the
  // modal is (re)opened, so a previous narrow selection doesn't silently
  // carry over and surprise the user next time.
  useEffect(() => {
    if (open) {
      setSelected(new Set(config.classes.map(c => c.id)));
      setZipMode(false);
      setError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const allSelected = selected.size > 0 && selected.size === config.classes.length;

  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(config.classes.map(c => c.id)));

  const toggleClass = (id) => setSelected(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const toggleDept = (deptClasses) => {
    const ids = deptClasses.map(c => c.id);
    const allOn = ids.every(id => selected.has(id));
    setSelected(prev => {
      const next = new Set(prev);
      ids.forEach(id => { if (allOn) next.delete(id); else next.add(id); });
      return next;
    });
  };

  const download = async (format) => {
    const selectedIds = [...selected];
    if (selectedIds.length === 0) {
      setError('Select at least one department or class first.');
      return;
    }
    setBusy(format);
    setError('');
    // Academic year / semester are asked for right here at export time
    // rather than baked into the saved config, so the same generated
    // timetable can be printed for different years/semesters without
    // regenerating it. These feed straight into the printed title line,
    // e.g. "CLASS TIME-TABLE - ACADEMIC YEAR: 2025-26 -(ODD Semester)".
    const exportConfig = {
      ...config,
      academicYear: academicYear.trim() || undefined,
      semesterLabel: `${semester} Semester`,
    };
    try {
      if (zipMode) {
        await exportZip(format, exportConfig, result, selectedIds);
      } else {
        await exportTimetable(format, exportConfig, result, className, selectedIds);
      }
    } catch (e) {
      setError(e.message || 'Could not download that file. Is the backend server running?');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal export-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="export-modal-head">
          <div className="export-modal-icon">⬇️</div>
          <div>
            <h3>How would you like to download it?</h3>
            <p className="hint">Pick which departments/classes to include, then a format.</p>
          </div>
        </div>

        {departments.length > 0 && (
          <div className="field" style={{ marginBottom: 14 }}>
            <label>Departments &amp; classes to include</label>
            <div className="class-select-box">
              <div className="class-select-row select-all-row">
                <label>
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} />
                  <strong>Select all ({config.classes.length})</strong>
                </label>
              </div>
              {departments.map(([dept, classes]) => {
                const ids = classes.map(c => c.id);
                const allOn = ids.every(id => selected.has(id));
                const someOn = ids.some(id => selected.has(id));
                return (
                  <div key={dept} className="dept-select-group">
                    <div className="class-select-row dept-row">
                      <label>
                        <input
                          type="checkbox"
                          checked={allOn}
                          ref={el => { if (el) el.indeterminate = !allOn && someOn; }}
                          onChange={() => toggleDept(classes)}
                        />
                        <strong>{dept}</strong>
                      </label>
                    </div>
                    {classes.map(c => (
                      <div key={c.id} className="class-select-row class-row">
                        <label>
                          <input type="checkbox" checked={selected.has(c.id)} onChange={() => toggleClass(c.id)} />
                          {c.name}
                        </label>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="field" style={{ marginBottom: 14 }}>
          <label>
            <input type="checkbox" checked={zipMode} onChange={e => setZipMode(e.target.checked)} />
            {' '}Download as ZIP {'\u2014'} one file per department, instead of one combined file
          </label>
        </div>

        <div className="field" style={{ marginBottom: 14, display: 'flex', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <label>Academic Year</label>
            <input
              type="text"
              value={academicYear}
              onChange={e => setAcademicYear(e.target.value)}
              placeholder="e.g. 2025-26"
            />
          </div>
          <div style={{ flex: 1 }}>
            <label>Semester</label>
            <select value={semester} onChange={e => setSemester(e.target.value)}>
              <option value="ODD">ODD</option>
              <option value="EVEN">EVEN</option>
            </select>
          </div>
        </div>

        {!zipMode && FORMATS.some(f => f.id === 'csv') && (
          <div className="field" style={{ marginBottom: 14 }}>
            <label>Class (used for CSV export)</label>
            <select value={className} onChange={e => setClassName(e.target.value)}>
              {config.classes.map(c => <option key={c.id} value={c.name}>{c.name}{c.department ? ` (${c.department})` : ''}</option>)}
            </select>
          </div>
        )}

        <div className="format-grid">
          {FORMATS.map(f => (
            <button key={f.id} className="format-btn" disabled={!!busy} onClick={() => download(f.id)}>
              <div className="format-icon">{f.icon}</div>
              <div className="format-label">{f.label}</div>
              <div className="format-hint">{zipMode ? zipHint(f) : f.hint}</div>
              {busy === f.id && <div className="format-busy"><span className="spinner" /> Preparing...</div>}
            </button>
          ))}
          {!zipMode && (
            <button
              key={LAB_EXCEL_FORMAT.id}
              className="format-btn format-btn-wide"
              disabled={!!busy}
              onClick={() => download(LAB_EXCEL_FORMAT.id)}
            >
              <div className="format-icon">{LAB_EXCEL_FORMAT.icon}</div>
              <div className="format-label">{LAB_EXCEL_FORMAT.label}</div>
              <div className="format-hint">{LAB_EXCEL_FORMAT.hint}</div>
              {busy === LAB_EXCEL_FORMAT.id && <div className="format-busy"><span className="spinner" /> Preparing...</div>}
            </button>
          )}
        </div>
        {zipMode && (
          <p className="hint" style={{ marginTop: 10 }}>Lab View (Excel) is a single combined workbook, so it isn't available in ZIP mode - untick "Download as ZIP" above to use it.</p>
        )}

        {error && <div className="warning-box" style={{ marginTop: 14 }}>{error}</div>}

        <div style={{ marginTop: 18, textAlign: 'right' }}>
          <button className="btn ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
