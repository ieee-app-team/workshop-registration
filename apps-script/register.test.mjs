// node --test apps-script/register.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { buildXlsx, buildCsv, escapeXml, colName } = require('../xlsx.js');

const source = readFileSync(new URL('./Code.gs', import.meta.url), 'utf8');
const load = (src = source) => vm.runInNewContext(`${src}; ({ register, asText, header, parseRegistrations, computeMeta })`);
const { register, asText, header, parseRegistrations, computeMeta } = load();
const person = (regno, more = {}) => ({ name: 'Asha', regno, email: 'asha.2025.csbs@rajalakshmi.edu.in', dept: 'CSE', year: '2', ...more });
const squad = (more = {}) => ({ squad: 'Null Pointers', consent: true, website: '', members: [person('2101', { phone: '+91 98765 43210' }), person('2102')], ...more });
const saved = (data) => ['now', ...register(data, []).row.map(String)];

function createMockSpreadsheet() {
  const tabs = {};
  const stripQuote = (v) => {
    const s = String(v == null ? '' : v);
    return s[0] === "'" ? s.slice(1) : s;
  };
  const makeSheet = () => {
    let rows = [];
    return {
      _rows: () => rows,
      _seed: (newRows) => { rows = newRows.map((r) => [...r]); },
      getLastRow: () => rows.length,
      appendRow: (r) => rows.push(r.map(stripQuote)),
      clear: () => { rows = []; },
      deleteRow: (rowNum) => { rows.splice(rowNum - 1, 1); },
      getDataRange: () => ({ getDisplayValues: () => rows.map((r) => [...r]) }),
      getRange: (row, col, numRows, numCols) => ({
        setValues: (vals) => {
          for (let r = 0; r < numRows; r++) {
            const ri = row - 1 + r;
            while (rows.length <= ri) rows.push([]);
            for (let c = 0; c < numCols; c++) {
              rows[ri][col - 1 + c] = stripQuote(vals[r][c]);
            }
          }
        },
      }),
    };
  };
  return {
    tabs,
    book: {
      getSheetByName: (n) => tabs[n] || null,
      insertSheet: (n) => (tabs[n] = makeSheet()),
    },
  };
}

function loadApp(src = source, scriptProps = {}) {
  const mock = createMockSpreadsheet();
  let locked = 0;
  const ctx = vm.runInNewContext(`${src}; ({ doGet, doPost })`, {
    console,
    PropertiesService: {
      getScriptProperties: () => ({ getProperty: (k) => scriptProps[k] || null }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => ++locked, releaseLock: () => --locked }) },
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => mock.book },
    ContentService: { MimeType: {}, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
  });
  return {
    ...ctx,
    mock,
    locked: () => locked,
    post: (body) => ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }),
  };
}

test('a good squad becomes one row that lines up with the header (including Checked In)', () => {
  const { row } = register(squad(), []);
  assert.equal(row.length + 1, header().length);
  assert.equal(row[0], 'Null Pointers');
  assert.equal(row[row.length - 1], 'No');
  assert.equal(header()[header().length - 1], 'Checked In');
});

test('squad size is enforced', () => {
  assert.match(register(squad({ members: [person('1111', { phone: '9876543210' })] }), []).error, /2 to 3/);
  assert.match(register(squad({ members: [1, 2, 3, 4].map((n) => person('111' + n)) }), []).error, /2 to 3/);
});

test('a register number works once, in any position and any case', () => {
  const rows = [saved(squad({ members: [person('9001', { phone: '9876543210' }), person('ab12')] }))];
  assert.match(register(squad({ squad: 'Other', members: [person('AB12', { phone: '9876543210' }), person('9009')] }), rows).error, /AB12 is already/);
  assert.match(register(squad({ members: [person('ab12', { phone: '9876543210' }), person('AB12')] }), []).error, /share/);
});

test('squad names are unique', () => {
  assert.match(register(squad({ squad: 'null pointers', members: [person('3001', { phone: '9876543210' }), person('3002')] }), [saved(squad())]).error, /already registered/);
});

test('bad entries are refused', () => {
  assert.ok(register(null, []).error);
  assert.ok(register(squad({ members: [null, null] }), []).error);
  assert.ok(register(squad({ consent: false }), []).error);
  assert.ok(register(squad({ website: 'spam' }), []).error);
  assert.ok(register(squad({ members: [person('2101', { phone: '12' }), person('2102')] }), []).error);
});

