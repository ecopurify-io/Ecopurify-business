(() => {
'use strict';
const $ = (s, e = document) => e.querySelector(s), app = $('#app');
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = { get(k) { try { return JSON.parse(localStorage.getItem('eps_' + k)); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem('eps_' + k) : localStorage.setItem('eps_' + k, JSON.stringify(v)); } catch {} } };
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  leads: svg('<path d="M4 6h16M4 12h16M4 18h10"/>'), day: svg('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  rep: svg('<path d="M5 20v-7M12 20V5M19 20v-11"/>'), more: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>'),
  call: svg('<path d="M5 3h4l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>'),
  chat: svg('<path d="M21 11.500a8.500 8.500 0 0 1-12.600 7.400L3 21l2.100-5.400A8.500 8.500 0 1 1 21 11.500z"/>'),
  ref: svg('<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>'), back: svg('<path d="m15 5-7 7 7 7"/>'),
  Facebook: svg('<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M16 8h-1.500A2.500 2.500 0 0 0 12 10.500V21M9 13h6"/>'),
  Instagram: svg('<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.01"/>'),
  Website: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>')
};
const SRC = ['Facebook', 'Instagram', 'Website'], DAY = 864e5, OPEN = ['', 'Not responding', 'Follow-up', 'Interested', 'Survey booked'];
const ERR = {
  wrong: 'Username or password is wrong.', locked: 'Too many wrong tries. Wait 15 minutes and try again.', badcode: 'That code is wrong, used or expired. Ask Rahim for a new one.',
  short: 'Use at least 8 characters for the password.', gone: 'This lead is no longer in the sheet. Refresh the list.', invalid: 'That choice is not allowed.', net: 'No connection. Check your internet and try again.',
  failed: 'The sheet did not answer. Try again in a minute.', notallowed: 'Only an admin can do this.', exists: 'That username is already used.', username: 'Username needs 3 or more small letters or numbers, no spaces.',
  name: 'Enter a name.', full: 'The salesperson list in the sheet is full (5 names).', self: 'You cannot switch yourself off.', nouser: 'User not found.'
};
let S = store.get('session'), D = store.get('data') || { leads: [], statuses: [], people: [] };
let page = 'leads', tab = 'All', q = '', fs = '*', fp = '*', range = 'all', busy = false, openKey = null, stamp = store.get('stamp') || 0, team = null, newCode = null;

async function api(action, body = {}) {
  let r;
  try {
    r = await fetch(window.API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ app: 'sales', action, token: S && S.token, ...body }) });
    r = await r.json();
  } catch { return { ok: false, error: 'net' }; }
  if (r.error === 'signin' && S) { signOut(); toast('Please sign in again.'); }
  return r;
}
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3500); };
const native = window.EcoSales;
function begin(r) { S = { token: r.token, me: r.me }; store.set('session', S); native && native.signedIn(S.token, window.API); page = 'leads'; render(); load(true); }
function signOut() { S = null; D = { leads: [], statuses: [], people: [] }; team = newCode = openKey = null; stamp = 0;['session', 'data', 'stamp'].forEach(k => store.set(k, null)); native && native.signedOut(); render(); }

async function load(show) {
  if (!S || busy) return;
  busy = true; $('#ref') && $('#ref').classList.add('spin');
  const r = await api('leads');
  busy = false; $('#ref') && $('#ref').classList.remove('spin');
  if (!S) return;
  if (!r.ok) { if (show) toast(ERR[r.error] || ERR.failed); if (show && !D.leads.length) render(); return; }
  const latest = Math.max(0, ...r.leads.map(l => l.at)), fresh = stamp ? r.leads.filter(l => l.at > stamp) : [];
  D = { leads: r.leads.sort((a, b) => b.at - a.at), statuses: r.statuses, people: r.people, loaded: Date.now() };
  S.me = r.me; stamp = Math.max(stamp, latest); store.set('session', S); store.set('data', D); store.set('stamp', stamp);
  native && native.seen(stamp);
  if (fresh.length) toast(fresh.length === 1 ? `New lead: ${fresh[0].name}` : `${fresh.length} new leads`);
  const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (!openKey && !typing) render();
}

