// Google Apps Script for the Escape Room registration Google Sheet. Setup steps are in README.md.
// Change ADMIN_KEY below OR set an "ADMIN_KEY" Script Property in Apps Script Project Settings.
const ADMIN_KEY = 'CHANGE_THIS_PIN';

// Only accept college emails from this domain (set to '' to allow any domain).
const ALLOWED_EMAIL_DOMAIN = 'rajalakshmi.edu.in';

// Defaults (used until edited from the organiser panel and saved to the "Config" tab).
const OPEN = true;          // false closes registration
const MAX_SQUADS = null;    // a number, once the capacity is decided
const MIN_TEAM = 2;         // keep these two defaults the same as in config.js
const MAX_TEAM = 3;

const TAB = 'Registrations'; // made on the first entry; other tabs are left alone
const CONFIG_TAB = 'Config'; // stores live event details edited from the organiser panel
const FIELDS = ['name', 'regno', 'email', 'dept', 'year'];
const CHECKED_IN_LABEL = 'Checked In';

const CONFIG_KEYS = [
  'open',
  'date',
  'venue',
  'fee',
  'deadline',
  'deadlineAt',
  'prizes',
  'contact',
  'minTeam',
  'maxTeam',
  'maxSquads',
  'showSpots',
  'bannerEnabled',
  'bannerText',
  'footerTagline',
  'footerStatus',
  'footerBullets',
  'closedMessage',
  'confirmMessage',
  'whatsappUrl',
];

const BOOL_CONFIG_KEYS = ['open', 'showSpots', 'bannerEnabled'];
const STRING_CONFIG_KEYS = [
  'date',
  'venue',
  'fee',
  'deadline',
  'deadlineAt',
  'prizes',
  'contact',
  'bannerText',
  'footerTagline',
  'footerStatus',
  'footerBullets',
  'closedMessage',
  'confirmMessage',
  'whatsappUrl',
];

