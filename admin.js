// Escape Room Admin Panel: server-verified login, in-panel Apps Script connection, registrations,
// edit squad, check-in toggle, filtered email copy, Excel/CSV export, full site controls.
(() => {
  const STORAGE_KEY = 'escape_room_endpoint';
  const LOCAL_CFG_KEY = 'escape_room_local_config';

  const defaultCfg = window.ESCAPE_ROOM || window.CASE404 || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const make = (tag, props = {}, ...kids) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...kids);
    return el;
  };

  // DOM refs
  const authSection = $('[data-auth]');
  const dashboardSection = $('[data-dashboard]');
  const signOutBtn = $('[data-signout]');
  const loginForm = $('[data-login-form]');
  const loginEndpointWrap = $('[data-login-endpoint-wrap]');
  const loginEndpointInput = $('#login-endpoint');
  const pinInput = $('#admin-pin');
  const loginBtn = $('[data-login-btn]');
  const resetEndpointBtn = $('[data-reset-endpoint]');
  const loginStatus = $('[data-login-status]');

  const connBanner = $('[data-conn-banner]');
  const goConnectBtn = $('[data-go-connect]');
  const connCard = $('[data-conn-card]');
  const connBody = $('[data-conn-body]');
  const toggleConnBtn = $('[data-toggle-conn]');
  const connPill = $('[data-conn-pill]');
  const connectForm = $('[data-connect-form]');
  const endpointInput = $('#admin-endpoint');
  const connectBtn = $('[data-connect-btn]');
  const testUrlBtn = $('[data-test-url]');
  const copyConfigBtn = $('[data-copy-config]');
  const disconnectBtn = $('[data-disconnect-btn]');
  const connStatus = $('[data-conn-status]');
  const setupHint = $('[data-setup-hint]');
  const bannerPreview = $('[data-banner-preview]');
  const bannerPreviewText = $('[data-banner-preview-text]');
  const toastEl = $('[data-toast]');

  const statSquads = $('[data-stat-squads]');
  const statMembers = $('[data-stat-members]');
  const statCheckedIn = $('[data-stat-checkedin]');
  const statStatus = $('[data-stat-status]');

  const tabs = $$('[data-tab]');
  const panels = $$('[data-panel]');

  const searchInput = $('[data-search]');
  const filterDept = $('[data-filter-dept]');
  const filterYear = $('[data-filter-year]');
  const filterCheckin = $('[data-filter-checkin]');
  const filterSize = $('[data-filter-size]');
  const refreshBtn = $('[data-refresh]');
  const copyEmailsBtn = $('[data-copy-emails]');
  const exportXlsxBtn = $('[data-export-xlsx]');
  const exportCsvBtn = $('[data-export-csv]');
  const regStatus = $('[data-reg-status]');
  const regBody = $('[data-reg-body]');
  const regEmpty = $('[data-reg-empty]');

  const configForm = $('[data-config-form]');
  const saveConfigBtn = $('[data-save-config]');
  const configStatus = $('[data-config-status]');

  const editModal = $('[data-edit-modal]');
  const editForm = $('[data-edit-form]');
  const editSquadInput = $('[data-edit-squad]');
  const editPhoneInput = $('[data-edit-phone]');
  const editMembersHost = $('[data-edit-members]');
  const editAddBtn = $('[data-edit-add]');
  const editCloseBtn = $('[data-edit-close]');
  const editCancelBtn = $('[data-edit-cancel]');
  const editSaveBtn = $('[data-edit-save]');
  const editStatus = $('[data-edit-status]');

  // Session state (admin PIN is kept in memory only, never persisted to localStorage)
  const state = {
    endpoint: '',
    adminKey: '',
    connected: false,
    config: {},
    meta: null,
    header: [],
    registrations: [],
    editingOriginalSquad: null,
    editingMembers: [],
  };

  function getSavedEndpoint() {
    try {
      return defaultCfg.endpoint || localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return defaultCfg.endpoint || '';
    }
  }

  function loadLocalConfig() {
    let saved = {};
    try {
      const raw = localStorage.getItem(LOCAL_CFG_KEY);
      if (raw) saved = JSON.parse(raw) || {};
    } catch {
      saved = {};
    }
    return {
      open: defaultCfg.open !== false,
      date: defaultCfg.date || null,
      venue: defaultCfg.venue || null,
      fee: defaultCfg.fee != null ? defaultCfg.fee : 'Free',
      deadline: defaultCfg.deadline || null,
      deadlineAt: defaultCfg.deadlineAt || null,
      prizes: defaultCfg.prizes || null,
      contact: defaultCfg.contact || null,
      minTeam: defaultCfg.minTeam != null ? defaultCfg.minTeam : 2,
      maxTeam: defaultCfg.maxTeam != null ? defaultCfg.maxTeam : 3,
      maxSquads: defaultCfg.maxSquads != null ? defaultCfg.maxSquads : null,
      showSpots: defaultCfg.showSpots !== false,
      bannerEnabled: defaultCfg.bannerEnabled === true,
      bannerText: defaultCfg.bannerText || null,
      footerTagline: defaultCfg.footerTagline || null,
      footerStatus: defaultCfg.footerStatus || null,
      footerBullets: defaultCfg.footerBullets || null,
      closedMessage: defaultCfg.closedMessage || null,
      confirmMessage: defaultCfg.confirmMessage || null,
      whatsappUrl: defaultCfg.whatsappUrl || null,
      ...saved,
    };
  }

  function saveLocalConfig(cfg) {
    try {
      const copy = { ...cfg };
      delete copy.whatsappUrl; // keep invite link off local preview storage
      localStorage.setItem(LOCAL_CFG_KEY, JSON.stringify(copy));
    } catch { /* ignore storage errors */ }
  }

  function isoToLocalInput(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function localInputToIso(val) {
    if (!val) return null;
    const d = new Date(val);
    if (isNaN(d.getTime())) return null;
    return d.toISOString();
  }

  function syncLoginEndpointVisibility() {
    if (!loginEndpointWrap) return;
    const saved = getSavedEndpoint();
    loginEndpointWrap.hidden = !!saved;
    if (!saved && loginEndpointInput && !loginEndpointInput.value) loginEndpointInput.value = '';
  }
  syncLoginEndpointVisibility();

  let toastTimer = null;
  function showToast(msg, isError = false) {
    if (!toastEl || !msg) return;
    toastEl.textContent = msg;
    toastEl.classList.toggle('is-error', !!isError);
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3200);
  }

  function setStatus(el, msg, isError = false) {
    el.textContent = msg || '';
    el.classList.toggle('is-error', !!isError);
  }

  function setConnBodyOpen(open) {
    if (connBody) connBody.hidden = !open;
    if (toggleConnBtn) toggleConnBtn.textContent = open ? 'Hide' : 'Edit URL';
  }

  function updateBannerPreview() {
    if (!bannerPreview || !bannerPreviewText) return;
    const enabled = $('[data-cfg="bannerEnabled"]').checked;
    const text = $('[data-cfg="bannerText"]').value.trim();
    bannerPreview.hidden = !enabled || !text;
    if (enabled && text) bannerPreviewText.textContent = text;
  }

  function updateConnectionUI() {
    connBanner.hidden = state.connected;
    connPill.textContent = state.connected ? 'Connected' : 'Not connected';
    connPill.classList.toggle('is-warn', !state.connected);
    disconnectBtn.hidden = !state.connected;
    endpointInput.value = state.endpoint || '';
    setConnBodyOpen(!state.connected);
    if (!state.connected && setupHint) setupHint.open = true;
  }

  function todayStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function formatDate(raw) {
    if (!raw) return 'Not recorded';
    const d = new Date(raw);
    if (isNaN(d.getTime())) return String(raw);
    return d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  }

  async function apiPost(payload, urlOverride) {
    const targetUrl = urlOverride || state.endpoint;
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, adminKey: state.adminKey }),
      signal: AbortSignal.timeout(45000),
    });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      const err = new Error();
      err.isDiagnostic = true;
      if (/Script function not found/i.test(text)) {
        err.message = 'Apps Script could not find doPost. Paste apps-script/Code.gs, save it, then use Deploy, Manage deployments, Edit, New version.';
      } else if (/ServiceLogin|accounts\.google\.com|Sign in/i.test(text) || res.status === 401 || res.status === 403) {
        err.message = 'Google asked for sign-in instead of returning JSON. Set "Who has access" to "Anyone" (if your School account restricts this, create the Sheet on a personal @gmail.com account).';
      } else {
        err.message = `Apps Script returned an unexpected response (HTTP ${res.status}). Press Test URL to inspect it.`;
      }
      throw err;
    }
  }

  function switchTab(name) {
    tabs.forEach((btn) => {
      const active = btn.dataset.tab === name;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.panel !== name;
    });
  }

  tabs.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));
  goConnectBtn.addEventListener('click', () => {
    switchTab('details');
    setConnBodyOpen(true);
    connCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    endpointInput.focus({ preventScroll: true });
  });
  if (toggleConnBtn) {
    toggleConnBtn.addEventListener('click', () => {
      setConnBodyOpen(connBody.hidden);
    });
  }
  $('[data-cfg="bannerEnabled"]').addEventListener('change', updateBannerPreview);
  $('[data-cfg="bannerText"]').addEventListener('input', updateBannerPreview);

  $$('[data-status-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('[data-cfg="footerStatus"]').value = btn.dataset.statusPreset;
      showToast(`Status set to ${btn.textContent.toLowerCase()}. Save to publish it.`);
    });
  });

  function updateStats() {
    const totalSquads = state.registrations.length;
    const totalMembers = state.registrations.reduce((sum, r) => sum + (Number(r.size) || (r.members ? r.members.length : 0)), 0);
    const checkedCount = state.registrations.filter((r) => !!r.checkedIn).length;
    const cap = state.config.maxSquads;
    statSquads.textContent = cap ? `${totalSquads} / ${cap}` : String(totalSquads);
    statMembers.textContent = String(totalMembers);
    statCheckedIn.textContent = `${checkedCount} / ${totalSquads}`;

    const deadlinePassed = !!(state.config.deadlineAt && !isNaN(Date.parse(state.config.deadlineAt)) && Date.now() >= Date.parse(state.config.deadlineAt));
    const spotsFull = !!(cap && totalSquads >= cap);
    const isOpen = state.config.open !== false && !deadlinePassed && !spotsFull;

    statStatus.textContent = isOpen ? 'Open' : (spotsFull ? 'Full' : (deadlinePassed ? 'Deadline passed' : 'Closed'));
    statStatus.classList.toggle('is-closed', !isOpen);
  }

  function populateDeptFilter() {
    const current = filterDept.value;
    const depts = new Set();
    state.registrations.forEach((r) => {
      (r.members || []).forEach((m) => {
        if (m.dept && m.dept.trim()) depts.add(m.dept.trim().toUpperCase());
      });
    });
    const sorted = [...depts].sort();
    filterDept.replaceChildren(
      make('option', { value: '', textContent: 'All departments' }),
      ...sorted.map((d) => make('option', { value: d, textContent: d }))
    );
    if (sorted.includes(current)) filterDept.value = current;
  }

  const squadSize = (r) => Number(r.size) || (r.members ? r.members.length : 0);

  function filteredRegistrations() {
    const q = searchInput.value.trim().toLowerCase();
    const dept = filterDept.value.trim().toUpperCase();
    const year = filterYear.value.trim();
    const ci = filterCheckin.value;
    const size = Number($('input:checked', filterSize).value); // 0 = every size

    return state.registrations.filter((r) => {
      if (size && squadSize(r) !== size) return false;
      if (ci === 'yes' && !r.checkedIn) return false;
      if (ci === 'no' && r.checkedIn) return false;
      const members = r.members || [];
      if (dept && !members.some((m) => (m.dept || '').trim().toUpperCase() === dept)) return false;
      if (year && !members.some((m) => String(m.year || '').trim() === year)) return false;
      if (q) {
        const memberText = members
          .map((m) => `${m.name} ${m.regno} ${m.email} ${m.dept} ${m.year}`)
          .join(' ');
        const hay = `${r.squad} ${r.phone} ${r.registered} ${memberText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderRegistrations() {
    $$('[data-size-count]', filterSize).forEach((el) => {
      const size = Number(el.dataset.sizeCount);
      el.textContent = state.registrations.filter((r) => !size || squadSize(r) === size).length;
    });
    const list = filteredRegistrations();
    regBody.replaceChildren();
    if (!list.length) {
      regEmpty.hidden = false;
      if (!state.connected) {
        regEmpty.textContent = 'Google Sheets is not connected yet. Open Event and site to paste your Apps Script URL.';
      } else {
        regEmpty.textContent = state.registrations.length
          ? 'No registrations match the current filters.'
          : 'No squads have registered yet.';
      }
      return;
    }
    regEmpty.hidden = true;

    list.forEach((r) => {
      const membersUl = make('ul', { className: 'member-list' });
      (r.members || []).forEach((m, i) => {
        const title = make('span', {},
          make('b', { textContent: m.name || 'No name' }),
          m.regno ? `, ${m.regno}` : '',
          i === 0 ? ' (lead)' : ''
        );
        const meta = make('span', {
          className: 'member-meta',
          textContent: [m.email, m.dept, m.year ? `Year ${m.year}` : ''].filter(Boolean).join(', '),
        });
        membersUl.append(make('li', {}, title, meta));
      });

      const ciBtn = make('button', {
        className: `btn btn--quiet btn--sm checkin-btn${r.checkedIn ? ' is-checked' : ''}`,
        type: 'button',
        textContent: r.checkedIn ? 'Checked in' : 'Check in',
        ariaLabel: r.checkedIn ? `Checked in: ${r.squad}. Press to undo.` : `Check in ${r.squad}`,
      });
      ciBtn.addEventListener('click', () => handleCheckIn(r, ciBtn));

      const editBtn = make('button', {
        className: 'btn btn--quiet btn--sm',
        type: 'button',
        textContent: 'Edit',
        ariaLabel: `Edit ${r.squad}`,
      });
      editBtn.addEventListener('click', () => openEditModal(r));

      const delBtn = make('button', {
        className: 'btn btn--danger btn--sm',
        type: 'button',
        textContent: 'Delete',
        ariaLabel: `Delete ${r.squad}`,
      });
      delBtn.addEventListener('click', () => handleDelete(r.squad, delBtn));

      // Explicit roles: the phone layout changes display, which would otherwise drop the table semantics.
      const td = (className, ...kids) => {
        const el = make('td', { className }, ...kids);
        el.setAttribute('role', 'cell');
        return el;
      };
      const tr = make('tr', {},
        td('cell-when', formatDate(r.registered)),
        td('squad-name', r.squad),
        td('cell-size', String(r.size || (r.members ? r.members.length : 0))),
        td('cell-phone nowrap', r.phone || 'No phone'),
        td('cell-members', membersUl),
        td('cell-checkin', ciBtn),
        td('cell-actions', make('div', { className: 'row-actions' }, editBtn, delBtn))
      );
      tr.setAttribute('role', 'row');
      regBody.append(tr);
    });
  }

  function fillConfigForm(cfg) {
    $('[data-cfg="open"]').checked = cfg.open !== false;
    $('[data-cfg="date"]').value = cfg.date || '';
    $('[data-cfg="venue"]').value = cfg.venue || '';
    $('[data-cfg="fee"]').value = cfg.fee || '';
    $('[data-cfg="deadline"]').value = cfg.deadline || '';
    $('[data-cfg="deadlineAt"]').value = isoToLocalInput(cfg.deadlineAt);
    $('[data-cfg="prizes"]').value = cfg.prizes || '';
    $('[data-cfg="contact"]').value = cfg.contact || '';
    $('[data-cfg="minTeam"]').value = cfg.minTeam != null ? cfg.minTeam : 2;
    $('[data-cfg="maxTeam"]').value = cfg.maxTeam != null ? cfg.maxTeam : 3;
    $('[data-cfg="maxSquads"]').value = cfg.maxSquads != null ? cfg.maxSquads : '';
    $('[data-cfg="showSpots"]').checked = cfg.showSpots !== false;
    $('[data-cfg="bannerEnabled"]').checked = cfg.bannerEnabled === true;
    $('[data-cfg="bannerText"]').value = cfg.bannerText || '';
    $('[data-cfg="closedMessage"]').value = cfg.closedMessage || '';
    $('[data-cfg="confirmMessage"]').value = cfg.confirmMessage || '';
    $('[data-cfg="whatsappUrl"]').value = cfg.whatsappUrl || '';
    $('[data-cfg="footerTagline"]').value = cfg.footerTagline || '';
    $('[data-cfg="footerStatus"]').value = cfg.footerStatus || '';
    $('[data-cfg="footerBullets"]').value = cfg.footerBullets || '';
    updateBannerPreview();
  }

  function applyLoadedData(reply) {
    state.config = reply.config || {};
    state.meta = reply.meta || null;
    state.header = Array.isArray(reply.header) ? reply.header : [];
    state.registrations = Array.isArray(reply.registrations) ? reply.registrations : [];
    populateDeptFilter();
    updateStats();
    renderRegistrations();
    fillConfigForm(state.config);
  }

  function enterDashboard() {
    authSection.hidden = true;
    dashboardSection.hidden = false;
    signOutBtn.hidden = false;
    resetEndpointBtn.hidden = true;
    updateConnectionUI();
    populateDeptFilter();
    updateStats();
    renderRegistrations();
    fillConfigForm(state.config);
  }

  async function refreshData() {
    if (!state.connected || !state.endpoint) {
      setStatus(regStatus, 'Connect your Apps Script URL under Event and site first.', true);
      return;
    }
    refreshBtn.disabled = true;
    setStatus(regStatus, 'Refreshing…');
    try {
      const reply = await apiPost({ action: 'admin_load' });
      if (!reply.ok) {
        setStatus(regStatus, reply.error || 'Could not refresh registrations.', true);
      } else {
        applyLoadedData(reply);
        setStatus(regStatus, `Loaded ${state.registrations.length} squad${state.registrations.length === 1 ? '' : 's'}.`);
      }
    } catch (err) {
      setStatus(regStatus, (err && err.isDiagnostic) ? err.message : 'Could not reach the server. Check your connection and try again.', true);
    }
    refreshBtn.disabled = false;
  }

  async function handleCheckIn(reg, btn) {
    const nextState = !reg.checkedIn;
    btn.disabled = true;
    setStatus(regStatus, '');
    try {
      const reply = await apiPost({ action: 'admin_checkin', squad: reg.squad, checkedIn: nextState });
      if (!reply.ok) {
        setStatus(regStatus, reply.error || 'Could not update check-in status.', true);
      } else {
        reg.checkedIn = !!reply.checkedIn;
        const ciIdx = state.header.findIndex((c) => String(c || '').trim().toLowerCase() === 'checked in');
        if (ciIdx >= 0 && Array.isArray(reg.raw)) {
          reg.raw[ciIdx] = reg.checkedIn ? 'Yes' : 'No';
        }
        updateStats();
        renderRegistrations();
        setStatus(regStatus, `${reg.squad}: ${reg.checkedIn ? 'Checked in' : 'Not checked in'}.`);
        showToast(`${reg.squad}: ${reg.checkedIn ? 'Checked in' : 'Not checked in'}`);
      }
    } catch (err) {
      setStatus(regStatus, (err && err.isDiagnostic) ? err.message : 'Could not reach the server while updating check-in.', true);
    }
    btn.disabled = false;
  }

  async function handleDelete(squadName, btn) {
    if (!confirm(`Delete squad "${squadName}"? This cannot be undone.`)) return;
    btn.disabled = true;
    btn.textContent = 'Deleting…';
    setStatus(regStatus, '');
    try {
      const reply = await apiPost({ action: 'admin_delete', squad: squadName });
      if (!reply.ok) {
        setStatus(regStatus, reply.error || 'Could not delete squad.', true);
        btn.disabled = false;
        btn.textContent = 'Delete';
        return;
      }
      state.registrations = state.registrations.filter((r) => r.squad.toLowerCase() !== squadName.toLowerCase());
      populateDeptFilter();
      updateStats();
      renderRegistrations();
      setStatus(regStatus, `Deleted "${squadName}".`);
      showToast(`Deleted "${squadName}"`);
    } catch (err) {
      setStatus(regStatus, (err && err.isDiagnostic) ? err.message : 'Could not reach the server while deleting.', true);
      btn.disabled = false;
      btn.textContent = 'Delete';
    }
  }

  // Edit Squad Modal
  function syncEditMembersFromDOM() {
    $$('[data-edit-member-idx]', editMembersHost).forEach((card) => {
      const i = Number(card.dataset.editMemberIdx);
      const target = state.editingMembers[i];
      if (!target) return;
      ['name', 'regno', 'email', 'dept', 'year'].forEach((f) => {
        const input = $(`[data-mf="${f}"]`, card);
        if (input) target[f] = input.value;
      });
    });
  }

  function renderEditMembers() {
    const minTeam = Math.max(1, Number(state.config.minTeam) || 2);
    const maxTeam = Math.max(minTeam, Number(state.config.maxTeam) || 3, state.editingMembers.length);
    editMembersHost.replaceChildren();

    state.editingMembers.forEach((m, i) => {
      const removeBtn = make('button', {
        className: 'btn btn--danger btn--sm',
        type: 'button',
        textContent: 'Remove',
        ariaLabel: `Remove ${i === 0 ? 'squad lead' : `member ${i + 1}`}`,
      });
      removeBtn.hidden = state.editingMembers.length <= minTeam;
      removeBtn.addEventListener('click', () => {
        syncEditMembersFromDOM();
        state.editingMembers.splice(i, 1);
        renderEditMembers();
      });

      const field = (label, key, type = 'text', extra = {}) => {
        const input = key === 'year'
          ? make('select', { required: true, ...extra },
              make('option', { value: '', textContent: 'Choose year' }),
              ...['1', '2', '3', '4'].map((y) => make('option', { value: y, textContent: y }))
            )
          : make('input', { type, required: true, ...extra });
        input.dataset.mf = key;
        input.id = `edit-${key}-${i}`;
        input.value = m[key] || '';
        return make('div', { className: `field${key === 'name' ? ' field--full' : ''}` },
          make('label', { htmlFor: input.id, textContent: label }),
          input
        );
      };

      const card = make('div', { className: 'edit-member' },
        make('div', { className: 'edit-member__head' },
          make('h3', { textContent: i === 0 ? 'Squad lead' : `Member ${i + 1}` }),
          removeBtn
        ),
        make('div', { className: 'card-fields' },
          field('Full name', 'name', 'text', { maxLength: 80 }),
          field('Register number', 'regno', 'text', { maxLength: 20 }),
          field('College email', 'email', 'email', { maxLength: 120 }),
          field('Department', 'dept', 'text', { maxLength: 60 }),
          field('Year', 'year')
        )
      );
      card.dataset.editMemberIdx = String(i);
      editMembersHost.append(card);
    });

    editAddBtn.hidden = state.editingMembers.length >= Math.max(maxTeam, Number(state.config.maxTeam) || 3);
  }

  function openEditModal(reg) {
    state.editingOriginalSquad = reg.squad;
    state.editingMembers = (reg.members || []).map((m) => ({
      name: m.name || '',
      regno: m.regno || '',
      email: m.email || '',
      dept: m.dept || '',
      year: String(m.year || ''),
    }));
    editSquadInput.value = reg.squad || '';
    editPhoneInput.value = reg.phone || '';
    setStatus(editStatus, '');
    renderEditMembers();
    if (typeof editModal.showModal === 'function') editModal.showModal();
    else editModal.setAttribute('open', '');
  }

  function closeEditModal() {
    if (typeof editModal.close === 'function') editModal.close();
    else editModal.removeAttribute('open');
    state.editingOriginalSquad = null;
  }

  editAddBtn.addEventListener('click', () => {
    syncEditMembersFromDOM();
    state.editingMembers.push({ name: '', regno: '', email: '', dept: '', year: '' });
    renderEditMembers();
  });
  editCloseBtn.addEventListener('click', closeEditModal);
  editCancelBtn.addEventListener('click', closeEditModal);

  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    syncEditMembersFromDOM();
    const squad = editSquadInput.value.trim();
    const phone = editPhoneInput.value.trim();
    if (!squad) { setStatus(editStatus, 'Enter a squad name.', true); return; }
    if (!/^\d{10,13}$/.test(phone.replace(/[\s+()-]/g, ''))) {
      setStatus(editStatus, 'Enter a valid phone number (10 to 13 digits).', true);
      return;
    }

    const cleanedMembers = state.editingMembers.map((m) => ({
      name: (m.name || '').trim(),
      regno: (m.regno || '').trim().toUpperCase(),
      email: (m.email || '').trim(),
      dept: (m.dept || '').trim(),
      year: String(m.year || '').trim(),
    }));

    editSaveBtn.disabled = true;
    editSaveBtn.textContent = 'Saving…';
    setStatus(editStatus, '');
    try {
      const reply = await apiPost({
        action: 'admin_update',
        originalSquad: state.editingOriginalSquad,
        squad,
        phone,
        members: cleanedMembers,
      });
      if (!reply.ok) {
        setStatus(editStatus, reply.error || 'Could not save squad edits.', true);
      } else {
        const idx = state.registrations.findIndex(
          (r) => r.squad.toLowerCase() === String(state.editingOriginalSquad).toLowerCase()
        );
        if (idx >= 0 && reply.registration) state.registrations[idx] = reply.registration;
        if (Array.isArray(reply.header)) state.header = reply.header;
        populateDeptFilter();
        updateStats();
        renderRegistrations();
        closeEditModal();
        setStatus(regStatus, `Updated squad "${squad}".`);
        showToast(`Saved changes for "${squad}"`);
      }
    } catch (err) {
      setStatus(editStatus, (err && err.isDiagnostic) ? err.message : 'Could not reach the server while saving.', true);
    }
    editSaveBtn.disabled = false;
    editSaveBtn.textContent = 'Save squad';
  });

  // Filtered Email Copy (deduplicated, member-level dept/year matching)
  copyEmailsBtn.addEventListener('click', async () => {
    const dept = filterDept.value.trim().toUpperCase();
    const year = filterYear.value.trim();
    const list = filteredRegistrations();
    const emailSet = new Set();

    list.forEach((r) => {
      (r.members || []).forEach((m) => {
        if (!m.email) return;
        if (dept && (m.dept || '').trim().toUpperCase() !== dept) return;
        if (year && String(m.year || '').trim() !== year) return;
        emailSet.add(m.email.trim().toLowerCase());
      });
    });

    const emails = [...emailSet];
    if (!emails.length) {
      setStatus(regStatus, 'No matching emails to copy.', true);
      return;
    }
    const text = emails.join(', ');
    try {
      await navigator.clipboard.writeText(text);
      const msg = `Copied ${emails.length} email${emails.length === 1 ? '' : 's'} to clipboard.`;
      setStatus(regStatus, msg);
      showToast(msg);
    } catch {
      window.prompt('Copy these emails:', text);
    }
  });

  function exportTableRows() {
    const list = filteredRegistrations();
    const fallbackCols = ['Registered', 'Squad', 'Size', 'Lead phone'];
    const maxMembers = Math.max(
      Number(state.config.maxTeam) || 3,
      ...list.map((r) => (r.members ? r.members.length : 0))
    );
    const fields = ['name', 'regno', 'email', 'dept', 'year'];
    for (let i = 1; i <= maxMembers; i++) fields.forEach((f) => fallbackCols.push(`M${i} ${f}`));
    fallbackCols.push('Checked In');
    const hdr = state.header.length ? state.header : fallbackCols;

    const rows = list.map((r) => {
      if (Array.isArray(r.raw) && r.raw.length === hdr.length) return r.raw;
      const row = [r.registered || '', r.squad || '', String(r.size || ''), r.phone || ''];
      for (let i = 0; i < maxMembers; i++) {
        const m = (r.members && r.members[i]) || {};
        fields.forEach((f) => row.push(m[f] || ''));
      }
      row.push(r.checkedIn ? 'Yes' : 'No');
      return row.slice(0, hdr.length);
    });
    return [hdr, ...rows];
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = make('a', { href: url, download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  exportXlsxBtn.addEventListener('click', () => {
    const rows = exportTableRows();
    const bytes = window.SimpleXlsx.buildXlsx('Registrations', rows);
    const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    triggerDownload(blob, `escape-room-registrations-${todayStamp()}.xlsx`);
    setStatus(regStatus, `Exported ${rows.length - 1} squad${rows.length - 1 === 1 ? '' : 's'} to Excel (.xlsx).`);
  });

  exportCsvBtn.addEventListener('click', () => {
    const rows = exportTableRows();
    const csv = window.SimpleXlsx.buildCsv(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    triggerDownload(blob, `escape-room-registrations-${todayStamp()}.csv`);
    setStatus(regStatus, `Exported ${rows.length - 1} squad${rows.length - 1 === 1 ? '' : 's'} to CSV.`);
  });

  searchInput.addEventListener('input', renderRegistrations);
  filterDept.addEventListener('change', renderRegistrations);
  filterYear.addEventListener('change', renderRegistrations);
  filterCheckin.addEventListener('change', renderRegistrations);
  filterSize.addEventListener('change', renderRegistrations);
  refreshBtn.addEventListener('click', refreshData);

  resetEndpointBtn.addEventListener('click', () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    resetEndpointBtn.hidden = true;
    syncLoginEndpointVisibility();
    setStatus(loginStatus, 'Saved URL cleared. Paste your Apps Script URL above and sign in with your PIN.');
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const savedEndpoint = getSavedEndpoint();
    const enteredEndpoint = loginEndpointInput ? loginEndpointInput.value.trim() : '';
    const endpoint = savedEndpoint || enteredEndpoint;
    const pin = pinInput.value;

    if (!endpoint) {
      syncLoginEndpointVisibility();
      setStatus(loginStatus, 'Paste your Apps Script Web App URL (ending in /exec).', true);
      if (loginEndpointInput) loginEndpointInput.focus();
      return;
    }
    if (!/^https?:\/\/.+\/exec(\?.*)?$/.test(endpoint)) {
      syncLoginEndpointVisibility();
      setStatus(loginStatus, 'Enter a valid Apps Script Web App URL ending in /exec.', true);
      if (loginEndpointInput) loginEndpointInput.focus();
      return;
    }
    if (!pin) {
      setStatus(loginStatus, 'Enter your admin PIN.', true);
      pinInput.focus();
      return;
    }

    state.adminKey = pin;
    state.endpoint = endpoint;
    loginBtn.disabled = true;
    loginBtn.textContent = 'Signing in…';
    resetEndpointBtn.hidden = true;
    setStatus(loginStatus, '');

    try {
      const reply = await apiPost({ action: 'admin_load' }, endpoint);
      if (!reply.ok) {
        setStatus(loginStatus, reply.error || 'Wrong admin PIN.', true);
        state.adminKey = '';
      } else {
        state.connected = true;
        if (!savedEndpoint && enteredEndpoint) {
          try { localStorage.setItem(STORAGE_KEY, enteredEndpoint); } catch { /* ignore */ }
        }
        applyLoadedData(reply);
        enterDashboard();
        setStatus(regStatus, `Loaded ${state.registrations.length} squad${state.registrations.length === 1 ? '' : 's'}.`);
      }
    } catch (err) {
      setStatus(loginStatus, (err && err.isDiagnostic) ? err.message : 'Could not reach the Apps Script URL. Check the deployment or reset the saved URL.', true);
      if (!defaultCfg.endpoint) resetEndpointBtn.hidden = false;
      state.adminKey = '';
    }

    loginBtn.disabled = false;
    loginBtn.textContent = 'Sign in';
  });

  testUrlBtn.addEventListener('click', () => {
    const url = endpointInput.value.trim();
    if (!/^https?:\/\/.+/.test(url)) {
      setStatus(connStatus, 'Enter a valid Apps Script Web App URL starting with https://', true);
      endpointInput.focus();
      return;
    }
    const sep = url.includes('?') ? '&' : '?';
    window.open(`${url}${sep}action=config`, '_blank', 'noopener');
    setStatus(connStatus, 'Opened test URL in a new tab. It should show {"ok":true,"config":{...},"meta":{...}}.');
  });

  connectForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = endpointInput.value.trim();
    if (!/^https?:\/\/.+/.test(url)) {
      setStatus(connStatus, 'Enter a valid Apps Script Web App URL starting with https://', true);
      endpointInput.focus();
      return;
    }
    if (!/\/exec(\?.*)?$/.test(url)) {
      setStatus(connStatus, 'The URL must end in /exec (not /dev or /edit). Copy the Web app URL from Deploy, Manage deployments.', true);
      endpointInput.focus();
      return;
    }

    connectBtn.disabled = true;
    connectBtn.textContent = 'Connecting…';
    setStatus(connStatus, '');
    try {
      const reply = await apiPost({ action: 'admin_load' }, url);
      if (!reply.ok) {
        setStatus(connStatus, reply.error || 'Could not connect. Check that ADMIN_KEY in Code.gs matches your PIN.', true);
      } else {
        state.endpoint = url;
        state.connected = true;
        try { localStorage.setItem(STORAGE_KEY, url); } catch { /* ignore */ }
        applyLoadedData(reply);
        updateConnectionUI();
        setStatus(connStatus, 'Connected. To connect every visitor too, use Copy config.js and replace the file on the site.');
        setStatus(regStatus, `Loaded ${state.registrations.length} squad${state.registrations.length === 1 ? '' : 's'}.`);
        showToast('Connected to the Google Sheet');
      }
    } catch (err) {
      if (err && err.isDiagnostic) {
        setStatus(connStatus, err.message, true);
      } else {
        setStatus(connStatus, 'Blocked by CORS or Google sign-in redirect. Verify "Who has access" is set to "Anyone" (School/College Workspace accounts often restrict "Anyone"; if so, deploy from a personal @gmail.com account). Press Test URL to check.', true);
      }
    }
    connectBtn.disabled = false;
    connectBtn.textContent = 'Connect';
  });

  disconnectBtn.addEventListener('click', () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
    if (defaultCfg.endpoint) {
      setStatus(connStatus, 'Local override cleared, but config.js still sets an endpoint. Clear endpoint in config.js to disconnect permanently.', true);
      return;
    }
    state.endpoint = '';
    state.connected = false;
    state.header = [];
    state.registrations = [];
    state.config = loadLocalConfig();
    updateConnectionUI();
    populateDeptFilter();
    updateStats();
    renderRegistrations();
    fillConfigForm(state.config);
    setStatus(connStatus, 'Disconnected. Showing local preview settings.');
  });

  copyConfigBtn.addEventListener('click', async () => {
    const url = endpointInput.value.trim() || state.endpoint || '';
    const c = readConfigInputs(false);
    const quote = (v) => (v == null || v === '' ? 'null' : JSON.stringify(v));
    const snippet = [
      '// Default event details and backend endpoint.',
      '// Once `endpoint` is set, organisers can edit these details live from the organiser panel',
      '// (stored in the Google Sheet "Config" tab). Values here act as defaults/fallback.',
      '// Leave a value as null and the site shows it as "to be announced".',
      'window.ESCAPE_ROOM = {',
      `  endpoint: ${JSON.stringify(url)},`,
      '',
      `  open: ${c.open},`,
      '',
      `  date: ${quote(c.date)},`,
      `  venue: ${quote(c.venue)},`,
      `  fee: ${quote(c.fee)},`,
      `  deadline: ${quote(c.deadline)},`,
      `  deadlineAt: ${quote(c.deadlineAt)},`,
      `  prizes: ${quote(c.prizes)},`,
      `  contact: ${quote(c.contact)},`,
      '',
      `  minTeam: ${c.minTeam},`,
      `  maxTeam: ${c.maxTeam},`,
      `  maxSquads: ${c.maxSquads == null ? 'null' : c.maxSquads},`,
      `  showSpots: ${c.showSpots},`,
      '',
      `  bannerEnabled: ${c.bannerEnabled},`,
      `  bannerText: ${quote(c.bannerText)},`,
      `  footerTagline: ${quote(c.footerTagline)},`,
      `  footerStatus: ${quote(c.footerStatus)},`,
      `  footerBullets: ${quote(c.footerBullets)},`,
      `  closedMessage: ${quote(c.closedMessage)},`,
      `  confirmMessage: ${quote(c.confirmMessage)},`,
      '  whatsappUrl: null, // kept private in Google Sheets Config tab',
      '};',
      '',
    ].join('\n');

    try {
      await navigator.clipboard.writeText(snippet);
      setStatus(connStatus, 'Copied config.js snippet to clipboard (whatsappUrl kept private in Sheets).');
      showToast('Copied config.js snippet');
    } catch {
      setStatus(connStatus, 'Could not access clipboard automatically. Paste your URL into endpoint in config.js.', true);
    }
  });

  signOutBtn.addEventListener('click', () => {
    state.adminKey = '';
    state.registrations = [];
    state.connected = false;
    pinInput.value = '';
    setStatus(loginStatus, '');
    setStatus(regStatus, '');
    setStatus(connStatus, '');
    setStatus(configStatus, '');
    resetEndpointBtn.hidden = true;
    dashboardSection.hidden = true;
    signOutBtn.hidden = true;
    authSection.hidden = false;
    switchTab('registrations');
  });

  function readConfigInputs(validate = true) {
    const minTeam = parseInt($('[data-cfg="minTeam"]').value, 10) || 2;
    const maxTeam = parseInt($('[data-cfg="maxTeam"]').value, 10) || 3;
    const capRaw = $('[data-cfg="maxSquads"]').value.trim();
    const waRaw = $('[data-cfg="whatsappUrl"]').value.trim();
    const deadlineAtRaw = $('[data-cfg="deadlineAt"]').value.trim();

    if (validate) {
      if (isNaN(minTeam) || minTeam < 1 || minTeam > 6) {
        return { error: 'Minimum team size must be between 1 and 6.' };
      }
      if (isNaN(maxTeam) || maxTeam < minTeam || maxTeam > 6) {
        return { error: `Maximum team size must be between ${minTeam} and 6.` };
      }
      if (capRaw !== '' && (isNaN(parseInt(capRaw, 10)) || parseInt(capRaw, 10) < 1)) {
        return { error: 'Max squads must be blank or a positive number.' };
      }
      if (waRaw && !/^https?:\/\/\S+$/i.test(waRaw)) {
        return { error: 'WhatsApp invite link must start with https:// or http://.' };
      }
      if (deadlineAtRaw && isNaN(Date.parse(deadlineAtRaw))) {
        return { error: 'Check the auto-close cutoff date and time.' };
      }
    }

    return {
      open: $('[data-cfg="open"]').checked,
      date: $('[data-cfg="date"]').value.trim() || null,
      venue: $('[data-cfg="venue"]').value.trim() || null,
      fee: $('[data-cfg="fee"]').value.trim() || null,
      deadline: $('[data-cfg="deadline"]').value.trim() || null,
      deadlineAt: localInputToIso(deadlineAtRaw),
      prizes: $('[data-cfg="prizes"]').value.trim() || null,
      contact: $('[data-cfg="contact"]').value.trim() || null,
      minTeam,
      maxTeam,
      maxSquads: capRaw === '' ? null : parseInt(capRaw, 10),
      showSpots: $('[data-cfg="showSpots"]').checked,
      bannerEnabled: $('[data-cfg="bannerEnabled"]').checked,
      bannerText: $('[data-cfg="bannerText"]').value.trim() || null,
      footerTagline: $('[data-cfg="footerTagline"]').value.trim() || null,
      footerStatus: $('[data-cfg="footerStatus"]').value.trim() || null,
      footerBullets: $('[data-cfg="footerBullets"]').value.replace(/\r\n/g, '\n').trim() || null,
      closedMessage: $('[data-cfg="closedMessage"]').value.trim() || null,
      confirmMessage: $('[data-cfg="confirmMessage"]').value.trim() || null,
      whatsappUrl: waRaw || null,
    };
  }

  configForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = readConfigInputs(true);
    if (payload.error) {
      setStatus(configStatus, payload.error, true);
      return;
    }

    if (!state.connected) {
      state.config = payload;
      saveLocalConfig(payload);
      updateStats();
      setStatus(configStatus, 'Saved locally for preview on index.html. Connect your Apps Script URL above to sync live for all visitors.');
      showToast('Saved locally for preview');
      return;
    }

    saveConfigBtn.disabled = true;
    saveConfigBtn.textContent = 'Saving…';
    setStatus(configStatus, '');
    try {
      const reply = await apiPost({ action: 'admin_save_config', config: payload });
      if (!reply.ok) {
        setStatus(configStatus, reply.error || 'Could not save settings.', true);
        showToast(reply.error || 'Could not save settings.', true);
      } else {
        state.config = reply.config || payload;
        state.meta = reply.meta || state.meta;
        saveLocalConfig(state.config);
        fillConfigForm(state.config);
        updateStats();
        // An Apps Script from before this setting existed saves everything else and drops it.
        if (!payload.showSpots && state.config.showSpots !== false) {
          setStatus(configStatus, 'Everything else was saved, but places left is still showing. Update the Apps Script, then turn it off again.', true);
          showToast('Places left could not be hidden.', true);
        } else {
          setStatus(configStatus, 'Saved. The live registration site now shows these updates.');
          showToast('Saved. The live site is updated.');
        }
      }
    } catch (err) {
      setStatus(configStatus, (err && err.isDiagnostic) ? err.message : 'Could not reach the server. Check your connection and try again.', true);
    }
    saveConfigBtn.disabled = false;
    saveConfigBtn.textContent = 'Save changes';
  });
})();
