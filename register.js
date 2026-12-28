// The working half of the page: event details from config.js (plus live Config tab), then the squad form.
(() => {
  const cfg = { ...(window.ESCAPE_ROOM || window.CASE404 || {}) };
  // Pick up Apps Script URL or preview event details saved from the organiser panel in this browser.
  if (!cfg.endpoint) {
    try {
      const savedUrl = localStorage.getItem('escape_room_endpoint');
      if (savedUrl) cfg.endpoint = savedUrl;
    } catch { /* ignore storage errors */ }
  }
  if (!cfg.endpoint) {
    try {
      const rawLocal = localStorage.getItem('escape_room_local_config');
      if (rawLocal) {
        const parsed = JSON.parse(rawLocal);
        if (parsed && typeof parsed === 'object') Object.assign(cfg, parsed);
      }
    } catch { /* ignore storage errors */ }
  }

  let meta = {
    registeredSquads: 0,
    spotsLeft: null,
    effectiveOpen: cfg.open !== false,
    deadlinePassed: false,
    spotsFull: false,
    closeReason: cfg.open === false ? 'manual' : null,
  };
  let deadlineTimer = null;

  const form = $('[data-register]');
  const closedMsg = $('[data-closed]');
  const status = $('[data-status]');
  const members = $('[data-members]');
  const sizesHost = $('[data-sizes]');
  const submit = $('[type=submit]', form);
  const facts = $('[data-facts]');
  const whenEl = $('[data-when]');
  const contactEl = $('[data-contact]');
  const announceBar = $('[data-announce]');
  const announceText = $('[data-announce-text]');
  const spotsEls = $$('[data-spots]');
  const footerTaglineEl = $('[data-footer-tagline]');
  const footerBulletsEl = $('[data-footer-bullets]');
  const footerStatusEl = $('[data-footer-status]');

  const DEFAULT_FOOTER_TAGLINE = footerTaglineEl ? footerTaglineEl.textContent : 'Fix the app. Beat the clock.';
  const DEFAULT_FOOTER_BULLETS = footerBulletsEl ? $$('li', footerBulletsEl).map((li) => li.textContent) : [];

  const LABELS = { date: 'Date', venue: 'Venue', fee: 'Fee', deadline: 'Register by', prizes: 'Prizes' };
  const PENDING_LABELS = { date: 'date', venue: 'venue', fee: 'fee', deadline: 'registration deadline', prizes: 'prizes' };
  const makeDynamicRow = (dt, dd) => {
    const el = make('div', {}, make('dt', { textContent: dt }), make('dd', {}, dd));
    el.dataset.dynamic = '1';
    return el;
  };

  function computeEffectiveMeta(c, serverMeta) {
    const deadlineMs = c.deadlineAt ? Date.parse(c.deadlineAt) : NaN;
    const deadlinePassed = (!isNaN(deadlineMs) && Date.now() >= deadlineMs) || !!(serverMeta && serverMeta.deadlinePassed);
    const spotsFull = !!(serverMeta && serverMeta.spotsFull);
    const spotsLeft = serverMeta && serverMeta.spotsLeft != null
      ? Number(serverMeta.spotsLeft)
      : (c.maxSquads ? null : null);
    const manualOpen = c.open !== false;
    const effectiveOpen = manualOpen && !deadlinePassed && !spotsFull;
    const closeReason = !manualOpen ? 'manual' : spotsFull ? 'full' : deadlinePassed ? 'deadline' : null;
    return {
      registeredSquads: serverMeta && serverMeta.registeredSquads != null ? Number(serverMeta.registeredSquads) : 0,
      spotsLeft,
      effectiveOpen,
      deadlinePassed,
      spotsFull,
      closeReason,
    };
  }

  function scheduleDeadlineTimer(c) {
    if (deadlineTimer) {
      clearTimeout(deadlineTimer);
      deadlineTimer = null;
    }
    if (!c.deadlineAt) return;
    const msLeft = Date.parse(c.deadlineAt) - Date.now();
    // Schedule live auto-close if deadline is within the next 24 hours.
    if (!isNaN(msLeft) && msLeft > 0 && msLeft < 86400000) {
      deadlineTimer = setTimeout(() => {
        meta = computeEffectiveMeta(cfg, meta);
        renderOpenState(cfg, meta);
        renderFooter(cfg, meta);
        renderSpots(cfg, meta);
      }, msLeft + 500);
    }
  }

  function renderBanner(c) {
    if (!announceBar || !announceText) return;
    const show = c.bannerEnabled === true && !!(c.bannerText && c.bannerText.trim());
    announceBar.hidden = !show;
    if (show) announceText.textContent = c.bannerText.trim();
  }

  function renderDetails(c) {
    $$('[data-dynamic]', facts).forEach((el) => el.remove());
    const known = Object.keys(LABELS).filter((k) => c[k]);
    const pending = Object.keys(LABELS).filter((k) => !c[k]);
    facts.prepend(...known.map((k) => makeDynamicRow(LABELS[k], c[k])));
    if (pending.length) {
      const list = new Intl.ListFormat('en-GB').format(pending.map((k) => PENDING_LABELS[k] || k));
      facts.append(makeDynamicRow('Still sealed', make('span', { className: 'fill', textContent: `${list[0].toUpperCase()}${list.slice(1)} to be announced` })));
    }
    const whenText = [c.date, c.venue].filter(Boolean).join(', ');
    whenEl.textContent = whenText;
    whenEl.hidden = !whenText;
    contactEl.replaceChildren();
    if (c.contact) {
      contactEl.append(make('a', { href: `mailto:${c.contact}`, textContent: c.contact }));
      contactEl.hidden = false;
    } else {
      contactEl.hidden = true;
    }
  }

  function renderSpots(c, m) {
    const cap = Number(c.maxSquads);
    const hasSpots = c.showSpots !== false && cap > 0 && m.spotsLeft != null && !isNaN(m.spotsLeft);
    spotsEls.forEach((el) => {
      if (!hasSpots) {
        el.hidden = true;
        return;
      }
      el.hidden = false;
      el.classList.remove('spots--low', 'spots--full');
      if (m.spotsLeft <= 0) {
        el.textContent = 'Every squad place is taken';
        el.classList.add('spots--full');
      } else if (m.spotsLeft === 1) {
        el.textContent = 'Only 1 squad place left';
        el.classList.add('spots--low');
      } else {
        el.replaceChildren(make('b', { textContent: m.spotsLeft }), ' squad places left');
        if (m.spotsLeft <= 5) el.classList.add('spots--low');
      }
    });
  }

  function renderFooter(c, m) {
    if (footerTaglineEl) {
      footerTaglineEl.textContent = (c.footerTagline && c.footerTagline.trim()) || DEFAULT_FOOTER_TAGLINE;
    }
    if (footerBulletsEl) {
      const items = c.footerBullets && c.footerBullets.trim()
        ? c.footerBullets.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
        : DEFAULT_FOOTER_BULLETS;
      footerBulletsEl.replaceChildren(...items.map((text) => make('li', { textContent: text })));
    }
    if (footerStatusEl) {
      // Settings saved before the restyle hold a fixed "SYSTEM STATUS: ..." line. Treat it as automatic.
      const custom = (c.footerStatus || '').trim();
      const statusText = custom && !/^SYSTEM STATUS:/i.test(custom) ? custom
        : m.effectiveOpen ? 'Registration is open.'
          : m.spotsFull ? 'Every squad place is taken.'
            : m.deadlinePassed ? 'The registration deadline has passed.'
              : 'Registration has closed.';
      footerStatusEl.textContent = statusText;
    }
  }

  let submitted = false;
  function renderOpenState(c, m) {
    if (submitted) return;
    form.hidden = !m.effectiveOpen;
    if (closedMsg) {
      closedMsg.hidden = m.effectiveOpen;
      if (!m.effectiveOpen) {
        const custom = c.closedMessage && c.closedMessage.trim();
        closedMsg.textContent = custom || (
          m.spotsFull
            ? 'Every squad place is taken. Registration has closed.'
            : (m.deadlinePassed ? 'The registration deadline has passed.' : 'Registration has closed.')
        );
      }
    }
  }

  const fields = () => $$('input[required], select[required]', form).filter((el) => !el.matches(':disabled'));
  let currentMin = null;
  let currentMax = null;

  function buildTeamControls(c) {
    const minTeam = Math.max(1, Number(c.minTeam) || 2);
    const maxTeam = Math.max(minTeam, Number(c.maxTeam) || 3);
    if (minTeam === currentMin && maxTeam === currentMax) return;
    currentMin = minTeam;
    currentMax = maxTeam;

    members.replaceChildren();
    sizesHost.replaceChildren();
    const sizes = [];
    for (let n = 1; n <= maxTeam; n++) {
      const set = $('#member').content.firstElementChild.cloneNode(true);
      $('legend', set).textContent = n === 1 ? 'Squad lead' : `Member ${n}`;
      if (n === 1) {
        const phone = $('.field', set).cloneNode(true);
        phone.className = 'field';
        $('label', phone).textContent = 'Phone';
        Object.assign($('input', phone), { type: 'tel', maxLength: 16, placeholder: '+91 98765 43210' }).dataset.f = 'phone';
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
      if (n >= minTeam) sizes.push(n);
    }
    const setSize = (size) => [...members.children].forEach((set, i) => {
      const wasHidden = set.hidden;
      const shouldHide = i >= size;
      set.hidden = set.disabled = shouldHide;
      if (wasHidden && !shouldHide) {
        set.classList.remove('is-entering');
        void set.offsetWidth;
        set.classList.add('is-entering');
      }
    });
    sizesHost.append(...sizes.flatMap((n) => {
      const r = make('input', { type: 'radio', name: 'size', id: `size-${n}`, value: n, checked: n === maxTeam });
      r.onchange = () => setSize(n);
      return [r, make('label', { htmlFor: r.id, textContent: n === 1 ? 'Solo' : `${n} members` })];
    }));
    setSize(maxTeam);
    sizesHost.closest('fieldset').hidden = sizes.length === 1; // one size leaves nothing to choose
    // Firefox and Safari call an empty required field invalid from the start unless told otherwise.
    $$('[required]', form).forEach((el) => el.setAttribute('aria-invalid', 'false'));
  }

  function renderAll(serverMeta) {
    meta = computeEffectiveMeta(cfg, serverMeta || meta);
    renderBanner(cfg);
    renderDetails(cfg);
    renderSpots(cfg, meta);
    renderFooter(cfg, meta);
    buildTeamControls(cfg);
    renderOpenState(cfg, meta);
    scheduleDeadlineTimer(cfg);
  }

  renderAll();

  // Past the first screen and not yet at the form, the header button offers the way out of the puzzles.
  const skip = $('[data-skip]');
  const reached = new Set();
  // The watched area runs from far above the page to mid-screen, so a section stays "reached" however fast you scroll.
  const watch = new IntersectionObserver((entries) => {
    entries.forEach((e) => reached[e.isIntersecting ? 'add' : 'delete'](e.target.id));
    skip.textContent = reached.has('exhibit-b') && !reached.has('register') ? 'Skip to register' : 'Register';
  }, { rootMargin: '99999px 0px -50% 0px' });
  ['#exhibit-b', '#register'].forEach((s) => watch.observe($(s)));

  // If connected to Apps Script, refresh live event details edited from the organiser panel.
  if (cfg.endpoint) {
    const sep = cfg.endpoint.includes('?') ? '&' : '?';
    fetch(`${cfg.endpoint}${sep}action=config`, { method: 'GET', signal: AbortSignal.timeout(10000) })
      .then((res) => res.json())
      .then((reply) => {
        if (!reply || !reply.ok || !reply.config || typeof reply.config !== 'object') return;
        Object.assign(cfg, reply.config);
        renderAll(reply.meta);
      })
      .catch(() => { /* silently fall back to config.js defaults */ });
  }

  // Checks: on leaving a field, then as it is corrected.
  const EMPTY = { squad: 'Give your squad a name.', name: 'Enter their full name, as it should appear on the certificate.', regno: 'Enter the college register number.', email: 'Enter their @rajalakshmi.edu.in college email. The certificate goes there.', phone: 'Enter a phone number the organisers can call.', dept: 'Enter the department.', year: 'Choose a year.' };
  const kind = (el) => el.dataset.f || el.name;
  function problem(el) {
    const v = el.value.trim();
    const k = kind(el);
    if (!v) return EMPTY[k];
    if (k === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'That address looks incomplete. Use your @rajalakshmi.edu.in email.';
      if (!/@rajalakshmi\.edu\.in$/i.test(v)) return 'Use your college email ending in @rajalakshmi.edu.in.';
    }
    if (k === 'phone') {
      const digits = v.replace(/[\s+()-]/g, '');
      if (!/^\d{10,13}$/.test(digits)) return 'Enter a valid phone number (10 to 13 digits).';
    }
    if (k === 'regno') {
      if (!/^[A-Za-z0-9-]{4,20}$/.test(v)) return 'Use letters and digits only, at least 4 of them.';
      const twin = fields().find((o) => o !== el && kind(o) === 'regno' && o.value.trim().toUpperCase() === v.toUpperCase());
      if (twin) return 'Two members share this number. Each member needs their own.';
    }
    return '';
  }
  const help = (el) => document.getElementById(`${el.name}-help`);
  function show(el, msg = problem(el)) {
    const h = help(el);
    if (h) h.textContent = msg;
    el.setAttribute('aria-invalid', String(!!msg));
    if (msg && h) el.setAttribute('aria-describedby', h.id); else el.removeAttribute('aria-describedby');
    return !msg;
  }
  form.addEventListener('focusout', (e) => { if (e.target.required && e.target.value.trim()) show(e.target); });
  const clearOnFix = (e) => { if (e.target.getAttribute && e.target.getAttribute('aria-invalid') === 'true') show(e.target); };
  form.addEventListener('input', clearOnFix);
  form.addEventListener('change', clearOnFix);

  function finish(data, reply) {
    submitted = true;
    const done = $('[data-done]');
    const message = (reply && reply.confirmMessage && String(reply.confirmMessage).trim())
      || (cfg.confirmMessage && cfg.confirmMessage.trim())
      || 'You are registered. Take a screenshot for check-in.';
    const parts = [
      make('h3', { textContent: `${data.squad} is on the case` }),
      make('ul', {}, ...data.members.map((m) => make('li', { textContent: `${m.name}, ${m.regno}` }))),
      make('p', { textContent: message }),
    ];
    const waUrl = reply && reply.whatsappUrl ? String(reply.whatsappUrl).trim() : '';
    if (waUrl && /^https?:\/\/\S+$/i.test(waUrl)) {
      parts.push(
        make('a', {
          className: 'btn',
          href: waUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
          textContent: 'Join the WhatsApp group',
        })
      );
    }
    done.replaceChildren(...parts);
    form.hidden = true;
    if (closedMsg) closedMsg.hidden = true;
    if (reply && reply.meta) {
      meta = computeEffectiveMeta(cfg, reply.meta);
      renderSpots(cfg, meta);
      renderFooter(cfg, meta);
    }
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
      action: 'register',
      // Code.gs refuses entries without `consent`. Nobody is asked here and the Sheet does not store it:
      // permission to record screens is collected at the event.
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
      if (reply.ok) { finish(data, reply); return; }
      status.textContent = reply.error;
    } catch {
      status.textContent = 'No answer from the server. Check your connection and press Register again. If it already went through, you will be told.';
    }
    submit.disabled = false;
    submit.textContent = 'Register squad';
  });
})();
