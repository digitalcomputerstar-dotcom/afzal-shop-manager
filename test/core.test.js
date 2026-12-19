'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../src/core.js');

test('money rounding and formatting', () => {
  assert.strictEqual(C.round2(10.005), 10.01);
  assert.strictEqual(C.round2('abc'), 0);
  assert.strictEqual(C.formatMoney(1234567.5, 'Rs.'), 'Rs. 1,234,567.50');
  assert.strictEqual(C.formatMoney(-500, 'Rs.'), '-Rs. 500.00');
});

test('cart totals: line discount, invoice discount, tax, profit', () => {
  const items = [
    { qty: 2, price: 100, discount: 20, cost: 60 },
    { qty: 1, price: 50, discount: 0, cost: 30 }
  ];
  const t = C.cartTotals(items, 30, 10);
  assert.strictEqual(t.subtotal, 250);
  assert.strictEqual(t.lineDiscount, 20);
  assert.strictEqual(t.invoiceDiscount, 30);
  assert.strictEqual(t.taxable, 200);
  assert.strictEqual(t.taxAmount, 20);
  assert.strictEqual(t.total, 220);
  assert.strictEqual(t.cogs, 150);
  assert.strictEqual(t.profit, 50);
});

test('cart totals: discounts cannot exceed subtotal', () => {
  const t = C.cartTotals([{ qty: 1, price: 100, discount: 999, cost: 10 }], 999, 0);
  assert.strictEqual(t.lineDiscount, 100);
  assert.strictEqual(t.total, 0);
});

test('stock validation blocks overselling unless allowed', () => {
  const products = [{ id: 'p1', name: 'Sugar', stock: 5 }];
  assert.strictEqual(C.validateStock([{ productId: 'p1', qty: 3 }], products, false).length, 0);
  assert.strictEqual(C.validateStock([{ productId: 'p1', qty: 6 }], products, false).length, 1);
  assert.strictEqual(C.validateStock([{ productId: 'p1', qty: 6 }], products, true).length, 0);
  // same product twice in cart is combined
  assert.strictEqual(C.validateStock(
    [{ productId: 'p1', qty: 3 }, { productId: 'p1', qty: 3 }], products, false).length, 1);
});

test('deduct and restock (sale then return)', () => {
  const products = [{ id: 'p1', name: 'Tea', stock: 10 }];
  C.deductStock(products, [{ productId: 'p1', qty: 4 }]);
  assert.strictEqual(products[0].stock, 6);
  C.restock(products, [{ productId: 'p1', qty: 1 }]); // returned 1
  assert.strictEqual(products[0].stock, 7);
});

test('customer udhaar balance with credit sale, return and payment', () => {
  const customer = { id: 'c1', openingBalance: 1000 };
  const sales = [
    { customerId: 'c1', total: 5000, paid: 2000, status: 'completed' },
    { customerId: 'c1', total: 999, paid: 0, status: 'void' },
    { customerId: 'c2', total: 700, paid: 0, status: 'completed' }
  ];
  const returns = [{ customerId: 'c1', creditAmount: 500 }];
  const payments = [{ customerId: 'c1', amount: 1500 }];
  // 1000 + 3000 due - 500 return credit - 1500 payment = 2000
  assert.strictEqual(C.customerBalance(customer, sales, returns, payments), 2000);
});

test('supplier payable balance', () => {
  const supplier = { id: 's1', openingBalance: 0 };
  const purchases = [{ supplierId: 's1', total: 10000, paid: 4000 }];
  const payments = [{ supplierId: 's1', amount: 2500 }];
  assert.strictEqual(C.supplierBalance(supplier, purchases, payments), 3500);
});

test('low stock and expiry alerts', () => {
  const products = [
    { id: 'a', name: 'A', stock: 2, minStock: 5, expiry: '2026-12-25' },
    { id: 'b', name: 'B', stock: 50, minStock: 5, expiry: '2027-06-01' },
    { id: 'c', name: 'C', stock: 0, minStock: 1, expiry: '2026-12-10' }
  ];
  assert.deepStrictEqual(C.lowStockProducts(products).map((p) => p.id), ['c', 'a']);
  const alerts = C.expiryAlerts(products, 30, '2026-12-19');
  assert.deepStrictEqual(alerts.map((p) => p.id), ['c', 'a']);
  assert.strictEqual(alerts[0].daysLeft, -9); // already expired
  assert.strictEqual(alerts[1].daysLeft, 6);
});

