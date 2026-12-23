// The working half of the page: event details from config.js, then the squad form.
(() => {
  const cfg = window.CASE404;
  const form = $('[data-register]');
  const status = $('[data-status]');
  const members = $('[data-members]');
  const submit = $('[type=submit]', form);

  // Event details: known ones get a row, the rest share one line.
  const LABELS = { date: 'Date', venue: 'Venue', fee: 'Fee', deadline: 'Register by', prizes: 'Prizes' };
  const facts = $('[data-facts]');
  const row = (dt, dd) => make('div', {}, make('dt', { textContent: dt }), make('dd', {}, dd));
  const known = Object.keys(LABELS).filter((k) => cfg[k]);
  const pending = Object.keys(LABELS).filter((k) => !cfg[k]);
  facts.prepend(...known.map((k) => row(LABELS[k], cfg[k])));
  if (pending.length) {
    const list = new Intl.ListFormat('en-GB').format(pending);
    facts.append(row('Still sealed', make('span', { className: 'fill', textContent: `${list[0].toUpperCase()}${list.slice(1)} to be announced` })));
  }
  if (cfg.date || cfg.venue) {
    $('[data-when]').textContent = [cfg.date, cfg.venue].filter(Boolean).join(', ');
    $('[data-when]').hidden = false;
  }
  if (cfg.contact) {
    const p = $('[data-contact]');
    p.append(make('a', { href: `mailto:${cfg.contact}`, textContent: cfg.contact }));
    p.hidden = false;
  }

  // Members: one fieldset each. Extra ones are disabled, so they are neither checked nor sent.
  const sizes = [];
  for (let n = 1; n <= cfg.maxTeam; n++) {
    const set = $('#member').content.firstElementChild.cloneNode(true);
    $('legend', set).textContent = n === 1 ? 'Squad lead' : `Member ${n}`;
    if (n === 1) {
      const phone = $('.field', set).cloneNode(true);
      phone.className = 'field';
      $('label', phone).textContent = 'Phone';
      Object.assign($('input', phone), { type: 'tel', maxLength: 16 }).dataset.f = 'phone';
      $('[data-f=email]', set).closest('.field').after(phone);
    }
    $$('[data-f]', set).forEach((el) => {
      el.id = el.name = `m${n}_${el.dataset.f}`;
      // A section per member lets the browser offer a different saved person for each.
      const token = { name: 'name', email: 'email', phone: 'tel' }[el.dataset.f];
      if (token) el.autocomplete = `section-m${n} ${token}`;
      el.previousElementSibling.htmlFor = el.id;
      el.nextElementSibling.id = `${el.id}-help`;
    });
    members.append(set);
    if (n >= cfg.minTeam) sizes.push(n);
  }
  const setSize = (size) => [...members.children].forEach((set, i) => { set.hidden = set.disabled = i >= size; });
  $('[data-sizes]').append(...sizes.flatMap((n) => {
    const r = make('input', { type: 'radio', name: 'size', id: `size-${n}`, value: n, checked: n === cfg.maxTeam });
    r.onchange = () => setSize(n);
    return [r, make('label', { htmlFor: r.id, textContent: n === 1 ? 'Solo' : `${n} members` })];
  }));
  setSize(cfg.maxTeam);

  if (!cfg.open) form.replaceChildren(make('p', { className: 'lead', textContent: 'Registration has closed.' }));

  // Checks: on leaving a field, then as it is corrected.
  const EMPTY = { squad: 'Give your squad a name.', name: 'Enter their full name, as it should appear on the certificate.', regno: 'Enter the college register number.', email: 'Enter an email. The certificate goes there.', phone: 'Enter a phone number the organisers can call.', dept: 'Enter the department.', year: 'Choose a year.', consent: 'Tick this to register. The event is AI-free and recorded.' };
  const kind = (el) => el.dataset.f || el.name;
  function problem(el) {
    const v = el.type === 'checkbox' ? (el.checked ? 'yes' : '') : el.value.trim();
    const k = kind(el);
    if (!v) return EMPTY[k];
    if (k === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'That address looks incomplete. Write it as name@example.com.';
    if (k === 'phone' && !/^\d{10,13}$/.test(v.replace(/[\s+()-]/g, ''))) return 'That number looks short. Use 10 digits, or add a country code.';
    if (k === 'regno') {
      if (!/^[A-Za-z0-9-]{4,20}$/.test(v)) return 'Use letters and digits only, at least 4 of them.';
      const twin = fields().find((o) => o !== el && kind(o) === 'regno' && o.value.trim().toUpperCase() === v.toUpperCase());
      if (twin) return 'Two members share this number. Each member needs their own.';
    }
    return '';
  }
  const fields = () => $$('input[required], select[required]', form).filter((el) => !el.matches(':disabled'));
  // Firefox and Safari call an empty required field invalid from the start unless told otherwise.
  $$('[required]', form).forEach((el) => el.setAttribute('aria-invalid', 'false'));
  const help = (el) => document.getElementById(`${el.name}-help`);
  function show(el, msg = problem(el)) {
    help(el).textContent = msg;
    el.setAttribute('aria-invalid', String(!!msg));
    if (msg) el.setAttribute('aria-describedby', help(el).id); else el.removeAttribute('aria-describedby');
    return !msg;
  }
  form.addEventListener('focusout', (e) => { if (e.target.required && e.target.value.trim() && e.target.type !== 'checkbox') show(e.target); });
  form.addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid') === 'true') show(e.target); });

  function finish(data) {
    const done = $('[data-done]');
    done.append(
      make('h3', { textContent: `${data.squad} is on the case` }),
      make('ul', {}, ...data.members.map((m) => make('li', { textContent: `${m.name}, ${m.regno}` }))),
      make('p', { textContent: 'You are registered. Take a screenshot for check-in.' }));
    form.hidden = true;
    done.hidden = false;
    done.focus();
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    const bad = fields().filter((el) => !show(el));
    if (bad.length) {
      status.textContent = bad.length === 1 ? 'One field needs fixing.' : `${bad.length} fields need fixing.`;
      bad[0].focus();
      return;
    }
    if (!cfg.endpoint) { status.textContent = 'Nothing was sent. This form is not connected yet.'; return; }

    const v = (name) => form.elements[name].value.trim();
    const size = Number(form.elements.size.value);
    const data = {
      squad: v('squad'), consent: true, website: form.elements.website.value,
      members: Array.from({ length: size }, (_, i) => Object.fromEntries(
        ['name', 'regno', 'email', 'dept', 'year', ...(i ? [] : ['phone'])].map((f) => [f, v(`m${i + 1}_${f}`)]))),
    };
    submit.disabled = true;
    submit.textContent = 'Registering…';
    status.textContent = '';
    try {
      // text/plain keeps this a simple request: Apps Script cannot answer a CORS preflight.
      const res = await fetch(cfg.endpoint, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data), signal: AbortSignal.timeout(45000) });
      const reply = await res.json();
      if (reply.ok) { finish(data); return; }
      status.textContent = reply.error;
    } catch {
      status.textContent = 'No answer from the server. Check your connection and press Register again. If it already went through, you will be told.';
    }
    submit.disabled = false;
    submit.textContent = 'Register squad';
  });
})();
