# Workout Tracker

A family workout tracker that runs as an app on your phone's home screen. Each person signs in and keeps their own private log of:

- **A plan for each person**: where they work out (full gym, dumbbells at home, or bodyweight only), which program (full body, gym split, home A/B, or pick as you go), and which days. Workouts are built from that, and any exercise can be swapped for another that fits their equipment. Swaps are remembered.
- **Pick a muscle**: tap Chest, Back, Shoulders, Arms, Legs, Core or Full body for a one-off workout that fits your equipment
- **A weekly schedule**: today's workout, a Monday-to-Sunday strip of planned and done days, and a catch-up note when you fall behind
- Sets, reps, weight, rest timer and "last time" suggestions on every exercise
- **Run/walk** sessions, with a beginner interval timer that beeps at each switch
- **Body weight** and waist measurements, with trends
- **Progress** charts per exercise, a weekly goal (one session per planned day) with streaks, effort and notes, and an easy-week reminder

It is a plain static website (HTML, CSS and JavaScript, no build step) hosted free on **GitHub Pages**. **Firebase** provides sign-in and the database, also free. Workouts save on the phone first and sync when there's signal, so it works in a gym with no service.

---

## How it fits together

```
index.html             page shell
css/app.css            all styles (light and dark)
js/config.js           <- the only file you edit to connect Firebase
js/plan.js             exercise library, workouts, programs and run plan (add exercises here)
js/app.js              screens and logic
js/backend.js          Firebase sign-in, family list, cloud storage
js/store-local.js      device-only storage used when Firebase isn't set up
js/util.js             helpers
js/vendor/firebase.js  Firebase SDK, bundled locally (see "Updating the Firebase SDK")
sw.js                  offline support
manifest.webmanifest   home-screen app settings
icons/                 app icons
firestore.rules        database security rules (who can read and write what)
tests/                 security rule tests
tools/vendor-build/    script that produces js/vendor/firebase.js
```

**Who can see what**

- Nobody can read or write anything until they have signed in **and** verified their email.
- The **family admin** (you) adds people's emails to a family list from inside the app.
- Each person can only read and write **their own** data. The admin can't see family members' logs either.
- Someone who isn't on the list can create a login, but sees an "ask the admin to add you" screen and can't store anything.

These rules run on Google's servers (`firestore.rules`), not in the page, so they can't be bypassed by editing the website. `tests/rules.test.mjs` checks 21 cases, including that people can't read each other's data and that removed members lose access.

---

## One-time setup (about 20 minutes)

### 1. Create the Firebase project

1. Go to <https://console.firebase.google.com> and sign in with your **personal** Google account.
2. **Create a project**. Google Analytics isn't needed, so you can turn it off. Stay on the free **Spark** plan; no card is required.

### 2. Turn on email sign-in

**Build > Authentication > Get started > Sign-in method > Email/Password > Enable** (leave "Email link" off) **> Save**.

### 3. Create the database

**Build > Firestore Database > Create database**

- **Location:** `us-east1` (South Carolina) is closest to NC. *You can't change the location later.*
- **Security:** start in **production mode**. Everything is locked until step 4.

### 4. Publish the security rules

1. In this repo, open `firestore.rules` and replace `you@example.com` with **your** email, in lowercase.
2. In the console, go to **Firestore Database > Rules**, paste the whole file, and click **Publish**.

### 5. Connect the app

1. **Project settings** (gear icon) **> General > Your apps > Web (`</>`)**. Give it a nickname and skip Firebase Hosting.
2. Copy the `firebaseConfig` values into `js/config.js`:

```js
export const FIREBASE_CONFIG = {
  apiKey: 'AIza...',
  authDomain: 'your-project.firebaseapp.com',
  projectId: 'your-project',
  appId: '1:123:web:abc'
};
export const OWNER_EMAIL = 'you@personal-email.com';   // same as in firestore.rules, lowercase
```

> These values are **not secrets**. Firebase web config is designed to be public; the rules from step 4 protect the data. Never commit a *service account* key (a JSON file with `"private_key"`) to this repo.

### 6. Publish on GitHub Pages

1. Push this folder to a repository on your **personal** GitHub account.
2. In the repository, go to **Settings > Pages > Build and deployment**: Source **Deploy from a branch**, Branch **main**, folder **/ (root)**, then **Save**.
3. After a minute or so it's live at `https://<your-username>.github.io/<repo-name>/`.

> Free GitHub Pages needs a **public** repository. That's fine for the code, since everyone's workout data lives in Firebase, not in the repo. But your admin email in `firestore.rules` and `config.js` will be publicly visible. If that bothers you, use an email you don't mind sharing, or a private repo (Pages on private repos needs GitHub Pro).

### 7. Allow your site to sign people in

Firebase console **> Authentication > Settings > Authorized domains > Add domain >** `<your-username>.github.io`

### 8. Recommended: lock the API key to your site

This stops anyone else from using your project's key on their own website.

