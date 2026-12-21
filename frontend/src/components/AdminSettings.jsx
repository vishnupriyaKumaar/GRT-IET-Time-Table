import React from 'react';
import { ALL_DAYS, DAY_NAMES, activityDayOf } from '../defaultState.js';

const PERIOD_CHOICES = [4, 5, 6, 7, 8, 9, 10, 11, 12];

/**
 * Admin section at the top of the page: how many days per week and how many
 * periods per day the college runs. The generator, all views and every
 * download follow these two settings.
 */
export default function AdminSettings({ config, setConfig }) {
  const { days, periodsPerDay } = config;

  // "5 days" = Monday to Friday, "6 days" = Monday to Saturday, and so on.
  const setDayCount = (n) => setConfig(c => ({ ...c, days: ALL_DAYS.slice(0, n) }));

  // At least one working day always stays on.
  const toggleDay = (d) => setConfig(c => {
    const next = c.days.includes(d) ? c.days.filter(x => x !== d) : [...c.days, d];
    if (next.length === 0) return c;
    return { ...c, days: ALL_DAYS.filter(x => next.includes(x)) };
  });

  // A timetable saved earlier with an unusual count still shows its own value.
  const periodChoices = PERIOD_CHOICES.includes(periodsPerDay)
    ? PERIOD_CHOICES
    : [...PERIOD_CHOICES, periodsPerDay].sort((a, b) => a - b);

  const total = days.length * periodsPerDay;
  const activityDay = DAY_NAMES[activityDayOf(days)];

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>⚙️ Admin</h2>
      </div>
      <div className="panel-body grid2">
        <div className="field">
          <label htmlFor="daysPerWeek">Days per week</label>
          <select id="daysPerWeek" value={days.length} onChange={e => setDayCount(Number(e.target.value))}>
            {ALL_DAYS.map((d, i) => <option key={d} value={i + 1}>{i + 1} {i === 0 ? 'day' : 'days'}</option>)}
          </select>
        </div>

        <div className="field">
          <label htmlFor="periodsPerDay">Periods per day</label>
          <select id="periodsPerDay" value={periodsPerDay} onChange={e => setConfig(c => ({ ...c, periodsPerDay: Number(e.target.value) }))}>
            {periodChoices.map(n => <option key={n} value={n}>{n} periods</option>)}
          </select>
        </div>

        <div className="field span2">
          <label>Working days</label>
          <div className="day-toggles">
            {ALL_DAYS.map(d => (
              <div key={d} className={'chip' + (days.includes(d) ? ' on' : '')} onClick={() => toggleDay(d)}>{d}</div>
            ))}
          </div>
        </div>

        <div className="field span2 hint">
          {days.length} {days.length === 1 ? 'day' : 'days'} × {periodsPerDay} periods = <strong>{total} periods a week</strong> for each class.
          {config.reserveSatActivities && (
            <> The last period of {activityDay} is kept for activities, so {total - 1} are left for subjects and labs.</>
          )}
        </div>
      </div>
    </div>
  );
}
