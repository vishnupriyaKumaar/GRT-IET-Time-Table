# One-time deployment on Vercel (single project)

Frontend (React) and backend (Express API) are deployed **together as ONE Vercel project**:

- the React app is built into `/dist` and served as the website,
- the API lives in `api/index.js` and runs as one Vercel function (`/api/...`),
- the app calls `/api/...` on its own address, so there is nothing to connect or configure between the two.

## Before you start (5 minutes)

1. A free account at https://vercel.com
2. Node.js 18+ (LTS) from https://nodejs.org
3. A Firebase project with **Firestore Database** created (Native mode), and its service-account key
   (Firebase console -> Project settings -> Service accounts -> Generate new private key).

## Option A - upload with one command (no GitHub needed)

**Windows:** double-click `deploy-vercel.bat`
**macOS / Linux:** `bash deploy-vercel.sh`
(or in any terminal: `npm run deploy`)

The first time it asks you to log in to Vercel. Press **Enter** for every question
(use the defaults; framework = Other). It prints your live address, e.g. `https://your-app.vercel.app`.

## Option B - GitHub

1. Push the folder to a GitHub repository (`.env` and the key file are already excluded by `.gitignore`).
2. Vercel -> **Add New -> Project** -> pick the repo -> **Deploy** (all build settings are already in `vercel.json`).

## Environment variables (required - set once)

Vercel -> your project -> **Settings -> Environment Variables**, then **Redeploy**:

| Name | Value |
|---|---|
| `JWT_SECRET` | any long random text (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`) |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | the key as ONE line - run `npm run firebase-env` to print it |
| `APP_PASSWORD` | the first login password (you can change it later inside the app) |

## Check it worked

- Open `https://YOUR-APP.vercel.app/api/health` -> both checks should say `true`.
- Open `https://YOUR-APP.vercel.app` -> log in -> generate a timetable.

## Phones, tablets, computers

The same address works on iPhone/iPad (Safari), Android/Pixel (Chrome), macOS, Windows and Linux. The layout
adapts to the screen by itself. To install it like an app: Safari -> Share -> **Add to Home Screen**; Chrome
(Android/desktop) -> menu -> **Install app**.

## Storage limit

Each saved timetable stores only the compact setup (compressed) and is limited to **100 KB**. The generated grids
are rebuilt when you open it. A big custom logo is left out of the saved copy if it would pass the limit.

## Updating later

Change the code, then run the deploy file again (Option A) or `git push` (Option B). Replace
`backend/assets/downloads/GRT-TimeTable-FIXED.zip` with a fresh ZIP if you want the in-app download to be current.
