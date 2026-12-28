// The playable half of the page: three sabotaged lines, three letters.
// Nice try. Nothing here is written out; the exhibits are quicker to solve than to decode.
const EXHIBITS = {
  A: {
    file: 'headline.css', before: 'h1 { font-stretch: ', bug: 'chaos', after: '; }', width: 7,
    checks: [3248273425, 727206684],
    sealed: 'eyJsZXR0ZXIiOiJGIiwicmVzdWx0IjoiVGhlIGhlYWRsaW5lIGlzIHdob2xlIGFnYWluLiIsImNsdWVzIjpbImhlYWRsaW5lLmNzcywgdGhlIGZvbnQtc3RyZXRjaCB2YWx1ZS4iLCJUaGUgYnJvd3NlciBoYXMgbm8gd2lkdGggY2FsbGVkIGNoYW9zLCBzbyBldmVyeSBsZXR0ZXIgcGlja3MgaXRzIG93bi4iLCJUaGUgZXZlcnlkYXkgdmFsdWUgaXMgbm9ybWFsLiBUeXBlIGl0IGluLiJdfQ==',
  },
  B: {
    file: 'ClueBank.jsx', before: 'const [tokens, setTokens] = useState(', bug: '0', after: ')', width: 2,
    checks: [2623614906],
    sealed: 'eyJsZXR0ZXIiOiJJIiwicmVzdWx0IjoiVGhlIGNsdWUgYmFuayBob2xkcyAzIHRva2Vucy4iLCJjbHVlcyI6WyJDbHVlQmFuay5qc3gsIHRoZSBzdGFydGluZyBzdGF0ZS4iLCJTdGF0ZSBiZWdpbnMgYXQgd2hhdGV2ZXIgdXNlU3RhdGUgaXMgZ2l2ZW4uIFRoaXMgc3F1YWQgc3RhcnRzIGJyb2tlLiIsIkV2ZXJ5IHNxdWFkIHN0YXJ0cyB3aXRoIDMuIl0sImNvdW50IjozfQ==',
  },
  C: {
    file: 'rules.js', before: 'const needsInstall = ', bug: 'true', after: ';', width: 6,
    checks: [1302077899],
    sealed: 'eyJsZXR0ZXIiOiJYIiwicmVzdWx0IjoiVGhlIHJ1bGUgcmVhZHMgTm8gaW5zdGFsbHMgYWdhaW4uIiwiY2x1ZXMiOlsicnVsZXMuanMsIHRoZSB2YWx1ZSBvZiBuZWVkc0luc3RhbGwuIiwiT25lIHdvcmQgZGVjaWRlcyB3aGV0aGVyIHNxdWFkcyBtdXN0IGluc3RhbGwgYW55dGhpbmcuIENocm9tZSBpcyBhbGwgdGhleSBuZWVkLiIsIlRoZSBvcHBvc2l0ZSBvZiB0cnVlIGlzIGZhbHNlLiJdfQ==',
  },
};
const ENDING = 'IlRoYXQgc3BlbGxzIEZJWCwgYW5kIHRoZSBwYWdlIHdvcmtzIGFnYWluLiBUaGlzIHdhcyB0aGUgd2FybS11cDogdGhlIHJlYWwgY2FzZSBoYXMgZml2ZSBuZXcgc2NyZWVucyBhbmQgYSBjbG9jay4i';
const open = (sealed) => JSON.parse(atob(sealed));
const hash = (text) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
const CLUES = [['Forensics', 0], ['Witness', 1], ['Tip-Off', 2]];
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
// The exhibits share the same buttons, so each one says its exhibit to a screen reader.
const label = (btn, text, key) => btn.replaceChildren(text, make('span', { className: 'visually-hidden', textContent: `, Exhibit ${key}` }));
const solved = new Set();
let tokens = 3;

// Exhibit A: the headline is drawn twice, cut across the middle, so the halves can tear apart.
const WIDTHS = [125, 62, 85, 125, 62, 115, 62, 125, 62, 118];
$('[data-crash]').replaceChildren(...['top', 'low'].map((half) => {
  let i = 0;
  const words = ['ESCAPE', 'ROOM'].map((w) => make('span', { className: 'crash__word' }, ...[...w].map((ch) => {
    const s = make('span', { textContent: ch });
    s.style.setProperty('--w', WIDTHS[i++] + '%');
    return s;
  })));
  return make('span', { className: `crash__half crash__half--${half}` }, ...words);
}));

