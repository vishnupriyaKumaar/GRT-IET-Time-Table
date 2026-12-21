import React, { useState, useEffect, useMemo } from 'react';
import { glowColorFor, labColorForClass, classesInLabRoom } from '../classColors.js';
import { DEPARTMENTS } from '../defaultState.js';
import { saveTimetable } from '../api.js';
import ExportModal from './ExportModal.jsx';
import {
  buildFacultyGridClient,
  buildLabGridClient,
  cloneGrids,
  wouldConflict,
  isLocked,
} from '../scheduleUtils.js';

function facultyNameAt(config, grids, day, period, facultyLower, excludeClassId, excludeDay, excludePeriod) {
  for (const c of config.classes) {
    if (c.id === excludeClassId && day === excludeDay && period === excludePeriod) continue;
    const cell = grids[c.id]?.[day]?.[period];
    if (!cell) continue;
    if (cell.pair) {
      const hit = cell.parts.find(p => (p.faculty || '').trim().toLowerCase() === facultyLower);
      if (hit) return { className: c.name, code: hit.code };
      continue;
    }
    if (!cell.faculty) continue;
    if (cell.faculty.trim().toLowerCase() === facultyLower) return { className: c.name, code: cell.code };
  }
  return null;
}

/** A paired lab session (two subjects, two batches, two rooms, running at
 * the same time) renders as two stacked halves with a "Batch A"/"Batch B"
 * badge on each, instead of the normal single-subject cell. */
function PairCellBody({ cell }) {
  return (
    <div className="pair-cell">
      {cell.parts.map((p, i) => (
        <div className="pair-half" key={i}>
          <div className="pair-batch-badge">Batch {p.batch}</div>
          <div className="tag">{p.code} \u00b7 Lab{p.room ? ' \u00b7 ' + p.room : ''}</div>
          {p.name && <div className="subname">{p.name}</div>}
          {p.faculty && <div className="fac">{p.faculty}</div>}
        </div>
      ))}
    </div>
  );
}

function CellBody({ cell }) {
  if (!cell) return <span className="free-label">Free</span>;
  if (cell.pair) return <PairCellBody cell={cell} />;
  return (
    <div>
      <div className="tag">{cell.code}{cell.lab ? ` \u00b7 Lab${cell.room ? ' \u00b7 ' + cell.room : ''}` : ''}</div>
      {cell.name && <div className="subname">{cell.name}</div>}
      {cell.faculty && <div className="fac">{cell.faculty}</div>}
    </div>
  );
}

function BreakCell({ col }) {
  return (
    <td className={'cell break ' + (col.label === 'Lunch' ? 'lunch' : 'recess')}>
      <div className="break-label">{col.label}</div>
    </td>
  );
}

