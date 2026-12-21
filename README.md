# GRT-OTC Timetable Generator — Vercel edition (single deployment)

One project, one Vercel deployment, one URL:

* the **React website** is built into `/dist` and served by Vercel,
* the **Express API** runs as a single Vercel Function (`api/index.js`),
* saved timetables live in **Firebase Firestore**.

No separate frontend / backend hosting. No Render needed.

## What's new: User Guidelines (gear icon)

* **⚙️ Gear icon (top-right)** opens the **User Guidelines** window: how to use the app, how to run it in
  VS Code, common fixes, and deploy/maintenance notes.
* The same window has **Download project ZIP** - the complete source code (no passwords or keys) stored in
  `backend/assets/downloads/GRT-TimeTable-FIXED.zip` and served through the login-protected
  `/api/guide/download` route. Replace that file whenever you want future downloads to be newer.
* `USER-GUIDE.md` has the same guide as plain text.

## What's new in this version

* **Opening animation, rebuilt as a movie-style intro** — a volcanic glow ignites and erupts, two
  chains swing in and pull taut, a skull rises out of the fire, "O", "T", "C" slam in one at a time
  with a crown settling above them, then a sword falls from above and drives home in a flash and a
  shockwave — and the real Team OTC crest (the gold dragon/crown/sword artwork) burns into view in
  its place. About 6 seconds, nothing to click or skip, plays every real page load.
  **Browser note:** browsers only allow audio once the page has been interacted with at least once.
  The app tries to play sound immediately, and if that's blocked, it quietly starts the same sound
  from the very first click/tap/key press anywhere on the page (nothing shown for this - it just
  catches up), so sound plays as reliably as a browser allows without needing any button.
* **"Recess" renamed to "Break"** everywhere it's shown — the settings checkbox, the on-screen
  timetable, and every Excel/PDF/Word export.
* **Lab View classes are colour-coded on screen too, not just in Excel** — the same six colours
  (Red, Yellow, Pink, Purple, Green, Blue) used in the Lab View Excel download now also appear in
  the app's own Lab View, with a colour-key legend above the grid, so a class is instantly
  recognisable and looks the same in both places.
* **Vercel-ready single deployment** (`vercel.json`, `api/index.js`, one `package.json`).
* **Change Password** — 🔑 button (top-right) → enter the current password, choose a new one.
* **Eye button** 👁 on every password box (login + change password) to show/hide what you type.
* **Delete, right next to Open** — in the Saved timetables dashboard, each row has an Open button and
  a red Delete button side by side. Delete asks you to confirm first, since it can't be undone.
* **Download window no longer runs off the screen** — it now scrolls internally on its own, so every
  format is reachable no matter how many departments/classes are listed above it.
* **Lab View (Excel) download** — a new button in the download window exports one workbook with a
  sheet per lab room, in the same branded layout as the Class View (logo, header, title bar,
  signatures). Each class gets its own fixed colour (Red, Yellow, Pink, Purple, Green, Blue,
  cycling for more than 6 classes) so it's obvious at a glance which class is using a lab at any
  time, with a colour-key legend at the bottom of each sheet.
* **Fixed: "I open the app, press anything, and land on the login page".**
  Cause: the login session lasted only 12 hours, but the app still opened normally with the old
  saved session — the very first button then failed and the page reloaded to the login screen.
  Now the session is checked *when the app opens*, sessions last 30 days and renew on every
  visit, and if a login ever does expire mid-work you see the login screen with a message
  **without losing the timetable you were editing** (the page is no longer reloaded).

---

## Deploy on Vercel (about 5 minutes)

### 1. Put the project on GitHub
Copy the contents of this folder into your existing repo folder (keep your `.git` folder),
then:
```
git add .
git commit -m "Vercel single deployment + change password"
git push
```
(`.gitignore` already keeps secrets and `node_modules` out of GitHub.)

### 2. Import into Vercel
Vercel dashboard → **Add New… → Project** → pick the repo → leave everything as detected
(Root Directory = the folder that contains `vercel.json`; the build settings come from
`vercel.json`, nothing to type).

### 3. Add Environment Variables (before clicking Deploy)

| Name | Value |
|---|---|
| `JWT_SECRET` | any long random text. Make one: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | your whole `serviceAccountKey.json` as **one line**. Put the key file in `backend/` and run `npm run firebase-env` to print it, then paste. |
| `APP_PASSWORD` | *(optional)* first password, default `grtcse@1234`. Change it inside the app after the first login. |

Firebase: in the Firebase console make sure **Firestore Database** is created (Native mode).

### 4. Deploy, then check
Open `https://YOUR-APP.vercel.app/api/health` — you should see
`{"ok":true,"checks":{"jwtSecret":true,"firebaseCredentials":true}}`.
Then open the site and log in.

Changed an environment variable later? Vercel → **Deployments → ⋯ → Redeploy**.

---

## Changing the password
Log in → **🔑 Change password** → current password, new password (min. 8 characters), confirm.

* The new password is stored **hashed** (scrypt + salt) in Firestore (`settings/auth`).
  After the first change, `APP_PASSWORD` is no longer used.
* You stay logged in on the device you changed it on; **other devices are asked to log in again**.
* **Forgot the new password?** In the Firebase console delete the document
  `settings → auth`; the app goes back to `APP_PASSWORD`.

## Run on your own computer
```
npm install
cp .env.example .env        # then fill it in (Windows: copy .env.example .env)
# put serviceAccountKey.json in backend/   (or fill FIREBASE_SERVICE_ACCOUNT_JSON)
npm run dev                 # open http://localhost:5173
```
`npm run build && npm start` serves the finished site + API together on http://localhost:5000.

## Project layout
```
api/index.js          Vercel Function entry (exports the Express app)
backend/app.js        Express app (routes, auth)         backend/server.js  local server only
backend/services/     password storage (credentials.js)  backend/routes/    auth + timetable API
backend/utils/        generator + Excel/PDF/Word/ZIP exporters
frontend/             React app (Vite)  ->  built into /dist
vercel.json           build + routing + function settings
```

## Troubleshooting
* **`/api/health` shows `jwtSecret:false`** → add `JWT_SECRET`, redeploy.
* **`firebaseCredentials:false`, or Save/Load/Change-password fail** → `FIREBASE_SERVICE_ACCOUNT_JSON`
  missing or not one line. Re-run `npm run firebase-env` and paste again.
* **Login says "Could not reach the database"** → Firestore not created, or the key belongs to another project.
* **Vercel asks *you* to log in when opening the URL** → that's Vercel "Deployment Protection" on a
  preview URL; use the production domain or turn it off in Project → Settings → Deployment Protection.
* **Big downloads** → files are streamed, so Vercel's 4.5 MB response limit doesn't apply. Uploaded
  logos are shrunk automatically so requests stay far below Vercel's 4.5 MB request limit.
