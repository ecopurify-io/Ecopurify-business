// EcoPurify Sales app: lets signed-in salespeople read and update leads in this sheet.
// Customer data stays in the sheet. Passwords are stored only as salted hashes in Script Properties.
const SALES_STATUSES = ['Not responding', 'Declined', 'Follow-up', 'Interested', 'Survey booked', 'Confirmed'];
const SALES_DAY = 86400000;

function salesApi_(d) {
  try {
    const a = String(d.action || '');
    if (a === 'login') return reply_(salesLogin_(d));
    if (a === 'setup') return reply_(salesSetPassword_(d));
    const me = salesAuth_(d.token);
    if (!me) return reply_({ ok: false, error: 'signin' });
    if (a === 'leads') return reply_(salesList_(me));
    if (a === 'save') return reply_(salesSave_(me, d));
    if (a === 'history') return reply_(salesHistory_(d));
    if (a === 'check') return reply_(salesCheck_(d));
    if (a === 'logout') { PropertiesService.getScriptProperties().deleteProperty('S_' + salesHash_(d.token)); return reply_({ ok: true }); }
    if (me.role === 'Admin') {
      if (a === 'team') return reply_({ ok: true, team: salesTeam_() });
      if (a === 'teamSave') return reply_(salesTeamSave_(me, d));
    }
    return reply_({ ok: false, error: 'notallowed' });
  } catch (err) {
    console.error(err && err.stack || err);
    return reply_({ ok: false, error: 'failed' });
  }
}

// Run once from the editor. Makes the first admin and puts a one-time code in the Setup tab.
function salesFirstSetup() {
  const users = salesUsers_();
  if (Object.keys(users).some(function (u) { return users[u].hash; })) throw new Error('Already set up. Use the Team page in the app.');
  const code = salesCode_();
  users.rahim = { name: 'Rahim', role: 'Admin', active: true, code: salesHash_('rahim:' + code), codeExp: Date.now() + 7 * SALES_DAY };
  salesPutUsers_(users);
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Setup');
  sh.getRange('A36:B36').setValues([['Sales app one-time code for username "rahim" (disappears after use)', "'" + code]]);
  salesLogSheet_();
}

/* ---------- people and sign-in ---------- */
function salesUsers_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty('SALES_USERS') || '{}'); }
function salesPutUsers_(u) { PropertiesService.getScriptProperties().setProperty('SALES_USERS', JSON.stringify(u)); }
function salesHex_(b) { return b.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
function salesHash_(s) { return salesHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s || ''), Utilities.Charset.UTF_8)); }
function salesPass_(pw, salt) {
  let h = salesHex_(Utilities.computeHmacSha256Signature(pw, salt, Utilities.Charset.UTF_8));
  for (let i = 0; i < 300; i++) h = salesHex_(Utilities.computeHmacSha256Signature(h + pw, salt, Utilities.Charset.UTF_8));
  return h;
}
function salesRandom_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function salesCode_() { // 10 easy-to-read characters
  const set = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', h = salesHash_(salesRandom_());
  let c = '';
  for (let i = 0; i < 10; i++) c += set[parseInt(h.substr(i * 2, 2), 16) % 32];
  return c;
}
function salesUser_(v) { return String(v || '').trim().toLowerCase().slice(0, 30); }
function salesTries_(u, failed) { // 6 wrong tries locks that username for 15 minutes
  const c = CacheService.getScriptCache(), k = 'try_' + salesHash_(u), n = Number(c.get(k) || 0);
  if (failed) c.put(k, String(n + 1), 900);
  return n >= 6;
}
function salesOpen_(u, user) {
  const p = PropertiesService.getScriptProperties(), all = p.getProperties(), now = Date.now();
  Object.keys(all).forEach(function (k) { if (k.indexOf('S_') === 0 && JSON.parse(all[k]).exp < now) p.deleteProperty(k); });
  const token = salesRandom_();
  p.setProperty('S_' + salesHash_(token), JSON.stringify({ u: u, exp: now + 30 * SALES_DAY }));
  return { ok: true, token: token, me: { user: u, name: user.name, role: user.role } };
}
function salesLogin_(d) {
  const u = salesUser_(d.user), user = salesUsers_()[u];
  if (salesTries_(u)) return { ok: false, error: 'locked' };
  if (!user || !user.active || !user.hash || salesPass_(String(d.password || '').slice(0, 200), user.salt) !== user.hash) {
    salesTries_(u, true);
    return { ok: false, error: 'wrong' };
  }
  return salesOpen_(u, user);
}
function salesSetPassword_(d) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const u = salesUser_(d.user), users = salesUsers_(), user = users[u], pw = String(d.password || '').slice(0, 200);
    if (salesTries_(u)) return { ok: false, error: 'locked' };
    const code = String(d.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!user || !user.active || !user.code || user.codeExp < Date.now() || salesHash_(u + ':' + code) !== user.code) {
      salesTries_(u, true);
      return { ok: false, error: 'badcode' };
    }
    if (pw.length < 8) return { ok: false, error: 'short' };
    user.salt = salesRandom_(); user.hash = salesPass_(pw, user.salt);
    delete user.code; delete user.codeExp;
    salesPutUsers_(users);
    salesEndSessions_(u);
    if (u === 'rahim') SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Setup').getRange('A36:B36').clearContent();
    return salesOpen_(u, user);
  } finally { lock.releaseLock(); }
}
function salesEndSessions_(u) {
  const p = PropertiesService.getScriptProperties(), all = p.getProperties();
  Object.keys(all).forEach(function (k) { if (k.indexOf('S_') === 0 && JSON.parse(all[k]).u === u) p.deleteProperty(k); });
}
function salesAuth_(token) {
  if (!token || String(token).length !== 64) return null;
  const raw = PropertiesService.getScriptProperties().getProperty('S_' + salesHash_(token));
  if (!raw) return null;
  const s = JSON.parse(raw), user = salesUsers_()[s.u];
  if (s.exp < Date.now() || !user || !user.active) return null;
  return { user: s.u, name: user.name, role: user.role };
}
function salesTeam_() {
  const users = salesUsers_();
  return Object.keys(users).map(function (u) { const x = users[u]; return { user: u, name: x.name, role: x.role, active: !!x.active, ready: !!x.hash }; });
}
function salesTeamSave_(me, d) {
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const u = salesUser_(d.user), users = salesUsers_();
    if (!/^[a-z0-9._-]{3,30}$/.test(u)) return { ok: false, error: 'username' };
    let code = null;
    if (d.op === 'add') {
      const name = clean_(d.name, 40), list = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Setup').getRange('A13:A17');
      if (users[u]) return { ok: false, error: 'exists' };
      if (!name) return { ok: false, error: 'name' };
      const vals = list.getValues().map(function (r) { return String(r[0]); });
      if (d.role !== 'Admin' && vals.indexOf(name) < 0) { // keeps the sheet's own dropdown in step
        const free = vals.indexOf('');
        if (free < 0) return { ok: false, error: 'full' };
        list.getCell(free + 1, 1).setValue(salesText_(name));
      }
      users[u] = { name: name, role: d.role === 'Admin' ? 'Admin' : 'Sales', active: true };
    }
    if (!users[u]) return { ok: false, error: 'nouser' };
    if (d.op === 'off' || d.op === 'on') {
      if (u === me.user) return { ok: false, error: 'self' };
      users[u].active = d.op === 'on';
      if (d.op === 'off') salesEndSessions_(u);
    }
    if (d.op === 'add' || d.op === 'code') {
      code = salesCode_();
      users[u].code = salesHash_(u + ':' + code); users[u].codeExp = Date.now() + 7 * SALES_DAY;
    }
    salesPutUsers_(users);
    return { ok: true, code: code, team: salesTeam_() };
  } finally { lock.releaseLock(); }
}

