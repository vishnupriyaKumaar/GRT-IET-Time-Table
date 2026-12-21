# GRT-OTC Timetable Generator – User Guide

(The same guide is inside the app: click the **gear icon ⚙️** at the top right.)

## 1. Run it on your computer with VS Code

**You need:** Node.js 18+ (LTS, nodejs.org), Visual Studio Code, internet, and a Firebase project with Firestore created (Native mode).

1. Unzip `GRT-TimeTable-FIXED.zip` -> folder `timetable-generator-mern`.
2. VS Code -> **File -> Open Folder** -> pick that folder (the one with `package.json`).
3. **Terminal -> New Terminal**.
4. `npm install` (first time only).
5. Copy `.env.example` to `.env` (Windows CMD: `copy .env.example .env`, others: `cp .env.example .env`) and fill in:
   - `APP_PASSWORD` – first login password
   - `JWT_SECRET` – long random text: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
   - Firebase: save the key as `backend/serviceAccountKey.json`, **or** run `npm run firebase-env` and paste the one-line result into `FIREBASE_SERVICE_ACCOUNT_JSON`.
6. `npm run dev` -> open **http://localhost:5173**.
7. Stop with `Ctrl + C`.

Alternatives: `npm run build` then `npm start` (http://localhost:5000), or double-click `RUN.bat` on Windows.

## 2. Using the app

1. Log in (🔑 Change password is top-right).
2. Branding (optional): logo, "Autonomous Institution" line.
3. Admin section (top of the page): days per week, working days, periods per day. Default is Monday to Friday, 8 periods.
   Week structure: max periods per subject per day, start time, period length, Break, Lunch, activity period (last period of the last working day: Friday, or Saturday if it is a working day).
4. Classes, subjects & faculty: add classes, subjects, faculty, periods per week, labs, library.
5. **Generate timetable**.
6. Check Class / Faculty / Lab views; use **Edit & swap periods** for manual changes (the activity period can be swapped too; lab blocks are locked).
7. **Download** as Excel, PDF, Word or CSV (Lab View Excel too). Several classes come as a ZIP.
8. **Save to database** / **📂 Saved timetables** to reopen or delete later.

## 3. Common problems

| Problem | Fix |
|---|---|
| `npm`/`node` not recognized | Install Node LTS, reopen VS Code |
| "Could not reach the server" | Run `npm run dev` again; use localhost:5173 |
| "Could not reach the database" | Create Firestore; check the Firebase key; `/api/health` should show both checks `true` |
| Port busy | Close the other copy or change `PORT` in `.env` |
| Forgot the in-app password | Firebase console -> Firestore -> `settings` -> delete document `auth` |
| Broken packages | Delete `node_modules`, run `npm install` |

## 4. Deploy and maintain

- Vercel: push to GitHub, import the repo, set `JWT_SECRET`, `FIREBASE_SERVICE_ACCOUNT_JSON` (and optionally `APP_PASSWORD`), deploy, then check `/api/health`. See `README.md`.
- The downloadable project ZIP is stored at `backend/assets/downloads/GRT-TimeTable-FIXED.zip`. To update it, make a new ZIP of the project (without `node_modules`, `dist`, `.env`, `serviceAccountKey.json`), replace that file, commit, redeploy.
- Never share `.env` or `serviceAccountKey.json`.

## 5. Phones, tablets and computers

The app adapts to the screen on iPhone/iPad, Android/Pixel, macOS, Windows and Linux. Install it like an app:
Safari -> Share -> Add to Home Screen; Chrome -> menu -> Install app.

## 6. Storage and one-time deployment

- Each saved timetable stores only the compressed setup and is limited to 100 KB. Opening it rebuilds the timetable.
- Deploy frontend + backend as ONE Vercel project: run `deploy-vercel.bat` (Windows) or `bash deploy-vercel.sh`. See `DEPLOY-ONE-TIME.md`.