test('report aggregation: sales, returns, profit, expenses, methods, top products', () => {
  const state = {
    products: [{ id: 'p1', category: 'Grocery' }, { id: 'p2', category: 'Dairy' }],
    sales: [
      { date: '2026-12-19', status: 'completed', total: 1100, taxAmount: 100, lineDiscount: 0,
        invoiceDiscount: 0, paymentMethod: 'Cash',
        items: [{ productId: 'p1', name: 'Rice', qty: 2, price: 500, discount: 0, cost: 300 }] },
      { date: '2026-12-19', status: 'void', total: 9999, taxAmount: 0, paymentMethod: 'Cash', items: [] },
      { date: '2026-11-01', status: 'completed', total: 500, taxAmount: 0, paymentMethod: 'Card',
        items: [{ productId: 'p2', name: 'Milk', qty: 5, price: 100, discount: 0, cost: 70 }] }
    ],
    returns: [{ date: '2026-12-19', amount: 500, items: [{ productId: 'p1', qty: 1, cost: 300 }] }],
    purchases: [{ date: '2026-12-19', total: 4000 }],
    expenses: [{ date: '2026-12-19', amount: 200 }, { date: '2026-11-05', amount: 999 }]
  };
  const r = C.aggregateReports(state, '2026-12-01', '2026-12-31');
  assert.strictEqual(r.salesCount, 1);
  assert.strictEqual(r.salesTotal, 1100);
  assert.strictEqual(r.returnsTotal, 500);
  assert.strictEqual(r.netSales, 600);
  assert.strictEqual(r.cogs, 300); // 600 sold - 300 returned
  assert.strictEqual(r.grossProfit, 200); // (1100-100 tax-500 return) - 300 cogs
  assert.strictEqual(r.expensesTotal, 200);
  assert.strictEqual(r.netProfit, 0);
  assert.strictEqual(r.purchasesTotal, 4000);
  assert.strictEqual(r.byMethod.Cash, 1100);
  assert.strictEqual(r.topProducts[0].name, 'Rice');
  assert.strictEqual(r.byCategory.Grocery, 1000);
});

test('invoice numbering', () => {
  assert.strictEqual(C.nextInvoiceNo(1), 'INV-00001');
  assert.strictEqual(C.nextInvoiceNo(123), 'INV-00123');
  assert.strictEqual(C.nextPurchaseNo(7), 'PUR-00007');
  assert.strictEqual(C.nextReturnNo(7), 'RET-00007');
});

test('stock value', () => {
  const v = C.stockValue([
    { stock: 10, costPrice: 80, salePrice: 100 },
    { stock: 5, costPrice: 40, salePrice: 60 }
  ]);
  assert.strictEqual(v.costValue, 1000);
  assert.strictEqual(v.saleValue, 1300);
  assert.strictEqual(v.units, 15);
});

test('CSV round trip with quotes and commas', () => {
  const csv = C.toCsv([['name', 'price'], ['Rice, Basmati 5kg', 1200], ['Tea "Special"', 450]]);
  const rows = C.parseCsv(csv);
  assert.deepStrictEqual(rows[1], ['Rice, Basmati 5kg', '1200']);
  assert.deepStrictEqual(rows[2], ['Tea "Special"', '450']);
});

test('barcode generation avoids duplicates', () => {
  const existing = [{ barcode: '2000000000001' }];
  for (let i = 0; i < 50; i++) {
    const code = C.generateBarcode(existing);
    assert.strictEqual(code.length, 13);
    assert.notStrictEqual(code, '2000000000001');
  }
});

test('sale profit excludes tax and void sales', () => {
  const sale = { status: 'completed', invoiceDiscount: 0, taxPercent: 10,
    items: [{ qty: 1, price: 1000, discount: 0, cost: 700 }] };
  assert.strictEqual(C.saleProfit(sale), 300);
  assert.strictEqual(C.saleProfit(Object.assign({}, sale, { status: 'void' })), 0);
});

/* Code 128 vectors below are worked from the ISO/IEC 15417 symbol table:
   Start B = 104 (pattern 211214), Start C = 105 (211232), Stop = 106
   (2331112). Checksum = (start + sum(value * position)) mod 103.
   "ABC": values 33,34,35 -> (104 + 33 + 68 + 105) mod 103 = 1.
   "123456" subset C: pairs 12,34,56 -> (105 + 12 + 68 + 168) mod 103 = 44. */
