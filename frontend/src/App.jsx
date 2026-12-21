import React, { useEffect, useMemo, useState } from 'react';
import IntroSplash from './components/IntroSplash.jsx';
import AdminSettings from './components/AdminSettings.jsx';
import WeekStructure from './components/WeekStructure.jsx';
import ClassesEditor from './components/ClassesEditor.jsx';
import BrandSettings from './components/BrandSettings.jsx';
import TimetableView from './components/TimetableView.jsx';
import EditableTimetable from './components/EditableTimetable.jsx';
import ExportModal from './components/ExportModal.jsx';
import SavedDashboard from './components/SavedDashboard.jsx';
import Login from './components/Login.jsx';
import ChangePasswordModal from './components/ChangePasswordModal.jsx';
import GuideModal from './components/GuideModal.jsx';
import Footer from './components/Footer.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import { defaultConfig } from './defaultState.js';
import { generateTimetable, saveTimetable } from './api.js';
import { getToken, logout, verifySession, onSessionExpired } from './auth.js';

export default function App() {
  const [authed, setAuthed] = useState(() => !!getToken());
  // While a saved login is being re-checked with the server we show a short
  // "Checking your session" screen instead of the app, so an expired login is
  // caught up front rather than on the first button you press.
  const [checkingSession, setCheckingSession] = useState(() => !!getToken());
  // Shown once, the moment the page loads (not on every login/logout, since
  // those don't remount App) - purely decorative, on top of whatever screen
  // is underneath, so nothing else has to wait for it.
  const [introDone, setIntroDone] = useState(false);
  const splash = !introDone ? <IntroSplash onDone={() => setIntroDone(true)} /> : null;
  const [loginNotice, setLoginNotice] = useState('');
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [config, setConfig] = useState(defaultConfig());
  const [output, setOutput] = useState(null); // { result, schedule, facultyGrid }
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [saveMsg, setSaveMsg] = useState('');
  const [dashboardOpen, setDashboardOpen] = useState(false);
  const [justSavedId, setJustSavedId] = useState('');

  // Re-check the saved login once, when the page opens.
  useEffect(() => {
    if (!checkingSession) return undefined;
    let cancelled = false;
    verifySession().then(({ status, message }) => {
      if (cancelled) return;
      if (status === 'invalid') {
        setAuthed(false);
        setLoginNotice(message || 'Your session has expired. Please log in again.');
      }
      setCheckingSession(false);
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // If the server ever says the session is no longer valid while the app is in
  // use, show the login screen - the page is NOT reloaded, so the timetable
  // being worked on stays exactly as it was and is still there after login.
  useEffect(() => onSessionExpired((message) => {
    setPasswordOpen(false);
    setGuideOpen(false);
    setExportOpen(false);
    setDashboardOpen(false);
    setAuthed(false);
    setLoginNotice((message || 'Your session expired. Please log in again.') + ' Your work on this page has been kept.');
  }), []);

  const onGenerate = async () => {
    setLoading(true);
    setError('');
    setSaveMsg('');
    try {
      const data = await generateTimetable(config);
      setOutput({ ...data, days: config.days, periodsPerDay: config.periodsPerDay });
      setExportOpen(true); // ask the user how they'd like to download it, right after generating
    } catch (e) {
      setError(e.message || 'Could not generate the timetable. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const onSave = async () => {
    if (!output) return;
    try {
      const { id, sizeBytes, logoDropped } = await saveTimetable('Timetable ' + new Date().toLocaleString(), config);
      setJustSavedId(id);
      const used = sizeBytes ? ` Used ${Math.max(1, Math.round(sizeBytes / 1024))} KB of the 100 KB limit.` : '';
      const logoNote = logoDropped ? ' Your custom logo was too big to store, so it was left out (the default crest will be used when you open it).' : '';
      setSaveMsg(`Saved! Find it anytime by clicking "Saved timetables" below (ID: ${id}).${used}${logoNote}`);
    } catch (e) {
      setSaveMsg(`Could not save: ${e.message || 'the database could not be reached (check the Firebase settings on the server).'}`);
    }
  };

  const onLoadSaved = async (doc) => {
    setLoading(true);
    setError('');
    setSaveMsg('');
    try {
      setConfig({ ...defaultConfig(), ...doc.config });
      const data = await generateTimetable(doc.config);
      setOutput({ ...data, days: doc.config.days, periodsPerDay: doc.config.periodsPerDay });
      setDashboardOpen(false);
    } catch (e) {
      setError(e.message || 'Loaded the saved setup, but could not rebuild the timetable. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // The timetable on screen keeps the days / periods it was generated with, so
  // changing the Admin section never mixes a new week shape with old periods.
  // The new shape applies on the next "Generate timetable".
  const viewConfig = useMemo(
    () => (output ? { ...config, days: output.days, periodsPerDay: output.periodsPerDay } : config),
    [config, output]
  );
  const weekChanged = !!output
    && (output.periodsPerDay !== config.periodsPerDay || output.days.join() !== config.days.join());

  const onLogout = () => {
    logout();
    setLoginNotice('');
    setPasswordOpen(false);
    setAuthed(false);
  };

  const onLoggedIn = () => {
    setLoginNotice('');
    setError('');
    setSaveMsg('');
    setAuthed(true);
  };

  if (authed && checkingSession) {
    return <>{splash}<div className="login-screen"><div className="session-check">Checking your session…</div></div></>;
  }

  if (!authed) {
    return <>{splash}<Login onSuccess={onLoggedIn} notice={loginNotice} /></>;
  }

  return (
    <>
      {splash}
      <div className="wrap">
      <div className="session-actions">
        <button className="btn password-btn" onClick={() => setPasswordOpen(true)} title="Change the app password">🔑 Change password</button>
        <button className="btn logout-btn" onClick={onLogout} title="Log out">🔒 Log out</button>
        <button className="btn gear-btn" onClick={() => setGuideOpen(true)} title="User guidelines" aria-label="Open user guidelines">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
          </svg>
        </button>
      </div>
      <header className="top">
        <div className="brand-row">
          <div className={'brand-badge' + (config.brand?.logoDataUrl ? ' custom-logo' : '')}>
            {config.brand?.logoDataUrl ? (
              // A custom logo was uploaded from the Branding panel - it
              // fully replaces the badge (it's expected to already contain
              // the institute name/wordmark baked in, like the college's
              // own letterhead logo), so no separate text is layered on.
              <img
                src={config.brand.logoDataUrl}
                alt="Institute logo"
                className="brand-logo brand-logo-custom"
              />
            ) : (
              <>
                <img
                  src="/brand/dept-crest-logo.png"
                  alt="GRT Institute of Engineering and Technology, Tiruttani"
                  className="brand-logo"
                />
                <div className="brand-badge-text">
                  <span className="brand-name">GRT Institute of Engineering and Technology, Tiruttani</span>
                  {config.brand?.showAutonomousLine && <span className="brand-sub">(An Autonomous Institution)</span>}
                </div>
              </>
            )}
          </div>
        </div>
        <div className="eyebrow">
          <img src="/brand/otc-logo-green-v3.png" alt="Team OTC" className="eyebrow-logo" />
          MADE BY THE TEAM OTC
        </div>
        <h1>Timetable Generator</h1>
        <p>Set up your week, add classes and subjects, then generate a clash-free timetable and download it as Excel, PDF, or Word.</p>
      </header>

      <main>
        <AdminSettings config={config} setConfig={setConfig} />
        <BrandSettings config={config} setConfig={setConfig} />
        <WeekStructure config={config} setConfig={setConfig} />
        <ClassesEditor config={config} setConfig={setConfig} />

        <div className="generate-bar">
          <button className="btn primary large" onClick={onGenerate} disabled={loading}>
            {loading ? 'Generating…' : 'Generate timetable'}
          </button>
          {output && (
            <>
              <button className="btn" onClick={() => setExportOpen(true)}>Download</button>
              <button className="btn ghost" onClick={onSave}>Save to database</button>
            </>
          )}
          <button className="btn ghost" onClick={() => setDashboardOpen(true)}>
            📂 Saved timetables
          </button>
          {weekChanged && <span className="error-text">Days or periods changed. Click Generate timetable to apply them.</span>}
          {error && <span className="error-text">{error}</span>}
          {saveMsg && <span className="hint">{saveMsg}</span>}
        </div>

        {output && (
          <ErrorBoundary key={JSON.stringify(config.classes.map(c => c.id))} onReset={() => setOutput(null)}>
            <TimetableView
              config={viewConfig}
              result={output.result}
              schedule={output.schedule}
              facultyGrid={output.facultyGrid}
              labGrid={output.labGrid}
            />
          </ErrorBoundary>
        )}

        {output && (
          <ErrorBoundary onReset={() => {}}>
            <EditableTimetable
              config={viewConfig}
              result={output.result}
              schedule={output.schedule}
            />
          </ErrorBoundary>
        )}
      </main>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        config={viewConfig}
        result={output?.result}
      />

      <ChangePasswordModal
        open={passwordOpen}
        onClose={() => setPasswordOpen(false)}
      />

      <GuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
      />

      <SavedDashboard
        open={dashboardOpen}
        onClose={() => setDashboardOpen(false)}
        onLoad={onLoadSaved}
        justSavedId={justSavedId}
      />

      <Footer />
      </div>
    </>
  );
}
