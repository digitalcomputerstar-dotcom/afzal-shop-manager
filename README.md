# 🛒 Afzal Shop Manager

**Billing, inventory, udhaar and reports for Windows shops — all features enabled, fully offline, free.**

Afzal Shop Manager is a desktop shop-management app built for Pakistani retail
shops: general stores, grocery, pharmacy counters, garments, hardware and more.
No internet, no account, no subscription, and **no locked "pro" features** —
everything below works out of the box, in PKR (or any currency symbol you set).

## ⬇️ Download for Windows (free)

### 👉 [Download the latest release](https://github.com/digitalcomputerstar-dotcom/afzal-shop-manager/releases/latest)

- **Installer** (`Afzal Shop Manager-1.0.0-x64.exe`) — recommended; adds
  Desktop and Start Menu shortcuts.
- **Portable** (`Afzal Shop Manager-1.0.0-Portable.exe`) — runs without
  installing, e.g. from a USB drive.

**Install:** download the installer → double-click → follow the setup wizard →
open **Afzal Shop Manager** from the Desktop. First run asks for your shop
name (and can load demo data to explore).

> Windows may show a "Windows protected your PC" SmartScreen message because
> the app is not code-signed. Click **More info → Run anyway**. This is normal
> for independently published software.

## Screenshots

| Dashboard (Light theme) | Billing / POS (Wholesale mode) |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Billing / POS](docs/screenshots/billing.png) |

| Inventory | Dashboard (Dark theme) |
|---|---|
| ![Inventory](docs/screenshots/inventory.png) | ![Dashboard dark theme](docs/screenshots/dashboard-dark.png) |

## Features

### Billing / POS
- Fast product search, barcode/SKU entry (press Enter), clickable product grid
- **Retail / Wholesale price mode** switch: wholesale bills use wholesale
  prices automatically (retail fallback when unset), switching reprices the
  cart except manually typed prices, and the mode is remembered
- Cart with quantity +/−, editable price, per-line discount
- Walk-in or named customer, invoice discount, tax toggle
- Payment by **Cash / Card / Bank / Udhaar**, amount paid + change calculation
- **Hold bill** and resume held bills
- Receipt printing: **80mm thermal** and **A4** layouts with shop header/footer
- Keyboard shortcuts: **F2** focus search, **F9** complete sale

### Sales history
- Search by invoice number, customer or date; view and reprint any invoice
- **Sales returns** with automatic restocking, cash refund and udhaar adjustment
- **Void sale** (Admin) with restocking; void sales are excluded from reports

### Inventory
- Products with SKU, barcode (auto-generated if blank), category, brand, unit
  (pcs/kg/litre/box/pack…), cost, sale and wholesale prices, stock, minimum
  stock, expiry date and supplier
- Search, category filter, low-stock filter, duplicate barcode/SKU protection
- Stock adjustment (+/− with reason) plus a searchable **adjustment log**
  (date/time, product, change, stock after, reason, user) with CSV export
- **CSV import/export** and **printable Code 128 barcode labels** — real
  scannable barcodes (subset B/C with checksum and quiet zones) that scan
  straight into Billing / POS

### Purchases & suppliers
- Multi-item purchases that update stock and cost price automatically
- Paid vs due tracking, supplier payable ledger, pay-supplier recording,
  printable supplier statements

### Customers & udhaar
- Customer records with opening balance and a full **udhaar ledger**
  (credit sales, returns, payments received)
- Receive payment, printable customer statement, balance search/sort

### Expenses, reports & dashboard
- Expense categories with monthly totals
- Reports by today / week / month / custom range: sales, COGS, gross profit,
  expenses, **net profit**, purchases, payment-method breakdown, top 10
  products, category sales, stock valuation, customer/supplier balances —
  exportable to CSV and printable
- Dashboard: today/month sales, profit, stock value, udhaar receivable,
  supplier payable, low-stock and expiry alerts, 7-day sales chart

### Professional themes
- **Light**, **Dark** and **Teal** themes, switchable from the top bar or
  Settings and remembered across restarts; every screen (POS, tables,
  modals, reports) follows the theme, while receipts always print clean
  black-on-white
- Modern desktop UI: SVG icon sidebar (collapsible), top bar with shop name,
  product search, save indicator, theme switcher and current user

### Users, roles & backup
- Local users: **Admin** and **Cashier**, optional PIN login lock
  (PINs stored only as SHA-256 hashes). Cashiers cannot open Settings/Users,
  delete products, void sales or see profit figures.
- **Backup export/import** (JSON file) plus automatic daily backups
  (last 7 kept on the PC)

## Your data & backups

Everything is stored **only on your PC** — no cloud, no account. Data lives in
`%APPDATA%\Afzal Shop Manager\afzal-shop-data.json` (paste that path into
File Explorer's address bar), written atomically so a power cut cannot corrupt
it. An automatic backup is kept for each of the last 7 days in the `backups`
folder next to it. Use **Settings → Export backup** regularly and keep a copy
on a USB drive or cloud storage; **Import backup** restores it on any PC.

## CSV import format

First row is a header; only `name` is required:

```csv
name,sku,barcode,category,brand,unit,costPrice,salePrice,wholesalePrice,stock,minStock,expiry
Basmati Rice 5kg,RICE-5,,Grocery,,pcs,1050,1250,1200,40,5,
Cooking Oil 1L,OIL-1,,Grocery,,litre,520,610,580,60,10,2027-01-31
```

Rows whose barcode/SKU already exists are skipped; blank barcodes are
auto-generated. The Inventory **Export CSV** button produces exactly this format.

## Development

Requires Node.js 20+.

```bash
npm install     # installs Electron + electron-builder (dev only)
npm start       # run the app locally
npm test        # run core-logic unit tests (node:test, no Electron needed)
npm run dist    # build Windows NSIS installer + portable exe (on Windows)
```

The app has **no runtime dependencies**: vanilla JS/CSS in an Electron shell,
business logic in `src/core.js` (shared by the UI and the tests), data in a
local JSON file via a locked-down preload bridge
(`contextIsolation` on, `nodeIntegration` off).

Releases are built by GitHub Actions: pushing a `v*` tag builds the Windows
installer + portable exe on `windows-latest` and attaches them to a GitHub
Release. CI runs the tests on Windows and Ubuntu for every push/PR.

## Licence

MIT — see [LICENSE](LICENSE). Made by **Afzal**.