function getAdminKey() {
  if (typeof PropertiesService !== 'undefined') {
    const prop = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
    if (prop) return prop;
  }
  return ADMIN_KEY;
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function checkAdmin(key) {
  const expected = getAdminKey();
  if (!expected || expected === 'CHANGE_THIS_PIN') return false;
  return typeof key === 'string' && key.length > 0 && safeEqual(key, expected);
}

function defaultConfig() {
  return {
    open: OPEN,
    date: null,
    venue: null,
    fee: 'Free',
    deadline: null,
    deadlineAt: null,
    prizes: null,
    contact: null,
    minTeam: MIN_TEAM,
    maxTeam: MAX_TEAM,
    maxSquads: MAX_SQUADS,
    showSpots: true,
    bannerEnabled: false,
    bannerText: null,
    footerTagline: null,
    footerStatus: null,
    footerBullets: null,
    closedMessage: null,
    confirmMessage: null,
    whatsappUrl: null,
  };
}

function publicConfig(cfg) {
  const copy = Object.assign({}, cfg);
  delete copy.whatsappUrl; // only returned after a successful registration
  return copy;
}

function readConfig(book) {
  const cfg = defaultConfig();
  const sheet = book.getSheetByName(CONFIG_TAB);
  if (!sheet || !sheet.getLastRow()) return cfg;
  const rows = sheet.getDataRange().getDisplayValues().slice(1);
  rows.forEach((r) => {
    if (!r || r.length < 2) return;
    const k = String(r[0] || '').trim();
    const raw = String(r[1] == null ? '' : r[1]);
    const trimmed = raw.trim();
    if (!CONFIG_KEYS.includes(k)) return;
    if (BOOL_CONFIG_KEYS.includes(k)) {
      if (trimmed !== '') cfg[k] = trimmed.toLowerCase() === 'true';
    } else if (k === 'minTeam' || k === 'maxTeam') {
      const n = parseInt(trimmed, 10);
      if (!isNaN(n) && n >= 1 && n <= 6) cfg[k] = n;
    } else if (k === 'maxSquads') {
      if (trimmed === '') {
        cfg.maxSquads = null;
      } else {
        const n = parseInt(trimmed, 10);
        if (!isNaN(n) && n >= 1 && n <= 10000) cfg.maxSquads = n;
      }
    } else if (k === 'footerBullets') {
      cfg[k] = raw.replace(/\r\n/g, '\n').trim() === '' ? null : raw.replace(/\r\n/g, '\n').trim();
    } else {
      cfg[k] = trimmed === '' ? null : trimmed;
    }
  });
  if (cfg.maxTeam < cfg.minTeam) cfg.maxTeam = cfg.minTeam;
  return cfg;
}

function writeConfig(book, incoming) {
  if (!incoming || typeof incoming !== 'object') return { error: 'Invalid event details.' };
  const next = defaultConfig();
  next.open = incoming.open === true || String(incoming.open).toLowerCase() === 'true';
  next.showSpots = incoming.showSpots == null || String(incoming.showSpots).toLowerCase() === 'true'; // shown unless switched off
  next.bannerEnabled = incoming.bannerEnabled === true || String(incoming.bannerEnabled).toLowerCase() === 'true';

  const minT = parseInt(incoming.minTeam, 10);
  const maxT = parseInt(incoming.maxTeam, 10);
  if (isNaN(minT) || minT < 1 || minT > 6) return { error: 'Minimum team size must be between 1 and 6.' };
  if (isNaN(maxT) || maxT < minT || maxT > 6) return { error: 'Maximum team size must be between ' + minT + ' and 6.' };
  next.minTeam = minT;
  next.maxTeam = maxT;

  const capRaw = incoming.maxSquads == null ? '' : String(incoming.maxSquads).trim();
  if (capRaw === '') {
    next.maxSquads = null;
  } else {
    const cap = parseInt(capRaw, 10);
    if (isNaN(cap) || cap < 1 || cap > 10000) return { error: 'Max squads must be empty or between 1 and 10000.' };
    next.maxSquads = cap;
  }

  for (const k of STRING_CONFIG_KEYS) {
    const raw = String(incoming[k] == null ? '' : incoming[k]);
    if (k === 'footerBullets') {
      const cleaned = raw.replace(/\r\n/g, '\n').trim().slice(0, 600);
      next[k] = cleaned === '' ? null : cleaned;
    } else if (k === 'whatsappUrl') {
      const cleaned = raw.trim().slice(0, 300);
      next[k] = cleaned === '' ? null : cleaned;
    } else {
      const cleaned = raw.trim().slice(0, 240);
      next[k] = cleaned === '' ? null : cleaned;
    }
  }

  if (next.contact && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.contact)) {
    return { error: 'Check the contact email address.' };
  }
  if (next.deadlineAt && isNaN(Date.parse(next.deadlineAt))) {
    return { error: 'Check the auto-close deadline date and time.' };
  }
  if (next.whatsappUrl && !/^https?:\/\/\S+$/i.test(next.whatsappUrl)) {
    return { error: 'WhatsApp invite link must start with https:// or http://.' };
  }

  const sheet = book.getSheetByName(CONFIG_TAB) || book.insertSheet(CONFIG_TAB);
  const table = [['Key', 'Value']].concat(
    CONFIG_KEYS.map((k) => [k, next[k] === null ? '' : asText(String(next[k]))])
  );
  sheet.clear();
  sheet.getRange(1, 1, table.length, 2).setValues(table);
  SpreadsheetApp.flush();
  return { config: next };
}

function isActiveRow(r) {
  return !!(r && r.length > 1 && String(r[1] || '').trim());
}

function countActiveRows(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  return sheet.getDataRange().getDisplayValues().slice(1).filter(isActiveRow).length;
}

