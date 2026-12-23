// node --test apps-script/register.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('./Code.gs', import.meta.url), 'utf8');
const load = (src = source) => vm.runInNewContext(`${src}; ({ register, asText, header })`);
const { register, asText, header } = load();
const person = (regno, more = {}) => ({ name: 'Asha', regno, email: 'asha@example.com', dept: 'CSE', year: '2', ...more });
const squad = (more = {}) => ({ squad: 'Null Pointers', consent: true, website: '', members: [person('2101', { phone: '+91 98765 43210' }), person('2102')], ...more });
const saved = (data) => ['now', ...register(data, []).row.map(String)];

test('a good squad becomes one row that lines up with the header', () => {
  const { row } = register(squad(), []);
  assert.equal(row.length + 1, header().length);
  assert.equal(row[0], 'Null Pointers');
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
test('capacity stops the next squad', () => {
  const full = load(source.replace('MAX_SQUADS = null', 'MAX_SQUADS = 1'));
  assert.match(full.register(squad({ squad: 'Late', members: [person('4001', { phone: '9876543210' }), person('4002')] }), [saved(squad())]).error, /taken/);
});
test('cells cannot run as formulas', () => assert.equal(asText('=HYPERLINK("x")'), '\'=HYPERLINK("x")'));
test('doPost saves once, refuses the repeat, and always frees the lock', () => {
  const rows = [];
  let locked = 0;
  const sheet = {
    getLastRow: () => rows.length,
    appendRow: (r) => rows.push(r.map((v) => (String(v)[0] === "'" ? v.slice(1) : String(v)))),
    getDataRange: () => ({ getDisplayValues: () => rows }),
  };
  const tabs = {};
  const { doPost } = vm.runInNewContext(`${source}; ({ doPost })`, {
    LockService: { getScriptLock: () => ({ tryLock: () => ++locked, releaseLock: () => --locked }) },
    SpreadsheetApp: { flush() {}, getActiveSpreadsheet: () => ({ getSheetByName: (n) => tabs[n], insertSheet: (n) => (tabs[n] = sheet) }) },
    ContentService: { MimeType: {}, createTextOutput: (t) => ({ setMimeType: () => JSON.parse(t) }) },
  });
  const post = (contents) => doPost({ postData: { contents } });
  assert.equal(post(JSON.stringify(squad())).ok, true);
  assert.match(post(JSON.stringify(squad())).error, /already registered/);
  assert.equal(post('nonsense').ok, false);
  assert.equal(rows.length, 2); // header and one squad
  assert.equal(locked, 0);
});