test('code128 subset B: codes, checksum, start/stop, module count', () => {
  const e = C.encodeCode128('ABC');
  assert.strictEqual(e.subset, 'B');
  assert.deepStrictEqual(e.codes, [104, 33, 34, 35, 1, 106]);
  assert.strictEqual(e.checksum, 1);
  assert.strictEqual(e.modules.length, 11 * (3 + 2) + 13);
  assert.strictEqual(e.modules.slice(0, 11), '11010010000'); // Start B 211214
  assert.strictEqual(e.modules.slice(-13), '1100011101011'); // Stop 2331112
  assert.match(e.modules, /^[01]+$/);
});

test('code128 subset C for even-length numeric codes', () => {
  const e = C.encodeCode128('123456');
  assert.strictEqual(e.subset, 'C');
  assert.deepStrictEqual(e.codes, [105, 12, 34, 56, 44, 106]);
  assert.strictEqual(e.checksum, 44);
  assert.strictEqual(e.modules.length, 11 * (3 + 2) + 13);
  assert.strictEqual(e.modules.slice(0, 11), '11010011100'); // Start C 211232
  // odd-length numeric falls back to subset B, one symbol per digit
  const odd = C.encodeCode128('12345');
  assert.strictEqual(odd.subset, 'B');
  assert.deepStrictEqual(odd.codes.slice(0, 6), [104, 17, 18, 19, 20, 21]);
  assert.strictEqual(odd.modules.length, 11 * (5 + 2) + 13);
});

test('code128 deterministic, distinct codes differ, auto barcodes encode', () => {
  assert.strictEqual(C.encodeCode128('DEMO-1').modules, C.encodeCode128('DEMO-1').modules);
  assert.notStrictEqual(C.encodeCode128('DEMO-1').modules, C.encodeCode128('DEMO-2').modules);
  const auto = C.encodeCode128('212345678901'); // 12-digit auto barcode shape
  assert.strictEqual(auto.subset, 'C');
  assert.strictEqual(auto.codes[0], 105);
  assert.strictEqual(auto.codes[auto.codes.length - 1], 106);
  assert.strictEqual(auto.modules.length, 11 * (6 + 2) + 13);
});

test('priceForMode: wholesale with retail fallback', () => {
  const p = { salePrice: 200, wholesalePrice: 170 };
  assert.strictEqual(C.priceForMode(p, 'retail'), 200);
  assert.strictEqual(C.priceForMode(p, 'wholesale'), 170);
  assert.strictEqual(C.priceForMode({ salePrice: 200, wholesalePrice: 0 }, 'wholesale'), 200);
  assert.strictEqual(C.priceForMode({ salePrice: 200 }, 'wholesale'), 200);
  assert.strictEqual(C.priceForMode(null, 'wholesale'), 0);
});

test('repriceCart reprices non-manual lines only', () => {
  const products = [
    { id: 'p1', salePrice: 200, wholesalePrice: 170 },
    { id: 'p2', salePrice: 100, wholesalePrice: 0 }
  ];
  const cart = [
    { productId: 'p1', qty: 2, price: 200, priceMode: 'retail' },
    { productId: 'p2', qty: 1, price: 90, priceMode: 'retail', manualPrice: true }
  ];
  C.repriceCart(cart, products, 'wholesale');
  assert.strictEqual(cart[0].price, 170);
  assert.strictEqual(cart[0].priceMode, 'wholesale');
  assert.strictEqual(cart[1].price, 90); // manually typed price untouched
  C.repriceCart(cart, products, 'retail');
  assert.strictEqual(cart[0].price, 200);
  assert.strictEqual(cart[1].price, 90);
});

test('stock log filter: newest first, search by product/reason/user', () => {
  const log = [
    { productName: 'Sugar 1kg', change: -2, reason: 'Damaged', by: 'Admin', timestamp: '2026-12-18T10:00:00.000Z' },
    { productName: 'Rice 5kg', change: 10, reason: 'Recount', by: 'Cashier', timestamp: '2026-12-19T09:00:00.000Z' },
    { productName: 'Sugar 1kg', change: 5, reason: 'Recount', by: 'Admin', date: '2026-12-17' }
  ];
  const all = C.filterStockLog(log, '');
  assert.strictEqual(all[0].productName, 'Rice 5kg');
  assert.strictEqual(all.length, 3);
  assert.strictEqual(C.filterStockLog(log, 'sugar').length, 2);
  assert.strictEqual(C.filterStockLog(log, 'damaged').length, 1);
  assert.strictEqual(C.filterStockLog(log, 'cashier').length, 1);
  assert.strictEqual(C.filterStockLog(log, 'nothing').length, 0);
});
