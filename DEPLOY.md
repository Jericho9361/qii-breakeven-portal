# Deploying the QII Breakeven & P&L Portal

Target URL: **https://qii-breakeven-portal.web.app**
Stack: Firebase Hosting + Firebase Authentication (e-mail/password) + Cloud Firestore. Works on the free **Spark** plan, because no Cloud Functions are needed.

Allow about 30–45 minutes the first time.

---

## Part A — What you need

| Item | Where to get it |
|---|---|
| Google account (preferably the company Google account) | – |
| GitHub account | https://github.com/signup |
| Node.js LTS (v20 or newer) | https://nodejs.org → "LTS" installer |
| Git | https://git-scm.com/downloads |
| This project folder (unzipped) | `qii-breakeven-portal/` |

Check them in a terminal (Windows: *PowerShell*; Mac: *Terminal*):

```bash
node -v      # v20.x or newer
git --version
```

---

## Part B — Create the Firebase project

1. Go to **https://console.firebase.google.com** → **Create a project**.
2. Project name: `qii-breakeven-portal`. Under the name, check that the **Project ID** is exactly `qii-breakeven-portal`. Click the pencil icon to edit it if needed.
   > The `.web.app` address comes from the Hosting **site** name. If the ID `qii-breakeven-portal` is already taken worldwide, see *Troubleshooting → "Project ID taken"*.
3. You can turn Google Analytics off. Click **Create project**.

### B1. Turn on e-mail/password login
**Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**

### B2. Create the database
**Build → Firestore Database → Create database**
- Location: **asia-southeast1 (Singapore)**. You cannot change this later.
- Start in **production mode**. The project's own `firestore.rules` file replaces the default rules in Part D.

### B3. Register the web app and copy its config
1. **Project settings** (gear icon) → **General** → **Your apps** → click the **Web `</>`** icon.
2. App nickname: `QII Breakeven Portal`. Check **"Also set up Firebase Hosting"**. Click **Register app**.
3. Firebase shows a `firebaseConfig = { … }` block. Copy its values into **`public/js/config.js`**:

```js
export const FIREBASE_CONFIG = {
  apiKey: 'AIza…',
  authDomain: 'qii-breakeven-portal.firebaseapp.com',
  projectId: 'qii-breakeven-portal',
  storageBucket: 'qii-breakeven-portal.appspot.com',
  messagingSenderId: '1234567890',
  appId: '1:1234567890:web:abc123',
};
export const SUPERADMIN_EMAIL = 'russell.garcia@tobys.com';
```

> The web `apiKey` is not a secret. It is safe to keep it in GitHub. Data access is controlled by the Firestore rules.

### B4. Set the Super Admin e-mail in the rules
Open **`firestore.rules`** and confirm that `isBootstrap()` uses the **same e-mail** as `SUPERADMIN_EMAIL`:
```
function isBootstrap() { return signedIn() && request.auth.token.email == 'russell.garcia@tobys.com'; }
```

---

## Part C — Install the Firebase CLI and test locally

```bash
npm install -g firebase-tools
firebase login                 # opens the browser; use the same Google account
cd path/to/qii-breakeven-portal
firebase use qii-breakeven-portal
firebase serve --only hosting  # open http://localhost:5000
```

If `config.js` still has an empty `apiKey`, the portal opens in **DEMO mode**. Demo data stays in your browser, and you can switch between Super Admin, Overall and Account Holder. Use demo mode to look around before going live.

---

## Part D — Deploy

```bash
firebase deploy --only firestore:rules,hosting
```

When it finishes you will see:
```
Hosting URL: https://qii-breakeven-portal.web.app
```

### D1. Create the Super Admin login (one time)
1. Firebase console → **Authentication → Users → Add user**.
2. Enter e-mail `russell.garcia@tobys.com` and a strong password.
3. Open https://qii-breakeven-portal.web.app and sign in with it.
   The portal creates your profile as **Super Admin** automatically. On this first login it also saves the default **Salaries Master** and **Standards & Rates** to the database.

