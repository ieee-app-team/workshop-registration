# Escape Room registration site

The registration page (`index.html`) with three debugging puzzles, a private organisers' page, and a Google Sheet that stores everything through `apps-script/Code.gs`. No build step.

## Publishing
Pushing to `main` runs the tests and publishes to Cloudflare Pages (`.github/workflows/deploy.yml`). Work on another branch until a change is ready for students to see.

The workflow needs two repository secrets, under Settings, Secrets and variables, Actions: `CLOUDFLARE_API_TOKEN` (permission: Cloudflare Pages, Edit) and `CLOUDFLARE_ACCOUNT_ID`.

## Connect the Google Sheet
1. Make a Google Sheet with the account that should own the registrations. The script adds its own `Registrations` and `Config` tabs.
2. In the Sheet: Extensions, Apps Script. Paste in `apps-script/Code.gs` and save.
3. Project Settings, Script Properties: add `ADMIN_KEY` with a long PIN of your own. Never write it in the code, because this repository is public. Admin sign-in stays blocked until it is set.
4. Deploy, New deployment, Web app. Execute as: **Me**. Who has access: **Anyone**.
5. Copy the URL ending in `/exec` into `endpoint` in `config.js`.
6. Register one test squad, then register it again: the second must be refused. Delete the test squad from the organiser panel.

After changing `Code.gs`, use Manage deployments, Edit, New version. The URL stays the same.
The Sheet holds students' phone numbers and emails, so share it only with the organisers.

## Run the event from the organiser panel
Open the private organiser panel route on the site and sign in with the PIN. The public site does not link to it.

- **Registrations:** search, filter (including squads of 2 or 3), check in, edit or delete squads, copy emails, download Excel or CSV.
- **Event and site:** date, venue, places, closing time, announcement, messages, WhatsApp link and footer.

Saved changes show on the live site straight away and override `config.js`, which is only the fallback.
The deadline text does not close the form. Set "Close automatically at" for that.

## The three exhibits
Keep the answers out of this public repository. `exhibits.js` stores a hash of each answer and encodes the letters and clues, so they cannot be read at a glance. It is a warm-up, not a lock: anyone determined can still work them out in the browser.

## Test
    node --test apps-script/register.test.mjs
