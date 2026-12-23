// Google Apps Script for a Google Sheet. Setup steps are in README.md.
const OPEN = true;          // false closes registration
const MAX_SQUADS = null;    // a number, once the capacity is decided
const MIN_TEAM = 2;         // keep these two the same as in config.js
const MAX_TEAM = 3;
const TAB = 'Registrations'; // made on the first entry; other tabs are left alone
const FIELDS = ['name', 'regno', 'email', 'dept', 'year'];

function doPost(e) {
  let data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return reply({ ok: false, error: 'That entry could not be read. Reload the page and try again.' }); }
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return reply({ ok: false, error: 'The desk is busy. Try again in a minute.' });
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = book.getSheetByName(TAB) || book.insertSheet(TAB);
    if (!sheet.getLastRow()) sheet.appendRow(header());
    const rows = sheet.getDataRange().getDisplayValues().slice(1);
    const result = register(data, rows);
    if (result.row) {
      sheet.appendRow([new Date()].concat(result.row.map(asText)));
      SpreadsheetApp.flush();   // written before the next squad gets the lock
    }
    return reply({ ok: !!result.row, error: result.error });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'The desk hit a fault and nothing was saved. Try again in a minute.' });
  } finally {
    lock.releaseLock();
  }
}

function header() {
  const cols = ['Registered', 'Squad', 'Size', 'Lead phone'];
  for (let n = 1; n <= MAX_TEAM; n++) FIELDS.forEach((f) => cols.push('M' + n + ' ' + f));
  return cols;
}

// Decides one registration. rows = what the sheet already holds, without its header.
// Returns { row } to save, or { error } to show.
function register(data, rows) {
  const no = (error) => ({ error });
  const text = (v) => String(v == null ? '' : v).trim().slice(0, 120);
  if (!data || data.website || !Array.isArray(data.members)) return no('That entry could not be read. Reload the page and try again.');
  if (!OPEN) return no('Registration has closed.');
  if (data.consent !== true) return no('Agree to the AI-free, recorded format to register.');
  const squad = text(data.squad);
  const members = data.members.map((m) => {
    const clean = {};
    FIELDS.concat('phone').forEach((f) => { clean[f] = text(m && m[f]); });
    clean.regno = clean.regno.toUpperCase();
    return clean;
  });
  if (!squad) return no('Give your squad a name.');
  if (members.length < MIN_TEAM || members.length > MAX_TEAM) return no('A squad has ' + MIN_TEAM + ' to ' + MAX_TEAM + ' members.');
  for (const m of members) {
    if (FIELDS.some((f) => !m[f])) return no('A member has a missing detail.');
    if (!/^[A-Z0-9-]{4,20}$/.test(m.regno)) return no('Check the register number ' + m.regno + '.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email)) return no('Check the email for ' + m.name + '.');
  }
  if (!/^\d{10,13}$/.test(members[0].phone.replace(/[\s+()-]/g, ''))) return no('Check the squad lead’s phone number.');
  const regnos = members.map((m) => m.regno);
  if (new Set(regnos).size < regnos.length) return no('Two members share a register number.');

  if (rows.some((r) => r[1].toLowerCase() === squad.toLowerCase())) return no('A squad called ' + squad + ' is already registered. If that is not you, pick another name.');
  const taken = new Set();
  rows.forEach((r) => { for (let n = 0; n < MAX_TEAM; n++) taken.add(r[5 + n * FIELDS.length]); });
  const twice = regnos.find((r) => taken.has(r));
  if (twice) return no(twice + ' is already registered in a squad.');
  if (MAX_SQUADS && rows.length >= MAX_SQUADS) return no('Every place is taken.');

  const row = [squad, members.length, members[0].phone];
  for (let n = 0; n < MAX_TEAM; n++) FIELDS.forEach((f) => row.push(members[n] ? members[n][f] : ''));
  return { row };
}

// A leading apostrophe makes Sheets keep the value as typed: no formulas run, no zeros drop.
function asText(v) { return v === '' ? '' : "'" + v; }

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
