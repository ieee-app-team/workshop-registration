# CASE #404 registration site

A static page (`index.html`) plus a Google Sheet that collects registrations. No build step.

## Look at it
Open `index.html` in a browser.

## Connect the form
1. Make a new Google Sheet with the account that should own the registrations. The script adds a "Registrations" tab.
2. In the Sheet: Extensions, Apps Script. Paste in `apps-script/Code.gs` and save.
3. Deploy, New deployment, Web app. Execute as: **Me**. Who has access: **Anyone**.
4. Copy the URL ending in `/exec` into `endpoint` in `config.js`.
5. Register one test squad and check the Sheet. Register the same squad again: it must be refused. Then delete the row.

After changing `Code.gs`, use Manage deployments, Edit, New version. The URL stays the same.
The Sheet holds students' phone numbers and emails, so share it only with the organisers.

## Fill in the details
Date, venue, fee, deadline, prizes and contact are in `config.js`. Anything left `null` shows as "to be announced".
Capacity is `MAX_SQUADS` in `Code.gs`. Team size is in both files: keep them the same.
To close registration, set `open: false` in `config.js` and `OPEN = false` in `Code.gs`.

## Answers to the five exhibits
A `normal`, B `onPress`, C `a - b`, D `3`, E `false`. The letters spell VANCE.

## Test the registration rules
    node --test apps-script/register.test.mjs