function computeMeta(cfg, activeCount) {
  const count = Number(activeCount) || 0;
  const deadlineMs = cfg.deadlineAt ? Date.parse(cfg.deadlineAt) : NaN;
  const deadlinePassed = !isNaN(deadlineMs) && Date.now() >= deadlineMs;
  const spotsFull = !!(cfg.maxSquads && count >= cfg.maxSquads);
  const spotsLeft = cfg.maxSquads ? Math.max(0, cfg.maxSquads - count) : null;
  const effectiveOpen = !!cfg.open && !deadlinePassed && !spotsFull;
  const closeReason = !cfg.open ? 'manual' : spotsFull ? 'full' : deadlinePassed ? 'deadline' : null;
  return {
    registeredSquads: count,
    spotsLeft,
    effectiveOpen,
    deadlinePassed,
    spotsFull,
    closeReason,
  };
}

function findCheckedInCol(hdr) {
  if (!Array.isArray(hdr)) return -1;
  return hdr.findIndex((c) => String(c || '').trim().toLowerCase() === CHECKED_IN_LABEL.toLowerCase());
}

function header(maxTeam) {
  const limit = maxTeam || MAX_TEAM;
  const cols = ['Registered', 'Squad', 'Size', 'Lead phone'];
  for (let n = 1; n <= limit; n++) FIELDS.forEach((f) => cols.push('M' + n + ' ' + f));
  cols.push(CHECKED_IN_LABEL);
  return cols;
}

function memberSlotsFromHeader(hdr) {
  const ci = findCheckedInCol(hdr);
  const end = ci >= 0 ? ci : (hdr ? hdr.length : 4 + MAX_TEAM * FIELDS.length);
  return Math.max(0, Math.floor((end - 4) / FIELDS.length));
}

function ensureSheetHeader(sheet, maxTeam) {
  if (!sheet.getLastRow()) {
    const h = header(maxTeam);
    sheet.appendRow(h);
    return h;
  }
  const values = sheet.getDataRange().getDisplayValues();
  const existingHdr = values[0] || [];
  const existingCheckedCol = findCheckedInCol(existingHdr);
  const existingSlots = memberSlotsFromHeader(existingHdr);
  const targetSlots = Math.max(existingSlots, maxTeam || MAX_TEAM);
  const targetHdr = header(targetSlots);

  if (existingCheckedCol === -1 && targetSlots === existingSlots) {
    sheet.getRange(1, 1, 1, targetHdr.length).setValues([targetHdr]);
    return targetHdr;
  }
  if (existingCheckedCol !== -1 && targetSlots === existingSlots) {
    return existingHdr;
  }

  // Expand member columns while keeping any existing Checked In values at the end.
  const newTable = [targetHdr];
  for (let i = 1; i < values.length; i++) {
    const r = values[i] || [];
    const out = [r[0] || '', r[1] || '', r[2] || '', r[3] || ''];
    for (let s = 0; s < targetSlots; s++) {
      for (let f = 0; f < FIELDS.length; f++) {
        out.push(s < existingSlots ? (r[4 + s * FIELDS.length + f] || '') : '');
      }
    }
    const ciVal = existingCheckedCol >= 0 ? (r[existingCheckedCol] || '') : '';
    out.push(ciVal);
    newTable.push(out.map((v, colIdx) => (colIdx === 0 ? v : asText(v))));
  }
  sheet.clear();
  sheet.getRange(1, 1, newTable.length, targetHdr.length).setValues(newTable);
  return targetHdr;
}

function doGet() {
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfig(book);
    const activeCount = countActiveRows(book.getSheetByName(TAB));
    return reply({ ok: true, config: publicConfig(cfg), meta: computeMeta(cfg, activeCount) });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'Could not read event details.' });
  }
}