test('only @rajalakshmi.edu.in college emails are accepted', () => {
  const valid = register(squad({
    members: [
      person('2101', { phone: '+91 98765 43210', email: 'sachin.g.2025.csbs@rajalakshmi.edu.in' }),
      person('2102', { email: 'FRIEND.2025.CSE@RAJALAKSHMI.EDU.IN' }),
    ],
  }), []);
  assert.ok(valid.row);

  const gmail = register(squad({
    members: [
      person('2101', { phone: '+91 98765 43210', email: 'student@gmail.com' }),
      person('2102'),
    ],
  }), []);
  assert.match(gmail.error, /@rajalakshmi\.edu\.in/);

  const spoofed = register(squad({
    members: [
      person('2101', { phone: '+91 98765 43210', email: 'student@fake-rajalakshmi.edu.in' }),
      person('2102'),
    ],
  }), []);
  assert.match(spoofed.error, /@rajalakshmi\.edu\.in/);
});

test('capacity stops the next squad', () => {
  const full = load(source.replace('MAX_SQUADS = null', 'MAX_SQUADS = 1'));
  assert.match(full.register(squad({ squad: 'Late', members: [person('4001', { phone: '9876543210' }), person('4002')] }), [saved(squad())]).error, /taken/);
});

test('cells cannot run as formulas', () => assert.equal(asText('=HYPERLINK("x")'), '\'=HYPERLINK("x")'));

test('doPost saves once, refuses the repeat, and always frees the lock', () => {
  const app = loadApp();
  assert.equal(app.post(squad()).ok, true);
  assert.match(app.post(squad()).error, /already registered/);
  assert.equal(app.post('nonsense').ok, false);
  assert.equal(app.mock.tabs.Registrations._rows().length, 2); // header and one squad
  assert.equal(app.locked(), 0);
});

test('blank rows and lowercase manually edited regnos do not break register()', () => {
  const existing = [
    ['', '', '', ''],
    saved(squad({ members: [person('9001', { phone: '9876543210' }), person('xy99')] })).map((v) =>
      v === 'XY99' ? ' xy99 ' : v
    ),
    [],
  ];
  assert.match(
    register(squad({ squad: 'Fresh', members: [person('XY99', { phone: '9876543210' }), person('8888')] }), existing).error,
    /XY99 is already/
  );
  const ok = register(squad({ squad: 'Clean', members: [person('7771', { phone: '9876543210' }), person('7772')] }), existing);
  assert.ok(ok.row);
});

test('doGet returns public config and meta without leaking ADMIN_KEY, whatsappUrl, or registrations', () => {
  const app = loadApp(source, { ADMIN_KEY: 'secret-999' });
  app.post({
    action: 'admin_save_config',
    adminKey: 'secret-999',
    config: {
      open: true,
      minTeam: 2,
      maxTeam: 3,
      maxSquads: 5,
      bannerEnabled: true,
      bannerText: 'Hall changed to Block B!',
      footerTagline: 'Debug fast. Win big.',
      footerStatus: 'SYSTEM STATUS: SPOTS ALMOST FULL',
      footerBullets: 'Line one\nLine two',
      closedMessage: 'Registrations are full.',
      confirmMessage: 'See you at 9:30 am!',
      whatsappUrl: 'https://chat.whatsapp.com/SECRETINVITE',
    },
  });
  const regRes = app.post(squad());
  assert.equal(regRes.ok, true);
  assert.equal(regRes.confirmMessage, 'See you at 9:30 am!');
  assert.equal(regRes.whatsappUrl, 'https://chat.whatsapp.com/SECRETINVITE');
  assert.equal(regRes.meta.spotsLeft, 4);

  const pub = app.doGet();
  assert.equal(pub.ok, true);
  assert.equal(pub.config.bannerEnabled, true);
  assert.equal(pub.config.bannerText, 'Hall changed to Block B!');
  assert.equal(pub.config.footerTagline, 'Debug fast. Win big.');
  assert.equal(pub.config.footerStatus, 'SYSTEM STATUS: SPOTS ALMOST FULL');
  assert.equal(pub.config.footerBullets, 'Line one\nLine two');
  assert.equal(pub.config.closedMessage, 'Registrations are full.');
  assert.equal(pub.config.confirmMessage, 'See you at 9:30 am!');
  assert.equal('whatsappUrl' in pub.config, false);
  assert.equal('registrations' in pub, false);
  assert.equal(JSON.stringify(pub).includes('secret-999'), false);
  assert.equal(JSON.stringify(pub).includes('SECRETINVITE'), false);
  assert.equal(pub.meta.registeredSquads, 1);
  assert.equal(pub.meta.spotsLeft, 4);
  assert.equal(pub.meta.effectiveOpen, true);

  // Admin load DOES receive whatsappUrl
  const loaded = app.post({ action: 'admin_load', adminKey: 'secret-999' });
  assert.equal(loaded.config.whatsappUrl, 'https://chat.whatsapp.com/SECRETINVITE');
});

