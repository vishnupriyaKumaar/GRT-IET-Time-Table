import React, { useEffect, useState } from 'react';
import { downloadProjectZip } from '../api.js';

const TABS = [
  { id: 'use', label: '📘 Using the app' },
  { id: 'vscode', label: '💻 Run in VS Code' },
  { id: 'fix', label: '🛠️ Problems & fixes' },
  { id: 'deploy', label: '🚀 Deploy & maintain' },
];

function UseTab() {
  return (
    <>
      <h4>1. Log in</h4>
      <p>Enter the app password. The first password is <code>APP_PASSWORD</code> from the <code>.env</code> file (see <code>.env.example</code>). Use <b>🔑 Change password</b> (top-right) to set your own. Sessions last 30 days.</p>

      <h4>Admin section (top of the page)</h4>
      <p>Choose <b>days per week</b> and <b>periods per day</b>, or tick individual working days. Then click <b>Generate timetable</b>. The default is Monday to Friday with 8 periods.</p>

      <h4>2. Branding (optional)</h4>
      <p>Upload your institute logo or switch the "(An Autonomous Institution)" line on or off. It appears on every download.</p>

      <h4>3. Week structure</h4>
      <ul>
        <li>Set the <b>max periods per subject per day</b>.</li>
        <li>Set the <b>college start time</b> and <b>period length</b>.</li>
        <li>Turn on <b>Break</b> and <b>Lunch break</b> and say after which period they come, and for how many minutes.</li>
        <li>Optionally reserve the last period of the last working day (Friday, or Saturday if it is a working day) for a combined activity period.</li>
      </ul>

      <h4>4. Classes, subjects &amp; faculty</h4>
      <p>Add each class, then its subjects, the faculty teaching them, periods per week, and labs. You can also set Library periods per week and a Library in-charge.</p>

      <h4>5. Generate</h4>
      <p>Click <b>Generate timetable</b>. The app builds a clash-free timetable (no teacher or lab in two places at once) and asks how you want to download it.</p>

      <h4>6. Check and edit</h4>
      <ul>
        <li><b>Generated timetable</b> shows the Class view, Faculty view and Lab view (lab classes are colour-coded).</li>
        <li><b>Edit &amp; swap periods</b> lets you move or swap periods by hand, including the activity period. Lab blocks stay locked.</li>
      </ul>

      <h4>7. Download</h4>
      <p>Click <b>Download</b> and choose Excel, PDF, Word or CSV. Pick the departments and classes to include; several at once come as a ZIP. A Lab View Excel file is also available.</p>

      <h4>8. Save and reopen</h4>
      <ul>
        <li><b>Save to database</b> stores the setup in Firebase and gives you an ID. Each saved timetable is compressed and limited to <b>100 KB</b> (a typical one uses only a few KB). Opening it rebuilds the timetable.</li>
        <li><b>📂 Saved timetables</b> lists everything saved. <b>Open</b> rebuilds it; the red <b>Delete</b> button asks before removing.</li>
      </ul>
    </>
  );
}