function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return reply({ ok: false, error: 'That entry could not be read. Reload the page and try again.' });
  }

  const action = data && data.action ? String(data.action) : 'register';
  if (action === 'admin_load') return handleAdminLoad(data);
  if (action === 'admin_save_config') return handleAdminSaveConfig(data);
  if (action === 'admin_delete') return handleAdminDelete(data);
  if (action === 'admin_checkin') return handleAdminCheckin(data);
  if (action === 'admin_update') return handleAdminUpdate(data);

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return reply({ ok: false, error: 'The desk is busy. Try again in a minute.' });
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfig(book);
    const sheet = book.getSheetByName(TAB) || book.insertSheet(TAB);
    const hdr = ensureSheetHeader(sheet, cfg.maxTeam);
    const slots = memberSlotsFromHeader(hdr);
    const rows = sheet.getDataRange().getDisplayValues().slice(1);
    const result = register(data, rows, Object.assign({}, cfg, { _sheetSlots: slots }));
    if (result.row) {
      sheet.appendRow([new Date()].concat(result.row.map(asText)));
      SpreadsheetApp.flush(); // written before the next squad gets the lock
      const newCount = rows.filter(isActiveRow).length + 1;
      return reply({
        ok: true,
        confirmMessage: cfg.confirmMessage || null,
        whatsappUrl: cfg.whatsappUrl || null,
        meta: computeMeta(cfg, newCount),
      });
    }
    return reply({ ok: false, error: result.error });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'The desk hit a fault and nothing was saved. Try again in a minute.' });
  } finally {
    lock.releaseLock();
  }
}

function handleAdminLoad(data) {
  if (!checkAdmin(data.adminKey)) return reply({ ok: false, error: 'Wrong admin PIN.' });
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfig(book);
    const sheet = book.getSheetByName(TAB);
    if (!sheet || !sheet.getLastRow()) {
      return reply({
        ok: true,
        config: cfg,
        header: header(cfg.maxTeam),
        registrations: [],
        meta: computeMeta(cfg, 0),
      });
    }
    const values = sheet.getDataRange().getDisplayValues();
    const hdr = values[0].length ? values[0] : header(cfg.maxTeam);
    const rows = values.slice(1);
    const registrations = parseRegistrations(rows, hdr);
    return reply({
      ok: true,
      config: cfg,
      header: hdr,
      registrations,
      meta: computeMeta(cfg, registrations.length),
    });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'Could not load registrations.' });
  }
}

function handleAdminSaveConfig(data) {
  if (!checkAdmin(data.adminKey)) return reply({ ok: false, error: 'Wrong admin PIN.' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return reply({ ok: false, error: 'The desk is busy. Try again in a minute.' });
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const result = writeConfig(book, data.config);
    if (result.error) return reply({ ok: false, error: result.error });
    const activeCount = countActiveRows(book.getSheetByName(TAB));
    return reply({ ok: true, config: result.config, meta: computeMeta(result.config, activeCount) });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'Could not save event details.' });
  } finally {
    lock.releaseLock();
  }
}

function handleAdminDelete(data) {
  if (!checkAdmin(data.adminKey)) return reply({ ok: false, error: 'Wrong admin PIN.' });
  const target = String(data.squad == null ? '' : data.squad).trim().toLowerCase();
  if (!target) return reply({ ok: false, error: 'Missing squad name.' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return reply({ ok: false, error: 'The desk is busy. Try again in a minute.' });
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfig(book);
    const sheet = book.getSheetByName(TAB);
    if (!sheet || sheet.getLastRow() < 2) return reply({ ok: false, error: 'Squad not found.' });
    const rows = sheet.getDataRange().getDisplayValues().slice(1);
    const idx = rows.findIndex((r) => isActiveRow(r) && String(r[1]).trim().toLowerCase() === target);
    if (idx === -1) return reply({ ok: false, error: 'Squad not found.' });
    sheet.deleteRow(idx + 2); // +1 for 1-based indexing, +1 for header row
    SpreadsheetApp.flush();
    const newCount = rows.filter(isActiveRow).length - 1;
    return reply({ ok: true, meta: computeMeta(cfg, newCount) });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'Could not delete squad.' });
  } finally {
    lock.releaseLock();
  }
}