1. Go to <https://console.cloud.google.com/apis/credentials> and pick your Firebase project at the top.
2. Open **Browser key (auto created by Firebase)**.
3. **Application restrictions > Websites**, then add:
   - `https://<your-username>.github.io/*`
   - `https://<your-project-id>.firebaseapp.com/*` (needed for the verify-email and password-reset pages)
   - `http://localhost/*` (only if you'll test locally)
4. **Save**. It can take a few minutes to apply.

### 9. Put it on your iPhone

1. Open your site in **Safari**.
2. Tap **Share > Add to Home Screen > Add**.
3. Open it from the home-screen icon and **create your account** there. The home-screen app keeps its own sign-in, separate from Safari.
4. Tap the verify link in the email, then go back to the app and tap **I've verified**.

You're the admin as soon as you verify, because your email matches `OWNER_EMAIL`.

---

## Adding family members

1. In the app, tap your initial (top right) **> Family > Add an email**.
2. Send them the site link. They add it to their home screen, tap **Create an account** with that exact email, and verify it.

Removing someone from the list cuts off their access right away. Their data stays in the database in case you add them back.

Each person needs their own email address, and the verification link has to reach it.

## Moving your data from the Claude version

In the old Claude version, go to **Progress > Export JSON**. In this app, open the account menu **> Import backup** and pick that file. Importing adds to your log and replaces any entry with the same date. It never deletes anything.

Use **Export backup** occasionally to keep a copy of your own.

---

## Making changes

Everything is plain files, so edit, commit and push. GitHub Pages updates in about a minute.

- **Add an exercise:** add a line to `LIB` in `js/plan.js` with its muscle groups (`m`, main one first) and equipment (`eq`: `gym`, `db` or `bw`). It shows up automatically in "Pick a muscle" and as a swap option for anyone whose equipment fits. Earlier entries in a group get picked first. Keep each exercise `id` the same once people have logged it, because history is stored by id.
- **Add a workout or program:** `WORKOUTS` and `PROGRAMS` in `js/plan.js`. A program lists which equipment settings it suits.
- **How many exercises a muscle workout has:** `n` on each entry in `GROUPS`.
- **Dumbbell quick-fill buttons, training days and weekly goal** are set per person in the app (account menu, then **My plan**).
- **App name:** `APP_NAME` in `js/config.js`, plus `name` and `short_name` in `manifest.webmanifest`.

**After any change, bump `VERSION` in `sw.js`** (for example `v1` to `v2`). Phones pick up the new version the next time the app opens online.

If you change `firestore.rules`, paste it into the console again (step 4) and run the rule tests below.

### Running it on your computer

```bash
python3 -m http.server 8000      # then open http://localhost:8000
```

With `FIREBASE_CONFIG = null` it runs in **local mode**: no sign-in, and data stays in that browser. That's handy for working on screens.

### Testing against a local Firebase (no real project touched)

Needs Node.js and Java.

```bash
npm install
npm run test:rules        # runs tests/rules.test.mjs against the emulator: should print "21 passed, 0 failed"
npm run emulators         # local Auth + Firestore for trying the app
```

To point the app at the emulators, temporarily set this in `js/config.js` (don't commit it):

```js
export const FIREBASE_CONFIG = { apiKey: 'demo-key', authDomain: 'demo-comeback.firebaseapp.com', projectId: 'demo-comeback', appId: '1:1:web:1', useEmulators: true };
export const OWNER_EMAIL = 'owner@test.com';
```

The emulator doesn't send real emails. Verification links show up in the emulator terminal output.

### Updating the Firebase SDK

The SDK is bundled into `js/vendor/firebase.js` so the site has no outside script dependencies and works offline. To update it:

```bash
cd tools/vendor-build
# change the "firebase" version in package.json, then:
npm install && npm run build
```

If you use a new Firebase function, add it to `tools/vendor-build/entry.js` first.

---

## Costs and limits

- **Firebase Spark (free):** Firestore allows 50,000 reads and 20,000 writes per day. A family of four logging every day uses a small fraction of that. Spark has no card on file, so going over a limit pauses that service until it resets instead of billing you. Email/password sign-in is free.
- **GitHub Pages:** free for public repositories.

## Known limits

- **No vibration on iPhone.** iPhones don't allow web apps to vibrate, so timers beep instead. The ring/silent switch mutes the beeps.
- **Screen lock.** The run timer asks the phone to keep the screen on. If the screen does lock, the timer catches up correctly when you come back, but it can't beep while locked. A native iOS app would be needed for lock-screen alerts.
- **Same person on two devices at once.** If you edit body weight or runs on two phones at the same moment, the later save wins. Workouts are saved one per day and aren't affected.
- **Units are pounds and miles.**

## Ideas for later

- Sign in with Apple or Google. This needs the site hosted on Firebase Hosting, because those sign-in pop-ups don't work reliably in iPhone home-screen web apps on other domains.
- A family board showing streaks only, never the workout details (would need a rules change).
- Custom exercises per person.
- A native iOS app with Apple Health and Apple Watch, using this as the spec.