test('auto-close works on deadlineAt and maxSquads with custom closedMessage', () => {
  const app = loadApp(source, { ADMIN_KEY: 'pin-9999' });
  const pastIso = new Date(Date.now() - 60000).toISOString();
  app.post({
    action: 'admin_save_config',
    adminKey: 'pin-9999',
    config: {
      open: true,
      minTeam: 2,
      maxTeam: 3,
      deadlineAt: pastIso,
      closedMessage: 'Cutoff reached — closed!',
    },
  });
  const pub = app.doGet();
  assert.equal(pub.meta.effectiveOpen, false);
  assert.equal(pub.meta.deadlinePassed, true);
  assert.equal(pub.meta.closeReason, 'deadline');
  assert.equal(app.post(squad()).error, 'Cutoff reached — closed!');
});

test('admin_checkin migrates legacy 19-column sheet and toggles Checked In cleanly', () => {
  const app = loadApp(source, { ADMIN_KEY: 'pin-2222' });
  const legacyHdr = [
    'Registered', 'Squad', 'Size', 'Lead phone',
    'M1 name', 'M1 regno', 'M1 email', 'M1 dept', 'M1 year',
    'M2 name', 'M2 regno', 'M2 email', 'M2 dept', 'M2 year',
    'M3 name', 'M3 regno', 'M3 email', 'M3 dept', 'M3 year',
  ];
  const legacyRow = [
    '2026-12-26T10:00:00.000Z', 'Legacy Team', '2', '9876543210',
    'Asha', '2101', 'asha@rajalakshmi.edu.in', 'CSE', '2',
    'Ravi', '2102', 'ravi@rajalakshmi.edu.in', 'CSBS', '2',
    '', '', '', '', '',
  ];
  const sheet = app.mock.book.insertSheet('Registrations');
  sheet._seed([legacyHdr, legacyRow]);

  // Reject wrong PIN
  assert.equal(app.post({ action: 'admin_checkin', adminKey: 'bad', squad: 'Legacy Team', checkedIn: true }).ok, false);

  // Toggle ON
  const on = app.post({ action: 'admin_checkin', adminKey: 'pin-2222', squad: 'legacy team', checkedIn: true });
  assert.equal(on.ok, true);
  assert.equal(on.checkedIn, true);
  assert.equal(sheet._rows()[0].length, 20);
  assert.equal(sheet._rows()[0][19], 'Checked In');
  assert.equal(sheet._rows()[1][19], 'Yes');

  const loaded = app.post({ action: 'admin_load', adminKey: 'pin-2222' });
  assert.equal(loaded.registrations[0].checkedIn, true);
  assert.equal(loaded.registrations[0].members.length, 2);
  assert.equal(loaded.registrations[0].raw[19], 'Yes');

  // Toggle OFF
  assert.equal(app.post({ action: 'admin_checkin', adminKey: 'pin-2222', squad: 'Legacy Team', checkedIn: false }).checkedIn, false);
  assert.equal(sheet._rows()[1][19], 'No');
});

