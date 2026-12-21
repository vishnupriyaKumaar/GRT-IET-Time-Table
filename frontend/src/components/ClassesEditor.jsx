import React, { useState } from 'react';
import { newClass, newSubject, samplePresets, DEPARTMENTS, LAB_ROOMS } from '../defaultState.js';
import { glowColorFor } from '../classColors.js';

export default function ClassesEditor({ config, setConfig }) {
  // The department list now lives on config (see defaultState.js) so a
  // college can add a newly-started department without editing code.
  // Fall back to the built-in list for configs saved before this existed.
  const departments = (config.departments && config.departments.length) ? config.departments : DEPARTMENTS;
  const labRooms = (config.labRooms && config.labRooms.length) ? config.labRooms : LAB_ROOMS;
  const [newClassDept, setNewClassDept] = useState(departments[0]);
  const [deptFilter, setDeptFilter] = useState('All');
  const [newDeptName, setNewDeptName] = useState('');
  const [removeDeptName, setRemoveDeptName] = useState('');
  const [deptError, setDeptError] = useState('');
  const [newLabName, setNewLabName] = useState('');
  const [removeLabName, setRemoveLabName] = useState('');
  const [labError, setLabError] = useState('');

  const addDepartment = () => {
    const name = newDeptName.trim();
    if (!name) return;
    if (departments.some(d => d.toLowerCase() === name.toLowerCase())) {
      setDeptError(`"${name}" is already in the list.`);
      return;
    }
    setConfig(c => ({ ...c, departments: [...((c.departments && c.departments.length) ? c.departments : DEPARTMENTS), name] }));
    setNewClassDept(name);
    setNewDeptName('');
    setDeptError('');
  };

  // Removing a department that still has classes assigned would leave
  // those classes pointing at a department that no longer appears in any
  // dropdown, so this is blocked (with a clear reason) rather than
  // silently reassigning or deleting classes the user didn't ask to
  // touch. Move or delete those classes first, then the department can
  // go.
  const removeDepartment = () => {
    const name = removeDeptName || departments[0];
    if (!name) return;
    if (departments.length <= 1) {
      setDeptError('At least one department is required.');
      return;
    }
    const inUse = config.classes.some(cl => (cl.department || departments[0]) === name);
    if (inUse) {
      setDeptError(`Can't remove "${name}" - it still has classes assigned. Move or remove those classes first.`);
      return;
    }
    setConfig(c => ({ ...c, departments: ((c.departments && c.departments.length) ? c.departments : DEPARTMENTS).filter(d => d !== name) }));
    if (newClassDept === name) setNewClassDept(departments.find(d => d !== name) || '');
    setRemoveDeptName('');
    setDeptError('');
  };

  // Lab rooms are college-wide (see labRooms comment in defaultState.js) -
  // adding one here makes it available in every department's lab dropdown
  // at once, and removing one takes it away from all of them at once too.
  // Removing a room still assigned to some subject is blocked, same
  // reasoning as removeDepartment above.
  const addLab = () => {
    const name = newLabName.trim();
    if (!name) return;
    if (labRooms.some(r => r.toLowerCase() === name.toLowerCase())) {
      setLabError(`"${name}" is already in the list.`);
      return;
    }
    setConfig(c => ({ ...c, labRooms: [...((c.labRooms && c.labRooms.length) ? c.labRooms : LAB_ROOMS), name] }));
    setNewLabName('');
    setLabError('');
  };

  const removeLab = () => {
    const name = removeLabName || labRooms[0];
    if (!name) return;
    if (labRooms.length <= 1) {
      setLabError('At least one lab room is required.');
      return;
    }
    const inUse = config.classes.some(cl => cl.subjects.some(s => s.isLab && s.labRoom === name));
    if (inUse) {
      setLabError(`Can't remove "${name}" - some subject is still set to use it. Change those to "Any lab" (or a different lab) first.`);
      return;
    }
    setConfig(c => ({ ...c, labRooms: ((c.labRooms && c.labRooms.length) ? c.labRooms : LAB_ROOMS).filter(r => r !== name) }));
    setRemoveLabName('');
    setLabError('');
  };

  const addClass = () => setConfig(c => ({ ...c, classes: [...c.classes, newClass(`Class ${c.classes.length + 1}`, newClassDept)] }));
  const removeClass = (id) => setConfig(c => ({ ...c, classes: c.classes.filter(cl => cl.id !== id) }));
  const updateClass = (id, patch) => setConfig(c => ({ ...c, classes: c.classes.map(cl => cl.id === id ? { ...cl, ...patch } : cl) }));

  const addSubject = (classId) => setConfig(c => ({
    ...c, classes: c.classes.map(cl => cl.id === classId ? { ...cl, subjects: [...cl.subjects, newSubject()] } : cl)
  }));
  const removeSubject = (classId, subId) => setConfig(c => ({
    ...c, classes: c.classes.map(cl => cl.id === classId ? { ...cl, subjects: cl.subjects.filter(s => s.id !== subId) } : cl)
  }));
  const updateSubject = (classId, subId, patch) => setConfig(c => ({
    ...c, classes: c.classes.map(cl => cl.id === classId
      ? { ...cl, subjects: cl.subjects.map(s => s.id === subId ? { ...s, ...patch } : s) }
      : cl)
  }));

  const presets = samplePresets();
  const loadSample = (e) => {
    const key = e.target.value;
    if (!key) return;
    const preset = presets.find(p => p.key === key);
    // Keep the days / periods chosen in the Admin section.
    if (preset) setConfig(c => ({ ...preset.build(), days: c.days, periodsPerDay: c.periodsPerDay }));
    e.target.value = '';
  };

  // Departments actually present, in list order, so the filter
  // chips only show what's relevant instead of always all of them.
  const presentDepts = departments.filter(d => config.classes.some(cl => (cl.department || departments[0]) === d));
  const visibleClasses = deptFilter === 'All' ? config.classes : config.classes.filter(cl => (cl.department || departments[0]) === deptFilter);

  return (
    <div className="panel">
      <div className="panel-head">
        <h2><span className="num">2</span>Classes, subjects &amp; faculty</h2>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="add-dept-group" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              value={newDeptName}
              onChange={e => { setNewDeptName(e.target.value); setDeptError(''); }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addDepartment(); } }}
              placeholder="New department name…"
              title="Add a new department (e.g. a newly-started one at your college)"
              style={{ width: 170 }}
            />
            <button className="btn ghost" type="button" onClick={addDepartment} disabled={!newDeptName.trim()}>
              + Add department
            </button>
          </div>
          <div className="remove-dept-group" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select
              value={removeDeptName || departments[0]}
              onChange={e => { setRemoveDeptName(e.target.value); setDeptError(''); }}
              title="Department to remove"
              style={{ width: 130 }}
            >
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <button className="btn danger ghost" type="button" onClick={removeDepartment} disabled={departments.length <= 1}>
              − Remove department
            </button>
          </div>
          <div className="add-lab-group" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              value={newLabName}
              onChange={e => { setNewLabName(e.target.value); setLabError(''); }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addLab(); } }}
              placeholder="New lab room name…"
              title="Add a lab room, available to every department at once"
              style={{ width: 150 }}
            />
            <button className="btn ghost" type="button" onClick={addLab} disabled={!newLabName.trim()}>
              + Add LAB
            </button>
          </div>
          <div className="remove-lab-group" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <select
              value={removeLabName || labRooms[0]}
              onChange={e => { setRemoveLabName(e.target.value); setLabError(''); }}
              title="Lab room to remove (from every department at once)"
              style={{ width: 130 }}
            >
              {labRooms.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
            <button className="btn danger ghost" type="button" onClick={removeLab} disabled={labRooms.length <= 1}>
              − Delete LAB
            </button>
          </div>
          <select className="btn ghost" defaultValue="" onChange={loadSample} title="Load sample data">
            <option value="" disabled>Load sample data…</option>
            {presets.map(p => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
          <select value={newClassDept} onChange={e => setNewClassDept(e.target.value)} title="Department for the next new class">
            {departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <button className="btn" onClick={addClass}>+ Add class</button>
        </div>
        {(deptError || labError) && <div className="error-text" style={{ width: '100%', marginTop: 6 }}>{deptError || labError}</div>}
      </div>

      {presentDepts.length > 1 && (
        <div className="panel-body" style={{ paddingBottom: 0 }}>
          <div className="day-toggles" role="tablist" aria-label="Filter classes by department">
            <div className={'chip' + (deptFilter === 'All' ? ' on' : '')} onClick={() => setDeptFilter('All')}>All depts</div>
            {presentDepts.map(d => (
              <div key={d} className={'chip' + (deptFilter === d ? ' on' : '')} onClick={() => setDeptFilter(d)}>{d}</div>
            ))}
          </div>
        </div>
      )}

      <div className="panel-body">
        {config.classes.length === 0 && <div className="empty">No classes yet - click "Add class".</div>}
        {config.classes.length > 0 && visibleClasses.length === 0 && <div className="empty">No classes in this department yet.</div>}

        {visibleClasses.map((cls) => {
          const i = config.classes.findIndex(c => c.id === cls.id);
          return (
          <div className="class-card class-colored" style={{ '--class-color': glowColorFor(i) }} key={cls.id}>
            <div className="class-head">
              <span className="class-dot" aria-hidden="true"></span>
              <select
                value={cls.department || departments[0]}
                onChange={e => updateClass(cls.id, { department: e.target.value })}
                title="Department"
                style={{ maxWidth: 110, fontWeight: 700 }}
              >
                {departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
              <input className="class-name" value={cls.name} onChange={e => updateClass(cls.id, { name: e.target.value })} />
              <div style={{ flex: 1 }} />
              <button className="btn danger small" onClick={() => removeClass(cls.id)}>Remove class</button>
            </div>

            <div className="subj-wrap">
            <table className="subj-table">
              <thead>
                <tr>
                  <th>Sub code</th><th>Subject name</th><th className="hrs">Hrs/week</th>
                  <th>Faculty</th><th>Type</th><th className="col-cont">Continuous periods</th>
                  <th className="col-lab">Lab</th><th></th>
                </tr>
              </thead>
              <tbody>
                {cls.subjects.map(sub => (
                  <tr key={sub.id}>
                    <td><input value={sub.code} onChange={e => updateSubject(cls.id, sub.id, { code: e.target.value })} /></td>
                    <td><input value={sub.name} onChange={e => updateSubject(cls.id, sub.id, { name: e.target.value })} /></td>
                    <td className="hrs"><input type="number" min="0" value={sub.hours} onChange={e => updateSubject(cls.id, sub.id, { hours: Number(e.target.value) || 0 })} /></td>
                    <td><input value={sub.faculty} onChange={e => updateSubject(cls.id, sub.id, { faculty: e.target.value })} /></td>
                    <td>
                      <select value={sub.isLab ? 'lab' : 'theory'} onChange={e => updateSubject(cls.id, sub.id, { isLab: e.target.value === 'lab' })}>
                        <option value="theory">Theory</option>
                        <option value="lab">Lab</option>
                      </select>
                    </td>
                    <td className={sub.isLab ? '' : 'hidden-field'}>
                      <input type="number" min="1" disabled={!sub.isLab} value={sub.block}
                        onChange={e => updateSubject(cls.id, sub.id, { block: Number(e.target.value) || 1 })} />
                    </td>
                    <td className={sub.isLab ? '' : 'hidden-field'}>
                      <select disabled={!sub.isLab} value={sub.labRoom || ''}
                        onChange={e => updateSubject(cls.id, sub.id, { labRoom: e.target.value })}>
                        <option value="">Any lab</option>
                        {labRooms.map(r => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </td>
                    <td><button className="btn danger small" onClick={() => removeSubject(cls.id, sub.id)}>x</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <button className="btn ghost small" onClick={() => addSubject(cls.id)}>+ Add subject</button>
            {cls.subjects.filter(s => s.isLab).length >= 2 && (
              <div className="hint" style={{ marginTop: 4 }}>
                For a lab, Hrs/week is the time for ONE batch - the class automatically splits into Batch A /
                Batch B when two or more labs share the exact same Hrs/week, running them in parallel rooms and
                rotating who attends which each session, so every batch gets the full Hrs/week of every lab in
                that group (e.g. three labs all set to 4 hrs/week each end up with 4 hrs/week per batch, 8 hrs of
                real lab time total). A lab with no exact match at that Hrs/week runs on its own instead, using
                its own Hrs/week as a normal single-batch total. This happens on its own when you generate;
                there's nothing to set up here.
              </div>
            )}

            <div className="class-extra">
              <div className="field">
                <label>Library periods / week</label>
                <input type="number" min="0" value={cls.libraryHours} onChange={e => updateClass(cls.id, { libraryHours: Number(e.target.value) || 0 })} />
              </div>
              <div className="field">
                <label>Library in-charge (optional)</label>
                <input value={cls.libraryFaculty} onChange={e => updateClass(cls.id, { libraryFaculty: e.target.value })} />
              </div>
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}