/* ---------- leads ---------- */
function salesDigits_(v) { return String(v || '').replace(/[^0-9]/g, ''); }
function salesText_(v) { return /^[=+\-@']/.test(v) ? "'" + v : v; } // never let typed text become a formula
function salesStatus_(v) { v = String(v || '').trim(); return v === 'Followup' ? 'Follow-up' : v; }
function salesDay_(v, tz) { return v instanceof Date ? Utilities.formatDate(v, tz, 'yyyy-MM-dd') : ''; }

function salesRead_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet(), tz = ss.getSpreadsheetTimeZone(), out = [];
  const grab = function (name, cols) {
    const sh = ss.getSheetByName(name), n = sh.getLastRow() - 1;
    return n > 0 ? sh.getRange(2, 1, n, cols).getValues() : [];
  };
  // Meta's own list has the lead id and whether it came from Facebook or Instagram.
  const imp = ss.getSheetByName('Meta Import').getDataRange().getValues(), h = imp.shift().map(String);
  const c = function (n) { return h.indexOf(n); };
  const meta = {};
  imp.forEach(function (r) {
    if (!r[0]) return;
    const k = salesDigits_(r[c('phone_number')]) + '|' + String(r[c('full_name')]).trim();
    (meta[k] = meta[k] || []).push({ id: String(r[0]), t: String(r[c('created_time')]), p: String(r[c('platform')]).toLowerCase() });
  });
  Object.keys(meta).forEach(function (k) { meta[k].sort(function (a, b) { return a.t < b.t ? -1 : 1; }); });

  grab('Leads', 11).forEach(function (r, i) {
    if (!r[1] && !r[2]) return;
    const k = salesDigits_(r[2]) + '|' + String(r[1]).trim(), m = meta[k] && meta[k].shift();
    const water = String(r[6] || '').replace(/_/g, ' ');
    out.push({
      key: m ? m.id : 'a:' + (+r[0]) + ':' + k, tab: 'Leads', row: i + 2,
      source: m && m.p === 'ig' ? 'Instagram' : 'Facebook', at: r[0] instanceof Date ? +r[0] : 0,
      name: String(r[1]), phone: String(r[2]), area: String(r[3]), city: String(r[4]),
      brand: String(r[5]), water: water, product: '', page: '',
      status: salesStatus_(r[7]), person: String(r[8] || ''), follow: salesDay_(r[9], tz), notes: String(r[10] || '')
    });
  });
  grab('Website Leads', 11).forEach(function (r, i) {
    if (!r[1] && !r[2]) return;
    out.push({
      key: 'w:' + (+r[0]) + ':' + salesDigits_(r[2]), tab: 'Website Leads', row: i + 2, source: 'Website', at: r[0] instanceof Date ? +r[0] : 0,
      name: String(r[1]), phone: String(r[2]), area: String(r[3]), city: '', brand: String(r[5]), water: '', product: String(r[4]), page: String(r[6]),
      status: salesStatus_(r[7]), person: String(r[8] || ''), follow: salesDay_(r[9], tz), notes: String(r[10] || '')
    });
  });
  return out;
}
function salesPeople_() {
  return SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Setup').getRange('A13:A17').getValues()
    .map(function (r) { return String(r[0]).trim(); }).filter(String);
}
function salesPublic_(l) { const o = Object.assign({}, l); delete o.row; delete o.tab; return o; }
function salesList_(me) {
  return { ok: true, me: me, statuses: SALES_STATUSES, people: salesPeople_(), leads: salesRead_().map(salesPublic_), now: Date.now() };
}
function salesCheck_(d) { // small answer used by phone alerts
  const since = Number(d.since) || Date.now();
  const fresh = salesRead_().filter(function (l) { return l.at > since; }).sort(function (a, b) { return a.at - b.at; });
  return { ok: true, now: Date.now(), leads: fresh.slice(-10).map(function (l) { return { key: l.key, at: l.at, name: l.name, area: l.area || l.city, source: l.source }; }) };
}
function salesSave_(me, d) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    // The row is looked up again every time, so a moved row can never receive another customer's status.
    const lead = salesRead_().filter(function (l) { return l.key === d.key; })[0];
    if (!lead) return { ok: false, error: 'gone' };
    const set = d.set || {}, was = d.was || {}, todo = [];
    const cols = { status: 8, person: 9, follow: 10, notes: 11 }, label = { status: 'Status', person: 'Salesperson', follow: 'Follow-up', notes: 'Remarks' };
    for (const f in cols) {
      if (!(f in set)) continue;
      const v = f === 'notes' ? String(set[f] || '').trim().slice(0, 1000) : String(set[f] || '').trim();
      if (v === lead[f]) continue;
      if (f in was && String(was[f]) !== lead[f]) return { ok: false, error: 'changed', lead: salesPublic_(lead) };
      if (f === 'status' && v && SALES_STATUSES.indexOf(v) < 0) return { ok: false, error: 'invalid' };
      if (f === 'person' && v && salesPeople_().indexOf(v) < 0) return { ok: false, error: 'invalid' };
      if (f === 'follow' && v && !/^20\d\d-\d\d-\d\d$/.test(v)) return { ok: false, error: 'invalid' };
      todo.push([f, lead[f], v]);
    }
    if (!todo.length) return { ok: true, lead: salesPublic_(lead) };
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = ss.getSheetByName(lead.tab), tz = ss.getSpreadsheetTimeZone(), now = new Date();
    todo.forEach(function (t) {
      const cell = sh.getRange(lead.row, cols[t[0]]);
      if (!t[2]) cell.clearContent();
      else if (t[0] === 'follow') cell.setValue(Utilities.parseDate(t[2], tz, 'yyyy-MM-dd')).setNumberFormat('dd mmm yyyy');
      else cell.setValue(salesText_(t[2]));
      lead[t[0]] = t[2];
    });
    const log = salesLogSheet_();
    log.getRange(log.getLastRow() + 1, 1, todo.length, 7).setValues(todo.map(function (t) {
      return [now, me.name, salesText_(lead.name), label[t[0]], salesText_(t[1]), salesText_(t[2]), salesText_(lead.key)];
    }));
    SpreadsheetApp.flush();
    return { ok: true, lead: salesPublic_(lead) };
  } finally { lock.releaseLock(); }
}
function salesLogSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('App Log');
  if (!sh) {
    sh = ss.insertSheet('App Log', ss.getNumSheets());
    sh.getRange(1, 1, 1, 7).setValues([['Time', 'Changed by', 'Lead', 'What', 'Before', 'After', 'Lead id']]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.getRange('A2:A').setNumberFormat('dd mmm yyyy hh:mm');
    sh.getRange('B2:G').setNumberFormat('@');
  }
  return sh;
}
function salesHistory_(d) {
  const sh = salesLogSheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return { ok: true, items: [] };
  const items = sh.getRange(2, 1, n, 7).getValues().filter(function (r) { return String(r[6]) === String(d.key); })
    .slice(-30).reverse().map(function (r) { return { at: +r[0], by: String(r[1]), what: String(r[3]), from: String(r[4]), to: String(r[5]) }; });
  return { ok: true, items: items };
}
