// ============================================================================
//  QII Breakeven & P&L Portal — UI
//  Sections per store type (Company-Owned / Franchise):
//    Overview · PNL Dashboard · Input Data      + Admin: Salaries · Standards · Accounts
// ============================================================================
import { initBackend } from './data.js';
import * as C from './calc.js';
import { blankStore, sampleStore, DEFAULT_SALARIES, DEFAULT_STANDARDS } from './defaults.js';
import { barChart, donut, ring } from './charts.js';
import { APP_NAME } from './config.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const appEl = $('#app');
const clone = (o) => JSON.parse(JSON.stringify(o));
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const S = {
  be: null, user: null, profile: null, authError: '',
  settings: { salaries: clone(DEFAULT_SALARIES), standards: clone(DEFAULT_STANDARDS) },
  stores: [], loaded: false,
  tab: 'CO', view: 'overview', storeId: null,
  scen: 'initial', year: 1, mode: 'be', detail: true, cmpBasis: 'max', rcrNet: false,
  closed: {}, dd: false, modal: null, users: null,
  drafts: {}, saveState: '', salDraft: null, stdDraft: null, previewRegion: 'NCR',
};
let unsubStores = null, unsubSettings = null;

// ------------------------------------------------------------------ helpers
const isAdmin = () => ['superadmin', 'overall'].includes(S.profile?.role);
const isSuper = () => S.profile?.role === 'superadmin';
const canEdit = (st) => !!st && (isAdmin() || (st.members || []).includes(S.profile?.uid));
const ROLE = { superadmin: 'Super Admin', overall: 'Overall', user: 'Account Holder' };
const TYPE = { CO: 'Company-Owned', FR: 'Franchise' };