function handleAdminCheckin(data) {
  if (!checkAdmin(data.adminKey)) return reply({ ok: false, error: 'Wrong admin PIN.' });
  const target = String(data.squad == null ? '' : data.squad).trim().toLowerCase();
  if (!target) return reply({ ok: false, error: 'Missing squad name.' });
  const nextChecked = data.checkedIn === true || String(data.checkedIn).toLowerCase() === 'true';
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return reply({ ok: false, error: 'The desk is busy. Try again in a minute.' });
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfig(book);
    const sheet = book.getSheetByName(TAB);
    if (!sheet || sheet.getLastRow() < 2) return reply({ ok: false, error: 'Squad not found.' });
    const hdr = ensureSheetHeader(sheet, cfg.maxTeam);
    const checkedInCol = findCheckedInCol(hdr);
    const rows = sheet.getDataRange().getDisplayValues().slice(1);
    const idx = rows.findIndex((r) => isActiveRow(r) && String(r[1]).trim().toLowerCase() === target);
    if (idx === -1) return reply({ ok: false, error: 'Squad not found.' });
    sheet.getRange(idx + 2, checkedInCol + 1, 1, 1).setValues([[asText(nextChecked ? 'Yes' : 'No')]]);
    SpreadsheetApp.flush();
    return reply({ ok: true, checkedIn: nextChecked });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'Could not update check-in status.' });
  } finally {
    lock.releaseLock();
  }
}