### D2. Add accounts
In the portal, go to **Accounts → New account**. Enter the name, e-mail, a temporary password and the role, and tick the stores they can access.

| Role | Can do |
|---|---|
| **Super Admin** | Everything, plus creating and deactivating accounts and deleting stores |
| **Overall** | All stores, plus editing the **Salaries Master** and **Standards & Rates** |
| **Account Holder** | Edit Input Data only for assigned stores; view their P&L; cannot edit salaries |

Send each person their e-mail and temporary password. They can set their own password with **Forgot password?** on the login page.

---

## Part E — Connect to GitHub with automatic deploys

### E1. Create the repository
1. On https://github.com/new, name the repository `qii-breakeven-portal`, set it to **Private**, and leave the README unticked. Click **Create repository**.
2. In the project folder, run:

```bash
git init
git add .
git commit -m "QII Breakeven & P&L Portal - initial version"
git branch -M main
git remote add origin https://github.com/<your-github-username>/qii-breakeven-portal.git
git push -u origin main
```

### E2. Turn on deploy-on-push
```bash
firebase init hosting:github
```
Answer the prompts as follows:
- Repository: `<your-github-username>/qii-breakeven-portal`
- *Set up the workflow to run a build script before every deploy?* → **No**. There is no build step.
- *Set up automatic deployment to your site's live channel when a PR is merged?* → **Yes**, branch **main**.
- If it asks to overwrite the existing `.github/workflows/*.yml` files → **No**. The included files are already correct.

The command stores the secret **`FIREBASE_SERVICE_ACCOUNT_QII_BREAKEVEN_PORTAL`** in your GitHub repository.

> If the secret name it creates is different, open `.github/workflows/*.yml` and change `secrets.FIREBASE_SERVICE_ACCOUNT_QII_BREAKEVEN_PORTAL` to the new name.

From now on:
- `git push` to **main** deploys to the live site automatically (see the repository's **Actions** tab).
- Each **pull request** gets its own temporary preview URL.

> Firestore **rules** are not deployed by GitHub Actions. After you edit `firestore.rules`, run `firebase deploy --only firestore:rules`.

---

## Part F — Daily use

1. **Input Data** (Company-Owned or Franchise tab) → **New store**. Fill in the board. Red **Needs input** pills and the 🔔 bell show what is still missing. Click a reminder chip to jump to that field.
2. **Restructured lease**: while *Mall approval* is **Pending**, the portal uses Initial − ₱150/sq.m on Basic and MGR. When the mall approves, switch to **Approved** and enter the approved rates.
3. **PNL Dashboard**: choose Initial, Restructured or Compare, then Year 1, 2 or 3, then Breakeven or Projected sales. Use **Print / PDF** to save a copy.
4. **Overview**: shows every store's breakeven, projection cushion, ROI and input completeness.
5. **Salaries Master** (Overall / Super Admin): change minimum wages, tranches, PhilHealth/HDMF/SSS settings or position rates, then click **Save & sync**. Every store's payroll updates.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| *"This login has no portal account yet"* | The Super Admin has not created the account in **Accounts**. For the first Super Admin, check that the e-mail matches `config.js` and `firestore.rules`. |
| *Missing or insufficient permissions* | Run `firebase deploy --only firestore:rules`. Check that the account is **Active**. |
| Still in DEMO mode after deploying | `apiKey` in `public/js/config.js` is empty. Fill it in and redeploy. |
| GitHub Action fails with *"Input required: firebaseServiceAccount"* | The secret is missing or has a different name. Re-run `firebase init hosting:github`, or add the secret under GitHub → Settings → Secrets → Actions. |
| **Project ID taken** (`qii-breakeven-portal` not available) | Create the project with any ID. Then, under **Hosting → Add another site**, name the site `qii-breakeven-portal` if that name is free. Set `projectId` in `.firebaserc`, `config.js` and both workflow files to your real project ID. Keep `"site": "qii-breakeven-portal"` in `firebase.json`. |
| Old version still showing | Hard refresh (Ctrl+Shift+R). JS and CSS are served with `no-cache`. |
