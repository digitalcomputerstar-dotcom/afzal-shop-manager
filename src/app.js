'use strict';
/* Afzal Shop Manager - renderer. All features enabled, offline-first. */
const C = window.Core;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = C.num, round2 = C.round2;

function defaultState() {
  return {
    version: 1, setupDone: false,
    settings: { shopName: '', owner: '', phone: '', address: '', currency: 'Rs.',
      taxPercent: 0, receiptFooter: 'Thank you for shopping with us!', paperSize: '80mm',
      allowNegativeStock: false, loginLock: false, theme: 'light', sidebarCollapsed: false,
      priceMode: 'retail', backupBannerDismissedOn: '', lastExportAt: '',
      recoveryHash: '', recoveryCreatedAt: '', recoveryBannerDismissedOn: '' },
    products: [], customers: [], suppliers: [], sales: [], returns: [],
    purchases: [], expenses: [], users: [], heldBills: [], stockLog: [],
    customerPayments: [], supplierPayments: [],
    counters: { invoice: 1, purchase: 1, ret: 1 }
  };
}
let S = defaultState();
let page = 'dashboard';
let sessionUser = null;
let cart = [];
let pos = { customerId: '', discount: 0, taxOn: true, method: 'Cash', paid: '', search: '', priceMode: 'retail' };
let filters = { salesQ: '', prodQ: '', prodCat: '', prodLow: false, custQ: '', suppQ: '', stockLogQ: '',
  reportRange: 'month', reportFrom: '', reportTo: '' };
let purchaseDraft = null;
let backupStatus = null; /* from main-process config: folder, last backup/export */
let externalWarned = false; /* warn once per failure streak, not on every save */
let recoveredInfo = null; /* set when data was auto-recovered from a backup */
let authGuard = { failures: 0, lockedUntil: 0 }; /* login/recovery attempts, memory only */
let lockTimer = null;
let recoveryModalOpen = false; /* one-time recovery code must be saved before closing */
let recoveryDoneCb = null;

const money = (v) => C.formatMoney(v, S.settings.currency || 'Rs.');
const today = () => C.todayStr();
const byId = (arr, id) => (arr || []).find((x) => x.id === id);
const isAdmin = () => !S.settings.loginLock || !sessionUser || sessionUser.role === 'Admin';
const custBal = (c) => C.customerBalance(c, S.sales, S.returns, S.customerPayments);
const suppBal = (s) => C.supplierBalance(s, S.purchases, S.supplierPayments);


/* ---------- SVG icons (inline, offline, currentColor) ---------- */
const ICON_PATHS = {
  home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9 21v-6h6v6"/>',
  receipt:'<path d="M6 2h12v20l-2-1.5L14 22l-2-1.5L10 22l-2-1.5L6 22z"/><path d="M9 7h6M9 11h6M9 15h4"/>',
  history:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  box:'<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="M3 8l9 5 9-5"/><path d="M12 13v8"/>',
  truck:'<path d="M2 6h12v11H2z"/><path d="M14 10h4l3 3v4h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5"/><path d="M16 5.2a3.5 3.5 0 0 1 0 5.9M17.8 15.3c2 .6 3.3 2.1 3.8 4.7"/>',
  factory:'<path d="M3 21V10l6 4v-4l6 4V5h4v16z"/><path d="M7 17h2M12 17h2M17 17h2"/>',
  wallet:'<path d="M3 7a2 2 0 0 1 2-2h13v3"/><path d="M3 7v11a2 2 0 0 0 2 2h16v-9H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="15.5" r="1.2"/>',
  chart:'<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.3"/>',
  gear:'<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
  cart:'<circle cx="9.5" cy="20" r="1.6"/><circle cx="17.5" cy="20" r="1.6"/><path d="M2.5 3h2l2.6 12.5a1.5 1.5 0 0 0 1.5 1.2h8.7a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.5 4.5l1.4 1.4M18.1 18.1l1.4 1.4M19.5 4.5l-1.4 1.4M5.9 18.1l-1.4 1.4"/>',
  moon:'<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  leaf:'<path d="M5 19C5 10 11 4.5 20 4c.5 9-5 15-14 15"/><path d="M5 19c2-6 6-10 11-12"/>',
  menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
  alert:'<path d="M12 3 2.5 20h19z"/><path d="M12 10v4M12 17.2v.3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check:'<circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.6-5"/>',
  cash:'<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 9.5h.01M18 14.5h.01"/>',
  trend:'<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  book:'<path d="M5 3h13a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H5z"/><path d="M5 17h14"/>',
  card:'<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19"/>',
  tag:'<path d="M3 3h8l10 10-8 8L3 11z"/><circle cx="7.5" cy="7.5" r="1.3"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  logout:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4.5 21c.9-4 4-6 7.5-6s6.6 2 7.5 6"/>'
};
function icon(name, cls) {
  return '<svg class="ic ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (ICON_PATHS[name] || ICON_PATHS.box) + '</svg>';
}
function applyTheme() {
  const t = ['light', 'dark', 'teal'].includes(S.settings.theme) ? S.settings.theme : 'light';
  document.documentElement.dataset.theme = t;
}

let saveTimer = null;
function save() {
  const ind = $('#save-ind');
  if (ind) { ind.textContent = 'Saving…'; ind.classList.add('busy'); }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const text = JSON.stringify(S);
    try {
      if (window.shopApi) {
        const result = await window.shopApi.saveData(text);
        const ext = result && result.external;
        if (ext && ext.configured) {
          if (backupStatus) {
            backupStatus.lastExternalStatus = { ok: ext.ok, error: ext.error, at: ext.at };
            if (ext.ok) backupStatus.lastExternalBackupAt = ext.at;
          }
          if (!ext.ok && !externalWarned) {
            externalWarned = true;
            toast('Saved on this PC, but the backup folder copy failed: ' + ext.error, true);
          }
          if (ext.ok) externalWarned = false;
        }
      } else localStorage.setItem('afzal-shop-data', text);
      const ind2 = $('#save-ind');
      if (ind2) { ind2.textContent = 'Saved'; ind2.classList.remove('busy'); }
    } catch (e) { toast('Could not save data: ' + e.message, true); }
  }, 150);
}
async function refreshBackupStatus() {
  if (!window.shopApi || !window.shopApi.backupFolderInfo) return;
  try { backupStatus = await window.shopApi.backupFolderInfo(); } catch (e) { /* keep old */ }
}
async function loadState() {
  try {
    let text = null;
    if (window.shopApi) {
      const result = await window.shopApi.loadData();
      if (typeof result === 'string') text = result; /* older shape */
      else if (result && typeof result === 'object') {
        text = result.text || null;
        if (result.recovered) recoveredInfo = result.recovered;
        else if (result.corrupt && !text) {
          setTimeout(() => toast(
            'Saved data was damaged and no valid backup was found. Starting fresh — ' +
            'import a backup from Settings if you have one.', true), 300);
        }
      }
    } else text = localStorage.getItem('afzal-shop-data');
    if (text) {
      const parsed = JSON.parse(text);
      S = Object.assign(defaultState(), parsed);
      S.settings = Object.assign(defaultState().settings, parsed.settings || {});
      S.counters = Object.assign({ invoice: 1, purchase: 1, ret: 1 }, parsed.counters || {});
      pos.priceMode = S.settings.priceMode === 'wholesale' ? 'wholesale' : 'retail';
    }
  } catch (e) { toast('Saved data could not be read, starting fresh.', true); }
}

function toast(msg, isError) {
  const el = document.createElement('div');
  el.className = 'toast' + (isError ? ' error' : '');
  el.textContent = msg;
  $('#toast-root').appendChild(el);
  setTimeout(() => el.remove(), 4200);
}
function openModal(html, wide) {
  $('#modal-root').innerHTML =
    '<div class="modal-back" data-act="modal-back"><div class="modal' + (wide ? ' wide' : '') + '">' + html + '</div></div>';
}
function closeModal() { $('#modal-root').innerHTML = ''; }
function modalHead(title) {
  return '<div class="modal-head"><h2>' + esc(title) + '</h2>' +
    '<button class="x-btn" data-act="close-modal" aria-label="Close">&times;</button></div>';
}
let confirmCb = null;
function confirmDialog(title, message, confirmLabel, cb) {
  confirmCb = cb;
  openModal(modalHead(title) + '<p>' + esc(message) + '</p>' +
    '<div class="modal-foot"><button class="btn" data-act="close-modal">Cancel</button>' +
    '<button class="btn danger" data-act="confirm-yes">' + esc(confirmLabel || 'Yes, continue') + '</button></div>');
}
function field(label, inner) { return '<div class="field"><label>' + esc(label) + '</label>' + inner + '</div>'; }
function inp(name, value, type, attrs) {
  return '<input name="' + name + '" type="' + (type || 'text') + '" value="' + esc(value == null ? '' : value) + '" ' + (attrs || '') + '>';
}
function formData(form) {
  const out = {};
  $$('input,select,textarea', form).forEach((el) => {
    if (!el.name) return;
    out[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim();
  });
  return out;
}
function emptyState(iconName, text) {
  return '<div class="empty"><div class="empty-ic">' + icon(iconName, 'ic-lg') + '</div><div>' + esc(text) + '</div></div>';
}
/* In-app print preview. Electron's window.print() opens the Windows system
   dialog, which shows "This app doesn't support print preview" — so the
   document is previewed here first, exactly as it will print. The Print
   button then runs the normal system print flow (#print-area is already
   set and @media print hides everything else); Save as PDF goes through
   the main process (hidden window + printToPDF). */
let printPreview = null; /* {html, title, narrow} for the open preview */
function printHtml(html, title) {
  const narrow = html.indexOf('receipt-80') !== -1;
  printPreview = { html, title: title || 'Print preview', narrow };
  $('#print-area').innerHTML = html;
  openModal(modalHead(printPreview.title) +
    '<div class="print-preview-wrap"><div class="print-page' + (narrow ? ' narrow' : '') + '">' +
    html + '</div></div>' +
    '<p class="muted small">This is exactly what will print. Press Print to choose a printer, ' +
    'or Save as PDF to keep a PDF copy.</p>' +
    '<div class="modal-foot">' +
    '<button class="btn" data-act="close-modal">Close</button>' +
    '<button class="btn" data-act="print-pdf">Save as PDF</button>' +
    '<button class="btn primary" data-act="print-now">Print</button></div>', true);
}
async function sha256Hex(text) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return 'fnv' + (h >>> 0).toString(16);
  }
}
const hashPin = (pin) => sha256Hex('afzal-shop:' + pin);
/* Only this hash is stored — never the plain recovery code. */
const hashRecoveryCode = (code) => sha256Hex(C.recoveryHashInput(code));

/* Generate a fresh recovery code, store only its hash, return the plain
   code for one-time display. Any previous code stops working. */
async function generateRecoveryCode() {
  const code = C.generateRecoveryCode();
  S.settings.recoveryHash = await hashRecoveryCode(code);
  S.settings.recoveryCreatedAt = new Date().toISOString();
  save();
  return code;
}
function showRecoveryCodeModal(code, onDone) {
  recoveryModalOpen = true;
  recoveryDoneCb = onDone || null;
  openModal(
    '<div class="modal-head"><h2>Your recovery code</h2></div>' +
    '<p>If the Admin ever forgets the PIN, this code is the only way back in. ' +
    'It is shown <b>only this once</b> — the app stores only a secure hash of it, ' +
    'so nobody (not even us) can show it to you again.</p>' +
    '<div class="recovery-code" id="recovery-code-text">' + esc(code) + '</div>' +
    '<div style="text-align:center;margin:10px 0">' +
      '<button type="button" class="btn" data-act="recovery-copy">Copy code</button></div>' +
    '<p class="muted">Write it in the shop diary or save it in your phone notes. ' +
    'Keep it private — anyone with this code can reset the Admin PIN.</p>' +
    '<label class="checkline" style="margin:14px 0">' +
      '<input type="checkbox" id="recovery-saved-check"> I have saved this code</label>' +
    '<div class="modal-foot">' +
      '<button type="button" class="btn primary" id="recovery-done-btn" data-act="recovery-saved" disabled>Done</button>' +
    '</div>');
  const check = $('#recovery-saved-check');
  const doneBtn = $('#recovery-done-btn');
  if (check && doneBtn) check.addEventListener('change', () => { doneBtn.disabled = !check.checked; });
}
function downloadCsv(name, rows) {
  const text = C.toCsv(rows);
  if (window.shopApi) {
    window.shopApi.saveTextFile(name, text).then((r) => {
      if (!r.canceled) toast('Saved: ' + r.filePath);
    }).catch((e) => toast(e.message, true));
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = name; a.click();
    URL.revokeObjectURL(a.href);
  }
}