function drawCode() {
  const keys = Object.keys(EXHIBITS);
  const got = (k) => solved.has(k);
  $('[data-tray]').replaceChildren(...keys.map((k) => make('span', { textContent: got(k) ? open(EXHIBITS[k].sealed).letter : '?', className: got(k) ? 'is-found' : '' })));
  $('[data-tray]').setAttribute('aria-label', `Case code: ${solved.size} of ${keys.length} letters found`);
  $('[data-slots]').replaceChildren(...keys.map((k) => make('li', {}, got(k)
    ? make('span', { className: 'slot is-found', textContent: open(EXHIBITS[k].sealed).letter })
    : make('a', { className: 'slot', href: `#exhibit-${k.toLowerCase()}`, ariaLabel: `Exhibit ${k}, not fixed yet`, textContent: '?' }, make('span', { textContent: `Exhibit ${k}` })))));
  if (solved.size === keys.length) $('[data-code-note]').textContent = open(ENDING);
  else if (solved.size) $('[data-code-note]').textContent = `${solved.size} of ${keys.length} found. The red slots take you to the bugs you have left.`;
}

function buildPatch(host) {
  const key = host.dataset.patch;
  const x = EXHIBITS[key];
  const input = make('input', { id: `patch-${key}`, value: x.bug, autocomplete: 'off', autocapitalize: 'none', spellcheck: false, maxLength: 16 });
  input.style.setProperty('--ch', x.width);
  const run = make('button', { className: 'btn btn--quiet', type: 'submit' });
  label(run, 'Run fix', key);
  const say = make('p', { className: 'patch__say', role: 'status' });
  const clues = CLUES.map(([name, cost], i) => {
    const b = make('button', { type: 'button', className: 'patch__clue' });
    label(b, `${name}, ${cost ? cost + (cost > 1 ? ' tokens' : ' token') : 'free'}`, key);
    let bought = !cost;
    b.onclick = () => {
      if (!bought && tokens < cost) { say.textContent = `That costs ${cost}. You have ${tokens} left. Forensics is always free.`; return; }
      if (!bought) { tokens -= cost; bought = true; label(b, `${name}, paid`, key); }
      const clue = open(x.sealed).clues[i];
      say.textContent = cost ? `${clue} Tokens left: ${tokens}.` : clue;
    };
    return b;
  });
  const form = make('form', { className: 'patch' },
    make('label', { className: 'patch__file', htmlFor: input.id, textContent: `Exhibit ${key}: fix one value in ${x.file}` }),
    make('div', { className: 'patch__row' }, make('code', {}, x.before, input, x.after), run),
    say, make('div', { className: 'patch__clues' }, ...clues));
  form.onsubmit = (e) => {
    e.preventDefault();
    if (solved.has(key)) return;
    const typed = input.value.replace(/\s/g, '');
    const fits = (value) => x.checks.includes(hash(`${key}:${value}`));
    if (!fits(typed)) {
      say.textContent = fits(typed.toLowerCase()) ? 'Close. Check your capitals.'
        : typed === x.bug.replace(/\s/g, '') ? 'That is the broken value. Type over it, or take a clue.' : 'Still broken. Try another value, or take a clue.';
      input.select();
      return;
    }
    const { letter, result, count } = open(x.sealed);
    solved.add(key);
    input.readOnly = true;
    input.focus({ preventScroll: true });
    run.disabled = true;
    label(run, 'Fixed', key);
    $('.patch__clues', form).style.visibility = 'hidden'; // keeps its height, so nothing below jumps
    say.textContent = `Fixed. ${result} Your letter is ${letter}.`;
    host.closest('.exhibit').classList.add('is-fixed');
    if (count) $('[data-count]').textContent = count;
    drawCode();
  };
  host.append(form);
}

// Break the page. Without script none of this runs and everything reads correctly.
$$('[data-patch]').forEach(buildPatch);
$('[data-count]').textContent = 0;
drawCode();
