import React, { useState, useEffect } from 'react';
import { glowColorFor, labColorForClass, classesInLabRoom } from '../classColors.js';
import { DEPARTMENTS } from '../defaultState.js';

function cellClass(cell) {
  if (!cell) return 'cell free';
  if (cell.activity) return 'cell activity';
  if (cell.pair) return 'cell lab pair';
  if (cell.lab) return 'cell lab';
  return 'cell';
}

/** A paired lab session - two lab subjects running at the same time, with
 * the class split into two batches that swap which one they attend each
 * session. Shown as two clearly separated halves, each badged with which
 * batch it's for, so it reads at a glance instead of looking like one
 * garbled cell. */
function PairCellContent({ cell }) {
  return (
    <div className="pair-wrap">
      {cell.parts.map((p, i) => (
        <div className="pair-half" key={i}>
          <div className={'batch-badge batch-' + p.batch}>Batch {p.batch}</div>
          <div className="tag">{p.code} \u00b7 Lab \u00b7 {p.room}</div>
          {p.name && <div className="subname">{p.name}</div>}
          {p.faculty && <div className="fac">{p.faculty}</div>}
        </div>
      ))}
    </div>
  );
}

function CellContent({ cell }) {
  if (!cell) return <span className="free-label">Free</span>;
  if (cell.pair) return <PairCellContent cell={cell} />;
  return (
    <div>
      <div className="tag">{cell.code}{cell.lab ? ` · Lab${cell.room ? ' · ' + cell.room : ''}` : ''}</div>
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

function ScheduleTable({ schedule, days, renderCell }) {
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
 * classes that appear in THAT room. */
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

export default function TimetableView({ config, result, schedule, facultyGrid, labGrid }) {
  const [deptFilter, setDeptFilter] = useState('All');
  const [tab, setTab] = useState(config.classes[0]?.id || null);
  const [view, setView] = useState('class'); // 'class' | 'faculty' | 'lab'
  const [facultyPick, setFacultyPick] = useState(Object.keys(facultyGrid || {})[0] || null);
  const [labPick, setLabPick] = useState(Object.keys(labGrid || {})[0] || null);

  // Derived straight from the classes themselves (in the order departments
  // were first seen) so a custom department the user added still shows up
  // here, not just the built-in 8.
  const presentDepts = [...new Set(config.classes.map(cl => cl.department || DEPARTMENTS[0]))];
  const deptClasses = deptFilter === 'All' ? config.classes : config.classes.filter(cl => (cl.department || DEPARTMENTS[0]) === deptFilter);

  // A freshly generated timetable can have different class ids or faculty
  // names than the one before it (e.g. after loading a sample, adding /
  // removing a class, or renaming faculty). If the previously-selected tab
  // no longer exists in the new data, fall back to the first valid one
  // instead of rendering with an id that isn't in `result.grids`, which
  // used to throw during render and blank out the whole page.
  useEffect(() => {
    const grids = result?.grids || {};
    if (!tab || !grids[tab] || !deptClasses.some(c => c.id === tab)) {
      setTab(deptClasses[0]?.id || null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, config.classes, deptFilter]);

  useEffect(() => {
    const names = Object.keys(facultyGrid || {});
    if (!facultyPick || !names.includes(facultyPick)) {
      setFacultyPick(names[0] || null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facultyGrid]);

  useEffect(() => {
    const names = Object.keys(labGrid || {});
    if (!labPick || !names.includes(labPick)) {
      setLabPick(names[0] || null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [labGrid]);

  const activeTab = (tab && result?.grids?.[tab]) ? tab : (deptClasses[0]?.id || null);
  const activeFacultyPick = (facultyPick && facultyGrid?.[facultyPick]) ? facultyPick : (Object.keys(facultyGrid || {})[0] || null);
  const activeLabPick = (labPick && labGrid?.[labPick]) ? labPick : (Object.keys(labGrid || {})[0] || null);

  return (
    <div className="panel">
      <div className="panel-head">
        <h2><span className="num">3</span>Generated timetable</h2>
        <div className="view-toggle">
          <button className={'btn small' + (view === 'class' ? ' active' : ' ghost')} onClick={() => setView('class')}>Class view</button>
          <button className={'btn small' + (view === 'faculty' ? ' active' : ' ghost')} onClick={() => setView('faculty')}>Faculty view</button>
          <button className={'btn small' + (view === 'lab' ? ' active' : ' ghost')} onClick={() => setView('lab')}>Lab view</button>
        </div>
      </div>

      <div className="panel-body">
        {result.unplacedTotal > 0 && (
          <div className="warning-box">
            <strong>{result.unplacedTotal} hour(s) could not be placed:</strong>
            <ul>
              {result.unplacedDetail.map((u, i) => (
                <li key={i}>{u.cls} - {u.sub}: {u.remaining} hour(s) short</li>
              ))}
            </ul>
          </div>
        )}

        {view === 'class' && (
          <>
            {presentDepts.length > 1 && (
              <div className="day-toggles" style={{ marginBottom: 12 }} role="tablist" aria-label="Filter by department">
                <div className={'chip' + (deptFilter === 'All' ? ' on' : '')} onClick={() => setDeptFilter('All')}>All depts</div>
                {presentDepts.map(d => (
                  <div key={d} className={'chip' + (deptFilter === d ? ' on' : '')} onClick={() => setDeptFilter(d)}>{d}</div>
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
                    onClick={() => setTab(c.id)}
                  >{c.name}{presentDepts.length > 1 && deptFilter === 'All' ? ` (${c.department})` : ''}</div>
                );
              })}
            </div>
            {activeTab && result?.grids?.[activeTab] && (
              <ScheduleTable
                schedule={schedule}
                days={config.days}
                renderCell={(day, col, i) => {
                  const cell = result.grids[activeTab]?.[day]?.[col.index];
                  return <td key={i} className={cellClass(cell)}><CellContent cell={cell} /></td>;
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
              <ScheduleTable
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
            <div className="hint" style={{ marginBottom: 10 }}>
              Each department has its own separate 4 labs (e.g. "CSE · Lab 1" and "AIDS · Lab 1" are different
              physical rooms) - this view confirms no two classes within the SAME department were ever
              double-booked into the same lab at the same time.
            </div>
            <div className="tabs">
              {Object.keys(labGrid || {}).length === 0 && <div className="hint">No lab subjects placed yet.</div>}
              {Object.keys(labGrid || {}).map(r => (
                <div key={r} className={'tab' + (activeLabPick === r ? ' active' : '')} onClick={() => setLabPick(r)}>{r}</div>
              ))}
            </div>
            {activeLabPick && labGrid?.[activeLabPick] && (
              <>
                <LabColorLegend config={config} labGrid={labGrid} room={activeLabPick} />
                <ScheduleTable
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
    </div>
  );
}