/* ---------- Setup & login ---------- */
function renderSetup() {
  $('#app').innerHTML =
  '<div class="center-wrap"><div class="setup-card">' +
    '<div class="logo-line"><div class="logo-badge">' + icon('cart','ic-xl') + '</div></div>' +
    '<h1>Afzal Shop Manager</h1>' +
    '<p class="subtitle">Billing, inventory, udhaar and reports — all features enabled, works fully offline.</p>' +
    '<form id="setup-form"><div class="form-grid">' +
      field('Shop name *', inp('shopName', '', 'text', 'required placeholder="e.g. City General Store"')) +
      field('Owner name', inp('owner', '')) +
      field('Phone', inp('phone', '', 'tel')) +
      field('Currency symbol', inp('currency', 'Rs.')) +
    '</div>' +
    field('Shop address', inp('address', '')) +
    '<div class="form-grid">' +
      field('Tax % (0 if none)', inp('taxPercent', 0, 'number', 'min="0" step="0.01"')) +
      field('Receipt paper', '<select name="paperSize"><option value="80mm">80mm thermal</option><option value="A4">A4</option></select>') +
    '</div>' +
    field('Receipt footer', inp('receiptFooter', 'Thank you for shopping with us!')) +
    '<div class="field"><label class="checkline"><input type="checkbox" name="loginLock"> Enable login lock (Admin PIN)</label></div>' +
    '<div class="form-grid">' +
      field('Admin name (if lock on)', inp('adminName', 'Admin')) +
      field('Admin PIN (if lock on)', inp('adminPin', '', 'password', 'inputmode="numeric" placeholder="4+ digits"')) +
    '</div>' +
    '<div class="field"><label class="checkline"><input type="checkbox" name="demo"> Load demo data to explore the app</label></div>' +
    '<button class="btn primary big" style="width:100%" type="submit">Start using Afzal Shop Manager</button>' +
    '</form></div></div>';
  $('#setup-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if (!d.shopName) return toast('Shop name is required.', true);
    if (d.loginLock && String(d.adminPin).length < 4) return toast('Admin PIN must be at least 4 digits.', true);
    S.settings = Object.assign(S.settings, {
      shopName: d.shopName, owner: d.owner, phone: d.phone, address: d.address,
      currency: d.currency || 'Rs.', taxPercent: Math.max(0, num(d.taxPercent)),
      paperSize: d.paperSize, receiptFooter: d.receiptFooter, loginLock: !!d.loginLock
    });
    if (d.loginLock) {
      S.users.push({ id: C.uid('user'), name: d.adminName || 'Admin', role: 'Admin', pinHash: await hashPin(d.adminPin) });
      sessionUser = S.users[0];
    }
    S.setupDone = true;
    if (d.demo) loadDemoData();
    save(); render();
    toast('Welcome to Afzal Shop Manager!');
    if (d.loginLock) {
      const code = await generateRecoveryCode();
      showRecoveryCodeModal(code);
    }
  });
}
function authLockHtml() {
  const lock = C.loginLockout(authGuard);
  if (!lock.locked) return '';
  return '<p class="lockout-note" id="lockout-note">Too many wrong attempts. ' +
    'Please wait <b id="lockout-seconds">' + lock.remainingSeconds + '</b> seconds and try again.</p>';
}
function startLockCountdown(rerender) {
  clearInterval(lockTimer);
  if (!C.loginLockout(authGuard).locked) return;
  lockTimer = setInterval(() => {
    const lock = C.loginLockout(authGuard);
    const sec = $('#lockout-seconds');
    if (!lock.locked) { clearInterval(lockTimer); rerender(); return; }
    if (sec) sec.textContent = lock.remainingSeconds;
    else { clearInterval(lockTimer); rerender(); }
  }, 500);
}
function noteAuthFailure(rerender) {
  authGuard = C.recordLoginFailure(authGuard);
  if (authGuard.justLocked) {
    toast('Too many wrong attempts. Locked for ' + C.LOGIN_LOCK_SECONDS + ' seconds.', true);
    rerender();
  } else {
    const left = C.LOGIN_MAX_FAILURES - authGuard.failures;
    toast('Wrong PIN/code. ' + left + ' attempt(s) left before a short lock.', true);
  }
}
function renderLogin() {
  const opts = S.users.map((u) => '<option value="' + u.id + '">' + esc(u.name) + ' (' + esc(u.role) + ')</option>').join('');
  const locked = C.loginLockout(authGuard).locked;
  $('#app').innerHTML =
  '<div class="center-wrap"><div class="setup-card" style="max-width:430px">' +
    '<div class="logo-line"><div class="logo-badge">' + icon('lock','ic-xl') + '</div></div>' +
    '<h1>' + esc(S.settings.shopName || 'Afzal Shop Manager') + '</h1>' +
    '<p class="subtitle">Select user and enter PIN</p>' +
    authLockHtml() +
    '<form id="login-form">' +
      field('User', '<select name="userId"' + (locked ? ' disabled' : '') + '>' + opts + '</select>') +
      field('PIN', inp('pin', '', 'password', 'required inputmode="numeric" autofocus' + (locked ? ' disabled' : ''))) +
      '<button class="btn primary big" style="width:100%" type="submit"' + (locked ? ' disabled' : '') + '>Login</button>' +
    '</form>' +
    '<div style="text-align:center;margin-top:16px">' +
      '<button type="button" class="link-btn" data-act="forgot-pin">Forgot PIN?</button>' +
      '<div class="muted" style="font-size:12.5px;margin-top:6px">' +
      'Admin can reset with the recovery code. Cashier? Ask Admin to reset your PIN.</div>' +
    '</div></div></div>';
  startLockCountdown(renderLogin);
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (C.loginLockout(authGuard).locked) return;
    const d = formData(e.target);
    const user = byId(S.users, d.userId);
    if (!user || (await hashPin(d.pin)) !== user.pinHash) return noteAuthFailure(renderLogin);
    authGuard = C.recordLoginSuccess();
    sessionUser = user; page = 'dashboard'; render();
    toast('Welcome, ' + user.name);
  });
}
function renderForgotPin() {
  const admins = S.users.filter((u) => u.role === 'Admin');
  const locked = C.loginLockout(authGuard).locked;
  const hasCode = !!S.settings.recoveryHash;
  $('#app').innerHTML =
  '<div class="center-wrap"><div class="setup-card" style="max-width:460px">' +
    '<div class="logo-line"><div class="logo-badge">' + icon('lock','ic-xl') + '</div></div>' +
    '<h1>Reset Admin PIN</h1>' +
    '<p class="subtitle">Enter your recovery code to set a new Admin PIN. ' +
    'Cashier? Ask Admin to reset your PIN from Users &amp; Roles.</p>' +
    authLockHtml() +
    (hasCode
      ? '<form id="forgot-form">' +
          field('Admin user', '<select name="userId"' + (locked ? ' disabled' : '') + '>' +
            admins.map((u) => '<option value="' + u.id + '">' + esc(u.name) + ' (Admin)</option>').join('') +
            '</select>') +
          field('Recovery code', inp('code', '', 'text',
            'required autocomplete="off" placeholder="ASM-XXXX-XXXX-XXXX-XXXX"' + (locked ? ' disabled' : ''))) +
          field('New PIN (4+ digits)', inp('pin', '', 'password',
            'required inputmode="numeric"' + (locked ? ' disabled' : ''))) +
          field('Type new PIN again', inp('confirm', '', 'password',
            'required inputmode="numeric"' + (locked ? ' disabled' : ''))) +
          '<button class="btn primary big" style="width:100%" type="submit"' +
            (locked ? ' disabled' : '') + '>Reset PIN</button>' +
        '</form>'
      : '<p class="lockout-note">No recovery code has been set up for this shop yet, ' +
        'so the PIN cannot be reset here. If you still know an Admin PIN, log in and ' +
        'create a recovery code from Users &amp; Roles.</p>') +
    '<div style="text-align:center;margin-top:16px">' +
      '<button type="button" class="link-btn" data-act="back-to-login">Back to login</button>' +
    '</div></div></div>';
  startLockCountdown(renderForgotPin);
  const form = $('#forgot-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (C.loginLockout(authGuard).locked) return;
    const d = formData(e.target);
    const valid = C.validateNewPin(d.pin, d.confirm);
    if (!valid.ok) return toast(valid.error, true);
    const codeOk = C.isValidRecoveryCode(d.code) &&
      (await hashRecoveryCode(d.code)) === S.settings.recoveryHash;
    if (!codeOk) return noteAuthFailure(renderForgotPin);
    const admin = byId(S.users, d.userId);
    if (!admin || admin.role !== 'Admin') return toast('Select an Admin user.', true);
    admin.pinHash = await hashPin(d.pin);
    authGuard = C.recordLoginSuccess();
    /* The used code is spent: issue a fresh one and show it once. */
    const newCode = await generateRecoveryCode();
    save();
    renderLogin();
    toast('Admin PIN reset for ' + admin.name + '. Log in with your new PIN.');
    showRecoveryCodeModal(newCode);
  });
}

/* ---------- Shell ---------- */
const NAV = [
  ['dashboard', 'home', 'Dashboard'], ['pos', 'receipt', 'Billing / POS'], ['sales', 'history', 'Sales History'],
  ['products', 'box', 'Inventory'], ['purchases', 'truck', 'Purchases'], ['customers', 'users', 'Customers / Udhaar'],
  ['suppliers', 'factory', 'Suppliers'], ['expenses', 'wallet', 'Expenses'], ['reports', 'chart', 'Reports'],
  ['users', 'lock', 'Users & Roles'], ['settings', 'gear', 'Settings']
];
const THEMES = [['light', 'sun', 'Light'], ['dark', 'moon', 'Dark'], ['teal', 'leaf', 'Teal']];
function render() {
  applyTheme();
  if (!S.setupDone) return renderSetup();
  if (S.settings.loginLock && S.users.length && !sessionUser) return renderLogin();
  const admin = isAdmin();
  const nav = NAV.filter(([key]) => admin || (key !== 'settings' && key !== 'users'))
    .map(([key, ico, label]) =>
      '<button data-act="nav" data-page="' + key + '" class="' + (page === key ? 'active' : '') +
      '" title="' + esc(label) + '"><span class="ico">' + icon(ico) + '</span>' +
      '<span class="nav-label">' + label + '</span></button>').join('');
  const themeBtns = THEMES.map(([key, ico, label]) =>
    '<button class="theme-btn' + ((S.settings.theme || 'light') === key ? ' active' : '') +
    '" data-act="set-theme" data-theme="' + key + '" title="' + label + ' theme">' + icon(ico) +
    '<span class="theme-label">' + label + '</span></button>').join('');
  applyTheme();
  $('#app').innerHTML =
  '<div class="layout' + (S.settings.sidebarCollapsed ? ' collapsed' : '') + '"><aside class="sidebar">' +
    '<div class="brand"><div class="brand-mark">' + icon('cart', 'ic-lg') + '</div>' +
    '<div class="brand-text"><div class="logo">Afzal</div>' +
    '<div class="shop">' + esc(S.settings.shopName) + '</div>' +
    '<div class="tag">Shop Manager</div></div></div>' +
    '<nav class="nav">' + nav + '</nav>' +
    '<div class="side-foot"><span class="dot"></span><span class="nav-label">Offline · data on this PC</span></div>' +
  '</aside><div class="content-col">' +
    '<header class="topbar">' +
      '<button class="icon-btn" data-act="toggle-sidebar" title="Collapse / expand menu">' + icon('menu') + '</button>' +
      '<div class="top-shop">' + esc(S.settings.shopName) +
        '<span class="top-date">' + new Date().toLocaleDateString('en-GB',
          { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + '</span></div>' +
      '<div class="top-search">' + icon('search') +
        '<input id="global-search" placeholder="Search products… (Enter opens Billing)" autocomplete="off"></div>' +
      '<span id="save-ind" class="save-ind">Saved</span>' +
      '<div class="theme-switch" role="group" aria-label="Theme">' + themeBtns + '</div>' +
      (sessionUser
        ? '<div class="user-chip">' + icon('user') + '<span>' + esc(sessionUser.name) +
          '<small>' + esc(sessionUser.role) + '</small></span>' +
          '<button class="icon-btn" data-act="logout" title="Logout">' + icon('logout') + '</button></div>'
        : '<div class="user-chip">' + icon('user') + '<span>Admin<small>Full access</small></span></div>') +
    '</header>' +
    '<main class="main" id="main"></main></div></div>';
  const gs = $('#global-search');
  if (gs) gs.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    pos.search = gs.value.trim(); page = 'pos'; render();
    const s2 = $('#pos-search'); if (s2) s2.focus();
  });
  const views = { dashboard: viewDashboard, pos: viewPos, sales: viewSales, products: viewProducts,
    purchases: viewPurchases, customers: viewCustomers, suppliers: viewSuppliers,
    expenses: viewExpenses, reports: viewReports, users: viewUsers, settings: viewSettings };
  (views[page] || viewDashboard)($('#main'));
}
function head(title, sub, actionsHtml) {
  return '<div class="page-head"><div><h1>' + esc(title) + '</h1>' +
    (sub ? '<div class="muted">' + esc(sub) + '</div>' : '') + '</div>' +
    '<div class="toolbar" style="margin:0">' + (actionsHtml || '') + '</div></div>';
}