function Grid({ schedule, days, renderCell }) {
  return (
    <div className="tt-scroll">
      <table className="tt">
        <thead>
          <tr>
            <th className="daylabel">Day</th>
            {schedule.map((col, i) => (
              <th key={i} className={col.type === 'break' ? 'break-head' : ''}>
                {col.label}<div className="ptime">{col.time}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {days.map(day => (
            <tr key={day}>
              <td className="daylabel">{day}</td>
              {schedule.map((col, i) => col.type === 'break'
                ? <BreakCell key={i} col={col} />
                : renderCell(day, col, i)
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The colour-key legend shown above a lab room's grid, listing only the
 * classes that appear in THAT room (same palette as the Lab View Excel
 * download, so a class is the same colour on screen and in the file). */
function LabColorLegend({ config, labGrid, room }) {
  const classes = classesInLabRoom(config, labGrid, room);
  if (classes.length === 0) return null;
  return (
    <div className="lab-color-legend">
      {classes.map(c => {
        const color = labColorForClass(config, c.name);
        return (
          <span key={c.id} className="lab-color-chip">
            <i style={{ background: color.bg }} />
            {c.name}
          </span>
        );
      })}
    </div>
  );
}

export default function EditableTimetable({ config, result, schedule }) {
  const [grids, setGrids] = useState(() => cloneGrids(result?.grids || {}));
  const [dirty, setDirty] = useState(false);
  const [selected, setSelected] = useState(null); // { day, period }
  const [deptFilter, setDeptFilter] = useState('All');
  const [tab, setTab] = useState(config.classes[0]?.id || null);
  const [view, setView] = useState('class');
  const [facultyPick, setFacultyPick] = useState(null);
  const [labPick, setLabPick] = useState(null);
  const [saveMsg, setSaveMsg] = useState('');
  const [saveBusy, setSaveBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Fresh edit surface every time a NEW timetable is generated or loaded
  // (a new `result` object reference), so old drag edits never bleed
  // into a freshly generated table.
  useEffect(() => {
    setGrids(cloneGrids(result?.grids || {}));
    setDirty(false);
    setSelected(null);
    setSaveMsg('');
  }, [result]);

  // Derived straight from the classes themselves so a custom department
  // the user added still shows up here, not just the built-in 8.
  const presentDepts = [...new Set(config.classes.map(cl => cl.department || DEPARTMENTS[0]))];
  const deptClasses = deptFilter === 'All' ? config.classes : config.classes.filter(cl => (cl.department || DEPARTMENTS[0]) === deptFilter);

  useEffect(() => {
    if (!tab || !grids[tab] || !deptClasses.some(c => c.id === tab)) {
      setTab(deptClasses[0]?.id || null);
      setSelected(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grids, config.classes, deptFilter]);

  const facultyGrid = useMemo(() => buildFacultyGridClient(config, grids), [config, grids]);
  const labGrid = useMemo(() => buildLabGridClient(config, grids), [config, grids]);

  useEffect(() => {
    const names = Object.keys(facultyGrid || {});
    if (!facultyPick || !names.includes(facultyPick)) setFacultyPick(names[0] || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facultyGrid]);

  useEffect(() => {
    const names = Object.keys(labGrid || {});
    if (!labPick || !names.includes(labPick)) setLabPick(names[0] || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labGrid]);

  if (!result || !grids) return null;

  const activeTab = (tab && grids[tab]) ? tab : (deptClasses[0]?.id || null);
  const activeFacultyPick = (facultyPick && facultyGrid?.[facultyPick]) ? facultyPick : (Object.keys(facultyGrid || {})[0] || null);
  const activeLabPick = (labPick && labGrid?.[labPick]) ? labPick : (Object.keys(labGrid || {})[0] || null);

  const cellAt = (clsId, day, period) => grids[clsId]?.[day]?.[period] ?? null;

  function classify(day, period) {
    const cell = cellAt(activeTab, day, period);
    if (selected && selected.day === day && selected.period === period) return 'source';
    if (isLocked(cell)) return 'locked';
    if (!selected) return cell ? 'normal' : 'empty';
    const srcCell = cellAt(activeTab, selected.day, selected.period);
    if (!srcCell) return cell ? 'normal' : 'empty';
    const srcFac = (srcCell.faculty || '').trim().toLowerCase();
    if (!cell) {
      const conflict = wouldConflict(config, grids, day, period, srcFac, [{ classId: activeTab, day: selected.day, period: selected.period }]);
      return conflict ? 'conflict' : 'free-target';
    }
    const tgtFac = (cell.faculty || '').trim().toLowerCase();
    const exclude = [
      { classId: activeTab, day: selected.day, period: selected.period },
      { classId: activeTab, day, period },
    ];
    const c1 = wouldConflict(config, grids, day, period, srcFac, exclude);
    const c2 = wouldConflict(config, grids, selected.day, selected.period, tgtFac, exclude);
    return (c1 || c2) ? 'conflict' : 'swap-target';
  }

  function conflictMessage(day, period) {
    const srcCell = cellAt(activeTab, selected.day, selected.period);
    const cell = cellAt(activeTab, day, period);
    const lines = [];
    if (srcCell?.faculty) {
      const srcFac = srcCell.faculty.trim().toLowerCase();
      const hit = facultyNameAt(config, grids, day, period, srcFac, activeTab, day, period);
      if (hit) lines.push(`${srcCell.faculty} already teaches ${hit.className} (${hit.code}) at that slot.`);
    }
    if (cell?.faculty) {
      const tgtFac = cell.faculty.trim().toLowerCase();
      const hit = facultyNameAt(config, grids, selected.day, selected.period, tgtFac, activeTab, selected.day, selected.period);
      if (hit) lines.push(`${cell.faculty} already teaches ${hit.className} (${hit.code}) at that slot.`);
    }
    if (lines.length === 0) lines.push('This would double-book a teacher who already has a class at that time.');
    return lines.join('\n') + '\n\nMove/swap anyway?';
  }

  function performSwap(day, period) {
    setGrids(prev => {
      const next = cloneGrids(prev);
      const row1 = next[activeTab][selected.day];
      const row2 = next[activeTab][day];
      const a = row1[selected.period];
      const b = row2[period];
      row1[selected.period] = b;
      row2[period] = a;
      return next;
    });
    setDirty(true);
    setSelected(null);
  }

  function handleCellClick(day, period) {
    if (view !== 'class') return;
    const status = classify(day, period);
    if (status === 'locked') {
      setSaveMsg('That period is a lab block and can\u2019t be moved here.');
      return;
    }
    if (status === 'source') { setSelected(null); return; }
    if (status === 'empty' || status === 'normal') {
      if (!selected) {
        if (!cellAt(activeTab, day, period)) return; // nothing to pick up from an empty cell
        setSelected({ day, period });
        setSaveMsg('');
      }
      return;
    }
    if (status === 'free-target' || status === 'swap-target') {
      performSwap(day, period);
      return;
    }
    if (status === 'conflict') {
      if (window.confirm(conflictMessage(day, period))) performSwap(day, period);
      return;
    }
  }

  function handleDragStart(e, day, period) {
    if (view !== 'class') return;
    const cell = cellAt(activeTab, day, period);
    if (!cell || isLocked(cell)) { e.preventDefault(); return; }
    setSelected({ day, period });
    setSaveMsg('');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `${day}|${period}`);
  }

  function handleDragOver(e, day, period) {
    if (view !== 'class' || !selected) return;
    const status = classify(day, period);
    if (status === 'locked') return;
    e.preventDefault();
  }

  function handleDrop(e, day, period) {
    e.preventDefault();
    if (view !== 'class' || !selected) return;
    if (selected.day === day && selected.period === period) return;
    const status = classify(day, period);
    if (status === 'locked') return;
    if (status === 'conflict') {
      if (window.confirm(conflictMessage(day, period))) performSwap(day, period);
      return;
    }
    performSwap(day, period);
  }

  const activeClass = config.classes.find(c => c.id === activeTab);

  const onReset = () => {
    setGrids(cloneGrids(result.grids));
    setDirty(false);
    setSelected(null);
    setSaveMsg('Reverted to the freshly generated timetable.');
  };

  const onSaveEdited = async () => {
    const defaultName = 'Edited timetable ' + new Date().toLocaleString();
    const name = window.prompt('Save this edited timetable as:', defaultName);
    if (!name) return;
    setSaveBusy(true);
    setSaveMsg('');
    try {
      const editedResult = { ...result, grids };
      const { id } = await saveTimetable(name, config, editedResult);
      setSaveMsg(`Saved! Find it in "Saved timetables" (ID: ${id}).`);
    } catch (e) {
      setSaveMsg(`Could not save: ${e.message || 'the database could not be reached.'}`);
    } finally {
      setSaveBusy(false);
    }
  };

  const editedResultForExport = { ...result, grids };

  return (
    <div className="panel">
      <div className="panel-head">
        <h2><span className="num">4</span>Edit &amp; swap periods</h2>
        <div className="view-toggle">
          <button className={'btn small' + (view === 'class' ? ' active' : ' ghost')} onClick={() => { setView('class'); setSelected(null); }}>Class view (editable)</button>
          <button className={'btn small' + (view === 'faculty' ? ' active' : ' ghost')} onClick={() => { setView('faculty'); setSelected(null); }}>Faculty view</button>
          <button className={'btn small' + (view === 'lab' ? ' active' : ' ghost')} onClick={() => { setView('lab'); setSelected(null); }}>Lab view</button>
        </div>
      </div>

      <div className="panel-body">
        <p className="hint" style={{ marginBottom: 14 }}>
          Click (or drag) a period below to pick it up, then click the spot you want it in.
          Green means the teacher is free there. Amber means it will swap places with what's already
          there. Red means it would double-book that teacher elsewhere &mdash; you'll be asked to confirm.
          The last-day activity period (Sports / Club / Counsellor / Library) can be swapped too.
          Lab blocks are locked and can't be moved.
        </p>

        <div className="edit-toolbar">
          <button className="btn ghost small" onClick={onReset} disabled={!dirty}>Reset to generated</button>
          <button className="btn small" onClick={onSaveEdited} disabled={saveBusy}>{saveBusy ? 'Saving…' : 'Save edited version'}</button>
          <button className="btn ghost small" onClick={() => setExportOpen(true)}>Download edited</button>
          {dirty && <span className="dirty-badge">Unsaved changes</span>}
          {saveMsg && <span className="hint">{saveMsg}</span>}
        </div>

        {view === 'class' && (
          <div className="legend">
            <span className="legend-item"><i className="dot dot-selected" /> Selected</span>
            <span className="legend-item"><i className="dot dot-free" /> Free &amp; teacher available</span>
            <span className="legend-item"><i className="dot dot-swap" /> Occupied &mdash; safe swap</span>
            <span className="legend-item"><i className="dot dot-conflict" /> Would double-book teacher</span>
            <span className="legend-item"><i className="dot dot-locked" /> Locked (lab)</span>
          </div>
        )}

        {view === 'class' && (
          <>
            {presentDepts.length > 1 && (
              <div className="day-toggles" style={{ marginBottom: 12 }} role="tablist" aria-label="Filter by department">
                <div className={'chip' + (deptFilter === 'All' ? ' on' : '')} onClick={() => { setDeptFilter('All'); setSelected(null); }}>All depts</div>
                {presentDepts.map(d => (
                  <div key={d} className={'chip' + (deptFilter === d ? ' on' : '')} onClick={() => { setDeptFilter(d); setSelected(null); }}>{d}</div>
                ))}
              </div>
            )}
            <div className="tabs">
              {deptClasses.map((c) => {
                const i = config.classes.findIndex(x => x.id === c.id);
                return (
                  <div
                    key={c.id}
                    className={'tab tab-colored' + (activeTab === c.id ? ' active' : '')}
                    style={{ '--tab-color': glowColorFor(i) }}
                    onClick={() => { setTab(c.id); setSelected(null); }}
                  >{c.name}{presentDepts.length > 1 && deptFilter === 'All' ? ` (${c.department})` : ''}</div>
                );
              })}
            </div>
            {activeClass && (
              <Grid
                schedule={schedule}
                days={config.days}
                renderCell={(day, col, i) => {
                  const period = col.index;
                  const cell = cellAt(activeTab, day, period);
                  const status = classify(day, period);
                  const baseClass = !cell ? 'cell free' : (cell.activity ? 'cell activity' : (cell.pair ? 'cell lab pair' : (cell.lab ? 'cell lab' : 'cell')));
                  const statusClass = {
                    source: ' edit-selected',
                    locked: ' edit-locked',
                    'free-target': selected ? ' edit-target-free' : '',
                    'swap-target': selected ? ' edit-target-swap' : '',
                    conflict: selected ? ' edit-target-conflict' : '',
                    normal: '',
                    empty: '',
                  }[status] || '';
                  const draggableFlag = !!cell && !isLocked(cell);
                  return (
                    <td
                      key={i}
                      className={baseClass + statusClass + ' edit-cell'}
                      draggable={draggableFlag}
                      onClick={() => handleCellClick(day, period)}
                      onDragStart={(e) => handleDragStart(e, day, period)}
                      onDragOver={(e) => handleDragOver(e, day, period)}
                      onDrop={(e) => handleDrop(e, day, period)}
                    >
                      <CellBody cell={cell} />
                    </td>
                  );
                }}
              />
            )}
          </>
        )}

        {view === 'faculty' && (
          <>
            <div className="tabs">
              {Object.keys(facultyGrid || {}).length === 0 && <div className="hint">No faculty names entered yet.</div>}
              {Object.keys(facultyGrid || {}).map(f => (
                <div key={f} className={'tab' + (activeFacultyPick === f ? ' active' : '')} onClick={() => setFacultyPick(f)}>{f}</div>
              ))}
            </div>
            {activeFacultyPick && facultyGrid?.[activeFacultyPick] && (
              <Grid
                schedule={schedule}
                days={config.days}
                renderCell={(day, col, i) => {
                  const cell = (facultyGrid[activeFacultyPick]?.[day] || [])[col.index];
                  return (
                    <td key={i} className={cell ? 'cell' : 'cell free'}>
                      {cell ? <div><div className="tag">{cell.code}</div><div className="subname">{cell.cls}</div></div> : <span className="free-label">Free</span>}
                    </td>
                  );
                }}
              />
            )}
          </>
        )}

        {view === 'lab' && (
          <>
            <div className="tabs">
              {Object.keys(labGrid || {}).length === 0 && <div className="hint">No lab subjects placed yet.</div>}
              {Object.keys(labGrid || {}).map(r => (
                <div key={r} className={'tab' + (activeLabPick === r ? ' active' : '')} onClick={() => setLabPick(r)}>{r}</div>
              ))}
            </div>
            {activeLabPick && labGrid?.[activeLabPick] && (
              <>
                <LabColorLegend config={config} labGrid={labGrid} room={activeLabPick} />
                <Grid
                  schedule={schedule}
                  days={config.days}
                  renderCell={(day, col, i) => {
                    const cell = (labGrid[activeLabPick]?.[day] || [])[col.index];
                    const color = cell ? labColorForClass(config, cell.cls) : null;
                    return (
                      <td
                        key={i}
                        className={cell ? 'cell lab' : 'cell free'}
                        style={color ? { background: color.bg, borderColor: color.bg } : undefined}
                      >
                        {cell ? (
                          <div>
                            <div className="tag" style={color ? { color: color.fg } : undefined}>{cell.code}</div>
                            <div className="subname" style={color ? { color: color.fg, opacity: .92 } : undefined}>{cell.cls}{cell.dept ? ` (${cell.dept})` : ''}</div>
                            {cell.faculty && <div className="fac" style={color ? { color: color.fg, opacity: .85 } : undefined}>{cell.faculty}</div>}
                          </div>
                        ) : <span className="free-label">Free</span>}
                      </td>
                    );
                  }}
                />
              </>
            )}
          </>
        )}
      </div>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        config={config}
        result={editedResultForExport}
      />
    </div>
  );
}