function handleAdminUpdate(data) {
  if (!checkAdmin(data.adminKey)) return reply({ ok: false, error: 'Wrong admin PIN.' });
  const original = String(data.originalSquad == null ? '' : data.originalSquad).trim().toLowerCase();
  if (!original) return reply({ ok: false, error: 'Missing original squad name.' });
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return reply({ ok: false, error: 'The desk is busy. Try again in a minute.' });
  try {
    const book = SpreadsheetApp.getActiveSpreadsheet();
    const cfg = readConfig(book);
    const sheet = book.getSheetByName(TAB);
    if (!sheet || sheet.getLastRow() < 2) return reply({ ok: false, error: 'Squad not found.' });

    const reqMembers = Array.isArray(data.members) ? data.members : [];
    const targetMax = Math.max(cfg.maxTeam, reqMembers.length);
    const hdr = ensureSheetHeader(sheet, targetMax);
    const slots = memberSlotsFromHeader(hdr);
    const checkedInCol = findCheckedInCol(hdr);

    const rows = sheet.getDataRange().getDisplayValues().slice(1);
    const idx = rows.findIndex((r) => isActiveRow(r) && String(r[1]).trim().toLowerCase() === original);
    if (idx === -1) return reply({ ok: false, error: 'Squad not found.' });

    const text = (v) => String(v == null ? '' : v).trim().slice(0, 120);
    const squad = text(data.squad);
    const phone = text(data.phone);
    if (!squad) return reply({ ok: false, error: 'Give the squad a name.' });
    if (reqMembers.length < cfg.minTeam || reqMembers.length > targetMax) {
      return reply({ ok: false, error: 'A squad has ' + cfg.minTeam + ' to ' + targetMax + ' members.' });
    }
    const members = reqMembers.map((m) => {
      const clean = {};
      FIELDS.forEach((f) => { clean[f] = text(m && m[f]); });
      clean.regno = clean.regno.toUpperCase();
      return clean;
    });
    for (const m of members) {
      if (FIELDS.some((f) => !m[f])) return reply({ ok: false, error: 'A member has a missing detail.' });
      if (!/^[A-Z0-9-]{4,20}$/.test(m.regno)) return reply({ ok: false, error: 'Check the register number ' + m.regno + '.' });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email)) return reply({ ok: false, error: 'Check the email for ' + m.name + '.' });
      if (ALLOWED_EMAIL_DOMAIN && !m.email.toLowerCase().endsWith('@' + ALLOWED_EMAIL_DOMAIN.toLowerCase())) {
        return reply({ ok: false, error: 'Use a @' + ALLOWED_EMAIL_DOMAIN + ' college email for ' + m.name + '.' });
      }
    }
    if (!/^\d{10,13}$/.test(phone.replace(/[\s+()-]/g, ''))) {
      return reply({ ok: false, error: 'Check the squad lead’s phone number.' });
    }
    const regnos = members.map((m) => m.regno);
    if (new Set(regnos).size < regnos.length) {
      return reply({ ok: false, error: 'Two members share a register number.' });
    }

    const otherRows = rows.filter((r, i) => i !== idx && isActiveRow(r));
    if (otherRows.some((r) => String(r[1]).trim().toLowerCase() === squad.toLowerCase())) {
      return reply({ ok: false, error: 'Another squad called ' + squad + ' is already registered.' });
    }
    const taken = new Set();
    otherRows.forEach((r) => {
      for (let n = 0; n < slots; n++) {
        const val = String(r[5 + n * FIELDS.length] == null ? '' : r[5 + n * FIELDS.length]).trim().toUpperCase();
        if (val) taken.add(val);
      }
    });
    const twice = regnos.find((r) => taken.has(r));
    if (twice) return reply({ ok: false, error: twice + ' is already registered in another squad.' });

    const existingRow = rows[idx];
    const origRegistered = existingRow[0] || '';
    const origCheckedIn = checkedInCol >= 0 && /^(yes|true|1)$/i.test(String(existingRow[checkedInCol] || '').trim());

    const updatedRaw = [origRegistered, squad, String(members.length), phone];
    for (let n = 0; n < slots; n++) {
      FIELDS.forEach((f) => updatedRaw.push(members[n] ? members[n][f] : ''));
    }
    updatedRaw.push(origCheckedIn ? 'Yes' : 'No');

    const sheetValues = updatedRaw.map((v, colIdx) => (colIdx === 0 ? v : asText(v)));
    sheet.getRange(idx + 2, 1, 1, hdr.length).setValues([sheetValues]);
    SpreadsheetApp.flush();

    const parsed = parseRegistrations([updatedRaw], hdr)[0];
    return reply({ ok: true, registration: parsed, header: hdr });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'Could not update squad details.' });
  } finally {
    lock.releaseLock();
  }
}

function parseRegistrations(rows, hdr) {
  const checkedInCol = findCheckedInCol(hdr);
  const maxCols = hdr ? hdr.length : 4 + MAX_TEAM * FIELDS.length + 1;
  const slotCount = memberSlotsFromHeader(hdr);
  const list = [];
  rows.forEach((r) => {
    if (!isActiveRow(r)) return;
    const members = [];
    for (let n = 0; n < slotCount; n++) {
      const base = 4 + n * FIELDS.length;
      const m = {};
      let hasAny = false;
      FIELDS.forEach((f, j) => {
        const val = String(r[base + j] == null ? '' : r[base + j]).trim();
        m[f] = val;
        if (val) hasAny = true;
      });
      if (hasAny) members.push(m);
    }
    const checkedIn = checkedInCol >= 0 && /^(yes|true|1)$/i.test(String(r[checkedInCol] || '').trim());
    const raw = [];
    for (let c = 0; c < maxCols; c++) {
      if (c === checkedInCol) raw.push(checkedIn ? 'Yes' : 'No');
      else raw.push(String(r[c] == null ? '' : r[c]));
    }
    list.push({
      registered: String(r[0] == null ? '' : r[0]),
      squad: String(r[1] || '').trim(),
      size: Number(r[2]) || members.length,
      phone: String(r[3] == null ? '' : r[3]).trim(),
      members,
      checkedIn,
      raw,
    });
  });
  return list;
}