/* ---------- small helpers ---------- */
const today = () => new Date().toLocaleDateString('en-CA');
const plus = n => new Date(Date.now() + n * DAY).toLocaleDateString('en-CA');
const day = s => s ? new Date(s + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: s.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }) : '';
const when = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h` : `${Math.floor(m / 1440)} day${m >= 2880 ? 's' : ''}`; };
const num = p => { let n = String(p).replace(/\D/g, '').replace(/^00/, ''); if (/^0\d{10}$/.test(n)) n = '92' + n.slice(1); return n.length >= 10 && n.length <= 15 ? n : ''; };
const place = l => [/^(yes|no|n\/?a|none)$/i.test(l.area.trim()) ? '' : l.area, l.city].filter(Boolean).filter((v, i, a) => i === 0 || !a[0].toLowerCase().includes(v.toLowerCase())).join(', ');
const src = s => `<span class="src">${I[s]}${s}</span>`;
const opts = (list, v, blank) => [['', blank], ...list.map(x => [x, x]), ...(v && !list.includes(v) ? [[v, v]] : [])].map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
const due = l => l.follow && l.follow <= today() && l.status !== 'Declined' && l.status !== 'Confirmed';

function card(l) {
  const n = num(l.phone), sub = [place(l), l.product].filter(Boolean).join(' · ');
  return `<article class="lead${l.status ? '' : ' new'}" data-k="${esc(l.key)}">
    <button class="open" data-open><span class="row"><span class="nm">${esc(l.name || 'No name')}</span>${src(l.source)}</span>
      <span class="sub">${esc(sub || 'No area given')}</span><br>
      <span class="sub">${l.status ? ago(l.at) + ' ago' + (l.person ? ' · ' + esc(l.person) : '') : `<span class="wait">Not contacted, waiting ${ago(l.at)}</span>`}${l.follow ? ` · <span class="${due(l) ? 'wait' : ''}">Follow up ${day(l.follow)}</span>` : ''}</span></button>
    <div class="act"><select class="st" data-s="${esc(l.status)}" data-quick aria-label="Status for ${esc(l.name)}">${opts(D.statuses, l.status, 'New: set status')}</select>
    ${n ? `<a href="tel:+${n}" aria-label="Call ${esc(l.name)}">${I.call}</a><a class="wa" href="https://wa.me/${n}" target="_blank" rel="noopener" aria-label="WhatsApp ${esc(l.name)}">${I.chat}</a>` : `<span class="off" title="Phone number is incomplete">${I.call}</span><span class="off" title="Phone number is incomplete">${I.chat}</span>`}</div></article>`;
}
const shown = () => D.leads.filter(l => (tab === 'All' || l.source === tab) && (fs === '*' || l.status === fs) && (fp === '*' || l.person === fp) &&
  (!q || [l.name, l.phone, num(l.phone), l.area, l.city, l.brand, l.product, l.notes].join(' ').toLowerCase().includes(q.toLowerCase().replace(/^0(?=3\d)/, ''))));

/* ---------- pages ---------- */
const P = {
  leads() {
    return `<div class="filters"><input id="q" type="search" placeholder="Search name, phone or area" aria-label="Search leads" value="${esc(q)}">
      <select id="fs" aria-label="Filter by status"><option value="*">All statuses</option><option value=""${fs === '' ? ' selected' : ''}>New</option>${D.statuses.map(s => `<option${fs === s ? ' selected' : ''}>${s}</option>`).join('')}</select>
      <select id="fp" aria-label="Filter by salesperson"><option value="*">All salespeople</option><option value=""${fp === '' ? ' selected' : ''}>Not assigned</option>${D.people.map(s => `<option${fp === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></div><div class="list" id="list">${list()}</div>`;
  },
  day() {
    const a = D.leads.filter(l => !l.status), b = D.leads.filter(due).sort((x, y) => x.follow < y.follow ? -1 : 1), c = D.leads.filter(l => l.follow > today() && OPEN.includes(l.status)).sort((x, y) => x.follow < y.follow ? -1 : 1);
    const g = (t, x) => x.length ? `<h2 class="gh">${t} (${x.length})</h2><div class="list">${x.map(card).join('')}</div>` : '';
    return g('Follow-ups due', b) + g('Not contacted yet', a) + g('Coming up', c) || `<div class="empty"><strong>Nothing to do right now</strong>New leads and follow-up dates will show here.</div>`;
  },
  rep() {
    const from = range === 'today' ? new Date().setHours(0, 0, 0, 0) : range === 'week' ? Date.now() - 7 * DAY : 0, L = D.leads.filter(l => l.at >= from), n = L.length;
    const cnt = f => L.filter(f).length, won = l => l.status === 'Survey booked' || l.status === 'Confirmed';
    const rows = (names, get) => names.map(x => { const y = L.filter(l => get(l) === x); return `<tr><td>${esc(x || 'Not assigned')}</td><td>${y.length}</td><td>${y.filter(l => !l.status).length}</td><td>${y.filter(l => l.status === 'Survey booked').length}</td><td>${y.filter(l => l.status === 'Confirmed').length}</td></tr>`; }).join('');
    const tb = (t, r) => `<section class="sec"><h2>${t}</h2><table><thead><tr><th></th><th>Leads</th><th>New</th><th>Survey</th><th>Confirmed</th></tr></thead><tbody>${r}</tbody></table></section>`;
    return `<div class="filters" style="grid-template-columns:1fr"><select id="range" aria-label="Period">${[['all', 'All leads'], ['week', 'Last 7 days'], ['today', 'Today']].map(([k, t]) => `<option value="${k}"${k === range ? ' selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="nums"><div><b>${n}</b><span>Leads</span></div><div><b>${cnt(l => !l.status)}</b><span>Not contacted</span></div><div><b>${cnt(won)}</b><span>Surveys and confirmed</span></div></div>
      <section class="sec"><h2>By status</h2>${['', ...D.statuses].map(s => { const c = cnt(l => l.status === s); return `<div class="br"><span>${s || 'New'}</span><div><u style="width:${n ? c / n * 100 : 0}%"></u></div><b>${c}</b></div>`; }).join('')}</section>
      <div class="two">${tb('By source', rows(SRC, l => l.source))}${tb('By salesperson', rows([...D.people, ''], l => l.person))}</div>`;
  },
  more() {
    const me = S.me, ad = me.role === 'Admin';
    return `<section class="sec"><h2>${esc(me.name)}</h2><p class="sub">Signed in as ${esc(me.user)} (${me.role === 'Admin' ? 'admin' : 'sales'})</p><button class="btn w" id="out" style="margin-top:14px">Sign out</button></section>
      ${ad ? `<section class="sec"><h2>Team</h2>${newCode ? `<div class="note">Give this one-time code to <b>${esc(newCode.user)}</b>. They tap "First time? Use your code" and choose their own password. It works once, for 7 days.<div class="code">${newCode.code}</div>It will not be shown again.</div>` : ''}
        ${team ? team.map(u => `<div class="user" data-u="${esc(u.user)}"><div><b>${esc(u.name)}</b><br><span class="sub">${esc(u.user)}, ${u.role === 'Admin' ? 'admin' : 'sales'}${!u.active ? ', switched off' : u.ready ? '' : ', no password yet'}</span></div>${u.active ? '<button class="btn" data-t="code">New code</button>' : ''}${u.user === me.user ? '' : `<button class="btn" data-t="${u.active ? 'off' : 'on'}">${u.active ? 'Switch off' : 'Switch on'}</button>`}</div>`).join('') : '<p class="sub">Loading…</p>'}
        <form id="add"><label class="l" for="an">Add a person</label><input class="f" id="an" placeholder="Name as shown in the sheet" autocomplete="off"><label class="l" for="au">Username</label><input class="f" id="au" autocapitalize="none" autocomplete="off"><label class="l" for="ar">Access</label><select class="f" id="ar"><option value="Sales">Sales: work on leads</option><option value="Admin">Admin: also manage the team</option></select><button class="btn go w" style="margin-top:14px">Add and get code</button></form></section>` : ''}
      <p class="sub" style="text-align:center">EcoPurify Sales, version ${window.APP_VERSION}<br>© 2026 All rights reserved by EcoPurify.<br>Powered by ARZ</p>`;
  }
};
function list() {
  const L = shown();
  if (L.length) return L.map(card).join('');
  if (!D.loaded) return `<div class="empty"><strong>${busy ? 'Loading leads…' : 'Leads could not load'}</strong>${busy ? '' : 'Tap the refresh button to try again.'}</div>`;
  return `<div class="empty"><strong>No leads here</strong>${D.leads.length ? 'Try another tab or clear the filters.' : 'New leads will show up by themselves.'}</div>`;
}
function render() {
  if (!S) return login(false);
  const count = s => D.leads.filter(l => s === 'All' || l.source === s).length, todo = D.leads.filter(l => !l.status || due(l)).length;
  app.innerHTML = `<header class="top"><div class="bar"><img src="logo.png" alt="EcoPurify"><span class="sp"></span><button class="icon${busy ? ' spin' : ''}" id="ref" aria-label="Refresh leads">${I.ref}</button></div>
    ${page === 'leads' ? `<div class="tabs" role="tablist">${['All', ...SRC].map(s => `<button role="tab" aria-selected="${tab === s}" data-tab="${s}">${s}<b>${count(s)}</b></button>`).join('')}</div>` : `<div style="height:10px"></div>`}</header>
    <main>${P[page]()}</main>
    <nav class="nav">${[['leads', 'Leads'], ['day', 'To do'], ['rep', 'Reports'], ['more', 'Account']].map(([k, t]) => `<button data-page="${k}"${page === k ? ' aria-current="page"' : ''}>${I[k]}${k === 'day' && todo ? `<i>${todo}</i>` : ''}${t}</button>`).join('')}</nav>`;
}
function login(first, msg = '', u = '') {
  app.innerHTML = `<div class="login"><form id="login"><img src="logo.png" alt="EcoPurify"><h1>${first ? 'Choose your password' : 'Sales app'}</h1>
    <label class="l" for="lu">Username</label><input class="f" id="lu" autocapitalize="none" autocomplete="username" value="${esc(u)}" required>
    ${first ? '<label class="l" for="lc">One-time code</label><input class="f" id="lc" autocapitalize="characters" autocomplete="off" required>' : ''}
    <label class="l" for="lp">${first ? 'New password (8 or more characters)' : 'Password'}</label><input class="f" id="lp" type="password" autocomplete="${first ? 'new-password' : 'current-password'}" required>
    <p class="err" role="alert">${esc(msg)}</p><button class="btn go w">${first ? 'Save and sign in' : 'Sign in'}</button>
    <button type="button" class="link" id="sw">${first ? 'Back to sign in' : 'First time? Use your code'}</button></form></div>`;
  $('#sw').onclick = () => login(!first, '', $('#lu').value);
  $('#login').onsubmit = async e => {
    e.preventDefault();
    const b = $('.btn.go'), user = $('#lu').value, password = $('#lp').value; b.disabled = true; b.textContent = 'Please wait…';
    const r = await api(first ? 'setup' : 'login', { user, password, code: first ? $('#lc').value : undefined });
    r.ok ? begin(r) : login(first, ERR[r.error] || ERR.failed, user);
  };
}

/* ---------- one lead ---------- */
const find = k => D.leads.find(l => l.key === k);
const put = l => { D.leads = D.leads.map(x => x.key === l.key ? l : x); store.set('data', D); };
async function save(l, set) {
  const was = {}; for (const f in set) was[f] = l[f];
  if (set.status && !l.person && !('person' in set) && D.people.includes(S.me.name)) { set.person = S.me.name; was.person = ''; }
  const r = await api('save', { key: l.key, set, was });
  if (r.lead) put(r.lead);
  if (!r.ok) toast(r.error === 'changed' ? 'Someone else just changed this lead. Check it and try again.' : ERR[r.error] || ERR.failed);
  return r;
}
function openLead(k) {
  const l = find(k); if (!l) return;
  closeLead(true); openKey = k; if (!history.state || !history.state.lead) history.pushState({ lead: 1 }, '');
  const n = num(l.phone), el = document.createElement('div'); el.className = 'sheet'; el.id = 'lead';
  const info = [['Phone', l.phone], ['Area', l.area], ['City', l.city], ['Wants', l.product], ['Water now', l.brand], ['Source water', l.water], ['Came from', l.source + (l.page ? ' ' + l.page : '')], ['Received', when(l.at)]].filter(x => x[1]);
  el.innerHTML = `<form class="panel" role="dialog" aria-modal="true" aria-label="Lead details"><div class="bar" style="margin-left:-10px"><button type="button" class="icon" id="back" aria-label="Back to the list">${I.back}</button><h2>${esc(l.name || 'No name')}</h2></div>
    ${n ? `<div class="big"><a class="btn go" href="tel:+${n}">${I.call}Call</a><a class="btn wa" href="https://wa.me/${n}" target="_blank" rel="noopener">${I.chat}WhatsApp</a></div>` : '<p class="note">This phone number is incomplete, so this lead cannot be called.</p>'}
    <dl>${info.map(([a, b]) => `<dt>${a}</dt><dd>${esc(b)}</dd>`).join('')}</dl>
    <label class="l" for="es">Status</label><select class="st" id="es" data-s="${esc(l.status)}">${opts(D.statuses, l.status, 'New: set status')}</select>
    <label class="l" for="ep">Salesperson</label><select class="f" id="ep">${opts(D.people, l.person, 'Not assigned')}</select>
    <label class="l" for="ef">Next follow-up</label><input class="f" id="ef" type="date" value="${l.follow}"><div class="quick"><button type="button" data-d="0">Today</button><button type="button" data-d="1">Tomorrow</button><button type="button" data-d="3">In 3 days</button><button type="button" data-d="7">In a week</button><button type="button" data-d="">Clear</button></div>
    <label class="l" for="en">Remarks</label><textarea class="f" id="en" maxlength="1000">${esc(l.notes)}</textarea>
    <ul class="hist" id="hist"></ul><div class="save"><button class="btn go w" id="sv">Save</button></div></form>`;
  document.body.append(el); document.body.style.overflow = 'hidden'; $('#back').focus({ preventScroll: true });
  $('#es').onchange = e => { e.target.dataset.s = e.target.value; if (e.target.value && !$('#ep').value && D.people.includes(S.me.name)) $('#ep').value = S.me.name; };
  $('.quick', el).onclick = e => { const d = e.target.dataset.d; if (d != null) $('#ef').value = d === '' ? '' : plus(+d); };
  $('#back').onclick = () => history.back();
  el.onclick = e => { if (e.target === el) history.back(); };
  $('form', el).onsubmit = async e => {
    e.preventDefault();
    const v = { status: $('#es').value, person: $('#ep').value, follow: $('#ef').value, notes: $('#en').value.trim() }, cur = find(k) || l, set = {};
    for (const f in v) if (v[f] !== l[f]) set[f] = v[f];
    if (!Object.keys(set).length) return history.back();
    const b = $('#sv'); b.disabled = true; b.textContent = 'Saving…';
    const r = await save({ ...cur, ...l }, set);
    if (openKey !== k) return;
    if (r.ok) { toast('Saved in the sheet'); history.back(); }
    else if (r.error === 'changed') openLead(k);
    else { b.disabled = false; b.textContent = 'Save'; }
  };
  api('history', { key: k }).then(r => {
    if (openKey === k && r.ok && r.items.length) $('#hist').innerHTML = '<li><b>History</b></li>' + r.items.map(h => `<li>${esc(h.what)}: ${esc(h.what === 'Follow-up' ? day(h.to) || 'cleared' : h.to || 'cleared')}<span>${esc(h.by)}, ${when(h.at)}</span></li>`).join('');
  });
}
function closeLead(keep) { const e = $('#lead'); if (e) e.remove(); document.body.style.overflow = ''; openKey = null; if (!keep && S) render(); }
addEventListener('popstate', () => { if (openKey) closeLead(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && openKey) history.back(); });

/* ---------- taps ---------- */
app.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.tab) { tab = t.dataset.tab; render(); }
  else if (t.dataset.page) { page = t.dataset.page; if (page !== 'more') newCode = null; render(); scrollTo(0, 0); if (page === 'more' && S.me.role === 'Admin') getTeam(); }
  else if ('open' in t.dataset) openLead(t.closest('.lead').dataset.k);
  else if (t.id === 'ref') load(true);
  else if (t.id === 'out') { api('logout'); signOut(); }
  else if (t.dataset.t) {
    const user = t.closest('.user').dataset.u, op = t.dataset.t;
    if (op === 'code' && !t.dataset.sure) { t.dataset.sure = 1; t.textContent = 'Tap again to confirm'; return; }
    t.disabled = true; teamDone(await api('teamSave', { op, user }), user);
  }
});
app.addEventListener('submit', async e => {
  if (e.target.id !== 'add') return; e.preventDefault();
  const user = $('#au').value.trim().toLowerCase(); $('#add button').disabled = true;
  const r = await api('teamSave', { op: 'add', user, name: $('#an').value, role: $('#ar').value });
  if (r.ok) { teamDone(r, user); load(); } else { $('#add button').disabled = false; toast(ERR[r.error] || ERR.failed); }
});
async function getTeam() { const r = await api('team'); if (r.ok) { team = r.team; if (page === 'more' && !($('#an') || {}).value) render(); } }
function teamDone(r, user) { if (!r.ok) return toast(ERR[r.error] || ERR.failed), render(); team = r.team; newCode = r.code ? { user, code: r.code } : null; if (S) { render(); scrollTo(0, 0); } }
app.addEventListener('input', e => { if (e.target.id === 'q') { q = e.target.value; $('#list').innerHTML = list(); } });
app.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'fs') { fs = t.value; $('#list').innerHTML = list(); }
  else if (t.id === 'fp') { fp = t.value; $('#list').innerHTML = list(); }
  else if (t.id === 'range') { range = t.value; render(); }
  else if ('quick' in t.dataset) {
    const l = find(t.closest('.lead').dataset.k), v = t.value; t.dataset.s = v; t.disabled = true;
    const r = await save(l, { status: v });
    if (r.ok) toast(`${l.name}: ${v || 'New'}, saved`);
    if (!openKey) render();
  }
});

/* ---------- staying up to date ---------- */
async function checkVersion() {
  try { const v = (await (await fetch('version.txt?' + Date.now(), { cache: 'no-store' })).text()).trim(); if (/^[\w.-]{1,20}$/.test(v) && v !== window.APP_VERSION && !openKey && sessionStorage.tried !== v) { sessionStorage.tried = v; location.replace('./?v=' + v); } } catch {}
}
setInterval(() => { if (!document.hidden) load(); }, 60000);
setInterval(() => { if (!document.hidden) checkVersion(); }, 600000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { load(); checkVersion(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (S && native) native.signedIn(S.token, window.API);
render(); if (S) load(!D.leads.length); checkVersion();
})();
