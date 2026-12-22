import React from 'react';
import { DAY_NAMES, activityDayOf } from '../defaultState.js';

export default function WeekStructure({ config, setConfig }) {
  const update = (patch) => setConfig(c => ({ ...c, ...patch }));
  const activityDay = DAY_NAMES[activityDayOf(config.days)] || 'the last working day';

  return (
    <div className="panel">
      <div className="panel-head">
        <h2><span className="num">1</span>Week structure</h2>
      </div>
      <div className="panel-body grid2">
        <div className="field">
          <label htmlFor="maxPerDay">Max periods / subject / day</label>
          <input id="maxPerDay" type="number" min="1" value={config.maxPerDay}
            onChange={e => update({ maxPerDay: Number(e.target.value) || 1 })} />
          <div className="hint">
            Respected first for every subject. Only if a subject's total weekly hours genuinely can't fit
            inside this cap (e.g. 20 hrs/week for Placement with only {config.days.length} working days) does the generator
            raise the cap for that subject alone, as a last resort &mdash; always spreading the extra hours
            across its least-used days first, so no subject ends up piled onto one day. Faculty clashes are
            still never allowed, no matter what.
          </div>
        </div>

        <div className="field">
          <label htmlFor="startTime">College start time</label>
          <input id="startTime" type="time" value={config.startTime}
            onChange={e => update({ startTime: e.target.value })} />
        </div>

        <div className="field">
          <label htmlFor="periodLen">Period length (minutes)</label>
          <input id="periodLen" type="number" min="10" value={config.periodLen}
            onChange={e => update({ periodLen: Number(e.target.value) || 10 })} />
        </div>

        <div className="field span2">
          <div className="checkline">
            <input type="checkbox" id="recessOn" checked={config.recessOn} onChange={e => update({ recessOn: e.target.checked })} />
            <label htmlFor="recessOn">Break</label>
          </div>
          {config.recessOn && (
            <div className="subgrid">
              <div><label>After period #</label><input type="number" min="1" value={config.recessAfter} onChange={e => update({ recessAfter: Number(e.target.value) || 1 })} /></div>
              <div><label>Duration (min)</label><input type="number" min="5" value={config.recessLen} onChange={e => update({ recessLen: Number(e.target.value) || 5 })} /></div>
            </div>
          )}
        </div>

        <div className="field span2">
          <div className="checkline">
            <input type="checkbox" id="lunchOn" checked={config.lunchOn} onChange={e => update({ lunchOn: e.target.checked })} />
            <label htmlFor="lunchOn">Lunch break</label>
          </div>
          {config.lunchOn && (
            <div className="subgrid">
              <div><label>After period #</label><input type="number" min="1" value={config.lunchAfter} onChange={e => update({ lunchAfter: Number(e.target.value) || 1 })} /></div>
              <div><label>Duration (min)</label><input type="number" min="10" value={config.lunchLen} onChange={e => update({ lunchLen: Number(e.target.value) || 10 })} /></div>
            </div>
          )}
        </div>
                <div className="field span2">
          <div className="checkline">
            <input type="checkbox" id="break2On" checked={!!config.break2On} onChange={e => update({ break2On: e.target.checked })} />
            <label htmlFor="break2On">Break after lunch</label>
          </div>
          {config.break2On && (
            <div className="subgrid">
              <div><label>After period #</label><input type="number" min="1" value={config.break2After ?? 6} onChange={e => update({ break2After: Number(e.target.value) || 1 })} /></div>
              <div><label>Duration (min)</label><input type="number" min="5" value={config.break2Len ?? 15} onChange={e => update({ break2Len: Number(e.target.value) || 5 })} /></div>
            </div>
          )}
        </div>

        <div className="field span2">
          <div className="checkline">
            <input type="checkbox" id="reserveSat" checked={config.reserveSatActivities} onChange={e => update({ reserveSatActivities: e.target.checked })} />
            <label htmlFor="reserveSat">Reserve the last period of {activityDay} for combined activity period</label>
          </div>
          <div className="hint" style={{ paddingLeft: 24, marginBottom: 8 }}>
            Fills only the LAST (single) period of {activityDay} with all four of these combined into one
            slot. Only one hour total is set aside for all four activities together. When Saturday is a
            holiday this moves to the last working day by itself. After generating, you can move it to any
            other period in &ldquo;Edit &amp; swap periods&rdquo;.
          </div>
          {config.reserveSatActivities && (
            <div className="subgrid subgrid4">
              {config.satLabels.map((label, i) => (
                <div key={i}>
                  <label>Activity {i + 1} name</label>
                  <input type="text" value={label} onChange={e => {
                    const labels = [...config.satLabels]; labels[i] = e.target.value; update({ satLabels: labels });
                  }} />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="field span2 hint">
          <strong>Lab note:</strong> a continuous lab block prefers the END of the day - a 4-period lab on a
          7-period day tries periods 4,5,6,7 first. If that exact window isn't free (room or faculty busy),
          it automatically left-shifts one period at a time (3,4,5,6 then 2,3,4,5, etc) to find an open slot.
          Breaks inside a placed block are skipped/ignored, not treated as a boundary. Each department has
          its OWN separate 4 labs (CSE's Lab 1 and AIDS's Lab 1 are different rooms) - only classes within
          the same department compete for the same lab room, while faculty clashes are still checked across
          every department at once.
        </div>
      </div>
    </div>
  );
}