test('admin_update edits squad in place, keeps timestamp and checkedIn, enforces uniqueness', () => {
  const app = loadApp(source, { ADMIN_KEY: 'pin-3333' });
  assert.equal(app.post(squad({ squad: 'Alpha', members: [person('2101', { phone: '9876543210' }), person('2102')] })).ok, true);
  assert.equal(app.post(squad({ squad: 'Beta', members: [person('3101', { phone: '9876543211' }), person('3102')] })).ok, true);
  assert.equal(app.post({ action: 'admin_checkin', adminKey: 'pin-3333', squad: 'Alpha', checkedIn: true }).ok, true);

  const origTs = app.mock.tabs.Registrations._rows()[1][0];

  // Conflict with Beta's squad name
  const dupName = app.post({
    action: 'admin_update',
    adminKey: 'pin-3333',
    originalSquad: 'Alpha',
    squad: 'beta',
    phone: '9999988888',
    members: [person('2101'), person('2102')],
  });
  assert.match(dupName.error, /already registered/);

  // Conflict with Beta's regno
  const dupReg = app.post({
    action: 'admin_update',
    adminKey: 'pin-3333',
    originalSquad: 'Alpha',
    squad: 'Alpha Renamed',
    phone: '9999988888',
    members: [person('3101'), person('2102')],
  });
  assert.match(dupReg.error, /3101 is already/);

  // Reject non-college email
  const badEmail = app.post({
    action: 'admin_update',
    adminKey: 'pin-3333',
    originalSquad: 'Alpha',
    squad: 'Alpha Renamed',
    phone: '9999988888',
    members: [person('2101', { email: 'me@gmail.com' }), person('2102')],
  });
  assert.match(badEmail.error, /@rajalakshmi\.edu\.in/);

  // Valid update keeping own regnos, changing squad name, lead phone, and member 2 name
  const ok = app.post({
    action: 'admin_update',
    adminKey: 'pin-3333',
    originalSquad: 'Alpha',
    squad: 'Alpha Fixed',
    phone: '9999988888',
    members: [
      person('2101', { name: 'Asha Fixed' }),
      person('2102', { name: 'Vikram', dept: 'IT', year: '3' }),
    ],
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.registration.squad, 'Alpha Fixed');
  assert.equal(ok.registration.phone, '9999988888');
  assert.equal(ok.registration.checkedIn, true);
  assert.equal(ok.registration.registered, origTs);
  assert.equal(ok.registration.members[0].name, 'Asha Fixed');
  assert.equal(ok.registration.members[1].dept, 'IT');
});

test('admin actions enforce ADMIN_KEY, save live config, load, and delete squads', () => {
  const app = loadApp(source, { ADMIN_KEY: 'pin-4321' });
  assert.equal(app.post({ action: 'admin_load', adminKey: 'wrong' }).ok, false);
  assert.equal(app.post({ action: 'admin_save_config', adminKey: 'wrong', config: { open: false } }).ok, false);
  assert.equal(app.post({ action: 'admin_delete', adminKey: 'wrong', squad: 'Null Pointers' }).ok, false);
  assert.equal(app.post({ action: 'admin_update', adminKey: 'wrong', originalSquad: 'Null Pointers' }).ok, false);

  assert.equal(app.post(squad()).ok, true);
  const loaded = app.post({ action: 'admin_load', adminKey: 'pin-4321' });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.registrations.length, 1);
  assert.equal(loaded.registrations[0].squad, 'Null Pointers');
  assert.equal(loaded.registrations[0].members.length, 2);

  // Save config with maxSquads=1, venue, contact, and verify live enforcement
  const savedCfg = app.post({
    action: 'admin_save_config',
    adminKey: 'pin-4321',
    config: {
      open: true,
      date: '20 Feb 2027, 10:00 am',
      venue: 'Main Auditorium',
      fee: 'Free',
      deadline: '18 Feb 2027',
      prizes: '₹10,000',
      contact: 'ieeecs@college.edu',
      minTeam: 1,
      maxTeam: 4,
      maxSquads: 1,
    },
  });
  assert.equal(savedCfg.ok, true);
  assert.equal(app.doGet().config.venue, 'Main Auditorium');
  assert.equal(app.doGet().config.maxSquads, 1);

  // Capacity=1 from live Config tab blocks the next squad
  const blocked = app.post(squad({ squad: 'Late Squad', members: [person('5001', { phone: '9876543210' })] }));
  assert.match(blocked.error, /taken/);

  // Close registration from live Config tab
  app.post({
    action: 'admin_save_config',
    adminKey: 'pin-4321',
    config: { ...savedCfg.config, open: false },
  });
  assert.match(
    app.post(squad({ squad: 'Closed Squad', members: [person('6001', { phone: '9876543210' })] })).error,
    /closed/i
  );

  // Delete existing squad
  assert.equal(app.post({ action: 'admin_delete', adminKey: 'pin-4321', squad: 'null pointers' }).ok, true);
  assert.equal(app.post({ action: 'admin_load', adminKey: 'pin-4321' }).registrations.length, 0);
  assert.equal(app.post({ action: 'admin_delete', adminKey: 'pin-4321', squad: 'missing' }).ok, false);
  assert.equal(app.locked(), 0);
});

