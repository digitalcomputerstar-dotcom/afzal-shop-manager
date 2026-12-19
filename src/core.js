'use strict';
/* Afzal Shop Manager - core business logic. UMD: browser (window.Core) + Node (require). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Core = api;
})(typeof self !== 'undefined' ? self : this, function () {
  const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  const num = (n) => { const v = Number(n); return Number.isFinite(v) ? v : 0; };
  const clampNonNeg = (n) => Math.max(0, num(n));

  function formatMoney(amount, symbol) {
    const s = symbol || 'Rs.';
    const v = round2(amount);
    const sign = v < 0 ? '-' : '';
    const parts = Math.abs(v).toFixed(2).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return sign + s + ' ' + parts.join('.');
  }

  /* items: [{qty, price, discount (per-line total amount), cost}] */
  function cartTotals(items, invoiceDiscount, taxPercent) {
    let subtotal = 0, lineDiscount = 0, cogs = 0;
    (items || []).forEach((it) => {
      const qty = num(it.qty), price = num(it.price);
      subtotal += qty * price;
      lineDiscount += Math.min(clampNonNeg(it.discount), qty * price);
      cogs += qty * num(it.cost);
    });
    subtotal = round2(subtotal); lineDiscount = round2(lineDiscount); cogs = round2(cogs);
    const invDisc = Math.min(clampNonNeg(invoiceDiscount), Math.max(0, subtotal - lineDiscount));
    const taxable = round2(subtotal - lineDiscount - invDisc);
    const taxAmount = round2(taxable * clampNonNeg(taxPercent) / 100);
    const total = round2(taxable + taxAmount);
    const profit = round2(taxable - cogs);
    return { subtotal, lineDiscount, invoiceDiscount: round2(invDisc), taxable, taxAmount, total, cogs, profit };
  }

  function saleProfit(sale) {
    if (!sale || sale.status === 'void') return 0;
    const t = cartTotals(sale.items || [], sale.invoiceDiscount, 0);
    return round2(t.taxable - t.cogs);
  }

  function validateStock(items, products, allowNegative) {
    const errors = [];
    const byId = {};
    (products || []).forEach((p) => { byId[p.id] = p; });
    const wanted = {};
    (items || []).forEach((it) => { wanted[it.productId] = (wanted[it.productId] || 0) + num(it.qty); });
    Object.keys(wanted).forEach((id) => {
      const p = byId[id];
      if (!p) { errors.push('Product not found: ' + id); return; }
      if (wanted[id] <= 0) errors.push('Quantity must be more than 0 for ' + p.name);
      if (!allowNegative && wanted[id] > num(p.stock)) {
        errors.push('Not enough stock for ' + p.name + ' (available ' + p.stock + ', needed ' + wanted[id] + ')');
      }
    });
    return errors;
  }

  function deductStock(products, items) {
    const byId = {}; (products || []).forEach((p) => { byId[p.id] = p; });
    (items || []).forEach((it) => { const p = byId[it.productId]; if (p) p.stock = round2(num(p.stock) - num(it.qty)); });
    return products;
  }
  function restock(products, items) {
    const byId = {}; (products || []).forEach((p) => { byId[p.id] = p; });
    (items || []).forEach((it) => { const p = byId[it.productId]; if (p) p.stock = round2(num(p.stock) + num(it.qty)); });
    return products;
  }

  /* Udhaar balance: opening + credit due from sales - returns credited - payments received.
     Sale due = total - paid at time of sale. Returns linked to a sale reduce balance only
     when the original sale had a due (credit) portion; caller passes return.creditAmount. */
  function customerBalance(customer, sales, returns, payments) {
    if (!customer) return 0;
    let bal = num(customer.openingBalance);
    (sales || []).forEach((s) => {
      if (s.customerId === customer.id && s.status !== 'void') bal += num(s.total) - num(s.paid);
    });
    (returns || []).forEach((r) => { if (r.customerId === customer.id) bal -= num(r.creditAmount); });
    (payments || []).forEach((p) => { if (p.customerId === customer.id) bal -= num(p.amount); });
    return round2(bal);
  }
  function supplierBalance(supplier, purchases, payments) {
    if (!supplier) return 0;
    let bal = num(supplier.openingBalance);
    (purchases || []).forEach((p) => { if (p.supplierId === supplier.id) bal += num(p.total) - num(p.paid); });
    (payments || []).forEach((p) => { if (p.supplierId === supplier.id) bal -= num(p.amount); });
    return round2(bal);
  }

  function lowStockProducts(products) {
    return (products || []).filter((p) => num(p.stock) <= num(p.minStock))
      .sort((a, b) => num(a.stock) - num(b.stock));
  }
  function expiryAlerts(products, withinDays, now) {
    const today = now ? new Date(now) : new Date();
    today.setHours(0, 0, 0, 0);
    const limit = new Date(today); limit.setDate(limit.getDate() + (withinDays == null ? 30 : withinDays));
    return (products || []).filter((p) => {
      if (!p.expiry) return false;
      const d = new Date(p.expiry + 'T00:00:00');
      return !isNaN(d) && d <= limit;
    }).map((p) => {
      const d = new Date(p.expiry + 'T00:00:00');
      return Object.assign({}, p, { daysLeft: Math.round((d - today) / 86400000) });
    }).sort((a, b) => a.daysLeft - b.daysLeft);
  }

  function inRange(dateStr, from, to) {
    if (!dateStr) return false;
    const d = String(dateStr).slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  }

  function aggregateReports(state, from, to) {
    const sales = (state.sales || []).filter((s) => s.status !== 'void' && inRange(s.date, from, to));
    const returns = (state.returns || []).filter((r) => inRange(r.date, from, to));
    const purchases = (state.purchases || []).filter((p) => inRange(p.date, from, to));
    const expenses = (state.expenses || []).filter((e) => inRange(e.date, from, to));
    let salesTotal = 0, cogs = 0, tax = 0, discount = 0;
    const byMethod = {}, byProduct = {}, byCategory = {};
    const prodById = {}; (state.products || []).forEach((p) => { prodById[p.id] = p; });
    sales.forEach((s) => {
      salesTotal += num(s.total); tax += num(s.taxAmount);
      discount += num(s.lineDiscount) + num(s.invoiceDiscount);
      byMethod[s.paymentMethod || 'Cash'] = round2((byMethod[s.paymentMethod || 'Cash'] || 0) + num(s.total));
      (s.items || []).forEach((it) => {
        cogs += num(it.qty) * num(it.cost);
        const key = it.productId || it.name;
        if (!byProduct[key]) byProduct[key] = { name: it.name, qty: 0, amount: 0 };
        byProduct[key].qty += num(it.qty);
        byProduct[key].amount = round2(byProduct[key].amount + num(it.qty) * num(it.price) - num(it.discount));
        const cat = (prodById[it.productId] && prodById[it.productId].category) || 'Uncategorised';
        byCategory[cat] = round2((byCategory[cat] || 0) + num(it.qty) * num(it.price) - num(it.discount));
      });
    });
    let returnsTotal = 0, returnsCogs = 0;
    returns.forEach((r) => {
      returnsTotal += num(r.amount);
      (r.items || []).forEach((it) => { returnsCogs += num(it.qty) * num(it.cost); });
    });
    const netSales = round2(salesTotal - returnsTotal);
    const netCogs = round2(cogs - returnsCogs);
    const grossProfit = round2((salesTotal - tax - returnsTotal) - netCogs);
    const expensesTotal = round2(expenses.reduce((a, e) => a + num(e.amount), 0));
    const purchasesTotal = round2(purchases.reduce((a, p) => a + num(p.total), 0));
    const topProducts = Object.values(byProduct).sort((a, b) => b.amount - a.amount).slice(0, 10);
    return {
      salesCount: sales.length, salesTotal: round2(salesTotal), returnsTotal: round2(returnsTotal),
      netSales, cogs: netCogs, grossProfit, expensesTotal,
      netProfit: round2(grossProfit - expensesTotal),
      purchasesTotal, purchasesCount: purchases.length,
      taxCollected: round2(tax), discountGiven: round2(discount),
      byMethod, byCategory, topProducts
    };
  }

  function stockValue(products) {
    let cost = 0, sale = 0, units = 0;
    (products || []).forEach((p) => {
      cost += num(p.stock) * num(p.costPrice);
      sale += num(p.stock) * num(p.salePrice);
      units += num(p.stock);
    });
    return { costValue: round2(cost), saleValue: round2(sale), units: round2(units), productCount: (products || []).length };
  }

  function nextNumber(prefix, counter) {
    return prefix + '-' + String(Math.max(1, Math.floor(num(counter) || 1))).padStart(5, '0');
  }
  const nextInvoiceNo = (counter) => nextNumber('INV', counter);
  const nextPurchaseNo = (counter) => nextNumber('PUR', counter);
  const nextReturnNo = (counter) => nextNumber('RET', counter);

  function generateBarcode(existing) {
    const taken = {};
    (existing || []).forEach((p) => { if (p.barcode) taken[String(p.barcode)] = true; });
    let code;
    do {
      code = '2' + String(Math.floor(100000000000 + Math.random() * 900000000000));
    } while (taken[code]);
    return code;
  }

  function csvEscape(v) {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function toCsv(rows) { return rows.map((r) => r.map(csvEscape).join(',')).join('\r\n'); }

  /* Tolerant CSV parser: quoted fields, commas in quotes, CRLF/LF. Returns array of row arrays. */
  function parseCsv(text) {
    const rows = []; let row = [], field = '', inQuotes = false;
    const s = String(text || '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (inQuotes) {
        if (c === '"') { if (s[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
        else field += c;
      } else if (c === '"') inQuotes = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        row.push(field); field = '';
        if (row.length > 1 || row[0].trim() !== '') rows.push(row);
        row = [];
      } else field += c;
    }
    row.push(field);
    if (row.length > 1 || row[0].trim() !== '') rows.push(row);
    return rows;
  }

  /* ---- Code 128 barcode encoding (ISO/IEC 15417) ----
     Width patterns for symbol values 0-106: bar/space widths, each symbol
     totals 11 modules except Stop (106) which totals 13 with its final bar.
     Subset C is used for all-numeric even-length codes (pairs of digits),
     subset B otherwise (printable ASCII 32-126). Returns the symbol values
     [start, ...data, checksum, stop], the checksum, and the module string
     ('1' = bar, '0' = space) WITHOUT quiet zones — renderers must add at
     least 10 modules of quiet zone on each side for reliable scanning. */
  const CODE128_PATTERNS = [
    '212222','222122','222221','121223','121322','131222','122213','122312','132212','221213',
    '221312','231212','112232','122132','122231','113222','123122','123221','223211','221132',
    '221231','213212','223112','312131','311222','321122','321221','312212','322112','322211',
    '212123','212321','232121','111323','131123','131321','112313','132113','132311','211313',
    '231113','231311','112133','112331','132131','113123','113321','133121','313121','211331',
    '231131','213113','213311','213131','311123','311321','331121','312113','312311','332111',
    '314111','221411','431111','111224','111422','121124','121421','141122','141221','112214',
    '112412','122114','122411','142112','142211','241211','221114','413111','241112','134111',
    '111242','121142','121241','114212','124112','124211','411212','421112','421211','212141',
    '214121','412121','111143','111341','131141','114113','114311','411113','411311','113141',
    '114131','311141','411131','211412','211214','211232','2331112'
  ];
  function encodeCode128(text) {
    let s = String(text == null ? '' : text);
    if (!s) s = '0';
    const useC = /^[0-9]+$/.test(s) && s.length % 2 === 0;
    const start = useC ? 105 : 104; // Start C / Start B
    const data = [];
    if (useC) {
      for (let i = 0; i < s.length; i += 2) data.push(parseInt(s.slice(i, i + 2), 10));
    } else {
      for (let i = 0; i < s.length; i++) {
        let code = s.charCodeAt(i);
        if (code < 32 || code > 126) code = 45; // unsupported char -> '-'
        data.push(code - 32);
      }
    }
    let sum = start;
    data.forEach((v, i) => { sum += v * (i + 1); });
    const checksum = sum % 103;
    const codes = [start].concat(data, [checksum, 106]);
    let modules = '';
    codes.forEach((v) => {
      const widths = CODE128_PATTERNS[v];
      for (let i = 0; i < widths.length; i++) {
        modules += (i % 2 === 0 ? '1' : '0').repeat(Number(widths[i]));
      }
    });
    return { text: s, subset: useC ? 'C' : 'B', codes, checksum, modules };
  }

  /* ---- POS price modes ---- */
  function priceForMode(product, mode) {
    if (!product) return 0;
    if (mode === 'wholesale' && num(product.wholesalePrice) > 0) return num(product.wholesalePrice);
    return num(product.salePrice);
  }
  /* Reprice cart lines for a mode switch. Lines whose price was typed
     manually (manualPrice) keep their price; others take the product's
     price for the new mode. Returns the same cart array, updated. */
  function repriceCart(cart, products, mode) {
    const byIdMap = {}; (products || []).forEach((p) => { byIdMap[p.id] = p; });
    (cart || []).forEach((line) => {
      if (line.manualPrice) return;
      const p = byIdMap[line.productId];
      if (!p) return;
      line.price = priceForMode(p, mode);
      line.priceMode = mode;
    });
    return cart;
  }

  /* ---- Stock adjustment log ---- */
  function filterStockLog(log, query) {
    const q = String(query || '').trim().toLowerCase();
    return (log || []).filter((e) => !q ||
      String(e.productName || '').toLowerCase().includes(q) ||
      String(e.reason || '').toLowerCase().includes(q) ||
      String(e.by || e.user || '').toLowerCase().includes(q))
      .slice()
      .sort((a, b) => String(b.timestamp || b.date || '').localeCompare(String(a.timestamp || a.date || '')));
  }

  /* ---- Backup reminder (dashboard banner) ----
     info: {folder, lastExternalBackupAt, lastExportAt} ISO strings or null.
     Needed when: no external backup folder set, OR last successful
     external backup is missing / older than 7 days, OR a manual backup
     was never exported. Reason is the first matching cause. */
  function backupReminderNeeded(info, now) {
    const i = info || {};
    const nowMs = now ? new Date(now).getTime() : Date.now();
    const ageDays = (iso) => {
      if (!iso) return Infinity;
      const t = new Date(iso).getTime();
      return Number.isFinite(t) ? (nowMs - t) / 86400000 : Infinity;
    };
    if (!i.folder) return { needed: true, reason: 'no-folder' };
    if (ageDays(i.lastExternalBackupAt) > 7) {
      return { needed: true, reason: i.lastExternalBackupAt ? 'stale' : 'never-backed-up' };
    }
    if (!i.lastExportAt) return { needed: true, reason: 'never-exported' };
    return { needed: false, reason: '' };
  }

  /* ---- Login recovery code + attempt protection ----
     Recovery code: ASM-XXXX-XXXX-XXXX-XXXX, 16 chars from an unambiguous
     31-char alphabet (no 0/O/1/I/L) = ~79 bits of entropy. Only its
     SHA-256 hash is ever stored (see recoveryHashInput); the plain code is
     shown once to the Admin and never persisted. */
  const RECOVERY_CHARSET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const RECOVERY_LENGTH = 16;
  function recoveryRandomByte() {
    const g = typeof globalThis !== 'undefined' ? globalThis : null;
    if (g && g.crypto && g.crypto.getRandomValues) {
      const buf = new Uint8Array(1);
      g.crypto.getRandomValues(buf);
      return buf[0];
    }
    return Math.floor(Math.random() * 256); // non-crypto fallback, old runtimes only
  }
  /* nextByte (optional, for tests): function returning an integer 0-255.
     Rejection sampling avoids modulo bias: 248 = 31 * 8. */
  function generateRecoveryCode(nextByte) {
    const rand = typeof nextByte === 'function' ? nextByte : recoveryRandomByte;
    let body = '';
    while (body.length < RECOVERY_LENGTH) {
      const b = rand() & 0xff;
      if (b >= 248) continue;
      body += RECOVERY_CHARSET[b % RECOVERY_CHARSET.length];
    }
    return 'ASM-' + body.replace(/(.{4})(?=.)/g, '$1-');
  }
  /* Tolerant input: any case, spaces/dashes anywhere, ASM prefix optional. */
  function normalizeRecoveryCode(input) {
    let s = String(input == null ? '' : input).toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (s.length === RECOVERY_LENGTH + 3 && s.startsWith('ASM')) s = s.slice(3);
    return s;
  }
  function isValidRecoveryCode(input) {
    const s = normalizeRecoveryCode(input);
    if (s.length !== RECOVERY_LENGTH) return false;
    for (const ch of s) if (!RECOVERY_CHARSET.includes(ch)) return false;
    return true;
  }
  /* Exact string that gets SHA-256 hashed for storage/comparison, so the
     plain code itself is never what is stored. */
  function recoveryHashInput(input) {
    return 'afzal-shop-recovery:' + normalizeRecoveryCode(input);
  }

  /* Attempt lockout state: {failures, lockedUntil} (ms epoch), kept in
     memory only so a lockout can never brick the shop. After maxFailures
     wrong attempts the form locks for lockSeconds, then the count resets. */
  const LOGIN_MAX_FAILURES = 5;
  const LOGIN_LOCK_SECONDS = 30;
  function loginLockout(state, now) {
    const s = state || {};
    const nowMs = now == null ? Date.now() : num(now);
    const lockedUntil = num(s.lockedUntil);
    const remainingMs = Math.max(0, lockedUntil - nowMs);
    return {
      locked: remainingMs > 0,
      remainingSeconds: Math.ceil(remainingMs / 1000),
      failures: Math.max(0, Math.floor(num(s.failures))),
      lockedUntil
    };
  }
  function recordLoginFailure(state, now) {
    const nowMs = now == null ? Date.now() : num(now);
    const current = loginLockout(state, nowMs);
    if (current.locked) return Object.assign({}, current, { justLocked: false });
    const failures = current.failures + 1;
    if (failures >= LOGIN_MAX_FAILURES) {
      const lockedUntil = nowMs + LOGIN_LOCK_SECONDS * 1000;
      return { locked: true, remainingSeconds: LOGIN_LOCK_SECONDS, failures: 0, lockedUntil, justLocked: true };
    }
    return { locked: false, remainingSeconds: 0, failures, lockedUntil: 0, justLocked: false };
  }
  function recordLoginSuccess() {
    return { locked: false, remainingSeconds: 0, failures: 0, lockedUntil: 0, justLocked: false };
  }

  /* Who must prove a current PIN before a PIN change is saved:
     - changing your own PIN: prove your own current PIN
     - Admin changing another Admin: prove the acting Admin's own PIN
     - Admin changing a Cashier: no current PIN needed
     - no session (login lock off): changing an Admin requires that
       Admin's current PIN; changing a Cashier does not. */
  function pinChangeAuth(actor, target) {
    if (!target) return { required: false, verifyUserId: '', kind: 'none' };
    if (actor && actor.id === target.id) return { required: true, verifyUserId: actor.id, kind: 'own' };
    if (target.role === 'Admin') {
      if (actor) return { required: true, verifyUserId: actor.id, kind: 'actor' };
      return { required: true, verifyUserId: target.id, kind: 'target' };
    }
    return { required: false, verifyUserId: '', kind: 'none' };
  }
  function validateNewPin(newPin, confirmPin) {
    const pin = String(newPin == null ? '' : newPin);
    if (!/^[0-9]{4,}$/.test(pin)) return { ok: false, error: 'PIN must be at least 4 digits (numbers only).' };
    if (pin !== String(confirmPin == null ? '' : confirmPin)) {
      return { ok: false, error: 'New PIN and confirm PIN do not match.' };
    }
    return { ok: true, error: '' };
  }

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
  }
  function todayStr(d) {
    const dt = d ? new Date(d) : new Date();
    const p = (n) => String(n).padStart(2, '0');
    return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
  }

  return {
    round2, num, clampNonNeg, formatMoney, cartTotals, saleProfit,
    validateStock, deductStock, restock,
    customerBalance, supplierBalance, lowStockProducts, expiryAlerts,
    inRange, aggregateReports, stockValue,
    nextNumber, nextInvoiceNo, nextPurchaseNo, nextReturnNo,
    generateBarcode, encodeCode128, priceForMode, repriceCart, filterStockLog,
    backupReminderNeeded,
    RECOVERY_CHARSET, RECOVERY_LENGTH, generateRecoveryCode, normalizeRecoveryCode,
    isValidRecoveryCode, recoveryHashInput,
    LOGIN_MAX_FAILURES, LOGIN_LOCK_SECONDS, loginLockout, recordLoginFailure, recordLoginSuccess,
    pinChangeAuth, validateNewPin,
    csvEscape, toCsv, parseCsv, uid, todayStr
  };
});