function peso(v, dec = 0) {
  if (v == null || !isFinite(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-PH', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return (v < 0 ? '-' : '') + '₱' + s;
}
function acct(v) { // accounting style for statements
  if (v == null || !isFinite(v)) return '—';
  const s = Math.abs(v).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return v < -0.004 ? `<span class="neg">(${s})</span>` : s;
}
const pct = (v, d = 2) => (v == null || !isFinite(v) ? '—' : (v * 100).toFixed(d) + '%');
const n1 = (v, d = 1) => (v == null || !isFinite(v) ? '—' : (+v).toLocaleString('en-PH', { maximumFractionDigits: d }));
const fmtDate = (ms) => (ms ? new Date(ms).toLocaleString('en-PH', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');
const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
function setPath(o, p, v) { const ks = p.split('.'); let t = o; ks.slice(0, -1).forEach((k) => { if (t[k] == null || typeof t[k] !== 'object') t[k] = {}; t = t[k]; }); t[ks.at(-1)] = v; }

const ICON = {
  bell: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
  out: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>',
  grid: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>',
  chart: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg>',
  edit: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
  users: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  cash: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/></svg>',
  cog: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>',
  lock: '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  caret: '<svg class="caret" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="m6 9 6 6 6-6"/></svg>',
  plus: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 5v14M5 12h14"/></svg>',
  print: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
};

let toastT;
function toast(msg) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.innerHTML = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), 2600);
}

// --------------------------------------------------------- store analysis --
const cache = new Map();
function storeData(id) { return S.drafts[id] || S.stores.find((s) => s.id === id); }
function analyze(st) {
  const sig = JSON.stringify(st) + S.settingsSig;
  const hit = cache.get(st.id);
  if (hit && hit.sig === sig) return hit.a;
  const R = C.resolve(st, S.settings.standards, S.settings.salaries);
  const a = { R, mi: C.model(R, 'initial'), mr: C.model(R, 'restructured'), chk: C.checklist(st, S.settings.standards) };
  cache.set(st.id, { sig, a });
  return a;
}
function storeStatus(a) {
  if (a.chk.missing.length) return { cls: 'st-missing', label: `Needs info (${a.chk.missing.length})` };
  if (a.chk.pendingMall) return { cls: 'st-suggested', label: 'Pending mall approval' };
  return { cls: 'st-done', label: 'Complete' };
}
const tabStores = () => S.stores.filter((s) => s.type === S.tab).map((s) => storeData(s.id)).sort((a, b) => (a.site?.name || '').localeCompare(b.site?.name || ''));

// ------------------------------------------------------------------ routing --
function go(hash) { if (location.hash !== hash) location.hash = hash; else route(); }
function route() {
  const p = location.hash.replace(/^#\/?/, '').split('/');
  if (p[0] === 'admin') { S.view = p[1] || 'salaries'; }
  else {
    S.tab = p[0] === 'FR' ? 'FR' : 'CO';
    S.view = ['overview', 'pnl', 'input'].includes(p[1]) ? p[1] : 'overview';
    S.storeId = p[2] || null;
  }
  S.dd = false;
  render();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);

// ------------------------------------------------------------------ render --
function render() {
  // remember focus so live re-renders don't interrupt typing
  const ae = document.activeElement;
  const keep = ae && ae.dataset && ae.dataset.path ? { path: ae.dataset.path, scope: ae.dataset.scope || '', val: ae.value, s: ae.selectionStart, e: ae.selectionEnd } : null;

  if (!S.user) appEl.innerHTML = loginView();
  else if (!S.profile) appEl.innerHTML = noAccessView();
  else appEl.innerHTML = shell();

  if (keep) {
    const el = $(`[data-path="${keep.path}"][data-scope="${keep.scope}"]`);
    if (el && !el.disabled) { el.focus(); if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') { el.value = keep.val; try { el.setSelectionRange(keep.s, keep.e); } catch (_) {} } }
  }
}

function loginView() {
  const demo = S.be?.mode === 'demo';
  return `<div class="login"><div class="login-card">
    <div class="logo-plate"><img src="img/logo.png" alt="Store Operations Department"></div>
    <h1>Breakeven &amp; P&amp;L Portal</h1>
    <p class="sub">Toby's Sports · Store Operations · Company-Owned &amp; Franchise</p>
    ${S.authError ? `<div class="err">${esc(S.authError)}</div>` : ''}
    <form id="loginForm">
      <div class="field"><label>E-mail</label><input class="inp" name="email" type="email" autocomplete="username" required ${demo ? 'disabled' : ''}></div>
      <div class="field"><label>Password</label><input class="inp" name="pw" type="password" autocomplete="current-password" required ${demo ? 'disabled' : ''}></div>
      <button class="btn btn-primary w100" ${demo ? 'disabled' : ''}>Sign in</button>
      ${demo ? '' : '<p style="text-align:center;margin:12px 0 0"><a href="#" data-act="forgot" class="small">Forgot password?</a></p>'}
    </form>
    ${demo ? `<div class="demo-box"><b>Demo mode — Firebase is not configured yet.</b>
      <span class="small muted" style="display:block;margin-bottom:10px">Data stays in this browser. Pick a role to explore:</span>
      <div class="row">${S.be.demoUsers().map((u) => `<button class="btn btn-sm ${u.role === 'superadmin' ? 'btn-primary' : 'btn-ghost'}" data-act="demo-login" data-uid="${u.uid}">${ROLE[u.role]}</button>`).join('')}</div></div>` : ''}
  </div></div>`;
}
function noAccessView() {
  return `<div class="login"><div class="login-card"><div class="logo-plate"><img src="img/logo.png" alt=""></div>
    <h1>No portal access</h1><p class="sub">${esc(S.user?.error || '')}</p>
    <button class="btn btn-ghost w100" data-act="signout">Sign out</button></div></div>`;
}

function alerts() {
  const out = [];
  for (const s of S.stores) {
    const st = storeData(s.id), a = analyze(st);
    if (a.chk.missing.length) out.push({ st, color: 'var(--bad)', text: `${a.chk.missing.length} required input${a.chk.missing.length > 1 ? 's' : ''} missing`, sub: a.chk.missing.slice(0, 3).map((m) => m.label).join(', ') });
    else if (a.chk.pendingMall) out.push({ st, color: 'var(--gold)', text: 'Restructured rate pending mall approval', sub: `Using suggested −₱${S.settings.standards.restructureDeduction}/sq.m` });
  }
  return out;
}

function shell() {
  const al = alerts();
  const adminView = ['salaries', 'standards', 'accounts'].includes(S.view);
  const nav = (v, label, icon) => `<button class="navtab ${!adminView && S.view === v ? 'on' : ''}" data-act="nav" data-view="${v}">${icon}${label}</button>`;
  const anav = (v, label, icon) => `<button class="navtab ${S.view === v ? 'on' : ''}" data-act="go" data-hash="#/admin/${v}">${icon}${label}</button>`;
  return `<div class="topbar">
    <div class="row1">
      <div class="logo-plate"><img src="img/logo.png" alt="Store Operations Department"></div>
      <div class="brand"><b>Breakeven &amp; P&amp;L Portal</b><span>QII · Retail &amp; Franchise Operations</span></div>
      <div class="typetabs">
        <button class="${!adminView && S.tab === 'CO' ? 'on' : ''}" data-act="tab" data-tab="CO">Company-Owned</button>
        <button class="${!adminView && S.tab === 'FR' ? 'on' : ''}" data-act="tab" data-tab="FR">Franchise</button>
      </div>
      <div class="spacer"></div>
      ${S.be.mode === 'demo' ? '<span class="demo-flag">DEMO</span>' : ''}
      <div style="position:relative">
        <button class="iconbtn" data-act="dd" title="Reminders">${ICON.bell}${al.length ? `<span class="badge">${al.length}</span>` : ''}</button>
        ${S.dd ? `<div class="dd"><h5>Reminders · inputs needed</h5>${al.length ? al.map((x) => `<div class="it" data-act="go" data-hash="#/${x.st.type}/input/${x.st.id}"><span class="dot" style="background:${x.color}"></span><div><b>${esc(x.st.site?.name || 'Untitled store')}</b> <span class="pill st-inherit">${x.st.type}</span><div class="small">${esc(x.text)}</div><div class="small muted">${esc(x.sub)}</div></div></div>`).join('') : '<div class="it muted">All stores are complete 🎉</div>'}</div>` : ''}
      </div>
      <div class="userchip"><div><div class="n">${esc(S.profile.name || S.profile.email)}</div><div class="r">${ROLE[S.profile.role]}</div></div>
        <button class="iconbtn" data-act="signout" title="Sign out">${ICON.out}</button></div>
    </div>
    <div class="row2">
      ${nav('overview', 'Overview', ICON.grid)}${nav('pnl', 'PNL Dashboard', ICON.chart)}${nav('input', 'Input Data', ICON.edit)}
      <span class="navsep"></span>
      ${anav('salaries', 'Salaries Master', ICON.cash)}
      ${anav('standards', 'Standards & Rates', ICON.cog)}
      ${isSuper() ? anav('accounts', 'Accounts', ICON.users) : ''}
      <div class="spacer"></div>
      <span class="savestate">${esc(S.saveState)}</span>
    </div>
  </div>
  <main class="grp-colors">${!S.loaded ? '<div class="empty">Loading…</div>' : viewBody()}</main>
  ${S.modal ? modalView() : ''}`;
}

function viewBody() {
  switch (S.view) {
    case 'overview': return overviewView();
    case 'pnl': return pnlView();
    case 'input': return inputView();
    case 'salaries': return salariesView();
    case 'standards': return standardsView();
    case 'accounts': return isSuper() ? accountsView() : '<div class="empty">Super Admin only.</div>';
    default: return overviewView();
  }
}

// ---------------------------------------------------------------- OVERVIEW --
function overviewView() {
  const list = tabStores();
  const rows = list.map((st) => ({ st, a: analyze(st) }));
  const done = rows.filter((r) => !r.a.chk.missing.length).length;
  const pend = rows.filter((r) => r.a.chk.pendingMall).length;
  const be1 = rows.map((r) => r.a.mi.years[0].be.max).filter((v) => v != null);
  const above = rows.filter((r) => { const y = r.a.mi.years[0]; return y.projected && y.be.max != null && y.projected.sales >= y.be.max; }).length;
  const withProj = rows.filter((r) => r.a.mi.years[0].projected).length;
  const rois = rows.map((r) => r.a.mi.years[0].projected?.max.roiMonths).filter((v) => v != null);
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

  const head = `<div class="pagehead"><h2>${TYPE[S.tab]} · Overview</h2><span class="sub">${list.length} store${list.length === 1 ? '' : 's'} · Year-1 figures, Initial lease, “higher of” Basic+% vs MGR rent</span><div class="spacer"></div>
    <button class="btn btn-gold" data-act="new-store">${ICON.plus}New ${S.tab === 'CO' ? 'company-owned' : 'franchise'} store</button></div>`;
  if (!list.length) return head + `<div class="card empty"><h3>No ${TYPE[S.tab].toLowerCase()} stores yet</h3><p>Create a store, then complete its Input Data board to generate the P&amp;L and breakeven.</p></div>`;

  const kp = `<div class="kpis">
    <div class="kpi"><div class="l">Stores</div><div class="v">${list.length}</div><div class="s">${done} complete · ${list.length - done} need info</div></div>
    <div class="kpi gold"><div class="l">Pending mall approval</div><div class="v">${pend}</div><div class="s">Restructured on suggested −₱${S.settings.standards.restructureDeduction}/sq.m</div></div>
    <div class="kpi"><div class="l">Avg breakeven (Y1)</div><div class="v">${peso(avg(be1))}</div><div class="s">monthly gross sales</div></div>
    <div class="kpi ${above === withProj && withProj ? 'ok' : 'bad'}"><div class="l">Projected ≥ breakeven</div><div class="v">${above} <small>/ ${withProj}</small></div><div class="s">stores with a sales projection</div></div>
    <div class="kpi"><div class="l">Avg ROI at projection</div><div class="v">${rois.length ? n1(avg(rois)) + ' <small>mos</small>' : '—'}</div><div class="s">CAPEX ÷ monthly EBITDA</div></div>
  </div>`;

  const chart = `<div class="card" style="margin-bottom:14px"><h3>Breakeven vs projected sales — Year 1</h3>${barChart({
    labels: rows.map((r) => r.st.site?.name || 'Untitled'),
    bars: [
      { name: 'Breakeven · Initial', color: '#13306a', values: rows.map((r) => r.a.mi.years[0].be.max) },
      { name: 'Breakeven · Restructured', color: '#a7b0be', values: rows.map((r) => r.a.mr.years[0].be.max) },
    ],
    line: { name: 'Projected sales', color: '#c9a227', values: rows.map((r) => r.a.mi.years[0].projected?.sales ?? null) },
    height: 260, width: 1300,
  })}</div>`;

  const board = `<div class="grp" style="--gc:var(--navy-700)"><div class="grp-h"><h4>Store board</h4><span class="cnt">${list.length} items</span></div><div class="grp-b scroll">
    <table class="brd"><thead><tr><th>Store</th><th>Region</th><th class="r">Area</th><th>Status</th><th>Inputs</th><th class="r">BE Initial</th><th class="r">BE Restructured</th><th class="r">Projected Y1</th><th class="r">Cushion</th><th class="r">ROI</th><th>Updated</th><th></th></tr></thead><tbody>
    ${rows.map(({ st, a }) => {
      const y = a.mi.years[0], st2 = storeStatus(a);
      const cush = y.projected && y.be.max ? (y.projected.sales - y.be.max) / y.be.max : null;
      const c = a.chk.pct;
      return `<tr>
        <td class="ro"><a href="#/${st.type}/pnl/${st.id}"><b>${esc(st.site?.name || 'Untitled store')}</b></a><div class="small muted">${esc(st.site?.city || '')}</div></td>
        <td class="ro">${esc(st.site?.region || '—')}</td>
        <td class="ro num">${n1(a.R.ini.area, 2)}</td>
        <td class="stc" style="text-align:left"><span class="pill ${st2.cls}">${st2.label}</span></td>
        <td class="ro"><div style="display:flex;gap:8px;align-items:center"><div class="prog"><i style="width:${c}%;background:${c >= 100 ? 'var(--ok)' : c >= 70 ? 'var(--gold)' : 'var(--bad)'}"></i></div><span class="small">${c}%</span></div></td>
        <td class="ro num">${peso(y.be.max)}</td>
        <td class="ro num">${peso(a.mr.years[0].be.max)}</td>
        <td class="ro num">${peso(y.projected?.sales)}</td>
        <td class="ro num ${cush == null ? '' : cush >= 0 ? 'pos' : 'neg'}">${cush == null ? '—' : (cush >= 0 ? '+' : '') + pct(cush, 1)}</td>
        <td class="ro num">${y.projected?.max.roiMonths != null ? n1(y.projected.max.roiMonths) + ' mos' : '—'}</td>
        <td class="ro small muted">${fmtDate(st.updatedAt)}<br>${esc(st.updatedBy || '')}</td>
        <td class="ro" style="white-space:nowrap"><button class="btn btn-ghost btn-sm" data-act="go" data-hash="#/${st.type}/pnl/${st.id}">P&amp;L</button> <button class="btn btn-ghost btn-sm" data-act="go" data-hash="#/${st.type}/input/${st.id}">Input</button></td>
      </tr>`;
    }).join('')}</tbody></table></div></div>`;
  return head + kp + chart + board;
}

// ----------------------------------------------------------- PNL DASHBOARD --
function storePicker(view) {
  const list = tabStores();
  return `<select class="sel" data-act-change="pick-store" data-view="${view}" style="min-width:240px;font-weight:600">${list.map((s) => `<option value="${s.id}" ${s.id === S.storeId ? 'selected' : ''}>${esc(s.site?.name || 'Untitled store')}</option>`).join('')}</select>`;
}
function ensureStore(view) {
  const list = tabStores();
  if (!list.length) return null;
  if (!S.storeId || !list.find((s) => s.id === S.storeId)) { S.storeId = list[0].id; history.replaceState(null, '', `#/${S.tab}/${view}/${S.storeId}`); }
  return storeData(S.storeId);
}
const seg = (act, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button class="${String(cur) === String(v) ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;

function pnlRows(type, detail) {
  const D = detail;
  const r = [
    ['gross', 'Gross Sales', 'tot'],
    type === 'FR' && ['consignment', 'Less: Consignment Sales'],
    ['discounts', 'Less: Discounts'],
    ['net', 'Net Sales', 'sub'],
    ['cogs', 'Less: Cost of Goods Sold'],
    ['gp', 'Gross Profit', 'tot'],
    ['#', 'Controllable Costs'],
    D && ['ga_cc', 'Credit Card Commission', 'ind'], D && ['ga_bank', 'Bank Service Charge', 'ind'], D && ['ga_internet', 'Internet & Communication', 'ind'], D && ['ga_misc', 'Miscellaneous Expense', 'ind'], D && ['ga_office', 'Office Supplies', 'ind'],
    ['ga_total', D ? 'Total General Admin Costs' : 'General Admin Costs', D ? 'sub' : ''],
    D && ['op_packaging', 'Packaging', 'ind'], D && ['op_delivery', 'Delivery', 'ind'], D && ['op_electricity', 'Electricity Expense (area × ₱/sq.m)', 'ind'], D && ['op_lsm', 'Local Store Marketing', 'ind'], D && ['op_rm', 'Repairs and Maintenance', 'ind'],
    ['op_total', D ? 'Total Operating Costs' : 'Operating Costs', D ? 'sub' : ''],
    D && ['pr_salaries', 'Salaries', 'ind'], D && ['pr_contrib', "SSS, PhilHealth & HDMF Cont'n", 'ind'], D && ['pr_13th', '13th Month Pay', 'ind'], D && ['pr_security', 'Security Guard', 'ind'], D && type === 'FR' && ['pr_benefits', 'Employee Benefits', 'ind'],
    ['pr_total', D ? 'Total Payroll Related Costs' : 'Payroll Related Costs', D ? 'sub' : ''],
    ['ctrl_total', 'Total Controllable Costs', 'tot'],
    ['#', 'Non-Controllable Costs'],
    D && ['ls_rent', 'Rent Expense', 'ind'], D && ['ls_cusa', 'CUSA', 'ind'], D && ['ls_acu', 'Aircon (ACU)', 'ind'], D && ['ls_pest', 'Pest Control', 'ind'], D && ['ls_adv', 'Mall Advertising', 'ind'],
    ['ls_total', D ? 'Total Lease Related Costs' : 'Lease Related Costs', D ? 'sub' : ''],
    D && ['ot_indirect', 'Other Indirect Expenses', 'ind'], D && ['ot_insurance', 'Insurance Expense', 'ind'], D && ['ot_amort', 'Amortization Expense', 'ind'], D && ['ot_dep', 'Depreciation Expense', 'ind'], D && type === 'FR' && ['ot_nca', 'NCA', 'ind'], D && ['ot_taxes', 'Taxes and Licenses', 'ind'],
    ['ot_total', D ? 'Total Other Expenses' : 'Other Expenses', D ? 'sub' : ''],
    ['nonctrl_total', 'Total Non-Controllable Costs', 'tot'],
    ['exp_total', 'Total Expense', 'tot'],
    type === 'FR' && ['#', 'Other Income'],
    type === 'FR' && D && ['oi_direct', 'Commission (Direct Consignment)', 'ind'], type === 'FR' && D && ['oi_course', 'Commission (Course Thru)', 'ind'],
    type === 'FR' && ['oi_total', 'Total Other Income', 'sub'],
    ['nibt', 'Net Income before Tax & Interest', 'grand'],
    ['tax', 'Corporate Tax', ''],
    ['niat', 'Income after Tax', 'tot'],
    ['ebitda', 'EBITDA', 'gold'],
  ];
  return r.filter(Boolean);
}
function statement(type, cols) { // cols: [{title, sub, v}]
  const rows = pnlRows(type, S.detail);
  const head = `<tr><th>Particulars</th>${cols.map((c) => `<th class="r" colspan="2">${c.title}${c.sub ? `<div style="font-weight:400;text-transform:none;color:var(--gold-2)">${c.sub}</div>` : ''}</th>`).join('')}</tr>`;
  const body = rows.map(([k, label, cls]) => {
    if (k === '#') return `<tr class="sec"><td colspan="${1 + cols.length * 2}">${label}</td></tr>`;
    return `<tr class="${cls || ''}"><td class="${cls === 'ind' ? 'ind' : ''}">${label}</td>${cols.map((c) => {
      const v = c.v?.[k];
      const p = c.v && c.v.gross ? v / c.v.gross : null;
      return `<td class="pct">${c.v ? pct(p) : ''}</td><td class="num ${cls === 'grand' && v < 0 ? 'neg' : ''}">${c.v ? acct(v) : '—'}</td>`;
    }).join('')}</tr>`;
  }).join('');
  return `<div class="scroll"><table class="tbl pl">${head}${body}</table></div>`;
}

function pnlView() {
  const st = ensureStore('pnl');
  const head = (extra = '') => `<div class="pagehead"><h2>${TYPE[S.tab]} · PNL Dashboard</h2>${extra}<div class="spacer"></div></div>`;
  if (!st) return head() + `<div class="card empty"><h3>No stores yet</h3><button class="btn btn-gold" data-act="new-store">${ICON.plus}Create store</button></div>`;
  const a = analyze(st), R = a.R;
  const scen = S.scen === 'compare' ? 'initial' : S.scen;
  const M = scen === 'restructured' ? a.mr : a.mi;
  const Y = M.years[S.year - 1];
  const L = scen === 'restructured' ? R.res : R.ini;

  let html = head(storePicker('pnl'));
  html += `<div class="ctrl noprint">
    <span class="lbl">Lease</span>${seg('scen', S.scen, [['initial', 'Initial'], ['restructured', 'Restructured'], ['compare', 'Compare']])}
    <span class="lbl">Year</span>${seg('year', S.year, [[1, 'Year 1'], [2, 'Year 2'], [3, 'Year 3']])}
    <span class="lbl">P&amp;L at</span>${seg('mode', S.mode, [['be', 'Breakeven sales'], ['proj', 'Projected sales']])}
    ${S.scen === 'compare' ? `<span class="lbl">Rent</span>${seg('cmpBasis', S.cmpBasis, [['basic', 'Basic + %'], ['mgr', 'MGR'], ['max', 'Higher of']])}` : ''}
    ${seg('detail', S.detail ? 1 : 0, [[1, 'Detailed'], [0, 'Summary']])}
    <div class="spacer"></div>
    <button class="btn btn-ghost btn-sm" data-act="go" data-hash="#/${st.type}/input/${st.id}">${ICON.edit}Edit inputs</button>
    <button class="btn btn-ghost btn-sm" data-act="print">${ICON.print}Print / PDF</button>
  </div>`;

  // reminders
  if (a.chk.missing.length) html += `<div class="banner bad"><div><b>This P&amp;L is incomplete — ${a.chk.missing.length} required input${a.chk.missing.length > 1 ? 's are' : ' is'} missing.</b> Figures below may be understated.<div class="chips">${a.chk.missing.map((m) => `<button class="chip" data-act="goto-field" data-id="${st.id}" data-field="${m.path}">${esc(m.label)} →</button>`).join('')}</div></div></div>`;
  if (S.scen !== 'initial' && R.res.status === 'pending') html += `<div class="banner warn"><div><b>Restructured rate not yet approved by the mall.</b> Restructured figures use the suggested deduction of ₱${S.settings.standards.restructureDeduction}/sq.m: Basic ₱${n1(R.res.suggestedBasic, 2)} and MGR ₱${n1(R.res.suggestedMgr, 2)} per sq.m (Initial ₱${n1(R.ini.basic, 2)} / ₱${n1(R.ini.mgr, 2)}). Set it to “Approved” in Input Data once the mall confirms.</div></div>`;
  if (Y.beyondTerm) html += `<div class="banner info"><div>Year ${S.year} is beyond the ${n1(L.term)}-year lease term — projection assumes renewal on the escalated rates.</div></div>`;

  // KPI cards
  const proj = Y.projected;
  const gov = Y.be.max;
  const cush = proj && gov ? proj.sales - gov : null;
  const ebitdaShown = S.mode === 'proj' && proj ? proj.max.ebitda : Y.atBE.mgr?.ebitda;
  const roiShown = S.mode === 'proj' && proj ? proj.max.roiMonths : Y.atBE.mgr?.roiMonths;
  html += `<div class="kpis">
    <div class="kpi"><div class="l">Breakeven · Basic + %</div><div class="v">${peso(Y.be.basic)}</div><div class="s">Avg daily ${peso(Y.be.basic / 30)}</div></div>
    <div class="kpi"><div class="l">Breakeven · MGR</div><div class="v">${peso(Y.be.mgr)}</div><div class="s">Avg daily ${peso(Y.be.mgr / 30)}</div></div>
    <div class="kpi gold"><div class="l">Governing breakeven</div><div class="v">${peso(gov)}</div><div class="s">Higher of the two (mall charges the higher rent)</div></div>
    <div class="kpi ${cush == null ? '' : cush >= 0 ? 'ok' : 'bad'}"><div class="l">Projected sales · Y${S.year}</div><div class="v">${peso(proj?.sales)}</div><div class="s">${cush == null ? 'Add a sales projection in Input Data' : (cush >= 0 ? 'Above' : 'Below') + ' breakeven by ' + peso(Math.abs(cush)) + ' (' + pct(cush / gov, 1) + ')'}</div></div>
    <div class="kpi"><div class="l">EBITDA / month</div><div class="v">${peso(ebitdaShown)}</div><div class="s">${S.mode === 'proj' && proj ? 'at projected sales, higher-of rent' : 'at MGR breakeven'}</div></div>
    <div class="kpi"><div class="l">CAPEX (for ROI)</div><div class="v">${peso(R.capex.roi)}</div><div class="s">ROI ${roiShown != null ? n1(roiShown) + ' mos · ' + n1(roiShown / 12, 2) + ' yrs' : '—'}</div></div>
  </div>`;

  // Statement
  let cols, title;
  if (S.scen === 'compare') {
    const b = S.cmpBasis, yi = a.mi.years[S.year - 1], yr = a.mr.years[S.year - 1];
    const sI = S.mode === 'proj' ? yi.projected?.sales : yi.be[b];
    const sR = S.mode === 'proj' ? yr.projected?.sales : yr.be[b];
    const vI = sI == null ? null : C.pnl(R, 'initial', b, S.year, sI);
    const vR = sR == null ? null : C.pnl(R, 'restructured', b, S.year, sR);
    const vD = vI && vR ? Object.fromEntries(Object.keys(vI).map((k) => [k, typeof vI[k] === 'number' ? vR[k] - vI[k] : null])) : null;
    cols = [{ title: 'Initial', sub: peso(sI), v: vI }, { title: 'Restructured', sub: peso(sR), v: vR }, { title: 'Variance', sub: 'Restructured − Initial', v: vD }];
    title = `Initial vs Restructured · Year ${S.year} · ${S.mode === 'proj' ? 'at projected sales' : 'at breakeven sales'}`;
  } else if (S.mode === 'proj') {
    cols = proj ? [{ title: 'Basic + % to Gross', sub: peso(proj.sales), v: proj.basic.v }, { title: 'MGR', sub: peso(proj.sales), v: proj.mgr.v }, { title: 'Higher of (actual)', sub: 'rent = ' + (proj.max.v.rentBasisUsed === 'basic' ? 'Basic + %' : 'MGR'), v: proj.max.v }]
      : [{ title: 'Basic + % to Gross', v: null }, { title: 'MGR', v: null }];
    title = `${scen === 'initial' ? 'Initial' : 'Restructured'} · Year ${S.year} · at projected sales`;
  } else {
    cols = [{ title: 'Basic + % to Gross', sub: 'BE ' + peso(Y.be.basic), v: Y.atBE.basic?.v }, { title: 'MGR', sub: 'BE ' + peso(Y.be.mgr), v: Y.atBE.mgr?.v }];
    title = `${scen === 'initial' ? 'Initial' : 'Restructured'} · Year ${S.year} · at breakeven sales`;
  }

  // 3-year projection
  const yrs = M.years;
  const fixedOcc = (y) => L.rent[y - 1].totalMgr;
  const tr = (label, f, cls = '') => `<tr class="${cls}"><td>${label}</td>${yrs.map((y) => `<td class="num">${f(y)}</td>`).join('')}</tr>`;
  const proj3 = `<div class="card"><h3>3-year projection · ${scen === 'initial' ? 'Initial' : 'Restructured'} lease</h3>
    ${barChart({ labels: yrs.map((y) => 'Year ' + y.year + (y.beyondTerm ? '*' : '')), bars: [{ name: 'Breakeven Basic+%', color: '#2b56a8', values: yrs.map((y) => y.be.basic) }, { name: 'Breakeven MGR', color: '#a7b0be', values: yrs.map((y) => y.be.mgr) }], line: { name: 'Projected sales', color: '#c9a227', values: yrs.map((y) => y.projected?.sales ?? null) }, height: 220, width: 560 })}
    <div class="scroll"><table class="tbl pl"><tr><th>Monthly</th>${yrs.map((y) => `<th class="r">Year ${y.year}${y.beyondTerm ? '*' : ''}</th>`).join('')}</tr>
      ${tr('Basic rent / sq.m', (y) => n1(L.basicRate[y.year], 2))}
      ${tr('MGR / sq.m', (y) => n1(L.mgrRate[y.year], 2))}
      ${tr('CUSA / sq.m', (y) => n1(L.cusaRate[y.year], 2))}
      ${tr('Fixed occupancy (MGR + charges)', (y) => peso(fixedOcc(y.year)))}
      ${tr('Breakeven · Basic + %', (y) => peso(y.be.basic))}
      ${tr('Breakeven · MGR', (y) => peso(y.be.mgr))}
      ${tr('Governing breakeven', (y) => peso(y.be.max), 'gold')}
      ${tr('Avg daily sales needed', (y) => peso(y.be.max / 30))}
      ${tr('Projected sales', (y) => peso(y.projected?.sales))}
      ${tr('Cushion vs breakeven', (y) => (y.projected && y.be.max ? `<span class="${y.projected.sales >= y.be.max ? 'pos' : 'neg'}">${pct((y.projected.sales - y.be.max) / y.be.max, 1)}</span>` : '—'))}
      ${tr('Net income before tax (projected)', (y) => (y.projected ? acct(y.projected.max.v.nibt) : '—'), 'sub')}
      ${tr('EBITDA (projected)', (y) => (y.projected ? acct(y.projected.max.ebitda) : '—'))}
      ${tr('ROI months (projected)', (y) => (y.projected?.max.roiMonths != null ? n1(y.projected.max.roiMonths) : '—'))}
    </table></div>
    <p class="small muted" style="margin:10px 0 0">Payback on cumulative EBITDA vs CAPEX: <b>${M.payback ? M.payback + ' months' : yrs.every((y) => y.projected) ? 'beyond 36 months' : '—'}</b> · 3-year income after tax: <b>${M.cumNiat3 != null ? acct(M.cumNiat3) : '—'}</b>${yrs.some((y) => y.beyondTerm) ? ' · *beyond lease term (renewal assumed)' : ''}</p></div>`;

  // Expense mix
  const vm = S.mode === 'proj' && proj ? proj.max.v : Y.atBE.mgr?.v;
  const mix = vm ? donut([
    { label: 'General Admin', value: vm.ga_total, color: '#2b56a8' }, { label: 'Operating', value: vm.op_total, color: '#5d7fc0' },
    { label: 'Payroll', value: vm.pr_total, color: '#13306a' }, { label: 'Lease', value: vm.ls_total, color: '#c9a227' },
    { label: 'Other (incl. D&A)', value: vm.ot_total, color: '#a7b0be' }], { center: peso(vm.exp_total) }) : '<p class="muted">—</p>';

  // RCR
  const rk = S.rcrNet ? (r, k) => r.net[k] : (r, k) => r[k];
  const rcr = `<div class="card"><h3>Rental computation · ${scen === 'initial' ? 'Initial' : 'Restructured'} <span class="tag">${seg('rcrNet', S.rcrNet ? 1 : 0, [[0, 'Gross'], [1, 'Net of taxes']])}</span></h3>
    <div class="scroll"><table class="tbl"><tr><th>Monthly</th><th class="r">Basic</th><th class="r">MGR</th><th class="r">CUSA</th><th class="r">ACU</th><th class="r">Pest</th><th class="r">Adv.</th><th class="r">Total (Basic)</th><th class="r">Total (MGR)</th></tr>
    ${L.rent.map((r) => `<tr><td>Year ${r.year}</td>${['basic', 'mgr', 'cusa', 'acu', 'pest', 'adv', 'totalBasic', 'totalMgr'].map((k) => `<td class="num">${n1(rk(r, k), 2)}</td>`).join('')}</tr>`).join('')}</table></div>
    <p class="small muted" style="margin:8px 0 0">Area ${n1(L.area, 2)} sq.m · % of sales ${pct(L.pctSales, 1)} (added to Basic) · Advance rent ${peso(L.advanceRent)} (${L.advMonths} mo MGR) · Security deposit ${peso(L.securityDeposit)} (${L.depMonths} mos MGR)${S.rcrNet ? ' · Net = +12% VAT, less 5% W/H (rent, pest) / 2% W/H (CUSA, ACU)' : ''}</p></div>`;

  // CapEx
  const cap = `<div class="card"><h3>CapEx &amp; cash outflow</h3><div class="scroll"><table class="tbl"><tr><th>Details</th><th class="r">Initial</th><th class="r">Restructured</th><th class="r">For ROI</th><th class="r">Lapse</th><th class="r">Monthly D/A</th></tr>
    ${R.capex.items.map((i) => `<tr><td>${esc(i.label)}${i.kind ? ` <span class="small muted">· ${i.kind === 'dep' ? 'Depreciation' : 'Amortization'}</span>` : ''}</td><td class="num">${n1(i.amt, 0)}</td><td class="num">${n1(i.amtR, 0)}</td><td class="num">${i.roi ? n1(i.roiAmt, 0) : '—'}</td><td class="num">${i.lapse ? i.lapse + ' yrs' : '—'}</td><td class="num">${i.monthly ? n1(i.monthly, 2) : '—'}</td></tr>`).join('')}
    <tr class="tot pl"><td><b>Total</b></td><td class="num"><b>${n1(R.capex.cashOutInitial, 0)}</b></td><td class="num"><b>${n1(R.capex.cashOutRestructured, 0)}</b></td><td class="num"><b>${n1(R.capex.roi, 0)}</b></td><td></td><td class="num"><b>${n1(R.capex.dep[0] + R.capex.amort[0], 2)}</b></td></tr></table></div>
    ${st.type === 'CO' ? '<p class="small muted" style="margin:8px 0 0">Company-owned: no Franchise Fee, no Franchise Security Bond, and no NCA in the P&amp;L.</p>' : ''}</div>`;

  html += `<div class="grid g-main"><div class="grid" style="align-content:start"><div class="card"><h3>Profit &amp; Loss — ${title}</h3>${statement(st.type, cols)}</div>${rcr}</div>
    <div class="grid" style="align-content:start">${proj3}<div class="card"><h3>Expense mix ${S.mode === 'proj' && proj ? '(projected)' : '(MGR breakeven)'}</h3>${mix}</div>${cap}</div></div>`;
  return html;
}

// --------------------------------------------------------------- INPUT DATA --
const GROUPS = [
  ['site', 'Site information', 'var(--c1)'], ['lease', 'Lease term, area, rental & charges', 'var(--c2)'], ['esc', 'Escalation (per sq.m)', 'var(--c3)'],
  ['capex', 'CapEx & cash outflow', 'var(--c4)'], ['vars', 'Variable amounts & percentages', 'var(--c5)'], ['ga', 'General admin costs', 'var(--c6)'],
  ['op', 'Operating costs', 'var(--c7)'], ['manpower', 'Manpower', 'var(--c8)'], ['sales', 'Sales projection', 'var(--c2)'], ['mall', 'Mall information', 'var(--c5)'], ['notes', 'Notes', 'var(--c1)'],
];
const PILL = { done: ['st-done', 'Done'], missing: ['st-missing', 'Needs input'], auto: ['st-auto', 'Auto'], suggested: ['st-suggested', 'Suggested'], inherit: ['st-inherit', 'Same as initial'], optional: ['st-optional', 'Optional'], locked: ['st-locked', 'Standard'], default: ['st-default', 'Default'] };
const pill = (s, txt) => `<span class="pill ${PILL[s][0]}">${s === 'locked' ? ICON.lock : ''}${txt || PILL[s][1]}</span>`;

function cellVal(v, kind) {
  if (v === null || v === undefined || v === '') return '';
  if (kind === 'pct') return String(+(+v * 100).toFixed(4));
  if (kind === 'num') return (+v).toLocaleString('en-US', { maximumFractionDigits: 4 });
  return v;
}
function cell(st, path, kind = 'num', { ph = '', req = false, dis = false, scope = 'store' } = {}) {
  const v = getPath(st, path);
  const empty = v === null || v === undefined || v === '';
  const disabled = dis || !canEdit(st);
  if (kind === 'date') return `<input class="cell ${req && empty ? 'req-empty' : ''}" type="date" data-path="${path}" data-scope="${scope}" data-kind="date" value="${esc(v || '')}" ${disabled ? 'disabled' : ''}>`;
  return `<input class="cell ${req && empty ? 'req-empty' : ''}" ${kind === 'text' ? '' : 'inputmode="decimal"'} data-path="${path}" data-scope="${scope}" data-kind="${kind}" value="${esc(cellVal(v, kind))}" placeholder="${esc(ph)}" ${disabled ? 'disabled' : ''}>`;
}
const has = (v) => !(v === null || v === undefined || v === '');

function inputView() {
  const st = ensureStore('input');
  if (!st) return `<div class="pagehead"><h2>${TYPE[S.tab]} · Input Data</h2></div><div class="card empty"><h3>No stores yet</h3><button class="btn btn-gold" data-act="new-store">${ICON.plus}Create store</button></div>`;
  const a = analyze(st), R = a.R, std = S.settings.standards, src = R.src;
  const ed = canEdit(st), isFR = st.type === 'FR';
  const miss = new Set(a.chk.missing.map((m) => m.path));
  const status = storeStatus(a);

  const grp = (key, body, count = '') => {
    const g = GROUPS.find((x) => x[0] === key);
    const gm = a.chk.items.filter((i) => i.group === key && i.status === 'missing').length;
    return `<div class="grp ${S.closed[key] ? 'closed' : ''}" id="grp-${key}" style="--gc:${g[2]}"><div class="grp-h" data-act="toggle-grp" data-k="${key}">${ICON.caret}<h4>${g[1]}</h4><span class="cnt">${count}</span>${gm ? `<span class="pill st-missing">${gm} missing</span>` : ''}</div><div class="grp-b scroll">${body}</div></div>`;
  };
  const row1 = (label, inner, stat, hint = '') => `<tr><td class="lab">${label}${hint ? `<span class="hint">${hint}</span>` : ''}</td><td>${inner}</td><td class="stc">${stat}</td></tr>`;
  const ro = (label, val, stat = pill('auto'), hint = '') => `<tr class="lockrow"><td class="lab">${label}${hint ? `<span class="hint">${hint}</span>` : ''}</td><td class="ro">${val}</td><td class="stc">${stat}</td></tr>`;
  const st1 = (path, req = true) => (miss.has(path) ? pill('missing') : has(getPath(st, path)) ? pill('done') : pill(req ? 'missing' : 'optional'));

  // --- head
  let html = `<div class="board-head">
    ${ring(a.chk.pct)}
    <div><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${storePicker('input')}<span class="pill ${status.cls}">${status.label}</span><span class="pill st-inherit">${TYPE[st.type]}</span></div>
      <div class="meta" style="margin-top:6px">Last update ${fmtDate(st.updatedAt)} ${st.updatedBy ? '· ' + esc(st.updatedBy) : ''} ${ed ? '' : '· <b>read-only</b> (not assigned to you)'}</div></div>
    <div class="spacer"></div>
    <button class="btn btn-primary btn-sm" data-act="go" data-hash="#/${st.type}/pnl/${st.id}">${ICON.chart}View P&amp;L</button>
    ${isAdmin() ? `<button class="btn btn-ghost btn-sm" data-act="store-access" data-id="${st.id}">${ICON.users}Access</button>` : ''}
    ${isSuper() ? `<button class="btn btn-danger btn-sm" data-act="del-store" data-id="${st.id}">Delete</button>` : ''}
  </div>`;

  // --- reminders (monday-style)
  if (a.chk.missing.length) html += `<div class="banner bad reminder"><div><b>🔔 ${a.chk.missing.length} item${a.chk.missing.length > 1 ? 's need' : ' needs'} your input before the P&amp;L is final.</b> Click an item to jump to it.<div class="chips">${a.chk.missing.map((m) => `<button class="chip" data-act="goto-field" data-id="${st.id}" data-field="${m.path}">${esc(m.label)}</button>`).join('')}</div></div></div>`;
  else html += `<div class="banner info"><div><b>All required inputs are complete.</b> Values marked <span class="pill st-auto">Auto</span> are computed from the workbook formulas; <span class="pill st-suggested">Suggested</span> values can be overridden.</div></div>`;
  if (R.res.status === 'pending') html += `<div class="banner warn"><div><b>Restructured rate is pending mall approval.</b> The restructured projection uses Initial − ₱${std.restructureDeduction}/sq.m → Basic ₱${n1(R.res.suggestedBasic, 2)}, MGR ₱${n1(R.res.suggestedMgr, 2)}. When the mall approves, switch <i>Mall approval</i> to “Approved” and enter the approved rates.</div></div>`;

  // --- site
  const regions = S.settings.salaries.regions.map((r) => r.name);
  html += grp('site', `<table class="brd"><tr><th>Item</th><th>Value</th><th>Status</th></tr>
    ${row1('Store Name', cell(st, 'site.name', 'text', { req: true }), st1('site.name'))}
    ${row1('Store Address', cell(st, 'site.address', 'text', { req: true }), st1('site.address'))}
    ${row1('Province', cell(st, 'site.province', 'text', { req: true }), st1('site.province'))}
    ${row1('Region', `<select class="cell ${has(st.site?.region) ? '' : 'req-empty'}" data-path="site.region" data-scope="store" data-kind="text" ${ed ? '' : 'disabled'}><option value="">— select region —</option>${regions.map((r) => `<option ${st.site?.region === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>`, st1('site.region'), 'Drives the minimum wage used for salaries')}
    ${row1('Area (City / Municipality)', cell(st, 'site.city', 'text', { req: true }), st1('site.city'))}
    ${row1('Mall', cell(st, 'site.mall', 'text'), st1('site.mall', false))}
    ${ro('Store Type', TYPE[st.type], pill('locked', 'Fixed'))}</table>`);

  // --- lease (Initial | Restructured)
  const two = (label, key, kind = 'num', hint = '', reqI = true) => {
    const pI = 'initial.' + key, pR = 'restructured.' + key;
    const s = src[pR];
    const inh = R.res[key];
    const phR = s === 'inherit' ? 'Same as initial: ' + (kind === 'pct' ? cellVal(inh, 'pct') + '%' : cellVal(inh, kind)) : '';
    let stat = miss.has(pI) ? pill('missing') : has(getPath(st, pI)) ? pill('done') : pill(reqI ? 'missing' : 'optional');
    return `<tr><td class="lab">${label}${hint ? `<span class="hint">${hint}</span>` : ''}</td><td>${cell(st, pI, kind, { req: reqI })}</td><td>${cell(st, pR, kind, { ph: phR })}</td><td class="stc">${stat}</td></tr>`;
  };
  const resRate = (label, key) => {
    const pending = R.res.status === 'pending';
    const sug = key === 'basic' ? R.res.suggestedBasic : R.res.suggestedMgr;
    const stat = miss.has('initial.' + key) ? pill('missing') : pending ? pill('suggested', 'Suggested −' + std.restructureDeduction) : has(st.restructured?.[key]) ? pill('done') : pill('missing');
    return `<tr><td class="lab">${label}<span class="hint">${pending ? 'Restructured = Initial − ₱' + std.restructureDeduction + ' (pending mall approval)' : 'Mall-approved restructured rate'}</span></td><td>${cell(st, 'initial.' + key, 'num', { req: true })}</td>
      <td>${pending ? `<input class="cell" disabled value="${esc(cellVal(sug, 'num'))}" title="Suggested">` : cell(st, 'restructured.' + key, 'num', { req: true, ph: 'Suggested ' + cellVal(sug, 'num') })}</td><td class="stc">${stat}</td></tr>`;
  };
  const roTwo = (label, a1, a2, hint) => `<tr class="lockrow"><td class="lab">${label}<span class="hint">${hint}</span></td><td class="ro">${a1}</td><td class="ro">${a2}</td><td class="stc">${pill('auto')}</td></tr>`;
  html += grp('lease', `<table class="brd"><tr><th>Item</th><th>Initial</th><th>Restructured</th><th>Status</th></tr>
    <tr><td class="lab">Mall approval of restructured rate<span class="hint">Pending → system suggests a ₱${std.restructureDeduction}/sq.m deduction on Basic &amp; MGR</span></td><td class="ro muted">—</td>
      <td><select class="cell" data-path="restructured.status" data-scope="store" data-kind="text" ${ed ? '' : 'disabled'}><option value="pending" ${R.res.status === 'pending' ? 'selected' : ''}>Pending mall approval</option><option value="approved" ${R.res.status === 'approved' ? 'selected' : ''}>Approved by mall</option></select></td>
      <td class="stc">${R.res.status === 'pending' ? pill('suggested', 'Pending') : pill('done', 'Approved')}</td></tr>
    ${two('Area Size (sq.m)', 'area', 'num', 'Also drives electricity, CUSA, ACU, pest & project cost')}
    ${two('Term (years)', 'term')}
    ${two('Commencement date', 'commence', 'date')}
    <tr><td class="lab">Expiry date<span class="hint">Auto = commencement + term (override if needed)</span></td><td>${cell(st, 'initial.expire', 'date')}</td><td>${cell(st, 'restructured.expire', 'date')}</td><td class="stc">${has(st.initial?.expire) ? pill('done') : R.ini.expire ? pill('auto', 'Auto ' + R.ini.expire) : pill('optional')}</td></tr>
    ${two('% of Sales (%)', 'pctSales', 'pct', 'Added to Basic rent in the Basic + % scenario')}
    ${resRate('Basic Rent (per sq.m)', 'basic')}
    ${resRate('MGR (per sq.m)', 'mgr')}
    ${two('CUSA (per sq.m)', 'cusa')}
    ${two('ACU (per sq.m)', 'acu')}
    ${two('Pest Control (per sq.m)', 'pest')}
    ${two('Advance rent (months of MGR)', 'advMonths', 'num', '', false)}
    ${two('Security deposit (months of MGR)', 'depMonths', 'num', '', false)}
    ${roTwo('Advance Rent', peso(R.ini.advanceRent), peso(R.res.advanceRent), 'Auto = months × MGR × area')}
    ${roTwo('Security Deposit', peso(R.ini.securityDeposit), peso(R.res.securityDeposit), 'Auto = months × MGR × area')}
    ${two('Advertising per year', 'advertisingYr')}
    ${two('Construction Bond', 'constructionBond')}</table>`, 'Initial & restructured');

  // --- escalation
  const escRow = (label, key) => {
    const pI = 'initial.esc.' + key, pR = 'restructured.esc.' + key;
    const vI = R.ini.escRaw[key], vR = R.res.escRaw[key];
    const sI = src[pI], sR = src[pR];
    const phI = sI ? (sI === 'auto' ? `Auto ${(std.escalationPct * 100).toFixed(0)}%: ` : 'Default: ') + cellVal(vI, 'num') : '';
    const phR = sR ? (sR === 'auto' ? `Auto ${(std.escalationPct * 100).toFixed(0)}%: ` : sR === 'inherit' ? 'Same as initial: ' : 'Default: ') + cellVal(vR, 'num') : '';
    const stat = has(getPath(st, pI)) ? pill('done') : sI === 'auto' ? pill('auto', 'Auto ' + (std.escalationPct * 100).toFixed(0) + '%') : pill('default', 'Default 0');
    return `<tr><td class="lab">${label}</td><td>${cell(st, pI, 'num', { ph: phI })}</td><td>${cell(st, pR, 'num', { ph: phR })}</td><td class="stc">${stat}</td></tr>`;
  };
  html += grp('esc', `<table class="brd"><tr><th>Escalation added per sq.m</th><th>Initial</th><th>Restructured</th><th>Status</th></tr>
    ${escRow('Basic · Year 2', 'basic2')}${escRow('Basic · Year 3', 'basic3')}${escRow('MGR · Year 2', 'mgr2')}${escRow('MGR · Year 3', 'mgr3')}${escRow('CUSA · Year 2', 'cusa2')}${escRow('CUSA · Year 3', 'cusa3')}
    ${roTwo('Resulting Basic rate Y1 / Y2 / Y3', [1, 2, 3].map((y) => n1(R.ini.basicRate[y], 2)).join(' / '), [1, 2, 3].map((y) => n1(R.res.basicRate[y], 2)).join(' / '), 'Year 1 has no escalation')}
    ${roTwo('Resulting MGR rate Y1 / Y2 / Y3', [1, 2, 3].map((y) => n1(R.ini.mgrRate[y], 2)).join(' / '), [1, 2, 3].map((y) => n1(R.res.mgrRate[y], 2)).join(' / '), 'Blank Basic/MGR escalations auto-fill at ' + (std.escalationPct * 100).toFixed(0) + '% of prior year')}</table>`, '3-year schedule');

  // --- capex
  const lap = std.lapse;
  const capRow = (label, key, lapse) => row1(label, cell(st, 'capex.' + key, 'num', { req: true }), st1('capex.' + key), lapse ? `Depreciation/amortization over ${lapse} yr${lapse > 1 ? 's' : ''}` : 'Cash outflow only (not in ROI)');
  html += grp('capex', `<table class="brd"><tr><th>Item</th><th>Amount</th><th>Status</th></tr>
    ${row1('Project Cost per sq.m', cell(st, 'capex.projectCostPerSqm', 'num', { req: true }), st1('capex.projectCostPerSqm'), `× initial area ${n1(R.ini.area, 2)} sq.m = ${peso(z0(st.capex?.projectCostPerSqm) * z0(R.ini.area))} · ${lap.projectCost} yrs`)}
    ${capRow('POS System', 'pos', lap.pos)}
    ${isFR ? capRow('Franchise Fee', 'franchiseFee', lap.franchiseFee) : ''}
    ${isFR ? capRow('Franchise - Security Bond', 'securityBond', 0) : ''}
    ${capRow('Allowance, Accommodation & Training Related Costs', 'allowance', lap.allowance)}
    ${capRow('LGU Registration, Fees and Licensing', 'lgu', lap.lgu)}
    ${capRow('Pre-Opening & Opening Expenses', 'preOpening', lap.preOpening)}
    ${ro('CAPEX for ROI', peso(R.capex.roi))}
    ${ro('Total cash outflow (Initial / Restructured)', peso(R.capex.cashOutInitial) + ' / ' + peso(R.capex.cashOutRestructured), pill('auto'), 'Includes advance rent, security deposit & construction bond')}
    ${!isFR ? ro('Franchise Fee & Security Bond', 'Not applicable to company-owned stores', pill('locked', 'N/A')) : ''}</table>`);

  // --- variables
  html += grp('vars', `<table class="brd"><tr><th>Item</th><th>Value</th><th>Status</th></tr>
    ${row1('Sales Discount (%)', cell(st, 'vars.discountPct', 'pct'), pill(has(st.vars?.discountPct) ? 'done' : 'default'))}
    ${row1('Indirect Expense (%)', cell(st, 'vars.indirectPct', 'pct'), pill(has(st.vars?.indirectPct) ? 'done' : 'default'), isFR ? 'Applied to (Sales × 70%) ÷ 1.12' : 'Applied to Sales ÷ 1.12')}
    ${row1('Bank Service Charge (₱/month)', cell(st, 'vars.bankCharge', 'num'), pill(has(st.vars?.bankCharge) ? 'done' : 'optional'), 'Depends on bank arrangement')}</table>`);

  // --- GA & Operating
  if (isFR) {
    const f = std.fr;
    html += grp('ga', `<div class="banner info" style="margin:10px">${ICON.lock}&nbsp; Franchise General Admin costs use the standard franchise cost base and are not editable per store. Overall / Super Admin can change them in <a href="#/admin/standards">Standards &amp; Rates</a>.</div><table class="brd"><tr><th>Item</th><th>Value</th><th>Status</th></tr>
      ${ro('Credit Card Commission', pct(std.creditCardRate, 1) + ' × ' + pct(std.creditCardShare, 0) + ' of gross sales', pill('locked'))}
      ${ro('Internet & Communication', peso(f.ga.internet), pill('locked'))}${ro('Miscellaneous Expense', peso(f.ga.misc), pill('locked'))}${ro('Office Supplies', peso(f.ga.office), pill('locked'))}</table>`, 'Standard (locked)');
    html += grp('op', `<table class="brd"><tr><th>Item</th><th>Value</th><th>Status</th></tr>
      ${ro('Packaging', peso(f.op.packaging), pill('locked'))}${ro('Delivery', peso(f.op.delivery), pill('locked'))}
      ${ro('Electricity Expense', peso(z0(R.ini.area) * std.electricityPerSqm) + ` <span class="small muted">= ${n1(R.ini.area, 2)} sq.m × ₱${std.electricityPerSqm}</span>`, pill('auto'))}
      ${ro('Local Store Marketing', peso(f.op.lsm), pill('locked'))}${ro('Repairs and Maintenance', peso(f.op.rmAnnual / 12) + ' <span class="small muted">(₱' + n1(f.op.rmAnnual, 0) + '/yr)</span>', pill('locked'))}</table>`, 'Standard (locked)');
  } else {
    const dflt = std.co;
    const gaRow = (label, path, kind, d, hint) => row1(label, cell(st, path, kind, { ph: 'Default ' + cellVal(d, kind) }), pill(has(getPath(st, path)) ? 'done' : 'default'), hint);
    html += grp('ga', `<table class="brd"><tr><th>Item (monthly)</th><th>Value</th><th>Status</th></tr>
      ${gaRow('Credit Card Commission rate (%)', 'ga.ccRate', 'pct', std.creditCardRate, 'Commission = Sales × card share × rate')}
      ${gaRow('Card-paid share of sales (%)', 'ga.ccShare', 'pct', std.creditCardShare)}
      ${gaRow('Internet & Communication', 'ga.internet', 'num', dflt.ga.internet)}
      ${gaRow('Miscellaneous Expense', 'ga.misc', 'num', dflt.ga.misc)}
      ${gaRow('Office Supplies', 'ga.office', 'num', dflt.ga.office)}
      ${ro('Total General Admin (at MGR breakeven, Y1)', peso(a.mi.years[0].atBE.mgr?.v.ga_total))}</table>`, 'Editable for company-owned');
    html += grp('op', `<table class="brd"><tr><th>Item (monthly)</th><th>Value</th><th>Status</th></tr>
      ${gaRow('Packaging', 'op.packaging', 'num', dflt.op.packaging)}
      ${gaRow('Delivery', 'op.delivery', 'num', dflt.op.delivery)}
      ${ro('Electricity Expense', peso(z0(R.ini.area) * std.electricityPerSqm) + ` <span class="small muted">= ${n1(R.ini.area, 2)} sq.m × ₱${std.electricityPerSqm}/sq.m (restructured: ${peso(z0(R.res.area) * std.electricityPerSqm)})</span>`, pill('auto'), 'Computed from store size')}
      ${gaRow('Local Store Marketing', 'op.lsm', 'num', dflt.op.lsm)}
      ${gaRow('Repairs and Maintenance (per YEAR)', 'op.rmAnnual', 'num', dflt.op.rmAnnual, 'Charged monthly at ÷ 12')}</table>`, 'Editable for company-owned');
  }

  // --- manpower
  const P = R.pay;
  html += grp('manpower', `<table class="brd"><tr><th>Position</th><th>Headcount</th><th>Monthly rate (Salaries Master)</th><th>Status</th></tr>
    ${P.rows.map((r) => `<tr><td class="lab">${esc(r.label)}<span class="hint">${r.basis === 'fixed' ? 'Fixed rate' : r.basis === 'minwage+' ? `Regional min. wage + ₱${r.premium}/day × ${S.settings.salaries.workDays}` : `Regional min. wage × ${S.settings.salaries.workDays}`}</span></td><td>${cell(st, 'manpower.' + r.key, 'num', { ph: '0' })}</td><td class="ro">${peso(r.monthly, 2)} <span class="small muted">+ gov't ${peso(r.ph + r.hdmf + r.sss, 2)}</span></td><td class="stc">${has(st.manpower?.[r.key]) ? pill('done') : pill('optional', '0')}</td></tr>`).join('')}
    <tr><td class="lab">Security (agency)<span class="hint">Agency rate per guard</span></td><td>${cell(st, 'manpower.security', 'num', { ph: '0' })}</td><td class="ro">${peso(P.security.rate)}</td><td class="stc">${has(st.manpower?.security) ? pill('done') : pill('optional', '0')}</td></tr>
    ${ro('Total salaries / gov\'t contributions', peso(P.salaries, 2) + ' / ' + peso(P.contrib, 2) + ` <span class="small muted">· ${P.headcount} staff · min. wage ${P.minWage.daily ? '₱' + P.minWage.daily + '/day' + (P.minWage.tranche ? ' (new tranche)' : '') : '— select region'}</span>`, miss.has('manpower.bs') ? pill('missing') : pill('auto'), 'Rates are synced from the Salaries Master (edited by Overall / Super Admin only)')}</table>`, `${P.headcount} staff`);

  // --- sales projection
  const sp = R.sales;
  const fc = (k) => sp.forecast[k];
  html += grp('sales', `<table class="brd"><tr><th>Demographics &amp; nearest branch</th><th>Value</th><th>Status</th></tr>
    ${row1('City Population', cell(st, 'sales.cityPop'), st1('sales.cityPop', false))}
    ${row1('Number of Major Malls (matured)', cell(st, 'sales.malls'), st1('sales.malls', false))}
    ${row1('No. of Barangays / Districts', cell(st, 'sales.barangays'), st1('sales.barangays', false))}
    ${row1('Barangay / District name', cell(st, 'sales.district', 'text'), st1('sales.district', false))}
    ${row1('Nearest existing branch', cell(st, 'sales.branch', 'text'), st1('sales.branch', false))}
    ${row1('Distance from site', cell(st, 'sales.distance', 'text'), st1('sales.distance', false))}
    ${row1('Branch city', cell(st, 'sales.branchCity', 'text'), st1('sales.branchCity', false))}
    ${row1('Branch city population', cell(st, 'sales.branchCityPop'), st1('sales.branchCityPop', false))}
    ${row1('Branch city major malls', cell(st, 'sales.branchMalls'), st1('sales.branchMalls', false))}
    ${row1('Branch average monthly gross sales', cell(st, 'sales.branchAvgSales'), st1('sales.branchAvgSales', false))}
    ${row1('Months covered', cell(st, 'sales.monthsCovered', 'text'), st1('sales.monthsCovered', false))}
    ${row1('Entering (branch)', cell(st, 'sales.entering'), st1('sales.entering', false))}
    ${row1('Batting average (%)', cell(st, 'sales.battingAvg', 'pct'), pill(has(st.sales?.battingAvg) ? 'done' : 'default'), 'Buying = Entering × batting average')}
    ${ro('Population to mall count · Avg purchase · Capture rate', `${n1(sp.popToMall, 0)} · ${peso(sp.avgPurchase, 2)} · ${sp.capture != null ? (sp.capture * 100).toFixed(4) + '%' : '—'}`)}
    ${row1('Uplift Low / Mid / High (%)', `<div style="display:flex">${cell(st, 'sales.uplift.low', 'pct')}${cell(st, 'sales.uplift.mid', 'pct')}${cell(st, 'sales.uplift.high', 'pct')}</div>`, pill('done'))}
    ${ro('Sales forecast Low / Mid / High', ['low', 'mid', 'high'].map((k) => peso(fc(k)?.sales)).join(' / '))}
    ${row1('Use forecast', `<select class="cell" data-path="sales.pick" data-scope="store" data-kind="text" ${ed ? '' : 'disabled'}>${['low', 'mid', 'high'].map((k) => `<option value="${k}" ${(st.sales?.pick || 'mid') === k ? 'selected' : ''}>${k.toUpperCase()} — ${peso(fc(k)?.sales)}</option>`).join('')}</select>`, pill(sp.source && sp.source !== 'manual' ? 'auto' : 'optional', sp.source && sp.source !== 'manual' ? 'In use' : 'Not used'))}
    ${row1('Manual Year-1 monthly sales (override)', cell(st, 'sales.manualY1', 'num', { ph: 'Leave blank to use forecast' }), has(st.sales?.manualY1) ? pill('done', 'In use') : miss.has('sales.manualY1') ? pill('missing') : pill('optional'))}
    ${row1('Sales growth Year 2 (%)', cell(st, 'sales.growthY2', 'pct', { ph: '0' }), st1('sales.growthY2', false))}
    ${row1('Sales growth Year 3 (%)', cell(st, 'sales.growthY3', 'pct', { ph: '0' }), st1('sales.growthY3', false))}
    ${ro('Projected monthly sales Y1 / Y2 / Y3', sp.y.map((v) => peso(v)).join(' / '), sp.y[0] != null ? pill('auto') : pill('missing'))}</table>`, 'Low · Mid · High');

  // --- mall info
  const mrow = (label, k) => row1(label, cell(st, 'mall.' + k, 'text'), st1('mall.' + k, false));
  html += grp('mall', `<table class="brd"><tr><th>Item</th><th>Value</th><th>Status</th></tr>
    ${mrow('Year mall opened', 'yearOpened')}${mrow('Number of floors', 'floors')}${mrow('Mall occupancy (as of)', 'occupancy')}${mrow('Footcount · Weekdays (Mon–Thu)', 'footWeekday')}${mrow('Footcount · Weekends (Fri–Sun)', 'footWeekend')}
    ${mrow('Tenants · Inline (long term)', 'tenantsInline')}${mrow('Tenants · Short term (kiosk, booth, ATM)', 'tenantsShort')}${mrow('Tenants · Counter', 'tenantsCounter')}${mrow('Entrances · Main', 'entrMain')}${mrow('Entrances · Parking', 'entrParking')}
    ${mrow('Parking capacity', 'parking')}${mrow('Grocery · basket size', 'groceryBasket')}${mrow('Grocery · no. of counters', 'groceryCounters')}${mrow('Government offices in the mall', 'govOffices')}${mrow('With transport terminal?', 'terminal')}${mrow('Terminal type / destination', 'terminalType')}${mrow('Upcoming developments', 'upcoming')}</table>`, 'Optional');
  html += grp('notes', `<div style="padding:10px"><textarea class="inp" style="width:100%;min-height:90px" data-path="notes" data-scope="store" data-kind="text" ${ed ? '' : 'disabled'} placeholder="Remarks, mall negotiation notes, assumptions…">${esc(st.notes || '')}</textarea></div>`);
  return html;
}
const z0 = (v) => (v == null || v === '' || isNaN(+v) ? 0 : +v);

// ---------------------------------------------------------- SALARIES MASTER --
function salariesView() {
  const sal = S.salDraft || S.settings.salaries;
  const ed = isAdmin();
  const dirty = !!S.salDraft;
  const reg = S.previewRegion;
  const preview = C.computeSalaries(sal, reg, Object.fromEntries(sal.positions.map((p) => [p.key, 1])), new Date().toISOString().slice(0, 10));
  const c = (path, kind = 'num') => `<input class="cell" ${kind !== 'text' ? 'inputmode="decimal"' : ''} ${kind === 'date' ? 'type="date"' : ''} data-scope="sal" data-path="${path}" data-kind="${kind}" value="${esc(cellVal(getPath(sal, path), kind))}" ${ed ? '' : 'disabled'}>`;
  const today = new Date().toISOString().slice(0, 10);
  return `<div class="pagehead"><h2>Salaries Master</h2><span class="sub">Synced to every store's payroll · ${ed ? 'You can edit (Overall / Super Admin)' : 'Read-only — editable by Overall / Super Admin'}</span><div class="spacer"></div>
    ${ed ? `<button class="btn btn-ghost" data-act="sal-reset" ${dirty ? '' : 'disabled'}>Discard</button><button class="btn btn-gold" data-act="sal-save" ${dirty ? '' : 'disabled'}>Save &amp; sync to all stores</button>` : ''}</div>
    ${dirty ? '<div class="banner warn"><div><b>Unsaved changes.</b> Stores still use the last saved salary matrix until you click “Save &amp; sync”.</div></div>' : ''}
    <div class="grid g-main">
      <div class="grid" style="align-content:start">
      <div class="grp" style="--gc:var(--c8)"><div class="grp-h"><h4>Regional minimum wage (daily)</h4><span class="cnt">${sal.regions.length} regions · new tranche applies automatically from its effective date</span></div><div class="grp-b scroll">
        <table class="brd"><tr><th>Region</th><th>Min. wage</th><th>Next tranche</th><th>Effective date</th><th>In effect today</th></tr>
        ${sal.regions.map((r, i) => { const m = C.minWageFor(sal, r.name, today); return `<tr><td class="lab">${esc(r.name)}</td><td>${c(`regions.${i}.minWage`)}</td><td>${c(`regions.${i}.tranche`)}</td><td>${c(`regions.${i}.trancheDate`, 'date')}</td><td class="ro">₱${n1(m.daily, 2)} ${m.tranche ? pill('auto', 'Tranche') : ''}</td></tr>`; }).join('')}</table></div></div>
      </div>
      <div class="grid" style="align-content:start">
      <div class="grp" style="--gc:var(--c1)"><div class="grp-h"><h4>Positions</h4></div><div class="grp-b scroll"><table class="brd"><tr><th>Position</th><th>Basis</th><th>Monthly / premium</th></tr>
        ${sal.positions.map((p, i) => `<tr><td class="lab">${esc(p.label)}</td><td class="ro">${p.basis === 'fixed' ? 'Fixed monthly' : p.basis === 'minwage+' ? 'Min. wage + premium/day' : 'Min. wage × days'}</td><td>${p.basis === 'fixed' ? c(`positions.${i}.monthly`) : p.basis === 'minwage+' ? c(`positions.${i}.premium`) : '<span class="ro muted" style="display:block;padding:9px 12px">—</span>'}</td></tr>`).join('')}
        <tr><td class="lab">Security agency (per guard)</td><td class="ro">Fixed monthly</td><td>${c('securityAgencyRate')}</td></tr></table></div></div>
      <div class="grp" style="--gc:var(--c3)"><div class="grp-h"><h4>Contributions &amp; work days</h4></div><div class="grp-b"><table class="brd">
        <tr><td class="lab">Work days per month</td><td>${c('workDays')}</td></tr>
        <tr><td class="lab">PhilHealth employer rate (%)</td><td>${c('philhealthRate', 'pct')}</td></tr>
        <tr><td class="lab">HDMF employer (₱/month)</td><td>${c('hdmf')}</td></tr>
        <tr><td class="lab">SSS employer rate (%)</td><td>${c('sss.rate', 'pct')}</td></tr>
        <tr><td class="lab">SSS MSC min / max / step</td><td><div style="display:flex">${c('sss.mscMin')}${c('sss.mscMax')}${c('sss.mscStep')}</div></td></tr>
        <tr><td class="lab">EC: ≤ threshold / low / high</td><td><div style="display:flex">${c('sss.ecThreshold')}${c('sss.ecLow')}${c('sss.ecHigh')}</div></td></tr></table></div></div>
      </div></div>
    <div class="card" style="margin-top:14px"><h3>Salary computation preview <span class="tag"><select class="sel" data-act-change="preview-region">${sal.regions.map((r) => `<option ${r.name === reg ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></span></h3>
      <div class="scroll"><table class="tbl"><tr><th>Position</th><th class="r">Daily</th><th class="r">Monthly rate</th><th class="r">PhilHealth</th><th class="r">HDMF</th><th class="r">SSS</th><th class="r">Employer share</th><th class="r">Total cost / head</th><th class="r">Annual benefits</th></tr>
      ${preview.rows.map((r) => `<tr><td>${esc(r.label)}</td><td class="num">${n1(r.daily, 2)}</td><td class="num">${n1(r.monthly, 2)}</td><td class="num">${n1(r.ph, 2)}</td><td class="num">${n1(r.hdmf, 2)}</td><td class="num">${n1(r.sss, 2)}</td><td class="num">${n1(r.ph + r.hdmf + r.sss, 2)}</td><td class="num"><b>${n1(r.monthly + r.ph + r.hdmf + r.sss, 2)}</b></td><td class="num">${n1(r.annualBenefits, 2)}</td></tr>`).join('')}</table></div>
      <p class="small muted" style="margin:8px 0 0">SSS = MSC × rate + EC, where MSC = salary rounded up to the next ₱${sal.sss.mscStep}, bounded ₱${n1(sal.sss.mscMin, 0)}–₱${n1(sal.sss.mscMax, 0)}; EC = ₱${sal.sss.ecLow} if MSC ≤ ₱${n1(sal.sss.ecThreshold, 0)}, else ₱${sal.sss.ecHigh}.</p></div>`;
}

// ------------------------------------------------------------- STANDARDS --
function standardsView() {
  const std = S.stdDraft || S.settings.standards;
  const ed = isAdmin(), dirty = !!S.stdDraft;
  const c = (path, kind = 'num') => `<input class="cell" inputmode="decimal" data-scope="std" data-path="${path}" data-kind="${kind}" value="${esc(cellVal(getPath(std, path), kind))}" ${ed ? '' : 'disabled'}>`;
  const row = (label, path, kind = 'num', hint = '') => `<tr><td class="lab">${label}${hint ? `<span class="hint">${hint}</span>` : ''}</td><td>${c(path, kind)}</td></tr>`;
  const box = (title, color, rows) => `<div class="grp" style="--gc:${color}"><div class="grp-h"><h4>${title}</h4></div><div class="grp-b"><table class="brd">${rows}</table></div></div>`;
  return `<div class="pagehead"><h2>Standards &amp; Rates</h2><span class="sub">Formula constants from the workbook · ${ed ? 'editable by Overall / Super Admin' : 'read-only'}</span><div class="spacer"></div>
    ${ed ? `<button class="btn btn-ghost" data-act="std-reset" ${dirty ? '' : 'disabled'}>Discard</button><button class="btn btn-gold" data-act="std-save" ${dirty ? '' : 'disabled'}>Save &amp; apply to all stores</button>` : ''}</div>
    ${dirty ? '<div class="banner warn"><div><b>Unsaved changes.</b></div></div>' : ''}
    <div class="grid g3" style="align-items:start">
    <div>${box('General', 'var(--c1)', row('Electricity per sq.m (₱/month)', 'electricityPerSqm', 'num', 'Electricity = area × rate (CO & FR)') + row('Restructure suggestion (₱/sq.m deduction)', 'restructureDeduction', 'num', 'Applied while mall approval is pending') + row('Auto escalation for Basic/MGR (%)', 'escalationPct', 'pct') + row('VAT (%)', 'vatRate', 'pct') + row('W/H on rent & pest (%)', 'whtRent', 'pct') + row('W/H on CUSA & ACU (%)', 'whtCharges', 'pct') + row('Corporate tax (%)', 'corporateTax', 'pct') + row('Card-paid share of sales (%)', 'creditCardShare', 'pct') + row('Credit card commission (%)', 'creditCardRate', 'pct') + row('Taxes & licenses rate (%)', 'taxesLicensesRate', 'pct') + row('Taxes & licenses base (% of sales)', 'taxesLicensesBase', 'pct') + row('Insurance (₱/month)', 'insurance'))}</div>
    <div>${box('Company-owned', 'var(--c2)', row('Cost of goods sold (% of sales)', 'co.cogsPct', 'pct') + '<tr><td colspan="2" class="lab muted small">Defaults for new company-owned stores (each CO store can override)</td></tr>' + row('Internet & Communication', 'co.ga.internet') + row('Miscellaneous', 'co.ga.misc') + row('Office Supplies', 'co.ga.office') + row('Packaging', 'co.op.packaging') + row('Delivery', 'co.op.delivery') + row('Local Store Marketing', 'co.op.lsm') + row('Repairs & Maintenance (per year)', 'co.op.rmAnnual'))}
      ${box('Depreciation / amortization lapse (years)', 'var(--c4)', row('Franchise Fee', 'lapse.franchiseFee') + row('Project Cost', 'lapse.projectCost') + row('POS System', 'lapse.pos') + row('Allowance & Training', 'lapse.allowance') + row('LGU Registration', 'lapse.lgu') + row('Pre-Opening', 'lapse.preOpening'))}</div>
    <div>${box('Franchise (locked per store)', 'var(--c3)', row('Consignment sales (% of gross)', 'fr.consignmentPct', 'pct') + row('COGS base (% of sales)', 'fr.cogsBasePct', 'pct') + row('COGS mark (%)', 'fr.cogsMarkPct', 'pct') + row('Commission rate (%)', 'fr.commissionRate', 'pct') + row('Direct consignment share (%)', 'fr.directConsignmentShare', 'pct') + row('Course-thru share (%)', 'fr.courseThruShare', 'pct') + row('NCA rate (% of sales net of VAT)', 'fr.ncaRate', 'pct') + row('Employee benefits (₱/month)', 'fr.employeeBenefits') + row('Internet & Communication', 'fr.ga.internet') + row('Miscellaneous', 'fr.ga.misc') + row('Office Supplies', 'fr.ga.office') + row('Packaging', 'fr.op.packaging') + row('Delivery', 'fr.op.delivery') + row('Local Store Marketing', 'fr.op.lsm') + row('Repairs & Maintenance (per year)', 'fr.op.rmAnnual'))}</div>
    </div>`;
}

// -------------------------------------------------------------- ACCOUNTS --
function accountsView() {
  if (!S.users) { loadUsers(); return '<div class="empty">Loading accounts…</div>'; }
  return `<div class="pagehead"><h2>Accounts</h2><span class="sub">Super Admin sets up account holders and their store access</span><div class="spacer"></div><button class="btn btn-gold" data-act="new-user">${ICON.plus}New account</button></div>
    <div class="banner info"><div><b>Roles</b> · <b>Super Admin</b>: everything + accounts · <b>Overall</b>: all stores, Salaries Master &amp; Standards · <b>Account Holder</b>: inputs for assigned stores only (no salary editing).</div></div>
    <div class="grp" style="--gc:var(--navy-700)"><div class="grp-h"><h4>Account holders</h4><span class="cnt">${S.users.length}</span></div><div class="grp-b scroll"><table class="brd">
    <tr><th>Name</th><th>E-mail</th><th>Role</th><th>Store access</th><th>Status</th><th></th></tr>
    ${S.users.map((u) => {
      const mine = S.stores.filter((s) => (s.members || []).includes(u.uid));
      const me = u.uid === S.profile.uid;
      return `<tr><td class="lab"><b>${esc(u.name || '—')}</b></td><td class="ro">${esc(u.email)}</td>
      <td><select class="cell" data-act-change="user-role" data-uid="${u.uid}" ${me ? 'disabled' : ''}>${Object.entries(ROLE).map(([k, l]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td class="ro">${u.role === 'user' ? (mine.length ? mine.map((s) => esc(s.site?.name || s.id)).join(', ') : '<span class="neg">No stores assigned</span>') : '<span class="muted">All stores</span>'}</td>
      <td class="stc">${u.active === false ? pill('missing', 'Inactive') : pill('done', 'Active')}</td>
      <td class="ro" style="white-space:nowrap">${u.role === 'user' ? `<button class="btn btn-ghost btn-sm" data-act="user-stores" data-uid="${u.uid}">Stores</button> ` : ''}${S.be.mode === 'firebase' ? `<button class="btn btn-ghost btn-sm" data-act="user-reset" data-email="${esc(u.email)}">Reset password</button> ` : ''}${me ? '' : `<button class="btn btn-sm ${u.active === false ? 'btn-ghost' : 'btn-danger'}" data-act="user-active" data-uid="${u.uid}">${u.active === false ? 'Activate' : 'Deactivate'}</button>`}</td></tr>`;
    }).join('')}</table></div></div>`;
}
async function loadUsers() { try { S.users = await S.be.listUsers(); } catch (e) { S.users = []; toast('Could not load accounts: ' + e.message); } render(); }

// ---------------------------------------------------------------- MODALS --
function modalView() {
  const m = S.modal;
  const wrap = (title, body, foot) => `<div class="modal-bg" data-act="modal-bg"><div class="modal" role="dialog"><header><h3>${title}</h3></header><div class="body">${body}</div><footer>${foot}</footer></div></div>`;
  const storeChecks = (sel) => ['CO', 'FR'].map((t) => S.stores.filter((s) => s.type === t).map((s) => `<label><input type="checkbox" name="st" value="${s.id}" ${sel.includes(s.id) ? 'checked' : ''}> ${esc(storeData(s.id).site?.name || 'Untitled')} <span class="pill st-inherit">${t}</span></label>`).join('')).join('');
  if (m.type === 'new-store') return wrap('New store', `<form id="mform">
    <div class="field"><label>Store name</label><input class="inp" name="name" required placeholder="e.g. Toby's SM Tagum"></div>
    <div class="field"><label>Store type</label><select class="sel" name="type"><option value="CO" ${S.tab === 'CO' ? 'selected' : ''}>Company-Owned</option><option value="FR" ${S.tab === 'FR' ? 'selected' : ''}>Franchise</option></select></div>
    <div class="field"><label>Region</label><select class="sel" name="region"><option value="">— select —</option>${S.settings.salaries.regions.map((r) => `<option>${esc(r.name)}</option>`).join('')}</select></div>
    <div class="field"><label>Start from</label><select class="sel" name="from"><option value="blank">Blank board (recommended)</option><option value="sample">Workbook sample values (SM Tagum)</option></select></div>
    ${isAdmin() && m.users ? `<div class="field"><label>Assign to account holder(s)</label><div class="checks">${m.users.filter((u) => u.role === 'user').map((u) => `<label><input type="checkbox" name="mem" value="${u.uid}"> ${esc(u.name || u.email)}</label>`).join('') || '<span class="muted small">No account holders yet</span>'}</div></div>` : ''}
    </form>`, `<button class="btn btn-ghost" data-act="modal-close">Cancel</button><button class="btn btn-gold" data-act="create-store">Create &amp; open Input Data</button>`);
  if (m.type === 'confirm') return wrap(m.title, `<p>${m.text}</p>`, `<button class="btn btn-ghost" data-act="modal-close">Cancel</button><button class="btn btn-danger" data-act="confirm-ok">${m.ok || 'Confirm'}</button>`);
  if (m.type === 'new-user') return wrap('New account', `<form id="mform">
    <div class="field"><label>Full name</label><input class="inp" name="name" required></div>
    <div class="field"><label>E-mail (login)</label><input class="inp" name="email" type="email" required></div>
    <div class="field"><label>Temporary password (min. 6 characters)</label><input class="inp" name="pw" type="text" minlength="6" required value="${Math.random().toString(36).slice(2, 8)}Qb!"></div>
    <div class="field"><label>Role</label><select class="sel" name="role"><option value="user">Account Holder</option><option value="overall">Overall</option><option value="superadmin">Super Admin</option></select></div>
    <div class="field"><label>Store access (Account Holder)</label><div class="checks">${storeChecks([])}</div></div>
    <p class="small muted">Share the e-mail and temporary password with the account holder. They can change it via “Forgot password?”.</p></form>`,
  `<button class="btn btn-ghost" data-act="modal-close">Cancel</button><button class="btn btn-gold" data-act="create-user">Create account</button>`);
  if (m.type === 'user-stores') {
    const u = S.users.find((x) => x.uid === m.uid);
    const sel = S.stores.filter((s) => (s.members || []).includes(u.uid)).map((s) => s.id);
    return wrap('Store access · ' + esc(u.name || u.email), `<form id="mform"><div class="checks">${storeChecks(sel)}</div></form>`, `<button class="btn btn-ghost" data-act="modal-close">Cancel</button><button class="btn btn-gold" data-act="save-user-stores" data-uid="${u.uid}">Save access</button>`);
  }
  if (m.type === 'store-access') {
    const st = storeData(m.id);
    const users = (m.users || []).filter((u) => u.role === 'user');
    return wrap('Access · ' + esc(st.site?.name || ''), `<p class="small muted">Account holders who can edit this store's inputs (Overall and Super Admin can always edit).</p><form id="mform"><div class="checks">${users.map((u) => `<label><input type="checkbox" name="mem" value="${u.uid}" ${(st.members || []).includes(u.uid) ? 'checked' : ''}> ${esc(u.name || u.email)}</label>`).join('') || '<span class="muted small">No account holders yet</span>'}</div></form>`,
      `<button class="btn btn-ghost" data-act="modal-close">Cancel</button><button class="btn btn-gold" data-act="save-store-access" data-id="${st.id}">Save</button>`);
  }
  return '';
}

// ---------------------------------------------------------------- saving --
const saveTimers = {};
function editStore(id, path, value) {
  const base = storeData(id);
  const d = S.drafts[id] || clone(base);
  setPath(d, path, value);
  if (path === 'restructured.status' && value === 'approved') {
    // pre-fill approved rates with the suggestion so the user only adjusts
    const R = C.resolve(d, S.settings.standards, S.settings.salaries);
    if (!has(d.restructured.basic)) d.restructured.basic = R.res.suggestedBasic;
    if (!has(d.restructured.mgr)) d.restructured.mgr = R.res.suggestedMgr;
  }
  S.drafts[id] = d;
  S.saveState = 'Saving…';
  clearTimeout(saveTimers[id]);
  saveTimers[id] = setTimeout(async () => {
    try {
      const payload = clone(S.drafts[id]); delete payload.id;
      await S.be.saveStore(id, payload);
      S.saveState = 'All changes saved ✓';
      delete S.drafts[id];
    } catch (e) { S.saveState = 'Save failed — ' + e.message; }
    render();
  }, 700);
  deferRender();
}
// let the browser move focus (Tab / click) before re-rendering
function deferRender() { setTimeout(render, 0); }
function parseVal(raw, kind) {
  if (kind === 'text' || kind === 'date') return raw;
  const t = String(raw).replace(/[,₱%\s]/g, '');
  if (t === '') return null;
  const v = +t;
  if (Number.isNaN(v)) return undefined;
  return kind === 'pct' ? v / 100 : v;
}

// ---------------------------------------------------------------- events --
appEl.addEventListener('change', (e) => {
  const t = e.target;
  if (t.dataset.actChange === 'pick-store') return go(`#/${S.tab}/${t.dataset.view}/${t.value}`);
  if (t.dataset.actChange === 'preview-region') { S.previewRegion = t.value; return render(); }
  if (t.dataset.actChange === 'user-role') {
    S.be.updateUser(t.dataset.uid, { role: t.value }).then(() => { S.users.find((u) => u.uid === t.dataset.uid).role = t.value; toast('Role updated'); render(); });
    return;
  }
  if (!t.dataset.path) return;
  const v = parseVal(t.value, t.dataset.kind);
  if (v === undefined) { toast('Please enter a number'); t.value = ''; return; }
  const scope = t.dataset.scope;
  if (scope === 'store') return editStore(S.storeId, t.dataset.path, v);
  if (scope === 'sal') { S.salDraft = S.salDraft || clone(S.settings.salaries); setPath(S.salDraft, t.dataset.path, v); return deferRender(); }
  if (scope === 'std') { S.stdDraft = S.stdDraft || clone(S.settings.standards); setPath(S.stdDraft, t.dataset.path, v); return deferRender(); }
});
appEl.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList?.contains('cell') && e.target.tagName === 'INPUT') e.target.blur(); });

appEl.addEventListener('submit', async (e) => {
  if (e.target.id !== 'loginForm') return;
  e.preventDefault();
  const f = new FormData(e.target);
  S.authError = '';
  try { await S.be.signIn(f.get('email'), f.get('pw')); }
  catch (err) { S.authError = friendly(err); render(); }
});
const friendly = (err) => (/invalid-credential|wrong-password|user-not-found/.test(err.code || err.message) ? 'Incorrect e-mail or password.' : err.message);

document.addEventListener('click', (e) => {
  if (S.dd && !e.target.closest('.dd') && !e.target.closest('[data-act="dd"]')) { S.dd = false; render(); }
});

appEl.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'modal-bg' && e.target !== el) return;
  switch (act) {
    case 'demo-login': return S.be.demoSignIn(el.dataset.uid);
    case 'forgot': {
      e.preventDefault();
      const em = $('#loginForm [name=email]').value;
      if (!em) { S.authError = 'Type your e-mail first, then click “Forgot password?”.'; return render(); }
      try { await S.be.resetPassword(em); toast('Password reset e-mail sent'); } catch (err) { S.authError = friendly(err); render(); }
      return;
    }
    case 'signout': S.users = null; return S.be.signOut();
    case 'tab': return go(`#/${el.dataset.tab}/${['overview', 'pnl', 'input'].includes(S.view) ? S.view : 'overview'}`);
    case 'nav': return go(`#/${S.tab}/${el.dataset.view}${S.storeId && el.dataset.view !== 'overview' ? '/' + S.storeId : ''}`);
    case 'go': e.preventDefault(); S.dd = false; return go(el.dataset.hash);
    case 'dd': S.dd = !S.dd; return render();
    case 'scen': S.scen = el.dataset.v; return render();
    case 'year': S.year = +el.dataset.v; return render();
    case 'mode': S.mode = el.dataset.v; return render();
    case 'cmpBasis': S.cmpBasis = el.dataset.v; return render();
    case 'detail': S.detail = el.dataset.v === '1'; return render();
    case 'rcrNet': S.rcrNet = el.dataset.v === '1'; return render();
    case 'print': return window.print();
    case 'toggle-grp': S.closed[el.dataset.k] = !S.closed[el.dataset.k]; return render();
    case 'goto-field': {
      const st = storeData(el.dataset.id);
      const target = `#/${st.type}/input/${st.id}`;
      if (location.hash !== target) { location.hash = target; await new Promise((r) => setTimeout(r, 60)); }
      const grpKey = (C.checklist(st, S.settings.standards).items.find((i) => i.path === el.dataset.path) || {}).group;
      if (grpKey && S.closed[grpKey]) { S.closed[grpKey] = false; render(); }
      const f = $(`.cell[data-path="${el.dataset.field}"]`) || $(`#grp-${grpKey}`);
      if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'center' }); f.classList.add('flash'); if (f.focus) setTimeout(() => f.focus({ preventScroll: true }), 350); }
      return;
    }
    case 'new-store': S.modal = { type: 'new-store', users: isAdmin() ? await S.be.listUsers().catch(() => []) : null }; return render();
    case 'modal-close': case 'modal-bg': S.modal = null; return render();
    case 'create-store': {
      const f = new FormData($('#mform'));
      if (!f.get('name')) return toast('Store name is required');
      const type = f.get('type');
      const st = f.get('from') === 'sample' ? sampleStore(type) : blankStore(type);
      if (type === 'CO') { st.ga = { ...st.ga, ...S.settings.standards.co.ga }; st.op = { ...S.settings.standards.co.op }; }
      st.site.name = f.get('name'); if (f.get('region')) st.site.region = f.get('region');
      const mem = f.getAll('mem');
      st.members = [...new Set([...(isAdmin() ? [] : [S.profile.uid]), ...mem])];
      if (!st.members.length) st.members = [S.profile.uid];
      try {
        const id = await S.be.saveStore(null, st);
        S.modal = null; toast('Store created'); go(`#/${type}/input/${id}`);
      } catch (err) { toast('Could not create: ' + err.message); }
      return;
    }
    case 'del-store': S.modal = { type: 'confirm', title: 'Delete store?', text: `This permanently deletes <b>${esc(storeData(el.dataset.id).site?.name || '')}</b> and all its inputs.`, ok: 'Delete', run: async () => { await S.be.deleteStore(el.dataset.id); S.storeId = null; go(`#/${S.tab}/overview`); } }; return render();
    case 'confirm-ok': { const run = S.modal.run; S.modal = null; await run(); toast('Done'); return render(); }
    case 'store-access': S.modal = { type: 'store-access', id: el.dataset.id, users: await S.be.listUsers().catch(() => []) }; return render();
    case 'save-store-access': {
      const st = storeData(el.dataset.id);
      const sel = new FormData($('#mform')).getAll('mem');
      const users = S.modal.users.filter((u) => u.role === 'user').map((u) => u.uid);
      const keep = (st.members || []).filter((m) => !users.includes(m));
      const d = clone(st); d.members = [...new Set([...keep, ...sel])]; delete d.id;
      await S.be.saveStore(st.id, d);
      S.modal = null; toast('Access updated'); return render();
    }
    // salaries / standards
    case 'sal-reset': S.salDraft = null; return render();
    case 'std-reset': S.stdDraft = null; return render();
    case 'sal-save': await S.be.saveSettings('salaries', S.salDraft); S.salDraft = null; toast('Salaries saved and synced to all stores'); return render();
    case 'std-save': await S.be.saveSettings('standards', S.stdDraft); S.stdDraft = null; toast('Standards saved'); return render();
    // accounts
    case 'new-user': S.modal = { type: 'new-user' }; return render();
    case 'create-user': {
      const f = new FormData($('#mform'));
      if (!f.get('email') || !f.get('name') || String(f.get('pw')).length < 6) return toast('Name, e-mail and a 6+ character password are required');
      el.disabled = true;
      try {
        await S.be.createUser({ email: f.get('email').trim(), password: f.get('pw'), name: f.get('name').trim(), role: f.get('role'), stores: f.getAll('st') });
        S.modal = null; S.users = null; toast('Account created'); return render();
      } catch (err) { el.disabled = false; toast('Could not create account: ' + friendly(err)); }
      return;
    }
    case 'user-stores': S.modal = { type: 'user-stores', uid: el.dataset.uid }; return render();
    case 'save-user-stores': {
      const uid = el.dataset.uid;
      const sel = new FormData($('#mform')).getAll('st');
      const cur = S.stores.filter((s) => (s.members || []).includes(uid)).map((s) => s.id);
      await S.be.setUserStores(uid, sel.filter((x) => !cur.includes(x)), cur.filter((x) => !sel.includes(x)));
      await S.be.updateUser(uid, { stores: sel });
      S.modal = null; S.users = null; toast('Store access saved'); return render();
    }
    case 'user-active': {
      const u = S.users.find((x) => x.uid === el.dataset.uid);
      await S.be.updateUser(u.uid, { active: u.active === false });
      u.active = u.active === false; toast(u.active ? 'Account activated' : 'Account deactivated'); return render();
    }
    case 'user-reset': await S.be.resetPassword(el.dataset.email); return toast('Password reset e-mail sent to ' + esc(el.dataset.email));
  }
});

// ------------------------------------------------------------------ boot --
(async function boot() {
  document.title = APP_NAME;
  S.be = await initBackend();
  S.settingsSig = JSON.stringify(S.settings);
  S.be.onAuth((u) => {
    unsubStores?.(); unsubSettings?.();
    S.user = u; S.profile = u?.profile || null; S.loaded = false; S.drafts = {};
    if (S.profile) {
      unsubSettings = S.be.subscribeSettings((st) => { S.settings = st; S.settingsSig = JSON.stringify(st); render(); });
      unsubStores = S.be.subscribeStores((list) => {
        // keep any unsaved local draft on top of server data
        S.stores = list; S.loaded = true; render();
      });
      if (!location.hash) location.hash = '#/CO/overview';
    }
    route();
  });
})();