// Decides one registration. rows = what the sheet already holds, without its header.
// cfg is optional; falls back to the top-level defaults.
// Returns { row } to save, or { error } to show.
function register(data, rows, cfg) {
  const settings = Object.assign({
    open: OPEN,
    minTeam: MIN_TEAM,
    maxTeam: MAX_TEAM,
    maxSquads: MAX_SQUADS,
    deadlineAt: null,
    closedMessage: null,
    _sheetSlots: null,
  }, cfg || {});
  const no = (error) => ({ error });
  const text = (v) => String(v == null ? '' : v).trim().slice(0, 120);
  if (!data || data.website || !Array.isArray(data.members)) {
    return no('That entry could not be read. Reload the page and try again.');
  }
  const activeRows = (rows || []).filter(isActiveRow);
  const meta = computeMeta(settings, activeRows.length);
  if (!settings.open) return no(settings.closedMessage || 'Registration has closed.');
  if (meta.deadlinePassed) return no(settings.closedMessage || 'Registration deadline has passed.');
  if (meta.spotsFull) return no(settings.closedMessage || 'Every place is taken.');
  if (data.consent !== true) return no('Agree to the AI-free, recorded format to register.');

  const squad = text(data.squad);
  const members = data.members.map((m) => {
    const clean = {};
    FIELDS.concat('phone').forEach((f) => { clean[f] = text(m && m[f]); });
    clean.regno = clean.regno.toUpperCase();
    return clean;
  });
  if (!squad) return no('Give your squad a name.');
  if (members.length < settings.minTeam || members.length > settings.maxTeam) {
    return no('A squad has ' + settings.minTeam + ' to ' + settings.maxTeam + ' members.');
  }
  for (const m of members) {
    if (FIELDS.some((f) => !m[f])) return no('A member has a missing detail.');
    if (!/^[A-Z0-9-]{4,20}$/.test(m.regno)) return no('Check the register number ' + m.regno + '.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m.email)) return no('Check the email for ' + m.name + '.');
    if (ALLOWED_EMAIL_DOMAIN && !m.email.toLowerCase().endsWith('@' + ALLOWED_EMAIL_DOMAIN.toLowerCase())) {
      return no('Use a @' + ALLOWED_EMAIL_DOMAIN + ' college email for ' + m.name + '.');
    }
  }
  if (!/^\d{10,13}$/.test(members[0].phone.replace(/[\s+()-]/g, ''))) {
    return no('Check the squad lead’s phone number.');
  }
  const regnos = members.map((m) => m.regno);
  if (new Set(regnos).size < regnos.length) return no('Two members share a register number.');

  if (activeRows.some((r) => String(r[1]).trim().toLowerCase() === squad.toLowerCase())) {
    return no('A squad called ' + squad + ' is already registered. If that is not you, pick another name.');
  }

  const slotLimit = settings._sheetSlots || settings.maxTeam;
  const taken = new Set();
  activeRows.forEach((r) => {
    for (let n = 0; n < slotLimit; n++) {
      const idx = 5 + n * FIELDS.length;
      if (idx >= r.length) break;
      const val = String(r[idx] == null ? '' : r[idx]).trim().toUpperCase();
      if (val) taken.add(val);
    }
  });
  const twice = regnos.find((r) => taken.has(r));
  if (twice) return no(twice + ' is already registered in a squad.');

  const row = [squad, members.length, members[0].phone];
  for (let n = 0; n < slotLimit; n++) FIELDS.forEach((f) => row.push(members[n] ? members[n][f] : ''));
  row.push('No'); // Checked In column default
  return { row };
}

// A leading apostrophe makes Sheets keep the value as typed: no formulas run, no zeros drop.
function asText(v) { return v === '' ? '' : "'" + v; }

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