function VsCodeTab() {
  return (
    <>
      <h4>What you need first</h4>
      <ul>
        <li><b>Node.js 18 or newer</b> (LTS) from <code>nodejs.org</code>. Check with <code>node -v</code>.</li>
        <li><b>Visual Studio Code</b> from <code>code.visualstudio.com</code>.</li>
        <li>An internet connection (for <code>npm install</code> and for the database).</li>
        <li>A <b>Firebase project</b> with Firestore Database created (Native mode). Without it the app opens, but Save / Saved timetables / Change password will not work.</li>
      </ul>

      <h4>Step by step</h4>
      <ol>
        <li><b>Unzip</b> the downloaded <code>GRT-TimeTable-FIXED.zip</code>. You get a folder named <code>timetable-generator-mern</code>.</li>
        <li>In VS Code choose <b>File → Open Folder…</b> and select that folder (the one that contains <code>package.json</code>).</li>
        <li>Open the terminal: <b>Terminal → New Terminal</b> (shortcut <code>Ctrl + `</code>).</li>
        <li>Install the packages (once):
          <span className="guide-code">npm install</span>
        </li>
        <li>Create your settings file. Copy <code>.env.example</code> to <code>.env</code>:
          <span className="guide-code">{'Windows (Command Prompt):  copy .env.example .env\nWindows (PowerShell) / Mac / Linux:  cp .env.example .env'}</span>
          Open <code>.env</code> and fill in:
          <ul>
            <li><code>APP_PASSWORD</code> – the first login password.</li>
            <li><code>JWT_SECRET</code> – any long random text. Make one with:
              <span className="guide-code">{'node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"'}</span>
            </li>
            <li>Firebase – <b>either</b> save your key file as <code>backend/serviceAccountKey.json</code> (easiest on your own PC), <b>or</b> paste the whole key as one line into <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> (run <code>npm run firebase-env</code> to print that line).</li>
          </ul>
        </li>
        <li>Start the app:
          <span className="guide-code">npm run dev</span>
          Wait until you see the API and WEB lines, then open <code>http://localhost:5173</code> in your browser.
        </li>
        <li>Click once on the intro screen, log in, and you are ready.</li>
        <li>To stop: click the terminal and press <code>Ctrl + C</code>.</li>
      </ol>

      <h4>Other ways to run</h4>
      <ul>
        <li><b>Production style:</b> <code>npm run build</code> then <code>npm start</code>, and open <code>http://localhost:5000</code>.</li>
        <li><b>Windows double-click:</b> <code>RUN.bat</code> installs, builds and starts everything and opens the browser.</li>
      </ul>

      <div className="guide-note">
        <b>Keep secret:</b> never share or upload <code>.env</code> or <code>serviceAccountKey.json</code>. They are already listed in <code>.gitignore</code>, and the project ZIP deliberately does not contain them.
      </div>
    </>
  );
}

function FixTab() {
  return (
    <>
      <h4>"npm is not recognized" / "node is not recognized"</h4>
      <p>Node.js is not installed or the terminal was opened before installing it. Install Node LTS, then close and reopen VS Code.</p>

      <h4>Page opens but login says "Could not reach the server"</h4>
      <p>The API is not running. Stop everything with <code>Ctrl + C</code> and run <code>npm run dev</code> again. Make sure you opened <code>localhost:5173</code> in dev mode.</p>

      <h4>Login says "Could not reach the database"</h4>
      <p>Firestore is not created, or the Firebase key belongs to a different project. Check <code>serviceAccountKey.json</code> or <code>FIREBASE_SERVICE_ACCOUNT_JSON</code>. Open <code>http://localhost:5000/api/health</code> (or the port shown in the terminal); it should show <code>"firebaseCredentials":true</code>.</p>

      <h4>"Port is busy"</h4>
      <p>Another program is using port 5000 or 5173. Close the other copy of the app, or change <code>PORT</code> in <code>.env</code>. The production server tries the next ports by itself.</p>

      <h4>I forgot the password I set inside the app</h4>
      <p>In the Firebase console open Firestore → collection <code>settings</code> → delete the document <code>auth</code>. The app goes back to <code>APP_PASSWORD</code> from <code>.env</code>.</p>

      <h4>Sound does not play on the intro</h4>
      <p>Browsers only allow sound after one click. Click or press any key once on the page.</p>

      <h4>Packages broken or very old</h4>
      <p>Delete the <code>node_modules</code> folder and run <code>npm install</code> again.</p>
    </>
  );
}

function DeployTab() {
  return (
    <>
      <h4>Project layout</h4>
      <span className="guide-code">{`api/index.js          Vercel function entry (exports the Express app)
backend/app.js        Express app (routes + login check)
backend/server.js     Local server only
backend/routes/       auth, timetable, guide (ZIP download)
backend/utils/        generator, exporters, compactStore (100 KB limit)
backend/assets/       logos, and downloads/ (the project ZIP)
frontend/src/         React app (Vite) - built into /dist
vercel.json           Vercel build + routing settings`}</span>

      <h4>Deploy on Vercel (one project, one time)</h4>
      <p>Frontend and backend deploy together. Easiest: double-click <code>deploy-vercel.bat</code> (Windows) or run <code>bash deploy-vercel.sh</code> (Mac/Linux). Full steps: <code>DEPLOY-ONE-TIME.md</code>. Or use GitHub:</p>
      <ol>
        <li>Push the project to GitHub (<code>git add .</code>, <code>git commit</code>, <code>git push</code>).</li>
        <li>In Vercel: <b>Add New → Project</b>, pick the repo. Build settings come from <code>vercel.json</code>.</li>
        <li>Add the environment variables <code>JWT_SECRET</code>, <code>FIREBASE_SERVICE_ACCOUNT_JSON</code> and optionally <code>APP_PASSWORD</code>, then deploy.</li>
        <li>Check <code>https://YOUR-APP.vercel.app/api/health</code> shows both checks as <code>true</code>.</li>
        <li>After changing an environment variable later: Deployments → ⋯ → <b>Redeploy</b>.</li>
      </ol>

      <h4>Keeping the ZIP up to date</h4>
      <p>The downloadable ZIP lives at <code>backend/assets/downloads/GRT-TimeTable-FIXED.zip</code>. After you change the project, make a fresh ZIP of the folder (leave out <code>node_modules</code>, <code>dist</code>, <code>.env</code> and the key file), replace that file, commit and redeploy.</p>

      <h4>Long-term advice</h4>
      <ul>
        <li>Note the Node.js version used (currently 18 or newer). If a much newer Node ever breaks <code>npm install</code>, install Node 18 or 20 LTS.</li>
        <li>Keep a private copy of your Firebase key and <code>.env</code> somewhere safe, separate from the ZIP.</li>
        <li>The app adapts to phones, tablets and computers (iOS, Android/Pixel, macOS, Windows). On a phone use <b>Add to Home Screen</b> / <b>Install app</b>.</li>
        <li>Full details are also in <code>README.md</code>, <code>USER-GUIDE.md</code> and <code>DEPLOY-ONE-TIME.md</code> inside the ZIP.</li>
      </ul>
    </>
  );
}

export default function GuideModal({ open, onClose }) {
  const [tab, setTab] = useState('use');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) { setTab('use'); setBusy(false); setError(''); }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const download = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await downloadProjectZip();
    } catch (e) {
      // a "session expired" error swaps the whole screen to the login page
      setError(e.message || 'Could not download the ZIP.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal guide-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="guide-title"
        onClick={e => e.stopPropagation()}
      >
        <div className="guide-head">
          <h3 id="guide-title">⚙️ User Guidelines</h3>
          <button type="button" className="guide-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="guide-tabs" role="tablist">
          {TABS.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={'guide-tab' + (tab === t.id ? ' active' : '')}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="guide-body">
          {tab === 'use' && <UseTab />}
          {tab === 'vscode' && <VsCodeTab />}
          {tab === 'fix' && <FixTab />}
          {tab === 'deploy' && <DeployTab />}
        </div>

        <div className="guide-foot">
          <div className="grow">
            <b>Complete project (ZIP)</b>
            <div className="hint">Full source code for future use. Does not include passwords or keys.</div>
            {error && <div className="error-text" role="alert">{error}</div>}
          </div>
          <button type="button" className="btn primary" onClick={download} disabled={busy}>
            {busy ? 'Preparing…' : '⬇ Download project ZIP'}
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