test('live Config tab expanding maxTeam updates the header row on next registration (keeping Checked In at end)', () => {
  const app = loadApp(source, { ADMIN_KEY: 'pin-1111' });
  assert.equal(app.post(squad()).ok, true);
  assert.equal(app.post({ action: 'admin_checkin', adminKey: 'pin-1111', squad: 'Null Pointers', checkedIn: true }).ok, true);
  assert.equal(app.mock.tabs.Registrations._rows()[0].length, 4 + 3 * 5 + 1);

  app.post({
    action: 'admin_save_config',
    adminKey: 'pin-1111',
    config: { open: true, minTeam: 2, maxTeam: 4, maxSquads: null },
  });
  const big = squad({
    squad: 'Four Pack',
    members: [person('8001', { phone: '9876543210' }), person('8002'), person('8003'), person('8004')],
  });
  assert.equal(app.post(big).ok, true);
  const rows = app.mock.tabs.Registrations._rows();
  assert.equal(rows[0].length, 4 + 4 * 5 + 1);
  assert.equal(rows[0][24], 'Checked In');
  assert.equal(rows[1][24], 'Yes'); // preserved from before expansion!
  assert.equal(rows[2][20], '8004');
  assert.equal(rows[2][24], 'No');
});

test('xlsx.js produces a valid ZIP/XLSX binary and safe CSV', () => {
  assert.equal(colName(0), 'A');
  assert.equal(colName(25), 'Z');
  assert.equal(colName(26), 'AA');
  assert.equal(escapeXml('<a&b>"\''), '&lt;a&amp;b&gt;&quot;&apos;');

  const rows = [
    ['Registered', 'Squad', 'Phone', 'Note', 'Checked In'],
    ['2026-12-26', 'Null & <Pointers>', '+91 98765 43210', '=cmd|"/c calc"!A0', 'Yes'],
  ];
  const bytes = buildXlsx('Registrations', rows);
  assert.ok(bytes instanceof Uint8Array);
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  const eocdOffset = bytes.length - 22;
  assert.equal(bytes[eocdOffset], 0x50);
  assert.equal(bytes[eocdOffset + 1], 0x4b);
  assert.equal(bytes[eocdOffset + 2], 0x05);
  assert.equal(bytes[eocdOffset + 3], 0x06);

  const csv = buildCsv(rows);
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes('+91 98765 43210'));
  assert.ok(csv.includes("'=cmd|\"\"/c calc\"\"!A0"));
});

test('security: Code.gs fails closed on default placeholder ADMIN_KEY and admin.js holds no auth hashes', () => {
  const defaultApp = loadApp(source, {});
  assert.equal(defaultApp.post({ action: 'admin_load', adminKey: 'CHANGE_THIS_PIN' }).ok, false);
  assert.equal(defaultApp.post({ action: 'admin_load', adminKey: '' }).ok, false);

  const securedApp = loadApp(source, { ADMIN_KEY: 'REC-ER-TestRotatedKey' });
  assert.equal(securedApp.post({ action: 'admin_load', adminKey: 'CHANGE_THIS_PIN' }).ok, false);
  assert.equal(securedApp.post({ action: 'admin_load', adminKey: 'REC-ER-TestRotatedKey' }).ok, true);

  const adminSrc = readFileSync(new URL('../admin.js', import.meta.url), 'utf8');
  assert.equal(adminSrc.includes('EXPECTED_SHA256'), false);
  assert.equal(adminSrc.includes('EXPECTED_FNV32'), false);
  assert.equal(adminSrc.includes('verifyPinLocally'), false);
});

test('places left can be hidden and shown again without touching the limit', () => {
  const app = loadApp(source, { ADMIN_KEY: 'pin-5555' });
  const save = (more) => app.post({ action: 'admin_save_config', adminKey: 'pin-5555', config: { open: true, minTeam: 2, maxTeam: 3, maxSquads: 1, ...more } });
  assert.equal(app.doGet().config.showSpots, true);
  assert.equal(save({ showSpots: false }).config.showSpots, false);
  assert.equal(app.doGet().config.showSpots, false);
  assert.equal(app.post(squad()).ok, true);
  assert.equal(app.doGet().meta.effectiveOpen, false);
  assert.equal(save({ showSpots: true }).config.showSpots, true);
  assert.equal(app.doGet().config.showSpots, true);
  assert.equal(save({}).config.showSpots, true);
});