/* ---------- Dashboard ---------- */
function backupBannerHtml(admin) {
  if (!admin || !window.shopApi || !backupStatus) return '';
  if (S.settings.backupBannerDismissedOn === today()) return '';
  const info = {
    folder: backupStatus.folder,
    lastExternalBackupAt: backupStatus.lastExternalBackupAt,
    lastExportAt: backupStatus.lastExportAt || S.settings.lastExportAt || null
  };
  const r = C.backupReminderNeeded(info);
  if (!r.needed) return '';
  const messages = {
    'no-folder': 'Protect your shop data for lifetime: choose a Google Drive, OneDrive or USB ' +
      'backup folder once, and a backup copy will be saved there automatically every day. ' +
      'If this PC is ever lost or damaged, restore everything on any PC.',
    'never-backed-up': 'Your backup folder is set, but no backup copy has reached it yet. ' +
      'Check the folder (Google Drive running / USB plugged in), then use Backup now.',
    'stale': 'Your last backup-folder copy is more than 7 days old' +
      (backupStatus.lastExternalBackupAt
        ? ' (' + new Date(backupStatus.lastExternalBackupAt).toLocaleString() + ')' : '') +
      '. Check Google Drive / USB, then use Backup now.',
    'never-exported': 'Good: daily backup copies are going to your backup folder. ' +
      'Export one extra backup file as well, so you always have a copy you can carry anywhere.'
  };
  return '<div class="backup-banner">' + icon('alert', 'ic-lg') +
    '<div class="backup-banner-text"><b>Data safety</b><div>' +
    esc(messages[r.reason] || messages['no-folder']) + '</div></div>' +
    '<button class="btn primary sm" data-act="backup-settings">Set up backup</button>' +
    '<button class="x-btn" data-act="backup-banner-dismiss" aria-label="Dismiss for today">&times;</button></div>';
}
function recoveryBannerHtml(admin) {
  if (!admin || !S.settings.loginLock || S.settings.recoveryHash) return '';
  if (S.settings.recoveryBannerDismissedOn === today()) return '';
  return '<div class="backup-banner">' + icon('lock', 'ic-lg') +
    '<div class="backup-banner-text"><b>Login recovery</b><div>' +
    'No recovery code is set yet. Create one now — if the Admin PIN is ever ' +
    'forgotten, the recovery code is the only way back in.</div></div>' +
    '<button class="btn primary sm" data-act="recovery-generate">Create recovery code</button>' +
    '<button class="x-btn" data-act="recovery-banner-dismiss" aria-label="Dismiss for today">&times;</button></div>';
}
function viewDashboard(el) {
  const t = today(), monthStart = t.slice(0, 8) + '01';
  const day = C.aggregateReports(S, t, t);
  const month = C.aggregateReports(S, monthStart, t);
  const stock = C.stockValue(S.products);
  const low = C.lowStockProducts(S.products);
  const expiry = C.expiryAlerts(S.products, 30);
  const udhaar = round2(S.customers.reduce((a, c) => a + Math.max(0, custBal(c)), 0));
  const payable = round2(S.suppliers.reduce((a, s) => a + Math.max(0, suppBal(s)), 0));
  const admin = isAdmin();
  const card = (label, value, sub, warn, ico) =>
    '<div class="card' + (warn ? ' warn' : '') + '"><div class="card-top">' +
    '<div class="label">' + esc(label) + '</div>' +
    '<div class="card-ic">' + icon(ico || 'chart') + '</div></div>' +
    '<div class="value">' + esc(value) + '</div><div class="sub">' + esc(sub || '') + '</div></div>';
  let bars = '', maxDay = 1;
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const ds = C.todayStr(d);
    const r = C.aggregateReports(S, ds, ds);
    days.push({ label: d.toLocaleDateString('en-GB', { weekday: 'short' }), total: r.netSales });
    if (r.netSales > maxDay) maxDay = r.netSales;
  }
  bars = days.map((d) =>
    '<div class="col"><div class="cvalue">' + esc(money(d.total)) + '</div>' +
    '<div class="bar" style="height:' + Math.max(2, Math.round(d.total / maxDay * 110)) + 'px"></div>' +
    '<div class="clabel">' + esc(d.label) + '</div></div>').join('');
  const recent = S.sales.filter((s) => s.status !== 'void').slice(-8).reverse();
  el.innerHTML = head('Dashboard', S.settings.shopName + ' · ' + new Date().toLocaleDateString('en-GB',
      { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      '<button class="btn primary" data-act="nav" data-page="pos">+ New Bill (F2)</button>') +
    backupBannerHtml(admin) +
    recoveryBannerHtml(admin) +
    '<div class="cards">' +
      card('Today sales', money(day.netSales), day.salesCount + ' invoice(s)', false, 'receipt') +
      card('This month sales', money(month.netSales), month.salesCount + ' invoice(s)', false, 'calendar') +
      (admin ? card('Today profit', money(day.grossProfit), 'before expenses', false, 'trend') : '') +
      card('Stock value (cost)', money(stock.costValue), stock.productCount + ' products · ' + stock.units + ' units', false, 'box') +
      card('Udhaar receivable', money(udhaar), 'customers owe the shop', false, 'users') +
      card('Supplier payable', money(payable), 'shop owes suppliers', false, 'factory') +
      card('Month expenses', money(month.expensesTotal), 'this month so far', false, 'wallet') +
      card('Low stock items', String(low.length), low.length ? 'needs reorder' : 'all good', low.length > 0, 'alert') +
    '</div>' +
    '<div class="grid2">' +
      '<div class="panel"><h2>Last 7 days sales</h2><div class="chart">' + bars + '</div></div>' +
      '<div class="panel"><h2>Recent invoices</h2>' +
        (recent.length ? '<table><tr><th>Invoice</th><th>Customer</th><th class="num">Total</th><th></th></tr>' +
          recent.map((s) => '<tr><td>' + esc(s.invoiceNo) + '</td><td>' + esc(s.customerName || 'Walk-in') +
            '</td><td class="num">' + esc(money(s.total)) + '</td>' +
            '<td class="right"><button class="btn sm" data-act="view-sale" data-id="' + s.id + '">View</button></td></tr>').join('') +
          '</table>' : emptyState('receipt', 'No sales yet. Create your first bill from Billing / POS.')) +
      '</div>' +
    '</div>' +
    '<div class="grid2">' +
      '<div class="panel"><h2 class="panel-title">' + icon('alert') + ' Low stock</h2>' +
        (low.length ? '<table><tr><th>Product</th><th class="num">Stock</th><th class="num">Min</th></tr>' +
          low.slice(0, 10).map((p) => '<tr><td>' + esc(p.name) + '</td><td class="num red"><b>' + p.stock +
            '</b></td><td class="num">' + p.minStock + '</td></tr>').join('') + '</table>'
          : emptyState('check', 'No low-stock items.')) + '</div>' +
      '<div class="panel"><h2 class="panel-title">' + icon('clock') + ' Expiry alerts (30 days)</h2>' +
        (expiry.length ? '<table><tr><th>Product</th><th>Expiry</th><th class="num">Days left</th></tr>' +
          expiry.slice(0, 10).map((p) => '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.expiry) +
            '</td><td class="num ' + (p.daysLeft < 0 ? 'red' : 'amber') + '"><b>' +
            (p.daysLeft < 0 ? 'Expired ' + Math.abs(p.daysLeft) + 'd ago' : p.daysLeft + 'd') + '</b></td></tr>').join('') + '</table>'
          : emptyState('check', 'Nothing expiring soon.')) + '</div>' +
    '</div>';
}

/* ---------- POS / Billing ---------- */
function cartTotalsNow() {
  const tax = pos.taxOn ? num(S.settings.taxPercent) : 0;
  return C.cartTotals(cart, pos.discount, tax);
}
function addToCart(product) {
  const line = cart.find((l) => l.productId === product.id);
  if (line) line.qty = round2(line.qty + 1);
  else cart.push({ productId: product.id, name: product.name, sku: product.sku || '',
    qty: 1, price: C.priceForMode(product, pos.priceMode), priceMode: pos.priceMode,
    manualPrice: false, cost: num(product.costPrice), discount: 0, unit: product.unit || 'pcs' });
  renderCart();
}
function viewPos(el) {
  const custOpts = '<option value="">Walk-in customer</option>' + S.customers.map((c) =>
    '<option value="' + c.id + '"' + (pos.customerId === c.id ? ' selected' : '') + '>' +
    esc(c.name) + (custBal(c) > 0 ? ' (udhaar ' + esc(money(custBal(c))) + ')' : '') + '</option>').join('');
  el.innerHTML = head('Billing / POS', 'Search or scan barcode · F2 search · F9 complete sale',
    '<button class="btn" data-act="held-list">Held bills (' + S.heldBills.length + ')</button>' +
    '<button class="btn" data-act="hold-bill">Hold bill</button>') +
  '<div class="pos-layout"><div>' +
    '<div class="toolbar"><div class="mode-switch" role="group" aria-label="Price mode">' +
      '<button class="mode-btn' + (pos.priceMode === 'retail' ? ' active' : '') + '" data-act="pos-mode" data-mode="retail">Retail</button>' +
      '<button class="mode-btn' + (pos.priceMode === 'wholesale' ? ' active' : '') + '" data-act="pos-mode" data-mode="wholesale">Wholesale</button></div>' +
      '<input id="pos-search" class="search-box" style="flex:1" placeholder="Search product, SKU or scan barcode then press Enter…" value="' + esc(pos.search) + '" data-input="pos-search" autocomplete="off"></div>' +
    '<div id="pos-grid"></div>' +
  '</div><div class="panel" id="cart-panel"></div></div>';
  renderPosGrid();
  renderCart(custOpts);
  const search = $('#pos-search');
  search.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    const q = search.value.trim().toLowerCase();
    if (!q) return;
    const exact = S.products.find((p) =>
      String(p.barcode || '').toLowerCase() === q || String(p.sku || '').toLowerCase() === q);
    const first = exact || S.products.find((p) => p.name.toLowerCase().includes(q));
    if (first) { addToCart(first); pos.search = ''; search.value = ''; renderPosGrid(); }
    else toast('No product found for "' + search.value + '"', true);
  });
}
function renderPosGrid() {
  const grid = $('#pos-grid'); if (!grid) return;
  const q = pos.search.trim().toLowerCase();
  const list = S.products.filter((p) => !q ||
    p.name.toLowerCase().includes(q) || String(p.sku || '').toLowerCase().includes(q) ||
    String(p.barcode || '').toLowerCase().includes(q) || String(p.category || '').toLowerCase().includes(q));
  grid.innerHTML = list.length
    ? '<div class="product-grid">' + list.slice(0, 120).map((p) =>
      '<button class="product-tile' + (p.stock <= 0 ? ' out' : '') + '" data-act="pos-add" data-id="' + p.id + '">' +
      '<div class="pname">' + esc(p.name) + '</div>' +
      '<div class="pprice">' + esc(money(C.priceForMode(p, pos.priceMode))) +
      (pos.priceMode === 'wholesale' ? ' <span class="badge teal">Wholesale</span>' : '') + '</div>' +
      '<div class="pstock">Stock: ' + p.stock + ' ' + esc(p.unit || 'pcs') +
      (p.stock <= p.minStock ? ' · <span class="red">low</span>' : '') + '</div></button>').join('') + '</div>'
    : emptyState('box', S.products.length ? 'No product matches your search.' :
        'No products yet. Add products in Inventory, or load demo data from Settings.');
}
function renderCart(custOpts) {
  const panel = $('#cart-panel'); if (!panel) return;
  if (!custOpts) {
    custOpts = '<option value="">Walk-in customer</option>' + S.customers.map((c) =>
      '<option value="' + c.id + '"' + (pos.customerId === c.id ? ' selected' : '') + '>' +
      esc(c.name) + (custBal(c) > 0 ? ' (udhaar ' + esc(money(custBal(c))) + ')' : '') + '</option>').join('');
  }
  const t = cartTotalsNow();
  const paid = pos.paid === '' ? t.total : num(pos.paid);
  const change = round2(paid - t.total);
  const lines = cart.map((l, i) =>
    '<div class="cart-line"><div><b>' + esc(l.name) + '</b> <span class="muted small">' + esc(l.unit) + '</span>' +
    (l.manualPrice ? ' <span class="badge amber">manual price</span>'
      : (l.priceMode === 'wholesale' ? ' <span class="badge teal">wholesale</span>' : '')) + '<br>' +
    '<span class="qty-ctl"><button data-act="qty-dec" data-i="' + i + '">−</button>' +
    '<input type="number" min="0" step="any" value="' + l.qty + '" data-change="line-qty" data-i="' + i + '">' +
    '<button data-act="qty-inc" data-i="' + i + '">+</button></span> ' +
    '@ <input class="mini-input" type="number" min="0" step="any" value="' + l.price + '" data-change="line-price" data-i="' + i + '" title="Price"> ' +
    'disc <input class="mini-input" type="number" min="0" step="any" value="' + l.discount + '" data-change="line-disc" data-i="' + i + '" title="Line discount">' +
    '</div><div class="right"><b>' + esc(money(round2(l.qty * l.price - num(l.discount)))) + '</b><br>' +
    '<button class="btn sm ghost-danger" data-act="line-remove" data-i="' + i + '">Remove</button></div></div>').join('');
  panel.innerHTML = '<h2>Current bill ' + (pos.priceMode === 'wholesale'
      ? '<span class="badge teal">Wholesale prices</span>' : '<span class="badge grey">Retail prices</span>') + '</h2>' +
    (cart.length ? lines : emptyState('receipt', 'Cart is empty. Click a product or scan a barcode.')) +
    '<div class="field" style="margin-top:12px"><label>Customer</label>' +
      '<select data-change="pos-customer">' + custOpts + '</select></div>' +
    '<div class="form-grid">' +
      '<div class="field"><label>Invoice discount</label><input type="number" min="0" step="any" value="' + pos.discount + '" data-change="pos-discount"></div>' +
      '<div class="field"><label>Payment method</label><select data-change="pos-method">' +
        ['Cash', 'Card', 'Bank', 'Udhaar'].map((m) =>
          '<option' + (pos.method === m ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></div>' +
    '</div>' +
    '<label class="checkline"><input type="checkbox" data-change="pos-tax"' + (pos.taxOn ? ' checked' : '') +
      '> Apply tax (' + num(S.settings.taxPercent) + '%)</label>' +
    '<div class="totals">' +
      '<div class="row"><span>Subtotal</span><span>' + esc(money(t.subtotal)) + '</span></div>' +
      (t.lineDiscount ? '<div class="row"><span>Line discounts</span><span>−' + esc(money(t.lineDiscount)) + '</span></div>' : '') +
      (t.invoiceDiscount ? '<div class="row"><span>Invoice discount</span><span>−' + esc(money(t.invoiceDiscount)) + '</span></div>' : '') +
      (t.taxAmount ? '<div class="row"><span>Tax</span><span>' + esc(money(t.taxAmount)) + '</span></div>' : '') +
      '<div class="row grand"><span>Total</span><span>' + esc(money(t.total)) + '</span></div>' +
    '</div>' +
    '<div class="form-grid" style="margin-top:10px">' +
      '<div class="field"><label>Amount paid</label><input type="number" min="0" step="any" value="' + esc(pos.paid) + '" placeholder="' + t.total + '" data-change="pos-paid"></div>' +
      '<div class="field"><label>' + (change >= 0 ? 'Change to return' : 'Remaining due (udhaar)') + '</label>' +
      '<input value="' + esc(money(Math.abs(change))) + '" readonly></div>' +
    '</div>' +
    '<button class="btn primary big" style="width:100%" data-act="complete-sale" ' + (cart.length ? '' : 'disabled') + '>Complete sale & print (F9)</button>' +
    '<button class="btn" style="width:100%;margin-top:8px" data-act="clear-cart">Clear bill</button>';
}
function completeSale() {
  if (!cart.length) return toast('Cart is empty.', true);
  const errors = C.validateStock(cart, S.products, S.settings.allowNegativeStock);
  if (errors.length) return toast(errors[0], true);
  const t = cartTotalsNow();
  let paid = pos.paid === '' ? t.total : Math.max(0, num(pos.paid));
  if (pos.method === 'Udhaar' && !pos.customerId)
    return toast('Select a customer for an udhaar sale, or choose another payment method.', true);
  if (paid < t.total && !pos.customerId)
    return toast('Walk-in customer must pay in full. Select a customer to keep the balance as udhaar.', true);
  if (pos.method === 'Udhaar' && pos.paid === '') paid = 0;
  paid = Math.min(paid, t.total);
  const customer = byId(S.customers, pos.customerId);
  const sale = {
    id: C.uid('sale'), invoiceNo: C.nextInvoiceNo(S.counters.invoice++),
    date: today(), time: new Date().toTimeString().slice(0, 5),
    items: cart.map((l) => Object.assign({}, l)),
    customerId: pos.customerId || null, customerName: customer ? customer.name : 'Walk-in',
    subtotal: t.subtotal, lineDiscount: t.lineDiscount, invoiceDiscount: t.invoiceDiscount,
    taxPercent: pos.taxOn ? num(S.settings.taxPercent) : 0, taxAmount: t.taxAmount,
    total: t.total, paid, due: round2(t.total - paid),
    paymentMethod: pos.method, priceMode: pos.priceMode, status: 'completed',
    cashier: sessionUser ? sessionUser.name : ''
  };
  C.deductStock(S.products, sale.items);
  S.sales.push(sale);
  cart = []; pos = { customerId: '', discount: 0, taxOn: true, method: 'Cash', paid: '', search: '', priceMode: pos.priceMode };
  save(); render();
  toast('Sale ' + sale.invoiceNo + ' completed — ' + money(sale.total));
  printReceipt(sale);
}
function receiptHtml(sale) {
  const s = S.settings;
  const rows = sale.items.map((l) =>
    '<tr><td>' + esc(l.name) + (num(l.discount) ? '<br><small>disc −' + esc(money(l.discount)) + '</small>' : '') +
    '</td><td class="num">' + l.qty + '</td><td class="num">' + esc(money(l.price)) +
    '</td><td class="num">' + esc(money(round2(l.qty * l.price - num(l.discount)))) + '</td></tr>').join('');
  const totals =
    '<tr><td colspan="3">Subtotal</td><td class="num">' + esc(money(sale.subtotal)) + '</td></tr>' +
    (sale.lineDiscount ? '<tr><td colspan="3">Line discounts</td><td class="num">−' + esc(money(sale.lineDiscount)) + '</td></tr>' : '') +
    (sale.invoiceDiscount ? '<tr><td colspan="3">Invoice discount</td><td class="num">−' + esc(money(sale.invoiceDiscount)) + '</td></tr>' : '') +
    (sale.taxAmount ? '<tr><td colspan="3">Tax (' + sale.taxPercent + '%)</td><td class="num">' + esc(money(sale.taxAmount)) + '</td></tr>' : '') +
    '<tr><td colspan="3"><b>TOTAL</b></td><td class="num"><b>' + esc(money(sale.total)) + '</b></td></tr>' +
    '<tr><td colspan="3">Paid (' + esc(sale.paymentMethod) + ')</td><td class="num">' + esc(money(sale.paid)) + '</td></tr>' +
    (sale.due > 0 ? '<tr><td colspan="3">Balance due (udhaar)</td><td class="num">' + esc(money(sale.due)) + '</td></tr>' : '');
  if (s.paperSize === 'A4') {
    return '<div class="receipt-a4"><h2>' + esc(s.shopName) + '</h2>' +
      '<div>' + esc(s.address) + (s.phone ? ' · ' + esc(s.phone) : '') + '</div>' +
      '<p><b>Invoice ' + esc(sale.invoiceNo) + '</b> · ' + esc(sale.date) + ' ' + esc(sale.time || '') +
      '<br>Customer: ' + esc(sale.customerName) + (sale.priceMode === 'wholesale' ? ' · Wholesale bill' : '') +
      (sale.status === 'void' ? ' · <b>VOID</b>' : '') + '</p>' +
      '<table><tr><th>Item</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amount</th></tr>' +
      rows + totals + '</table><p>' + esc(s.receiptFooter) + '</p></div>';
  }
  return '<div class="receipt-80"><h2>' + esc(s.shopName) + '</h2>' +
    '<div class="c">' + esc(s.address) + (s.phone ? '<br>' + esc(s.phone) : '') + '</div>' +
    '<div class="c">Invoice ' + esc(sale.invoiceNo) + ' · ' + esc(sale.date) + ' ' + esc(sale.time || '') +
    '<br>Customer: ' + esc(sale.customerName) + (sale.priceMode === 'wholesale' ? '<br>Wholesale bill' : '') +
    (sale.status === 'void' ? '<br><b>*** VOID ***</b>' : '') + '</div>' +
    '<table><tr><th>Item</th><th class="num">Qty</th><th class="num">Price</th><th class="num">Amt</th></tr>' +
    rows + totals + '</table><div class="c">' + esc(s.receiptFooter) + '<br>Powered by Afzal Shop Manager</div></div>';
}
function printReceipt(sale) { printHtml(receiptHtml(sale), 'Receipt ' + sale.invoiceNo); }

/* ---------- Sales history ---------- */
function viewSales(el) {
  const q = filters.salesQ.trim().toLowerCase();
  const list = S.sales.slice().reverse().filter((s) => !q ||
    s.invoiceNo.toLowerCase().includes(q) || String(s.customerName || '').toLowerCase().includes(q) ||
    s.date.includes(q));
  el.innerHTML = head('Sales History', S.sales.length + ' invoice(s) total',
    '<input class="search-box" placeholder="Search invoice, customer or date…" value="' + esc(filters.salesQ) + '" data-input="sales-q">') +
  '<div class="panel">' + (list.length
    ? '<table><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Method</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Due</th><th>Status</th><th></th></tr>' +
      list.slice(0, 200).map((s) =>
        '<tr><td><b>' + esc(s.invoiceNo) + '</b></td><td>' + esc(s.date) + '</td><td>' + esc(s.customerName) +
        '</td><td>' + esc(s.paymentMethod) + '</td><td class="num">' + esc(money(s.total)) +
        '</td><td class="num">' + esc(money(s.paid)) + '</td><td class="num">' + (s.due > 0 ? '<span class="amber"><b>' + esc(money(s.due)) + '</b></span>' : '—') +
        '</td><td>' + (s.status === 'void' ? '<span class="badge red">Void</span>' : '<span class="badge green">Completed</span>') +
        '</td><td class="right"><button class="btn sm" data-act="view-sale" data-id="' + s.id + '">View</button> ' +
        '<button class="btn sm" data-act="print-sale" data-id="' + s.id + '">Print</button></td></tr>').join('') + '</table>'
    : emptyState('history', 'No invoices found.')) + '</div>';
}
function viewSaleModal(sale) {
  const admin = isAdmin();
  const returnedQty = {};
  S.returns.filter((r) => r.saleId === sale.id).forEach((r) =>
    r.items.forEach((it) => { returnedQty[it.productId] = (returnedQty[it.productId] || 0) + num(it.qty); }));
  openModal(modalHead('Invoice ' + sale.invoiceNo) +
    '<p class="muted">' + esc(sale.date) + ' ' + esc(sale.time || '') + ' · ' + esc(sale.customerName) +
    ' · ' + esc(sale.paymentMethod) + (sale.status === 'void' ? ' · <span class="badge red">Void</span>' : '') + '</p>' +
    '<table><tr><th>Item</th><th class="num">Qty</th><th class="num">Returned</th><th class="num">Price</th><th class="num">Amount</th></tr>' +
    sale.items.map((l) => '<tr><td>' + esc(l.name) + '</td><td class="num">' + l.qty +
      '</td><td class="num">' + (returnedQty[l.productId] || 0) + '</td><td class="num">' + esc(money(l.price)) +
      '</td><td class="num">' + esc(money(round2(l.qty * l.price - num(l.discount)))) + '</td></tr>').join('') +
    '<tr><td colspan="4"><b>Total</b></td><td class="num"><b>' + esc(money(sale.total)) + '</b></td></tr>' +
    '<tr><td colspan="4">Paid</td><td class="num">' + esc(money(sale.paid)) + '</td></tr>' +
    (sale.due > 0 ? '<tr><td colspan="4">Due (udhaar)</td><td class="num">' + esc(money(sale.due)) + '</td></tr>' : '') +
    '</table>' +
    '<div class="modal-foot">' +
      (sale.status !== 'void' ? '<button class="btn" data-act="return-sale" data-id="' + sale.id + '">Sales return</button>' : '') +
      (sale.status !== 'void' && admin ? '<button class="btn ghost-danger" data-act="void-sale" data-id="' + sale.id + '">Void sale</button>' : '') +
      '<button class="btn" data-act="print-sale" data-id="' + sale.id + '">Reprint receipt</button>' +
      '<button class="btn primary" data-act="close-modal">Close</button></div>', true);
}
function returnSaleModal(sale) {
  const returnedQty = {};
  S.returns.filter((r) => r.saleId === sale.id).forEach((r) =>
    r.items.forEach((it) => { returnedQty[it.productId] = (returnedQty[it.productId] || 0) + num(it.qty); }));
  openModal(modalHead('Sales return — ' + sale.invoiceNo) +
    '<p class="muted">Enter return quantity per item. Stock is restocked automatically. ' +
    'If this sale had an udhaar balance, the refund first reduces that balance.</p>' +
    '<form id="return-form"><table><tr><th>Item</th><th class="num">Sold</th><th class="num">Already returned</th><th class="num">Return qty</th><th class="num">Price</th></tr>' +
    sale.items.map((l, i) => {
      const maxRet = round2(l.qty - (returnedQty[l.productId] || 0));
      return '<tr><td>' + esc(l.name) + '</td><td class="num">' + l.qty + '</td><td class="num">' +
        (returnedQty[l.productId] || 0) + '</td><td class="num"><input class="mini-input" type="number" min="0" max="' +
        maxRet + '" step="any" value="0" name="ret_' + i + '"></td><td class="num">' + esc(money(l.price)) + '</td></tr>';
    }).join('') + '</table>' +
    '<div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
    '<button class="btn primary" type="submit">Process return</button></div></form>', true);
  $('#return-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    const items = [];
    sale.items.forEach((l, i) => {
      const qty = Math.max(0, num(d['ret_' + i]));
      if (qty > 0) items.push({ productId: l.productId, name: l.name, qty, price: l.price, cost: l.cost });
    });
    if (!items.length) return toast('Enter at least one return quantity.', true);
    const amount = round2(items.reduce((a, it) => a + it.qty * it.price, 0));
    const creditAmount = sale.customerId ? Math.min(amount, Math.max(0, num(sale.due))) : 0;
    const ret = { id: C.uid('ret'), returnNo: C.nextReturnNo(S.counters.ret++),
      saleId: sale.id, invoiceNo: sale.invoiceNo, date: today(),
      customerId: sale.customerId, customerName: sale.customerName,
      items, amount, creditAmount, cashRefund: round2(amount - creditAmount) };
    C.restock(S.products, items);
    S.returns.push(ret);
    save(); closeModal(); render();
    toast('Return ' + ret.returnNo + ' done. Refund ' + money(amount) +
      (creditAmount ? ' (' + money(creditAmount) + ' adjusted in udhaar, ' + money(ret.cashRefund) + ' cash)' : ' cash'));
  });
}

/* ---------- Inventory / Products ---------- */
const UNITS = ['pcs', 'kg', 'gram', 'litre', 'ml', 'box', 'pack', 'dozen', 'meter', 'bottle', 'bag'];
function viewProducts(el) {
  const cats = Array.from(new Set(S.products.map((p) => p.category).filter(Boolean))).sort();
  const q = filters.prodQ.trim().toLowerCase();
  let list = S.products.filter((p) =>
    (!q || p.name.toLowerCase().includes(q) || String(p.sku || '').toLowerCase().includes(q) ||
      String(p.barcode || '').includes(q) || String(p.brand || '').toLowerCase().includes(q)) &&
    (!filters.prodCat || p.category === filters.prodCat) &&
    (!filters.prodLow || num(p.stock) <= num(p.minStock)));
  const admin = isAdmin();
  el.innerHTML = head('Inventory', S.products.length + ' product(s) · stock value ' + money(C.stockValue(S.products).costValue),
    '<button class="btn" data-act="import-csv">Import CSV</button>' +
    '<button class="btn" data-act="export-products">Export CSV</button>' +
    '<button class="btn" data-act="labels">Barcode labels</button>' +
    '<button class="btn" data-act="stock-log">Adjustment log</button>' +
    '<button class="btn primary" data-act="product-new">+ Add product</button>') +
  '<div class="toolbar">' +
    '<input class="search-box" placeholder="Search name, SKU, barcode, brand…" value="' + esc(filters.prodQ) + '" data-input="prod-q">' +
    '<select class="inline" data-change="prod-cat"><option value="">All categories</option>' +
      cats.map((c) => '<option' + (filters.prodCat === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select>' +
    '<label class="checkline"><input type="checkbox" data-change="prod-low"' + (filters.prodLow ? ' checked' : '') + '> Low stock only</label>' +
  '</div>' +
  '<div class="panel">' + (list.length
    ? '<table><tr><th>Product</th><th>SKU / Barcode</th><th>Category</th><th class="num">Cost</th><th class="num">Sale price</th><th class="num">Stock</th><th>Expiry</th><th></th></tr>' +
      list.slice(0, 300).map((p) =>
        '<tr><td><b>' + esc(p.name) + '</b>' + (p.brand ? '<br><span class="muted small">' + esc(p.brand) + '</span>' : '') +
        '</td><td class="small">' + esc(p.sku || '—') + '<br>' + esc(p.barcode || '') +
        '</td><td>' + esc(p.category || '—') + '</td><td class="num">' + esc(money(p.costPrice)) +
        '</td><td class="num">' + esc(money(p.salePrice)) +
        '</td><td class="num">' + (num(p.stock) <= num(p.minStock)
          ? '<span class="badge red">' + p.stock + ' ' + esc(p.unit) + '</span>'
          : p.stock + ' ' + esc(p.unit)) +
        '</td><td>' + esc(p.expiry || '—') +
        '</td><td class="right"><button class="btn sm" data-act="stock-adjust" data-id="' + p.id + '">Adjust</button> ' +
        '<button class="btn sm" data-act="product-edit" data-id="' + p.id + '">Edit</button> ' +
        (admin ? '<button class="btn sm ghost-danger" data-act="product-delete" data-id="' + p.id + '">Delete</button>' : '') +
        '</td></tr>').join('') + '</table>'
    : emptyState('box', 'No products found. Add your first product or import a CSV.')) + '</div>';
}
function productFormModal(product) {
  const p = product || { name: '', sku: '', barcode: '', category: '', brand: '', unit: 'pcs',
    costPrice: 0, salePrice: 0, wholesalePrice: 0, stock: 0, minStock: 0, expiry: '', supplierId: '' };
  const suppOpts = '<option value="">— none —</option>' + S.suppliers.map((s) =>
    '<option value="' + s.id + '"' + (p.supplierId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('');
  openModal(modalHead(product ? 'Edit product' : 'Add product') +
  '<form id="product-form"><div class="form-grid">' +
    field('Product name *', inp('name', p.name, 'text', 'required')) +
    field('Category', inp('category', p.category, 'text', 'placeholder="e.g. Grocery"')) +
    field('Brand', inp('brand', p.brand)) +
    field('Unit', '<select name="unit">' + UNITS.map((u) =>
      '<option' + (p.unit === u ? ' selected' : '') + '>' + u + '</option>').join('') + '</select>') +
    field('SKU', inp('sku', p.sku)) +
    field('Barcode (blank = auto-generate)', inp('barcode', p.barcode)) +
    field('Cost price *', inp('costPrice', p.costPrice, 'number', 'min="0" step="any" required')) +
    field('Sale price *', inp('salePrice', p.salePrice, 'number', 'min="0" step="any" required')) +
    field('Wholesale price', inp('wholesalePrice', p.wholesalePrice, 'number', 'min="0" step="any"')) +
    field('Stock quantity', inp('stock', p.stock, 'number', 'step="any"')) +
    field('Minimum stock (low-stock alert)', inp('minStock', p.minStock, 'number', 'min="0" step="any"')) +
    field('Expiry date', inp('expiry', p.expiry, 'date')) +
    field('Supplier', '<select name="supplierId">' + suppOpts + '</select>') +
  '</div><div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
  '<button class="btn primary" type="submit">' + (product ? 'Save changes' : 'Add product') + '</button></div></form>', true);
  $('#product-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if (!d.name) return toast('Product name is required.', true);
    if (num(d.costPrice) < 0 || num(d.salePrice) < 0) return toast('Prices cannot be negative.', true);
    const barcode = d.barcode || C.generateBarcode(S.products);
    const dup = S.products.find((x) => x.id !== (product && product.id) &&
      ((barcode && x.barcode === barcode) || (d.sku && x.sku && x.sku.toLowerCase() === d.sku.toLowerCase())));
    if (dup) return toast('Duplicate barcode/SKU — already used by "' + dup.name + '".', true);
    const data = { name: d.name, category: d.category, brand: d.brand, unit: d.unit, sku: d.sku,
      barcode, costPrice: Math.max(0, num(d.costPrice)), salePrice: Math.max(0, num(d.salePrice)),
      wholesalePrice: Math.max(0, num(d.wholesalePrice)), stock: num(d.stock),
      minStock: Math.max(0, num(d.minStock)), expiry: d.expiry, supplierId: d.supplierId || '' };
    if (product) Object.assign(product, data);
    else S.products.push(Object.assign({ id: C.uid('prod'), createdAt: today() }, data));
    save(); closeModal(); render();
    toast(product ? 'Product updated.' : 'Product added. Barcode: ' + barcode);
  });
}
function barcodeBars(code) {
  /* Real Code 128 (subset B/C) as inline SVG: black bars on white with
     10-module quiet zones, so printed labels scan at the POS. */
  const enc = C.encodeCode128(code);
  const quiet = 10, w = enc.modules.length + quiet * 2, h = 50;
  let rects = '', x = quiet;
  for (let i = 0; i < enc.modules.length; i++) {
    if (enc.modules[i] === '1') {
      let run = 1;
      while (enc.modules[i + run] === '1') run++;
      rects += '<rect x="' + x + '" y="0" width="' + run + '" height="' + h + '" fill="#000"/>';
      x += run; i += run - 1;
    } else x++;
  }
  return '<svg class="barcode-svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" ' +
    'role="img" aria-label="Barcode ' + esc(enc.text) + '">' +
    '<rect x="0" y="0" width="' + w + '" height="' + h + '" fill="#fff"/>' + rects + '</svg>';
}
function labelsModal() {
  if (!S.products.length) return toast('No products to print labels for.', true);
  openModal(modalHead('Barcode labels') +
    '<p class="muted">Print these labels and stick them on products. They are real <b>Code 128</b> barcodes — scanning one at Billing / POS adds the product.</p>' +
    '<div class="labels">' + S.products.map((p) =>
      '<div class="label-card"><b>' + esc(p.name) + '</b><br>' + esc(S.settings.shopName) +
      barcodeBars(p.barcode) + '<div class="small">' + esc(p.barcode) + '</div>' +
      '<b>' + esc(money(p.salePrice)) + '</b></div>').join('') + '</div>' +
    '<div class="modal-foot"><button class="btn" data-act="close-modal">Close</button>' +
    '<button class="btn primary" data-act="print-labels">Print labels</button></div>', true);
}
function stockLogModal() {
  const list = C.filterStockLog(S.stockLog, filters.stockLogQ);
  const fmtWhen = (e) => e.timestamp
    ? new Date(e.timestamp).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    : (e.date || '—');
  openModal(modalHead('Stock adjustment log') +
    '<div class="toolbar"><input class="search-box" style="flex:1" placeholder="Search product, reason or user…" value="' +
      esc(filters.stockLogQ) + '" data-input="stocklog-q">' +
      '<button class="btn" data-act="stock-log-csv">Export CSV</button></div>' +
    (list.length
      ? '<table><tr><th>Date / time</th><th>Product</th><th class="num">Change</th><th class="num">Stock after</th><th>Reason</th><th>By</th></tr>' +
        list.slice(0, 300).map((e) =>
          '<tr><td class="small">' + esc(fmtWhen(e)) + '</td><td><b>' + esc(e.productName || '—') + '</b></td>' +
          '<td class="num ' + (num(e.change) < 0 ? 'red' : 'green') + '"><b>' +
            (num(e.change) > 0 ? '+' : '') + e.change + '</b></td>' +
          '<td class="num">' + (e.stockAfter == null ? '—' : e.stockAfter) + '</td>' +
          '<td>' + esc(e.reason || '—') + '</td><td>' + esc(e.by || e.user || '—') + '</td></tr>').join('') + '</table>' +
        '<p class="muted small">' + list.length + ' adjustment(s)' +
          (filters.stockLogQ ? ' matching "' + esc(filters.stockLogQ) + '"' : '') + ', newest first.</p>'
      : emptyState('box', S.stockLog.length ? 'No adjustments match your search.'
          : 'No stock adjustments yet. Use Adjust on a product to correct stock.')) +
    '<div class="modal-foot"><button class="btn primary" data-act="close-modal">Close</button></div>', true);
}
function importCsvModal() {
  openModal(modalHead('Import products from CSV') +
    '<p>First row must be a header. Columns (only <b>name</b> is required):<br>' +
    '<code>name, sku, barcode, category, brand, unit, costPrice, salePrice, wholesalePrice, stock, minStock, expiry</code></p>' +
    '<p class="muted small">Products with a barcode/SKU that already exists are skipped. Blank barcodes are auto-generated.</p>' +
    '<input type="file" id="csv-file" accept=".csv,text/csv">' +
    '<div class="modal-foot"><button class="btn" data-act="close-modal">Cancel</button>' +
    '<button class="btn primary" data-act="do-import-csv">Import</button></div>');
}

/* ---------- Purchases ---------- */
function viewPurchases(el) {
  const list = S.purchases.slice().reverse();
  el.innerHTML = head('Purchases', 'Stock received from suppliers',
    '<button class="btn primary" data-act="purchase-new">+ New purchase</button>') +
  '<div class="panel">' + (list.length
    ? '<table><tr><th>Purchase</th><th>Date</th><th>Supplier</th><th class="num">Items</th><th class="num">Total</th><th class="num">Paid</th><th class="num">Due</th><th></th></tr>' +
      list.map((p) => '<tr><td><b>' + esc(p.purchaseNo) + '</b></td><td>' + esc(p.date) + '</td><td>' +
        esc(p.supplierName) + '</td><td class="num">' + p.items.length + '</td><td class="num">' + esc(money(p.total)) +
        '</td><td class="num">' + esc(money(p.paid)) + '</td><td class="num">' +
        (p.due > 0 ? '<span class="amber"><b>' + esc(money(p.due)) + '</b></span>' : '—') +
        '</td><td class="right"><button class="btn sm" data-act="view-purchase" data-id="' + p.id + '">View</button></td></tr>').join('') + '</table>'
    : emptyState('truck', 'No purchases yet. Record stock coming in from a supplier.')) + '</div>';
}
function purchaseModal() {
  if (!S.suppliers.length) return toast('Add a supplier first (Suppliers page).', true);
  if (!S.products.length) return toast('Add products first (Inventory page).', true);
  purchaseDraft = { supplierId: S.suppliers[0].id, items: [], paid: '' };
  renderPurchaseModal();
}
function renderPurchaseModal() {
  const d = purchaseDraft;
  const total = round2(d.items.reduce((a, it) => a + it.qty * it.cost, 0));
  openModal(modalHead('New purchase') +
  '<div class="form-grid">' +
    field('Supplier', '<select id="pur-supplier">' + S.suppliers.map((s) =>
      '<option value="' + s.id + '"' + (d.supplierId === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select>') +
    field('Add product', '<select id="pur-product">' + S.products.map((p) =>
      '<option value="' + p.id + '">' + esc(p.name) + ' (stock ' + p.stock + ')</option>').join('') + '</select>') +
    field('Quantity', '<input id="pur-qty" type="number" min="0" step="any" value="1">') +
    field('Cost per unit', '<input id="pur-cost" type="number" min="0" step="any" value="' +
      (S.products[0] ? S.products[0].costPrice : 0) + '">') +
  '</div>' +
  '<button class="btn" data-act="purchase-add-item">+ Add item to purchase</button>' +
  (d.items.length
    ? '<table style="margin-top:14px"><tr><th>Product</th><th class="num">Qty</th><th class="num">Cost</th><th class="num">Amount</th><th></th></tr>' +
      d.items.map((it, i) => '<tr><td>' + esc(it.name) + '</td><td class="num">' + it.qty +
        '</td><td class="num">' + esc(money(it.cost)) + '</td><td class="num">' + esc(money(round2(it.qty * it.cost))) +
        '</td><td class="right"><button class="btn sm ghost-danger" data-act="purchase-remove-item" data-i="' + i + '">Remove</button></td></tr>').join('') +
      '<tr><td colspan="3"><b>Total</b></td><td class="num"><b>' + esc(money(total)) + '</b></td><td></td></tr></table>'
    : '<p class="muted" style="margin-top:14px">No items yet — add products above.</p>') +
  '<div class="field" style="margin-top:14px"><label>Amount paid now (rest becomes supplier payable)</label>' +
    '<input id="pur-paid" type="number" min="0" step="any" value="' + esc(d.paid) + '" placeholder="' + total + '"></div>' +
  '<div class="modal-foot"><button class="btn" data-act="close-modal">Cancel</button>' +
  '<button class="btn primary" data-act="purchase-save" ' + (d.items.length ? '' : 'disabled') + '>Save purchase & update stock</button></div>', true);
  $('#pur-product').addEventListener('change', (e) => {
    const p = byId(S.products, e.target.value);
    if (p) $('#pur-cost').value = p.costPrice;
  });
  $('#pur-supplier').addEventListener('change', (e) => { purchaseDraft.supplierId = e.target.value; });
  $('#pur-paid').addEventListener('input', (e) => { purchaseDraft.paid = e.target.value; });
}

/* ---------- Customers & Suppliers ---------- */
function partyLedger(kind, party) {
  const rows = [];
  if (num(party.openingBalance)) rows.push({ date: '—', desc: 'Opening balance', debit: num(party.openingBalance), credit: 0 });
  if (kind === 'customer') {
    S.sales.filter((s) => s.customerId === party.id && s.status !== 'void').forEach((s) => {
      const due = round2(num(s.total) - num(s.paid));
      if (due !== 0) rows.push({ date: s.date, desc: 'Sale ' + s.invoiceNo + ' (total ' + money(s.total) + ', paid ' + money(s.paid) + ')', debit: due, credit: 0 });
    });
    S.returns.filter((r) => r.customerId === party.id && num(r.creditAmount)).forEach((r) =>
      rows.push({ date: r.date, desc: 'Return ' + r.returnNo + ' adjusted', debit: 0, credit: num(r.creditAmount) }));
    S.customerPayments.filter((p) => p.customerId === party.id).forEach((p) =>
      rows.push({ date: p.date, desc: 'Payment received' + (p.note ? ' — ' + p.note : ''), debit: 0, credit: num(p.amount) }));
  } else {
    S.purchases.filter((p) => p.supplierId === party.id).forEach((p) => {
      const due = round2(num(p.total) - num(p.paid));
      if (due !== 0) rows.push({ date: p.date, desc: 'Purchase ' + p.purchaseNo + ' (total ' + money(p.total) + ', paid ' + money(p.paid) + ')', debit: due, credit: 0 });
    });
    S.supplierPayments.filter((p) => p.supplierId === party.id).forEach((p) =>
      rows.push({ date: p.date, desc: 'Payment made' + (p.note ? ' — ' + p.note : ''), debit: 0, credit: num(p.amount) }));
  }
  rows.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  let bal = 0;
  rows.forEach((r) => { bal = round2(bal + r.debit - r.credit); r.balance = bal; });
  return rows;
}
function partyView(el, kind) {
  const isCust = kind === 'customer';
  const arr = isCust ? S.customers : S.suppliers;
  const q = (isCust ? filters.custQ : filters.suppQ).trim().toLowerCase();
  const balFn = isCust ? custBal : suppBal;
  const list = arr.filter((p) => !q || p.name.toLowerCase().includes(q) || String(p.phone || '').includes(q))
    .slice().sort((a, b) => balFn(b) - balFn(a));
  const totalBal = round2(arr.reduce((a, p) => a + Math.max(0, balFn(p)), 0));
  el.innerHTML = head(isCust ? 'Customers / Udhaar' : 'Suppliers',
    arr.length + (isCust ? ' customer(s) · total udhaar ' : ' supplier(s) · total payable ') + money(totalBal),
    '<input class="search-box" placeholder="Search name or phone…" value="' + esc(isCust ? filters.custQ : filters.suppQ) +
      '" data-input="' + (isCust ? 'cust-q' : 'supp-q') + '">' +
    '<button class="btn primary" data-act="party-new" data-kind="' + kind + '">+ Add ' + kind + '</button>') +
  '<div class="panel">' + (list.length
    ? '<table><tr><th>Name</th><th>Phone</th><th class="num">' + (isCust ? 'Udhaar balance' : 'Payable balance') + '</th><th></th></tr>' +
      list.map((p) => { const b = balFn(p); return '<tr><td><b>' + esc(p.name) + '</b>' +
        (p.address ? '<br><span class="muted small">' + esc(p.address) + '</span>' : '') +
        '</td><td>' + esc(p.phone || '—') + '</td><td class="num">' +
        (b > 0 ? '<span class="amber"><b>' + esc(money(b)) + '</b></span>'
          : b < 0 ? '<span class="green">' + esc(money(b)) + ' (advance)</span>' : esc(money(0))) +
        '</td><td class="right">' +
        '<button class="btn sm" data-act="party-ledger" data-kind="' + kind + '" data-id="' + p.id + '">Ledger</button> ' +
        '<button class="btn sm" data-act="party-pay" data-kind="' + kind + '" data-id="' + p.id + '">' +
          (isCust ? 'Receive payment' : 'Pay supplier') + '</button> ' +
        '<button class="btn sm" data-act="party-edit" data-kind="' + kind + '" data-id="' + p.id + '">Edit</button> ' +
        '<button class="btn sm ghost-danger" data-act="party-delete" data-kind="' + kind + '" data-id="' + p.id + '">Delete</button>' +
        '</td></tr>'; }).join('') + '</table>'
    : emptyState(isCust ? 'users' : 'factory', 'No ' + kind + 's yet. Add your first one.')) + '</div>';
}
function viewCustomers(el) { partyView(el, 'customer'); }
function viewSuppliers(el) { partyView(el, 'supplier'); }
function partyFormModal(kind, party) {
  const p = party || { name: '', phone: '', address: '', openingBalance: 0 };
  openModal(modalHead((party ? 'Edit ' : 'Add ') + kind) +
  '<form id="party-form">' +
    field('Name *', inp('name', p.name, 'text', 'required')) +
    '<div class="form-grid">' +
      field('Phone', inp('phone', p.phone, 'tel')) +
      field(kind === 'customer' ? 'Opening udhaar balance' : 'Opening payable balance',
        inp('openingBalance', p.openingBalance, 'number', 'step="any"')) +
    '</div>' + field('Address', inp('address', p.address)) +
    '<div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
    '<button class="btn primary" type="submit">Save</button></div></form>');
  $('#party-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if (!d.name) return toast('Name is required.', true);
    const data = { name: d.name, phone: d.phone, address: d.address, openingBalance: num(d.openingBalance) };
    const arr = kind === 'customer' ? S.customers : S.suppliers;
    if (party) Object.assign(party, data);
    else arr.push(Object.assign({ id: C.uid(kind) }, data));
    save(); closeModal(); render(); toast(kind + ' saved.');
  });
}
function partyLedgerModal(kind, party) {
  const rows = partyLedger(kind, party);
  const bal = kind === 'customer' ? custBal(party) : suppBal(party);
  openModal(modalHead((kind === 'customer' ? 'Udhaar ledger — ' : 'Payable ledger — ') + party.name) +
    '<p class="muted">' + esc(party.phone || '') + ' · Current balance: <b>' + esc(money(bal)) + '</b></p>' +
    (rows.length
      ? '<table><tr><th>Date</th><th>Detail</th><th class="num">Debit</th><th class="num">Credit</th><th class="num">Balance</th></tr>' +
        rows.map((r) => '<tr><td>' + esc(r.date) + '</td><td>' + esc(r.desc) +
          '</td><td class="num">' + (r.debit ? esc(money(r.debit)) : '—') +
          '</td><td class="num">' + (r.credit ? esc(money(r.credit)) : '—') +
          '</td><td class="num"><b>' + esc(money(r.balance)) + '</b></td></tr>').join('') + '</table>'
      : emptyState('book', 'No transactions yet.')) +
    '<div class="modal-foot"><button class="btn" data-act="party-statement" data-kind="' + kind + '" data-id="' + party.id + '">Print statement</button>' +
    '<button class="btn primary" data-act="close-modal">Close</button></div>', true);
}
function partyPayModal(kind, party) {
  const bal = kind === 'customer' ? custBal(party) : suppBal(party);
  openModal(modalHead((kind === 'customer' ? 'Receive payment from ' : 'Pay ') + party.name) +
    '<p class="muted">Current balance: <b>' + esc(money(bal)) + '</b></p>' +
    '<form id="pay-form">' +
    field('Amount *', inp('amount', bal > 0 ? bal : '', 'number', 'min="0.01" step="any" required')) +
    field('Date', inp('date', today(), 'date')) +
    field('Note', inp('note', '', 'text', 'placeholder="e.g. Cash / bank transfer"')) +
    '<div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
    '<button class="btn primary" type="submit">Save payment</button></div></form>');
  $('#pay-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if (num(d.amount) <= 0) return toast('Enter an amount more than 0.', true);
    const rec = { id: C.uid('pay'), date: d.date || today(), amount: round2(num(d.amount)), note: d.note };
    if (kind === 'customer') { rec.customerId = party.id; S.customerPayments.push(rec); }
    else { rec.supplierId = party.id; S.supplierPayments.push(rec); }
    save(); closeModal(); render(); toast('Payment saved.');
  });
}

/* ---------- Expenses ---------- */
const EXPENSE_CATS = ['Rent', 'Electricity', 'Gas', 'Internet', 'Salary', 'Transport', 'Packing', 'Repair', 'Marketing', 'Miscellaneous'];
function viewExpenses(el) {
  const monthStart = today().slice(0, 8) + '01';
  const monthTotal = round2(S.expenses.filter((e) => e.date >= monthStart)
    .reduce((a, e) => a + num(e.amount), 0));
  const list = S.expenses.slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  el.innerHTML = head('Expenses', 'This month: ' + money(monthTotal),
    '<button class="btn primary" data-act="expense-new">+ Add expense</button>') +
  '<div class="panel">' + (list.length
    ? '<table><tr><th>Date</th><th>Category</th><th>Note</th><th class="num">Amount</th><th></th></tr>' +
      list.map((e) => '<tr><td>' + esc(e.date) + '</td><td><span class="badge teal">' + esc(e.category) +
        '</span></td><td>' + esc(e.note || '—') + '</td><td class="num">' + esc(money(e.amount)) +
        '</td><td class="right"><button class="btn sm" data-act="expense-edit" data-id="' + e.id + '">Edit</button> ' +
        '<button class="btn sm ghost-danger" data-act="expense-delete" data-id="' + e.id + '">Delete</button></td></tr>').join('') + '</table>'
    : emptyState('wallet', 'No expenses recorded yet.')) + '</div>';
}
function expenseFormModal(expense) {
  const e0 = expense || { date: today(), category: 'Miscellaneous', amount: '', note: '' };
  openModal(modalHead(expense ? 'Edit expense' : 'Add expense') +
  '<form id="expense-form"><div class="form-grid">' +
    field('Date', inp('date', e0.date, 'date', 'required')) +
    field('Category', '<select name="category">' + EXPENSE_CATS.map((c) =>
      '<option' + (e0.category === c ? ' selected' : '') + '>' + c + '</option>').join('') + '</select>') +
    field('Amount *', inp('amount', e0.amount, 'number', 'min="0.01" step="any" required')) +
    field('Note', inp('note', e0.note)) +
  '</div><div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
  '<button class="btn primary" type="submit">Save expense</button></div></form>');
  $('#expense-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if (num(d.amount) <= 0) return toast('Amount must be more than 0.', true);
    const data = { date: d.date || today(), category: d.category, amount: round2(num(d.amount)), note: d.note };
    if (expense) Object.assign(expense, data);
    else S.expenses.push(Object.assign({ id: C.uid('exp') }, data));
    save(); closeModal(); render(); toast('Expense saved.');
  });
}

/* ---------- Reports ---------- */
function reportRange() {
  const t = today();
  if (filters.reportRange === 'today') return [t, t];
  if (filters.reportRange === 'week') {
    const d = new Date(); d.setDate(d.getDate() - 6);
    return [C.todayStr(d), t];
  }
  if (filters.reportRange === 'custom' && filters.reportFrom && filters.reportTo)
    return [filters.reportFrom, filters.reportTo];
  return [t.slice(0, 8) + '01', t];
}
function viewReports(el) {
  const [from, to] = reportRange();
  const r = C.aggregateReports(S, from, to);
  const stock = C.stockValue(S.products);
  const admin = isAdmin();
  const row = (label, value, bold) => '<tr><td>' + (bold ? '<b>' + esc(label) + '</b>' : esc(label)) +
    '</td><td class="num">' + (bold ? '<b>' + esc(value) + '</b>' : esc(value)) + '</td></tr>';
  el.innerHTML = head('Reports', from + ' to ' + to,
    '<select class="inline" data-change="report-range">' +
      [['today', 'Today'], ['week', 'Last 7 days'], ['month', 'This month'], ['custom', 'Custom range']]
        .map(([v, l]) => '<option value="' + v + '"' + (filters.reportRange === v ? ' selected' : '') + '>' + l + '</option>').join('') +
    '</select>' +
    (filters.reportRange === 'custom'
      ? '<input type="date" class="inline" value="' + esc(filters.reportFrom) + '" data-change="report-from">' +
        '<input type="date" class="inline" value="' + esc(filters.reportTo) + '" data-change="report-to">' : '') +
    '<button class="btn" data-act="report-csv">Export CSV</button>' +
    '<button class="btn primary" data-act="report-print">Print report</button>') +
  '<div class="grid2"><div class="panel"><h2>Profit summary</h2><table>' +
    row('Sales (' + r.salesCount + ' invoices)', money(r.salesTotal)) +
    row('Sales returns', '−' + money(r.returnsTotal)) +
    row('Net sales', money(r.netSales), true) +
    (admin ? row('Cost of goods sold', money(r.cogs)) + row('Gross profit', money(r.grossProfit), true) : '') +
    row('Expenses', money(r.expensesTotal)) +
    (admin ? row('Net profit', money(r.netProfit), true) : '') +
    row('Purchases (' + r.purchasesCount + ')', money(r.purchasesTotal)) +
    row('Tax collected', money(r.taxCollected)) +
    row('Discount given', money(r.discountGiven)) +
  '</table></div>' +
  '<div class="panel"><h2>Payment methods</h2>' +
    (Object.keys(r.byMethod).length ? '<table>' +
      Object.entries(r.byMethod).map(([m, v]) => row(m, money(v))).join('') + '</table>'
      : emptyState('card', 'No sales in this period.')) +
    '<h2 style="margin-top:18px">Stock valuation</h2><table>' +
    row('Products', String(stock.productCount)) + row('Total units', String(stock.units)) +
    row('Value at cost', money(stock.costValue), true) + row('Value at sale price', money(stock.saleValue)) +
    '</table></div></div>' +
  '<div class="grid2"><div class="panel"><h2>Top 10 products</h2>' +
    (r.topProducts.length ? '<table><tr><th>Product</th><th class="num">Qty sold</th><th class="num">Amount</th></tr>' +
      r.topProducts.map((p) => '<tr><td>' + esc(p.name) + '</td><td class="num">' + p.qty +
        '</td><td class="num">' + esc(money(p.amount)) + '</td></tr>').join('') + '</table>'
      : emptyState('box', 'No product sales in this period.')) + '</div>' +
  '<div class="panel"><h2>Category sales</h2>' +
    (Object.keys(r.byCategory).length ? '<table>' +
      Object.entries(r.byCategory).sort((a, b) => b[1] - a[1]).map(([c, v]) => row(c, money(v))).join('') + '</table>'
      : emptyState('tag', 'No category sales in this period.')) + '</div></div>' +
  '<div class="grid2"><div class="panel"><h2>Customer udhaar balances</h2>' +
    (S.customers.length ? '<table><tr><th>Customer</th><th class="num">Balance</th></tr>' +
      S.customers.slice().sort((a, b) => custBal(b) - custBal(a))
        .map((c) => row(c.name, money(custBal(c)))).join('') + '</table>'
      : emptyState('users', 'No customers yet.')) +
    '<button class="btn sm" style="margin-top:10px" data-act="balances-csv" data-kind="customer">Export CSV</button></div>' +
  '<div class="panel"><h2>Supplier payable balances</h2>' +
    (S.suppliers.length ? '<table><tr><th>Supplier</th><th class="num">Balance</th></tr>' +
      S.suppliers.slice().sort((a, b) => suppBal(b) - suppBal(a))
        .map((s) => row(s.name, money(suppBal(s)))).join('') + '</table>'
      : emptyState('factory', 'No suppliers yet.')) +
    '<button class="btn sm" style="margin-top:10px" data-act="balances-csv" data-kind="supplier">Export CSV</button></div></div>';
}

/* ---------- Users & Settings ---------- */
function viewUsers(el) {
  el.innerHTML = head('Users & Roles', 'Admin has full access. Cashier cannot open Settings/Users, delete products, void sales, or see profit figures.',
    '<button class="btn primary" data-act="user-new">+ Add user</button>') +
  '<div class="panel">' +
    '<label class="checkline" style="margin-bottom:14px"><input type="checkbox" data-change="login-lock"' +
      (S.settings.loginLock ? ' checked' : '') + '> Enable login lock at app start</label>' +
    (S.users.length
      ? '<table><tr><th>Name</th><th>Role</th><th></th></tr>' +
        S.users.map((u) => '<tr><td><b>' + esc(u.name) + '</b></td><td><span class="badge ' +
          (u.role === 'Admin' ? 'teal' : 'grey') + '">' + esc(u.role) + '</span></td>' +
          '<td class="right"><button class="btn sm" data-act="user-pin" data-id="' + u.id + '">Change PIN</button> ' +
          '<button class="btn sm ghost-danger" data-act="user-delete" data-id="' + u.id + '">Delete</button></td></tr>').join('') + '</table>'
      : emptyState('lock', 'No users yet. Add an Admin user, then enable the login lock.')) +
  '</div>' +
  recoveryPanelHtml();
}
function recoveryPanelHtml() {
  const hasAdmin = S.users.some((u) => u.role === 'Admin');
  const set = !!S.settings.recoveryHash;
  return '<div class="panel"><h2>Login recovery code</h2>' +
    '<p class="muted">If the Admin forgets the PIN, the recovery code resets it from ' +
    'the login screen (<b>Forgot PIN?</b>). Only a secure hash of the code is stored; ' +
    'the code itself is shown once when created. A Cashier who forgets their PIN ' +
    'asks the Admin to reset it with <b>Change PIN</b> above.</p>' +
    '<p>Recovery code: ' +
      (set
        ? '<span class="badge green">Set</span> <span class="muted">created ' +
          esc(fmtWhen(S.settings.recoveryCreatedAt)) + '</span>'
        : '<span class="badge amber">Not set</span>' +
          (S.settings.loginLock
            ? ' <span class="muted">— create one now, before a PIN is forgotten.</span>' : '')) +
    '</p>' +
    '<button class="btn' + (set ? '' : ' primary') + '" data-act="recovery-generate"' +
      (hasAdmin ? '' : ' disabled') + '>' +
      (set ? 'Generate new recovery code' : 'Create recovery code') + '</button>' +
    (hasAdmin ? '' : ' <span class="muted">Add an Admin user first.</span>') +
  '</div>';
}
function userFormModal() {
  openModal(modalHead('Add user') +
  '<form id="user-form">' +
    field('Name *', inp('name', '', 'text', 'required')) +
    field('Role', '<select name="role"><option>Cashier</option><option>Admin</option></select>') +
    field('PIN (4+ digits) *', inp('pin', '', 'password', 'required inputmode="numeric"')) +
    '<div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
    '<button class="btn primary" type="submit">Add user</button></div></form>');
  $('#user-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if (!d.name || String(d.pin).length < 4) return toast('Name and a 4+ digit PIN are required.', true);
    S.users.push({ id: C.uid('user'), name: d.name, role: d.role, pinHash: await hashPin(d.pin) });
    save(); closeModal(); render(); toast('User added.');
  });
}
function fmtWhen(iso) {
  return iso ? new Date(iso).toLocaleString() : 'Never';
}
function dataSafetyHtml() {
  const b = backupStatus;
  const folder = b && b.folder ? b.folder : null;
  const status = b && b.lastExternalStatus;
  const local = b && b.local;
  let statusBadge = '<span class="badge grey">Not set up</span>';
  if (folder && status && status.ok) statusBadge = '<span class="badge green">OK</span>';
  else if (folder && status && !status.ok) statusBadge = '<span class="badge red">Failed</span>';
  else if (folder) statusBadge = '<span class="badge amber">Waiting for first backup</span>';
  return '<div class="panel" id="data-safety"><h2>Data safety — lifetime backup</h2>' +
    '<p class="muted">Choose a <b>Google Drive</b>, <b>OneDrive</b> or <b>USB</b> folder once. ' +
    'Every day the app automatically copies your backup there (<b>afzal-shop-latest.json</b> plus ' +
    'dated copies, last 30 kept). If this PC is lost or damaged, install the app on any PC and ' +
    '<b>Import backup</b> from that folder — your full shop data comes back, any time.</p>' +
    '<p class="small"><b>Backup folder:</b> ' +
      (folder ? esc(folder) + (b.exists ? '' : ' <span class="red">(not found — drive unplugged?)</span>')
        : '<span class="muted">Not set</span>') + '<br>' +
    '<b>Last backup-folder copy:</b> ' + esc(fmtWhen(b && b.lastExternalBackupAt)) + ' ' + statusBadge +
      (status && !status.ok && status.error
        ? '<br><span class="red small">' + esc(status.error) + '</span>' : '') + '<br>' +
    '<b>Local auto-backups (this PC):</b> ' +
      (local && local.count
        ? local.count + ' file(s), latest ' + esc(local.latest.name) +
          ' (' + esc(fmtWhen(local.latest.modified)) + '), last 30 days kept'
        : 'none yet — created when data is saved') + '<br>' +
    '<b>Last manual export:</b> ' +
      esc(fmtWhen((b && b.lastExportAt) || S.settings.lastExportAt || null)) + '</p>' +
    '<div class="toolbar">' +
      '<button class="btn primary" data-act="backup-choose-folder">' +
        (folder ? 'Change backup folder' : 'Choose backup folder') + '</button>' +
      (folder ? '<button class="btn" data-act="backup-now">Backup now</button>' +
        '<button class="btn ghost-danger" data-act="backup-clear-folder">Remove folder</button>' : '') +
    '</div>' +
    '<div class="toolbar"><button class="btn" data-act="backup-export">Export backup</button>' +
    '<button class="btn" data-act="backup-export-encrypted">Export encrypted backup</button>' +
    '<button class="btn" data-act="backup-import">Import backup</button></div>' +
    '<p class="muted small">Folder copies are plain backup files inside your own Drive/USB folder, ' +
    'protected by your Google/Microsoft account — keep that account password safe. ' +
    'For extra protection, <b>Export encrypted backup</b> locks a copy with a password only you know ' +
    '(the password is never stored; without it the file cannot be opened).</p></div>';
}
function viewSettings(el) {
  const s = S.settings;
  el.innerHTML = head('Settings', 'Shop details, receipt, backup and data tools') +
  '<div class="grid2"><div class="panel"><h2>Shop settings</h2>' +
  '<form id="settings-form"><div class="form-grid">' +
    field('Shop name *', inp('shopName', s.shopName, 'text', 'required')) +
    field('Owner name', inp('owner', s.owner)) +
    field('Phone', inp('phone', s.phone, 'tel')) +
    field('Currency symbol', inp('currency', s.currency)) +
  '</div>' + field('Address', inp('address', s.address)) +
  '<div class="form-grid">' +
    field('Tax %', inp('taxPercent', s.taxPercent, 'number', 'min="0" step="0.01"')) +
    field('Receipt paper', '<select name="paperSize">' +
      '<option value="80mm"' + (s.paperSize === '80mm' ? ' selected' : '') + '>80mm thermal</option>' +
      '<option value="A4"' + (s.paperSize === 'A4' ? ' selected' : '') + '>A4</option></select>') +
  '</div>' + field('Receipt footer', inp('receiptFooter', s.receiptFooter)) +
  field('Theme', '<select name="theme">' +
    THEMES.map(([key, , label]) => '<option value="' + key + '"' +
      ((s.theme || 'light') === key ? ' selected' : '') + '>' + label + '</option>').join('') + '</select>') +
  '<div class="field"><label class="checkline"><input type="checkbox" name="allowNegativeStock"' +
    (s.allowNegativeStock ? ' checked' : '') + '> Allow selling more than available stock</label></div>' +
  '<button class="btn primary" type="submit">Save settings</button></form></div>' +
  '<div>' + dataSafetyHtml() +
  '<div class="panel"><h2>Data tools</h2>' +
    '<div class="toolbar"><button class="btn" data-act="demo-data">Load demo data</button>' +
    '<button class="btn ghost-danger" data-act="reset-data">Reset all data</button></div>' +
    '<p class="muted small">Demo data adds sample products, customers and a supplier so you can explore. ' +
    'Reset removes everything and starts fresh.</p></div>' +
  '<div class="panel"><h2>About</h2><p><b>Afzal Shop Manager</b> v1.0.1<br>' +
    '<span class="muted">Billing, inventory, udhaar, purchases, expenses and reports — all features enabled, fully offline.</span></p></div>' +
  '</div></div>';
  $('#settings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = formData(e.target);
    if (!d.shopName) return toast('Shop name is required.', true);
    Object.assign(S.settings, { shopName: d.shopName, owner: d.owner, phone: d.phone,
      address: d.address, currency: d.currency || 'Rs.', taxPercent: Math.max(0, num(d.taxPercent)),
      paperSize: d.paperSize, receiptFooter: d.receiptFooter,
      allowNegativeStock: !!d.allowNegativeStock, theme: d.theme || 'light' });
    save(); render(); toast('Settings saved.');
  });
  /* Refresh backup status in place (no full re-render, so unsaved
     shop-settings edits are not lost). */
  refreshBackupStatus().then(() => {
    const panel = $('#data-safety');
    if (panel && page === 'settings') panel.outerHTML = dataSafetyHtml();
  });
}

/* ---------- Demo data ---------- */
function loadDemoData() {
  const sup = { id: C.uid('supplier'), name: 'Demo Distributor', phone: '', address: 'Main Bazaar', openingBalance: 0 };
  const cust = { id: C.uid('customer'), name: 'Demo Customer', phone: '', address: '', openingBalance: 500 };
  S.suppliers.push(sup); S.customers.push(cust);
  const items = [
    ['Basmati Rice 5kg', 'Grocery', 1050, 1250, 40, 5], ['Cooking Oil 1L', 'Grocery', 520, 610, 60, 10],
    ['Sugar 1kg', 'Grocery', 145, 170, 8, 10], ['Tea 200g', 'Grocery', 380, 450, 25, 5],
    ['Milk 1L', 'Dairy', 180, 210, 30, 8], ['Eggs (dozen)', 'Dairy', 320, 380, 20, 5],
    ['Soap Bar', 'Household', 90, 120, 80, 15], ['Shampoo 200ml', 'Household', 340, 420, 3, 5],
    ['Biscuits Pack', 'Snacks', 55, 80, 120, 20], ['Cold Drink 1.5L', 'Beverages', 140, 180, 36, 10]
  ];
  items.forEach(([name, category, cost, sale, stock, minStock], i) => {
    S.products.push({ id: C.uid('prod'), name, category, brand: '', unit: 'pcs',
      sku: 'DEMO-' + (i + 1), barcode: C.generateBarcode(S.products),
      costPrice: cost, salePrice: sale, wholesalePrice: round2(sale * 0.95),
      stock, minStock, expiry: i === 4 ? C.todayStr(new Date(Date.now() + 5 * 86400000)) : '',
      supplierId: sup.id, createdAt: today() });
  });
  S.expenses.push({ id: C.uid('exp'), date: today(), category: 'Electricity', amount: 3500, note: 'Demo bill' });
  const demoRice = S.products.find((p) => p.name === 'Basmati Rice 5kg');
  const demoSugar = S.products.find((p) => p.name === 'Sugar 1kg');
  if (demoRice) S.stockLog.push({ id: C.uid('log'), date: today(),
    timestamp: new Date(Date.now() - 86400000).toISOString(), productId: demoRice.id,
    productName: demoRice.name, change: 10, stockAfter: demoRice.stock,
    reason: 'Demo recount', by: 'Admin', user: 'Admin' });
  if (demoSugar) S.stockLog.push({ id: C.uid('log'), date: today(),
    timestamp: new Date().toISOString(), productId: demoSugar.id,
    productName: demoSugar.name, change: -2, stockAfter: demoSugar.stock,
    reason: 'Demo damaged packets', by: 'Admin', user: 'Admin' });
}

/* ---------- Global actions ---------- */
const ACTIONS = {
  'nav': (el) => {
    page = el.dataset.page;
    render();
    if (page === 'dashboard') {
      refreshBackupStatus().then(() => { if (page === 'dashboard') render(); });
    }
  },
  'set-theme': (el) => { S.settings.theme = el.dataset.theme; applyTheme(); save(); render(); },
  'toggle-sidebar': () => { S.settings.sidebarCollapsed = !S.settings.sidebarCollapsed; save(); render(); },
  'logout': () => { sessionUser = null; cart = []; render(); },
  'forgot-pin': () => renderForgotPin(),
  'back-to-login': () => renderLogin(),
  'recovery-copy': async () => {
    const el = $('#recovery-code-text');
    if (!el) return;
    try {
      await navigator.clipboard.writeText(el.textContent.trim());
      toast('Recovery code copied. Save it somewhere safe.');
    } catch (e) {
      toast('Copy failed — write the code down carefully.', true);
    }
  },
  'recovery-saved': () => {
    const check = $('#recovery-saved-check');
    if (!check || !check.checked) return toast('Tick "I have saved this code" first.', true);
    recoveryModalOpen = false;
    const cb = recoveryDoneCb; recoveryDoneCb = null;
    closeModal(); render();
    if (cb) cb();
  },
  'recovery-generate': () => {
    if (!S.users.some((u) => u.role === 'Admin'))
      return toast('Add an Admin user first, then create a recovery code.', true);
    const make = async () => {
      const code = await generateRecoveryCode();
      render();
      showRecoveryCodeModal(code);
    };
    if (S.settings.recoveryHash) {
      confirmDialog('Generate a new recovery code?',
        'The old recovery code will stop working immediately. Make sure you save the new one.',
        'Generate new code', make);
    } else make();
  },
  'recovery-banner-dismiss': () => {
    S.settings.recoveryBannerDismissedOn = today();
    save(); render();
  },
  'close-modal': () => {
    if (recoveryModalOpen) return toast('Save the recovery code first, then tick the box.', true);
    closeModal();
  },
  'modal-back': (el, e) => {
    if (e.target !== el) return;
    if (recoveryModalOpen) return toast('Save the recovery code first, then tick the box.', true);
    closeModal();
  },
  'confirm-yes': () => { const cb = confirmCb; confirmCb = null; closeModal(); if (cb) cb(); },

  /* Print preview */
  'print-now': () => { if (printPreview) window.print(); },
  'print-pdf': async () => {
    if (!printPreview) return;
    if (!window.shopApi || !window.shopApi.savePdf)
      return toast('Save as PDF is available in the desktop app.', true);
    try {
      const result = await window.shopApi.savePdf(
        printPreview.html, printPreview.title, printPreview.narrow);
      if (result && !result.canceled) toast('PDF saved: ' + result.filePath);
    } catch (e) { toast('Could not save PDF: ' + e.message, true); }
  },

  /* POS */
  'pos-add': (el) => { const p = byId(S.products, el.dataset.id); if (p) addToCart(p); },
  'pos-mode': (el) => {
    const mode = el.dataset.mode === 'wholesale' ? 'wholesale' : 'retail';
    if (mode === pos.priceMode) return;
    pos.priceMode = mode;
    S.settings.priceMode = mode;
    C.repriceCart(cart, S.products, mode);
    save(); render();
    toast(mode === 'wholesale' ? 'Wholesale prices on.' : 'Retail prices on.');
  },
  'qty-inc': (el) => { cart[+el.dataset.i].qty = round2(cart[+el.dataset.i].qty + 1); renderCart(); },
  'qty-dec': (el) => {
    const l = cart[+el.dataset.i];
    l.qty = round2(l.qty - 1);
    if (l.qty <= 0) cart.splice(+el.dataset.i, 1);
    renderCart();
  },
  'line-remove': (el) => { cart.splice(+el.dataset.i, 1); renderCart(); },
  'clear-cart': () => { cart = []; pos.discount = 0; pos.paid = ''; renderCart(); },
  'complete-sale': () => completeSale(),
  'hold-bill': () => {
    if (!cart.length) return toast('Cart is empty — nothing to hold.', true);
    S.heldBills.push({ id: C.uid('held'), date: today(),
      time: new Date().toTimeString().slice(0, 5), items: cart,
      customerId: pos.customerId, discount: pos.discount, method: pos.method, priceMode: pos.priceMode,
      total: cartTotalsNow().total });
    cart = []; pos.discount = 0; pos.paid = ''; pos.customerId = '';
    save(); render(); toast('Bill held. Resume it from "Held bills".');
  },
  'held-list': () => {
    openModal(modalHead('Held bills') + (S.heldBills.length
      ? '<table><tr><th>Time</th><th class="num">Items</th><th class="num">Total</th><th></th></tr>' +
        S.heldBills.map((h) => '<tr><td>' + esc(h.date) + ' ' + esc(h.time) + '</td><td class="num">' +
          h.items.length + '</td><td class="num">' + esc(money(h.total)) +
          '</td><td class="right"><button class="btn sm primary" data-act="held-resume" data-id="' + h.id + '">Resume</button> ' +
          '<button class="btn sm ghost-danger" data-act="held-delete" data-id="' + h.id + '">Delete</button></td></tr>').join('') + '</table>'
      : emptyState('receipt', 'No held bills.')) +
      '<div class="modal-foot"><button class="btn" data-act="close-modal">Close</button></div>');
  },
  'held-resume': (el) => {
    const h = byId(S.heldBills, el.dataset.id);
    if (!h) return;
    cart = h.items; pos.customerId = h.customerId || ''; pos.discount = h.discount || 0;
    pos.priceMode = h.priceMode === 'wholesale' ? 'wholesale' : 'retail';
    S.settings.priceMode = pos.priceMode;
    pos.method = h.method || 'Cash'; pos.paid = '';
    S.heldBills = S.heldBills.filter((x) => x.id !== h.id);
    save(); closeModal(); page = 'pos'; render();
  },
  'held-delete': (el) => {
    S.heldBills = S.heldBills.filter((x) => x.id !== el.dataset.id);
    save(); ACTIONS['held-list'](); render();
  },

  /* Sales */
  'view-sale': (el) => { const s = byId(S.sales, el.dataset.id); if (s) viewSaleModal(s); },
  'print-sale': (el) => { const s = byId(S.sales, el.dataset.id); if (s) printReceipt(s); },
  'return-sale': (el) => { const s = byId(S.sales, el.dataset.id); if (s) returnSaleModal(s); },
  'void-sale': (el) => {
    const s = byId(S.sales, el.dataset.id);
    if (!s) return;
    if (!isAdmin()) return toast('Only Admin can void a sale.', true);
    confirmDialog('Void invoice ' + s.invoiceNo + '?',
      'Stock will be restocked and the sale excluded from reports and udhaar. This cannot be undone.',
      'Void sale', () => {
        s.status = 'void';
        C.restock(S.products, s.items);
        save(); render(); toast('Invoice ' + s.invoiceNo + ' voided and stock restocked.');
      });
  },

  /* Products */
  'product-new': () => productFormModal(null),
  'product-edit': (el) => productFormModal(byId(S.products, el.dataset.id)),
  'product-delete': (el) => {
    if (!isAdmin()) return toast('Only Admin can delete products.', true);
    const p = byId(S.products, el.dataset.id);
    confirmDialog('Delete product?', '"' + p.name + '" will be removed from inventory. Past invoices keep their record.',
      'Delete', () => {
        S.products = S.products.filter((x) => x.id !== p.id);
        save(); render(); toast('Product deleted.');
      });
  },
  'stock-adjust': (el) => {
    const p = byId(S.products, el.dataset.id);
    openModal(modalHead('Adjust stock — ' + p.name) +
      '<p class="muted">Current stock: <b>' + p.stock + ' ' + esc(p.unit) + '</b>. ' +
      'Use a positive number to add, negative to remove (damage, expiry, counting correction).</p>' +
      '<form id="adjust-form">' +
      field('Change quantity (+ / −) *', inp('change', '', 'number', 'step="any" required placeholder="e.g. 10 or -2"')) +
      field('Reason', inp('reason', '', 'text', 'placeholder="e.g. Damaged / recount"')) +
      '<div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
      '<button class="btn primary" type="submit">Adjust stock</button></div></form>');
    $('#adjust-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const d = formData(e.target);
      const change = num(d.change);
      if (!change) return toast('Enter a non-zero quantity.', true);
      p.stock = round2(num(p.stock) + change);
      S.stockLog.push({ id: C.uid('log'), date: today(), timestamp: new Date().toISOString(),
        productId: p.id, productName: p.name, change, stockAfter: p.stock,
        reason: d.reason, by: sessionUser ? sessionUser.name : 'Admin',
        user: sessionUser ? sessionUser.name : 'Admin' });
      save(); closeModal(); render(); toast('Stock updated: ' + p.name + ' = ' + p.stock);
    });
  },
  'export-products': () => downloadCsv('products.csv',
    [['name', 'sku', 'barcode', 'category', 'brand', 'unit', 'costPrice', 'salePrice', 'wholesalePrice', 'stock', 'minStock', 'expiry']]
      .concat(S.products.map((p) => [p.name, p.sku, p.barcode, p.category, p.brand, p.unit,
        p.costPrice, p.salePrice, p.wholesalePrice, p.stock, p.minStock, p.expiry]))),
  'import-csv': () => importCsvModal(),
  'do-import-csv': () => {
    const file = $('#csv-file').files[0];
    if (!file) return toast('Choose a CSV file first.', true);
    file.text().then((text) => {
      const rows = C.parseCsv(text);
      if (rows.length < 2) return toast('CSV has no data rows.', true);
      const header = rows[0].map((h) => h.trim().toLowerCase());
      const idx = (name) => header.indexOf(name.toLowerCase());
      if (idx('name') < 0) return toast('CSV must have a "name" column.', true);
      let added = 0, skipped = 0;
      rows.slice(1).forEach((r) => {
        const get = (name) => { const i = idx(name); return i >= 0 ? String(r[i] || '').trim() : ''; };
        const name = get('name');
        if (!name) { skipped++; return; }
        const barcode = get('barcode') || C.generateBarcode(S.products);
        const sku = get('sku');
        const dup = S.products.some((p) => p.barcode === barcode ||
          (sku && p.sku && p.sku.toLowerCase() === sku.toLowerCase()));
        if (dup) { skipped++; return; }
        S.products.push({ id: C.uid('prod'), name, sku, barcode,
          category: get('category'), brand: get('brand'),
          unit: UNITS.includes(get('unit')) ? get('unit') : 'pcs',
          costPrice: Math.max(0, num(get('costPrice'))), salePrice: Math.max(0, num(get('salePrice'))),
          wholesalePrice: Math.max(0, num(get('wholesalePrice'))),
          stock: num(get('stock')), minStock: Math.max(0, num(get('minStock'))),
          expiry: get('expiry'), supplierId: '', createdAt: today() });
        added++;
      });
      save(); closeModal(); render();
      toast('Import done: ' + added + ' added, ' + skipped + ' skipped (duplicate/blank).');
    }).catch((e) => toast('Import failed: ' + e.message, true));
  },
  'labels': () => labelsModal(),
  'stock-log': () => stockLogModal(),
  'stock-log-csv': () => {
    const list = C.filterStockLog(S.stockLog, filters.stockLogQ);
    if (!list.length) return toast('Nothing to export.', true);
    downloadCsv('stock-adjustment-log.csv',
      [['date', 'time', 'product', 'change', 'stockAfter', 'reason', 'by']]
        .concat(list.map((e) => [e.date || String(e.timestamp || '').slice(0, 10),
          e.timestamp ? new Date(e.timestamp).toTimeString().slice(0, 5) : '',
          e.productName, e.change, e.stockAfter == null ? '' : e.stockAfter,
          e.reason, e.by || e.user || ''])));
  },
  'print-labels': () => {
    printHtml('<div class="print-doc"><h2>' + esc(S.settings.shopName) + ' — barcode labels</h2>' +
      '<div class="labels">' + S.products.map((p) =>
        '<div class="label-card"><b>' + esc(p.name) + '</b><br>' + esc(S.settings.shopName) +
        barcodeBars(p.barcode) + '<div class="small">' + esc(p.barcode) + '</div><b>' +
        esc(money(p.salePrice)) + '</b></div>').join('') + '</div></div>', 'Barcode labels');
  },

  /* Purchases */
  'purchase-new': () => purchaseModal(),
  'purchase-add-item': () => {
    const p = byId(S.products, $('#pur-product').value);
    const qty = num($('#pur-qty').value), cost = num($('#pur-cost').value);
    if (!p || qty <= 0 || cost < 0) return toast('Select a product and enter quantity/cost.', true);
    purchaseDraft.items.push({ productId: p.id, name: p.name, qty, cost });
    renderPurchaseModal();
  },
  'purchase-remove-item': (el) => { purchaseDraft.items.splice(+el.dataset.i, 1); renderPurchaseModal(); },
  'purchase-save': () => {
    const d = purchaseDraft;
    const supplier = byId(S.suppliers, d.supplierId);
    if (!supplier || !d.items.length) return toast('Add at least one item.', true);
    const total = round2(d.items.reduce((a, it) => a + it.qty * it.cost, 0));
    let paid = d.paid === '' ? total : Math.max(0, num(d.paid));
    paid = Math.min(paid, total);
    d.items.forEach((it) => {
      const p = byId(S.products, it.productId);
      if (p) { p.stock = round2(num(p.stock) + it.qty); p.costPrice = it.cost; p.supplierId = supplier.id; }
    });
    const purchase = { id: C.uid('pur'), purchaseNo: C.nextPurchaseNo(S.counters.purchase++),
      date: today(), supplierId: supplier.id, supplierName: supplier.name,
      items: d.items, total, paid, due: round2(total - paid) };
    S.purchases.push(purchase);
    purchaseDraft = null;
    save(); closeModal(); render();
    toast('Purchase ' + purchase.purchaseNo + ' saved. Stock updated.' +
      (purchase.due > 0 ? ' Payable due: ' + money(purchase.due) : ''));
  },
  'view-purchase': (el) => {
    const p = byId(S.purchases, el.dataset.id);
    if (!p) return;
    openModal(modalHead('Purchase ' + p.purchaseNo) +
      '<p class="muted">' + esc(p.date) + ' · ' + esc(p.supplierName) + '</p>' +
      '<table><tr><th>Product</th><th class="num">Qty</th><th class="num">Cost</th><th class="num">Amount</th></tr>' +
      p.items.map((it) => '<tr><td>' + esc(it.name) + '</td><td class="num">' + it.qty +
        '</td><td class="num">' + esc(money(it.cost)) + '</td><td class="num">' +
        esc(money(round2(it.qty * it.cost))) + '</td></tr>').join('') +
      '<tr><td colspan="3"><b>Total</b></td><td class="num"><b>' + esc(money(p.total)) + '</b></td></tr>' +
      '<tr><td colspan="3">Paid</td><td class="num">' + esc(money(p.paid)) + '</td></tr>' +
      (p.due > 0 ? '<tr><td colspan="3">Due</td><td class="num">' + esc(money(p.due)) + '</td></tr>' : '') +
      '</table><div class="modal-foot"><button class="btn primary" data-act="close-modal">Close</button></div>', true);
  },

  /* Parties */
  'party-new': (el) => partyFormModal(el.dataset.kind, null),
  'party-edit': (el) => partyFormModal(el.dataset.kind,
    byId(el.dataset.kind === 'customer' ? S.customers : S.suppliers, el.dataset.id)),
  'party-delete': (el) => {
    const kind = el.dataset.kind;
    const arr = kind === 'customer' ? S.customers : S.suppliers;
    const p = byId(arr, el.dataset.id);
    const bal = kind === 'customer' ? custBal(p) : suppBal(p);
    confirmDialog('Delete ' + kind + '?',
      '"' + p.name + '" will be removed.' + (bal !== 0 ? ' WARNING: balance is ' + money(bal) + '.' : '') +
      ' Past invoices keep their record.', 'Delete', () => {
        if (kind === 'customer') S.customers = S.customers.filter((x) => x.id !== p.id);
        else S.suppliers = S.suppliers.filter((x) => x.id !== p.id);
        save(); render(); toast(kind + ' deleted.');
      });
  },
  'party-ledger': (el) => partyLedgerModal(el.dataset.kind,
    byId(el.dataset.kind === 'customer' ? S.customers : S.suppliers, el.dataset.id)),
  'party-pay': (el) => partyPayModal(el.dataset.kind,
    byId(el.dataset.kind === 'customer' ? S.customers : S.suppliers, el.dataset.id)),
  'party-statement': (el) => {
    const kind = el.dataset.kind;
    const party = byId(kind === 'customer' ? S.customers : S.suppliers, el.dataset.id);
    const rows = partyLedger(kind, party);
    const bal = kind === 'customer' ? custBal(party) : suppBal(party);
    printHtml('<div class="print-doc"><h2>' + esc(S.settings.shopName) + '</h2>' +
      '<div>' + esc(S.settings.address) + (S.settings.phone ? ' · ' + esc(S.settings.phone) : '') + '</div>' +
      '<h3>' + (kind === 'customer' ? 'Udhaar statement' : 'Supplier statement') + ' — ' + esc(party.name) +
      (party.phone ? ' (' + esc(party.phone) + ')' : '') + '</h3>' +
      '<table><tr><th>Date</th><th>Detail</th><th class="num">Debit</th><th class="num">Credit</th><th class="num">Balance</th></tr>' +
      rows.map((r) => '<tr><td>' + esc(r.date) + '</td><td>' + esc(r.desc) +
        '</td><td class="num">' + (r.debit ? esc(money(r.debit)) : '—') +
        '</td><td class="num">' + (r.credit ? esc(money(r.credit)) : '—') +
        '</td><td class="num">' + esc(money(r.balance)) + '</td></tr>').join('') +
      '</table><p><b>Current balance: ' + esc(money(bal)) + '</b> · Printed ' + today() + '</p></div>',
      (kind === 'customer' ? 'Udhaar statement' : 'Supplier statement') + ' — ' + party.name);
  },

  /* Expenses */
  'expense-new': () => expenseFormModal(null),
  'expense-edit': (el) => expenseFormModal(byId(S.expenses, el.dataset.id)),
  'expense-delete': (el) => {
    const e0 = byId(S.expenses, el.dataset.id);
    confirmDialog('Delete expense?', e0.category + ' — ' + money(e0.amount) + ' on ' + e0.date, 'Delete', () => {
      S.expenses = S.expenses.filter((x) => x.id !== e0.id);
      save(); render(); toast('Expense deleted.');
    });
  },

  /* Reports */
  'report-csv': () => {
    const [from, to] = reportRange();
    const r = C.aggregateReports(S, from, to);
    const rows = [['Afzal Shop Manager report', S.settings.shopName], ['Period', from + ' to ' + to], [],
      ['Sales invoices', r.salesCount], ['Sales total', r.salesTotal], ['Returns', r.returnsTotal],
      ['Net sales', r.netSales], ['COGS', r.cogs], ['Gross profit', r.grossProfit],
      ['Expenses', r.expensesTotal], ['Net profit', r.netProfit],
      ['Purchases', r.purchasesTotal], ['Tax collected', r.taxCollected], ['Discount given', r.discountGiven],
      [], ['Payment method', 'Amount']];
    Object.entries(r.byMethod).forEach(([m, v]) => rows.push([m, v]));
    rows.push([], ['Top products', 'Qty', 'Amount']);
    r.topProducts.forEach((p) => rows.push([p.name, p.qty, p.amount]));
    rows.push([], ['Category', 'Sales']);
    Object.entries(r.byCategory).forEach(([c, v]) => rows.push([c, v]));
    downloadCsv('report-' + from + '-to-' + to + '.csv', rows);
  },
  'balances-csv': (el) => {
    const isCust = el.dataset.kind === 'customer';
    const arr = isCust ? S.customers : S.suppliers;
    downloadCsv((isCust ? 'customer-udhaar' : 'supplier-payable') + '.csv',
      [['name', 'phone', 'balance']].concat(arr.map((p) =>
        [p.name, p.phone, isCust ? custBal(p) : suppBal(p)])));
  },
  'report-print': () => {
    const [from, to] = reportRange();
    const r = C.aggregateReports(S, from, to);
    const line = (l, v) => '<tr><td>' + esc(l) + '</td><td class="num">' + esc(v) + '</td></tr>';
    printHtml('<div class="print-doc"><h2>' + esc(S.settings.shopName) + ' — Report</h2>' +
      '<div>' + from + ' to ' + to + '</div><table>' +
      line('Sales (' + r.salesCount + ' invoices)', money(r.salesTotal)) +
      line('Returns', money(r.returnsTotal)) + line('Net sales', money(r.netSales)) +
      line('COGS', money(r.cogs)) + line('Gross profit', money(r.grossProfit)) +
      line('Expenses', money(r.expensesTotal)) + line('Net profit', money(r.netProfit)) +
      line('Purchases', money(r.purchasesTotal)) + line('Tax collected', money(r.taxCollected)) +
      '</table><h3>Top products</h3><table><tr><th>Product</th><th class="num">Qty</th><th class="num">Amount</th></tr>' +
      r.topProducts.map((p) => '<tr><td>' + esc(p.name) + '</td><td class="num">' + p.qty +
        '</td><td class="num">' + esc(money(p.amount)) + '</td></tr>').join('') +
      '</table><p class="small">Printed ' + today() + ' · Afzal Shop Manager</p></div>', 'Report ' + from + ' to ' + to);
  },

  /* Users */
  'user-new': () => userFormModal(),
  'user-delete': (el) => {
    const u = byId(S.users, el.dataset.id);
    if (u.role === 'Admin' && S.users.filter((x) => x.role === 'Admin').length <= 1)
      return toast('Cannot delete the only Admin user.', true);
    confirmDialog('Delete user?', '"' + u.name + '" (' + u.role + ') will be removed.', 'Delete', () => {
      S.users = S.users.filter((x) => x.id !== u.id);
      save(); render(); toast('User deleted.');
    });
  },
  'user-pin': (el) => {
    const u = byId(S.users, el.dataset.id);
    const auth = C.pinChangeAuth(sessionUser, u);
    const verifyUser = auth.required ? byId(S.users, auth.verifyUserId) : null;
    const currentLabel = auth.kind === 'own'
      ? 'Your current PIN *'
      : auth.kind === 'target'
        ? 'Current PIN for ' + u.name + ' *'
        : 'Your Admin PIN (' + (verifyUser ? verifyUser.name : 'Admin') + ') *';
    openModal(modalHead('Change PIN — ' + u.name) +
      (auth.required
        ? '<p class="muted">For safety, enter the current PIN to confirm this change.</p>'
        : '<p class="muted">Admin reset: no current PIN needed for a Cashier.</p>') +
      '<form id="pin-form">' +
      (auth.required
        ? field(currentLabel, inp('currentPin', '', 'password', 'required inputmode="numeric" autocomplete="current-password"'))
        : '') +
      field('New PIN (4+ digits)', inp('pin', '', 'password', 'required inputmode="numeric" autocomplete="new-password"')) +
      field('Type new PIN again', inp('confirm', '', 'password', 'required inputmode="numeric" autocomplete="new-password"')) +
      '<div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
      '<button class="btn primary" type="submit">Save PIN</button></div></form>');
    $('#pin-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(e.target);
      const valid = C.validateNewPin(d.pin, d.confirm);
      if (!valid.ok) return toast(valid.error, true);
      if (auth.required) {
        if (!verifyUser || (await hashPin(d.currentPin)) !== verifyUser.pinHash) {
          return toast('Current PIN is wrong. PIN not changed.', true);
        }
      }
      u.pinHash = await hashPin(d.pin);
      save(); closeModal(); toast('PIN changed for ' + u.name + '.');
    });
  },

  /* Settings / backup / data */
  'backup-settings': async () => {
    page = 'settings';
    await refreshBackupStatus();
    render();
    const panel = $('#data-safety');
    if (panel) panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
  'backup-banner-dismiss': () => {
    S.settings.backupBannerDismissedOn = today();
    save(); render();
  },
  'backup-choose-folder': async () => {
    if (!window.shopApi) return toast('Backup folder works in the installed Windows app.', true);
    try {
      const r = await window.shopApi.chooseBackupFolder();
      if (r.canceled) return;
      backupStatus = r.info;
      externalWarned = false;
      render();
      if (r.external && r.external.ok) {
        toast('Backup folder set. First backup copy saved there — your data is now protected.');
      } else if (r.external && !r.external.ok) {
        toast('Folder set, but the first backup copy failed: ' + r.external.error, true);
      } else {
        toast('Backup folder set. A copy will be saved there on every save.');
      }
    } catch (e) { toast('Could not set backup folder: ' + e.message, true); }
  },
  'backup-now': async () => {
    if (!window.shopApi) return toast('Backup works in the installed Windows app.', true);
    try {
      const r = await window.shopApi.backupNow();
      backupStatus = r.info;
      render();
      if (r.ok) toast('Backup copy saved to your backup folder.');
      else toast('Backup failed: ' + r.error, true);
    } catch (e) { toast('Backup failed: ' + e.message, true); }
  },
  'backup-clear-folder': () => confirmDialog('Remove backup folder?',
    'Automatic backup copies will stop. Existing copies in that folder stay untouched, ' +
    'and local auto-backups on this PC continue.', 'Remove folder', async () => {
      try {
        const r = await window.shopApi.clearBackupFolder();
        backupStatus = r.info;
        render(); toast('Backup folder removed.');
      } catch (e) { toast(e.message, true); }
    }),
  'backup-export-encrypted': () => {
    if (!window.shopApi) return toast('Encrypted backup works in the installed Windows app.', true);
    openModal(modalHead('Export encrypted backup') +
      '<p class="muted">The backup file will be locked with your password (AES-256). ' +
      'Keep the password safe — it is never stored, and without it the file cannot be opened.</p>' +
      '<form id="enc-export-form">' +
      field('Backup password (6+ characters) *', inp('password', '', 'password', 'required autocomplete="new-password"')) +
      field('Type password again *', inp('confirm', '', 'password', 'required autocomplete="new-password"')) +
      '<div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
      '<button class="btn primary" type="submit">Export encrypted backup</button></div></form>');
    $('#enc-export-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = formData(e.target);
      if (String(d.password).length < 6) return toast('Password must be at least 6 characters.', true);
      if (d.password !== d.confirm) return toast('Passwords do not match. Type them again.', true);
      try {
        const r = await window.shopApi.exportEncryptedBackup(JSON.stringify(S, null, 2), d.password);
        if (r.canceled) return;
        backupStatus = r.info || backupStatus;
        closeModal(); render();
        toast('Encrypted backup exported: ' + r.filePath);
      } catch (err) { toast('Export failed: ' + err.message, true); }
    });
  },
  'backup-export': async () => {
    const text = JSON.stringify(S, null, 2);
    if (window.shopApi) {
      try {
        const r = await window.shopApi.exportBackup(text);
        if (!r.canceled) {
          backupStatus = r.info || backupStatus;
          render();
          toast('Backup exported: ' + r.filePath);
        }
      } catch (e) { toast('Export failed: ' + e.message, true); }
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      a.download = 'afzal-shop-backup-' + today() + '.json'; a.click();
      URL.revokeObjectURL(a.href);
      S.settings.lastExportAt = new Date().toISOString();
      save();
    }
  },
  'backup-import': async () => {
    const applyImport = (text) => {
      try {
        const parsed = JSON.parse(text);
        if (!parsed || typeof parsed !== 'object' || !parsed.settings)
          throw new Error('This does not look like an Afzal Shop Manager backup.');
        confirmDialog('Import backup?',
          'This replaces ALL current data with the backup. Export a backup of current data first if unsure.',
          'Import & replace', () => {
            S = Object.assign(defaultState(), parsed);
            S.settings = Object.assign(defaultState().settings, parsed.settings || {});
            cart = []; sessionUser = null; page = 'dashboard';
            save(); render(); toast('Backup imported successfully.');
          });
      } catch (e) { toast('Import failed: ' + e.message, true); }
    };
    if (window.shopApi) {
      try {
        const r = await window.shopApi.importBackup();
        if (r.canceled) return;
        if (!r.encrypted) return applyImport(r.text);
        /* Encrypted backup: ask for its password. Wrong password =
           clear error and no data change; modal stays open to retry. */
        openModal(modalHead('Encrypted backup') +
          '<p class="muted">This backup is password-protected. Enter its password to import it.</p>' +
          '<form id="enc-import-form">' +
          field('Backup password *', inp('password', '', 'password', 'required autocomplete="current-password"')) +
          '<div class="modal-foot"><button type="button" class="btn" data-act="close-modal">Cancel</button>' +
          '<button class="btn primary" type="submit">Unlock &amp; import</button></div></form>');
        $('#enc-import-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const d = formData(e.target);
          try {
            const dec = await window.shopApi.decryptBackup(r.text, d.password);
            closeModal();
            applyImport(dec.text);
          } catch (err) {
            toast('Import failed: ' + err.message + ' Your current data is unchanged.', true);
          }
        });
      } catch (e) { toast('Import failed: ' + e.message, true); }
    } else {
      const input = document.createElement('input');
      input.type = 'file'; input.accept = '.json,.afzalbackup';
      input.addEventListener('change', () => {
        if (!input.files[0]) return;
        input.files[0].text().then((text) => {
          if (text.includes('afzal-shop-encrypted-backup')) {
            return toast('Encrypted backups can be imported in the installed Windows app.', true);
          }
          applyImport(text);
        });
      });
      input.click();
    }
  },
  'demo-data': () => confirmDialog('Load demo data?',
    'Sample products, a customer and a supplier will be added to your current data.', 'Load demo data', () => {
      loadDemoData(); save(); render(); toast('Demo data loaded.');
    }),
  'reset-data': () => confirmDialog('Reset ALL data?',
    'Every product, invoice, customer and setting will be permanently deleted. Export a backup first if you may need this data.',
    'Yes, delete everything', () => {
      S = defaultState(); cart = []; sessionUser = null; page = 'dashboard';
      save(); render(); toast('All data reset.');
    })
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = ACTIONS[el.dataset.act];
  if (fn) fn(el, e);
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (!el) return;
  const kind = el.dataset.input;
  if (kind === 'pos-search') { pos.search = el.value; renderPosGrid(); }
  if (kind === 'sales-q') { filters.salesQ = el.value; keepFocus(() => render()); }
  if (kind === 'prod-q') { filters.prodQ = el.value; keepFocus(() => render()); }
  if (kind === 'cust-q') { filters.custQ = el.value; keepFocus(() => render()); }
  if (kind === 'supp-q') { filters.suppQ = el.value; keepFocus(() => render()); }
  if (kind === 'stocklog-q') { filters.stockLogQ = el.value; keepFocus(() => stockLogModal()); }
});
function keepFocus(rerender) {
  const active = document.activeElement;
  const kind = active && active.dataset ? active.dataset.input : null;
  const posn = active && active.selectionStart;
  rerender();
  if (kind) {
    const next = document.querySelector('[data-input="' + kind + '"]');
    if (next) { next.focus(); try { next.setSelectionRange(posn, posn); } catch (err) {} }
  }
}
document.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-change]');
  if (!el) return;
  const kind = el.dataset.change, i = +el.dataset.i;
  if (kind === 'line-qty') { cart[i].qty = Math.max(0, num(el.value)); if (!cart[i].qty) cart.splice(i, 1); renderCart(); }
  if (kind === 'line-price') { cart[i].price = Math.max(0, num(el.value)); cart[i].manualPrice = true; renderCart(); }
  if (kind === 'line-disc') { cart[i].discount = Math.max(0, num(el.value)); renderCart(); }
  if (kind === 'pos-customer') { pos.customerId = el.value; renderCart(); }
  if (kind === 'pos-discount') { pos.discount = Math.max(0, num(el.value)); renderCart(); }
  if (kind === 'pos-method') { pos.method = el.value; renderCart(); }
  if (kind === 'pos-tax') { pos.taxOn = el.checked; renderCart(); }
  if (kind === 'pos-paid') { pos.paid = el.value; renderCart(); }
  if (kind === 'prod-cat') { filters.prodCat = el.value; render(); }
  if (kind === 'prod-low') { filters.prodLow = el.checked; render(); }
  if (kind === 'report-range') { filters.reportRange = el.value; render(); }
  if (kind === 'report-from') { filters.reportFrom = el.value; render(); }
  if (kind === 'report-to') { filters.reportTo = el.value; render(); }
  if (kind === 'login-lock') {
    if (el.checked && !S.users.some((u) => u.role === 'Admin')) {
      el.checked = false;
      return toast('Add an Admin user first, then enable the login lock.', true);
    }
    S.settings.loginLock = el.checked;
    save(); render();
    toast(el.checked ? 'Login lock enabled.' : 'Login lock disabled.');
    if (el.checked && !S.settings.recoveryHash) {
      const code = await generateRecoveryCode();
      render();
      showRecoveryCodeModal(code);
    }
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'F2') {
    e.preventDefault();
    if (page !== 'pos') { page = 'pos'; render(); }
    const s = $('#pos-search'); if (s) s.focus();
  }
  if (e.key === 'F9' && page === 'pos') { e.preventDefault(); completeSale(); }
  if (e.key === 'Escape') {
    if (recoveryModalOpen) return toast('Save the recovery code first, then tick the box.', true);
    closeModal();
  }
});

loadState().then(async () => {
  await refreshBackupStatus();
  render();
  if (recoveredInfo) {
    toast('Your data file was damaged, so it was recovered automatically from the backup dated ' +
      (recoveredInfo.date || recoveredInfo.name) + '.');
    recoveredInfo = null;
  }
});
