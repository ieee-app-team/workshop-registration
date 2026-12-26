# Escape Room registration site

A static registration site (`index.html`) with five interactive debugging puzzles, an organiser admin panel (`admin.html`), and a Google Sheet backend (`apps-script/Code.gs`) with direct Excel (`.xlsx`) and CSV export. No build step required.

## Look at it
Open `index.html` in a browser (and `admin.html` for the admin panel).

## Admin Panel PIN & Setup
- **Admin PIN:** Set `ADMIN_KEY` as a Script Property in Apps Script (**Project Settings → Script Properties**) or replace `CHANGE_THIS_PIN` in `apps-script/Code.gs`.
- Sign in to `admin.html` using only your PIN.
- Paste your deployed Google Apps Script Web App URL inside **Event Details → Google Sheets Connection**, then click **Connect & Sync**.

## Connect Google Sheets (Option 1)
1. Make a new Google Sheet with the account that should own the registrations. The script creates a `Registrations` tab and a `Config` tab automatically.
2. In the Sheet, open **Extensions → Apps Script**. Paste in `apps-script/Code.gs`, set your `ADMIN_KEY` (recommended: **Project Settings → Script Properties**), and save.
3. Click **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
4. Copy the URL ending in `/exec`, sign in to `admin.html`, open **Event Details → Google Sheets Connection**, paste it there, and click **Connect & Sync**.
5. Before hosting publicly for students, click **Copy config.js** inside the panel and paste the updated content into `config.js` so every visitor's browser connects to your Sheet.
6. Register one test squad on `index.html` and check the Sheet. Try registering the same squad again: it must be refused. Then delete the test row from `admin.html` (or directly in the Sheet).

After changing `Code.gs`, use **Deploy → Manage deployments → Edit → New version**. The `/exec` URL stays the same.
The Sheet holds students' phone numbers and emails, so share it only with the organisers.

## Use the Admin Panel (`admin.html`)
1. Open `admin.html` (or click **Admin** in the site footer) and sign in with your PIN.
2. From the **Registrations** tab you can:
   - View total squads, total participants, and Open/Closed status.
   - Search squads, names, register numbers, emails, or departments.
   - Delete duplicate or test squads.
   - Click **Download Excel (.xlsx)** or **Download CSV** anytime. (You can also open the Google Sheet directly and use **File → Download → Microsoft Excel (.xlsx)**.)
3. From the **Event Details** tab you can:
   - Connect/disconnect your Google Sheets Apps Script URL and copy `config.js`.
   - Update Registration open/closed toggle, date & time, venue, fee, registration deadline, prizes, contact email, min/max team size, and max squads capacity.

Changes saved in `admin.html` go straight to the Google Sheet `Config` tab when connected (or save locally in your browser for preview on `index.html` before connecting).

## Answers to the five exhibits
A `normal`, B `onPress`, C `a - b`, D `3`, E `false`. The letters spell `VANCE`.

## Test the backend and Excel export
```bash
node --test apps-script/register.test.mjs
```

## Auto-Deploy to Cloudflare Pages (GitHub Actions)
Pushing to `main` automatically validates syntax, runs tests, stages only the public static files (excluding `apps-script/Code.gs` and `README.md`), and deploys to `https://escape-room-rec.pages.dev` via `.github/workflows/deploy.yml`.

Add these two secrets in your GitHub repo (**Settings → Secrets and variables → Actions → New repository secret**):
- `CLOUDFLARE_API_TOKEN` — Cloudflare API token with **Cloudflare Pages → Edit** permission (create at **Cloudflare Dashboard → My Profile → API Tokens**).
- `CLOUDFLARE_ACCOUNT_ID` — Your Cloudflare Account ID (`<your-cloudflare-account-id>`).

> **Security tip:** Keep your GitHub repository **Private** (or remove the hardcoded `ADMIN_KEY` from `apps-script/Code.gs` and store it only as an `ADMIN_KEY` Script Property in Apps Script Project Settings).

