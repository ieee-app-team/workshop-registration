// The playable half of the page: five sabotaged lines, five letters.
const EXHIBITS = {
  A: {
    letter: 'V', file: 'headline.css', before: 'h1 { font-stretch: ', bug: 'chaos', after: '; }', answers: ['normal', '100%'], result: 'The headline is whole again.',
    clues: ['headline.css, the font-stretch value.', 'The browser has no width called chaos, so every letter picks its own.', 'The everyday value is normal. Type it in.'],
  },
  B: {
    letter: 'A', file: 'PassScreen.jsx', before: '<Button ', bug: 'onPres', after: '={getPass} />', answers: ['onPress'], result: 'The button works and the pass is out.',
    clues: ['PassScreen.jsx, the name before the equals sign.', 'The button listens for a press. Nobody is calling it by its full name.', 'React Native spells it onPress, with two s.'],
  },
  C: {
    letter: 'N', file: 'schedule.js', before: 'phases.sort((a, b) => ', bug: 'b - a', after: ')', answers: ['a-b'], result: 'The schedule now runs from briefing to autopsy.',
    clues: ['schedule.js, inside the sort.', 'The subtraction decides the direction. This one runs latest first.', 'Swap the two letters: a - b.'],
  },
  D: {
    letter: 'C', file: 'ClueBank.jsx', before: 'const [tokens, setTokens] = useState(', bug: '0', after: ')', answers: ['3'], result: 'The clue bank holds 3 tokens.',
    clues: ['ClueBank.jsx, the starting state.', 'State begins at whatever useState is given. This squad starts broke.', 'Every squad starts with 3.'],
  },
  E: {
    letter: 'E', file: 'rules.js', before: 'const aiAllowed = ', bug: 'true', after: ';', answers: ['false'], result: 'The rule reads No AI again.',
    clues: ['rules.js, the value of aiAllowed.', 'One word decides whether chatbots get in. Read the rule, then the code.', 'The opposite of true is false.'],
  },
};
const CLUES = [['Forensics', 0], ['Witness', 1], ['Tip-Off', 2]];
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
// Five exhibits share the same buttons, so each one says its exhibit to a screen reader.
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
  $('[data-tray]').replaceChildren(...keys.map((k) => make('span', { textContent: got(k) ? EXHIBITS[k].letter : '?', className: got(k) ? 'is-found' : '' })));
  $('[data-tray]').setAttribute('aria-label', `Case code: ${solved.size} of 5 letters found`);
  $('[data-slots]').replaceChildren(...keys.map((k) => make('li', {}, got(k)
    ? make('span', { className: 'slot is-found', textContent: EXHIBITS[k].letter })
    : make('a', { className: 'slot', href: `#exhibit-${k.toLowerCase()}`, ariaLabel: `Exhibit ${k}, not fixed yet`, textContent: '?' }, make('span', { textContent: `Exhibit ${k}` })))));
  if (solved.size === 5) $('[data-code-note]').textContent = 'VANCE. The intern signed the sabotage. That was the warm-up: the real case has five new screens and a clock.';
  else if (solved.size) $('[data-code-note]').textContent = `${solved.size} of 5 found. The red slots take you to the bugs you have left.`;
}

const onFix = {
  B: () => { $('[data-pass]').hidden = false; $('[data-taps]').textContent = 'Pass issued'; },
  C: () => {
    const list = $('[data-phases]');
    const sort = () => list.append(...$$('li', list).reverse());
    // Scoped to the list where the browser can, so the rest of the page stays clickable.
    const stage = [list, document].find((s) => s.startViewTransition);
    if (stage && !matchMedia('(prefers-reduced-motion: reduce)').matches) stage.startViewTransition(sort); else sort();
  },
  D: () => { $('[data-count]').textContent = 3; },
};

function buildPatch(host) {
  const key = host.dataset.patch;
  const x = EXHIBITS[key];
  const input = make('input', { id: `patch-${key}`, value: x.bug, autocomplete: 'off', autocapitalize: 'none', spellcheck: false, maxLength: 16 });
  input.style.setProperty('--ch', Math.max(x.bug.length, ...x.answers.map((a) => a.length)) + 1);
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
      say.textContent = cost ? `${x.clues[i]} Tokens left: ${tokens}.` : x.clues[i];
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
    if (!x.answers.includes(typed)) {
      say.textContent = x.answers.some((a) => a.toLowerCase() === typed.toLowerCase()) ? 'Close. Check your capitals.'
        : typed === x.bug.replace(/\s/g, '') ? 'That is the broken value. Type over it, or take a clue.' : 'Still broken. Try another value, or take a clue.';
      input.select();
      return;
    }
    solved.add(key);
    input.readOnly = true;
    input.focus({ preventScroll: true });
    run.disabled = true;
    label(run, 'Fixed', key);
    $('.patch__clues', form).style.visibility = 'hidden'; // keeps its height, so nothing below jumps
    say.textContent = `Fixed. ${x.result} Your letter is ${x.letter}.`;
    host.closest('.exhibit').classList.add('is-fixed');
    onFix[key]?.();
    drawCode();
  };
  host.append(form);
}

// Break the page. Without script none of this runs and everything reads correctly.
$('[data-phases]').append(...$$('[data-phases] > li').reverse());
$$('[data-patch]').forEach(buildPatch);
$('[data-count]').textContent = 0;
drawCode();
let taps = 0;
$('[data-dead]').onclick = () => { taps++; $('[data-taps]').textContent = solved.has('B') ? 'Pass issued' : `You tapped ${taps} ${taps > 1 ? 'times' : 'time'}. Taps received: 0`; };
