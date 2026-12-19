# 🛒 Afzal Shop Manager

**Billing, inventory, udhaar and reports for Windows shops — all features enabled, fully offline, free.**

Afzal Shop Manager is a desktop shop-management app built for Pakistani retail
shops: general stores, grocery, pharmacy counters, garments, hardware and more.
No internet, no account, no subscription, and **no locked "pro" features** —
everything below works out of the box, in PKR (or any currency symbol you set).

## ⬇️ Download for Windows (free)

### 👉 [Download the latest release](https://github.com/digitalcomputerstar-dotcom/afzal-shop-manager/releases/latest)

- **Installer** (`Afzal Shop Manager-1.0.3-x64.exe`) — recommended; adds
  Desktop and Start Menu shortcuts.
- **Portable** (`Afzal Shop Manager-1.0.3-Portable.exe`) — runs without
  installing, e.g. from a USB drive.

**Install:** download the installer → double-click → follow the setup wizard →
open **Afzal Shop Manager** from the Desktop. First run asks for your shop
name (and can load demo data to explore).

> Windows may show a "Windows protected your PC" SmartScreen message because
> the app is not code-signed yet. Click **More info → Run anyway**. This is
> normal for independently published software.
>
> **Smart App Control blocked the app?** Some Windows 11 PCs block unsigned
> apps completely, with no "Run anyway" button. To install: open
> **Windows Security → App & browser control → Smart App Control settings**,
> choose **Off**, confirm, then run the installer again. Microsoft Defender
> and SmartScreen keep protecting your PC, and on an up-to-date Windows 11
> you can turn Smart App Control back on later from the same screen. Code
> signing for future releases is being arranged so this step won't be needed.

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
- Receipt printing: **80mm thermal** and **A4** layouts with shop header/footer,
  with an **in-app print preview** (see the exact bill before printing) and
  **Save as PDF** from the preview — also for barcode labels, statements
  and reports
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
- **Forgot PIN? Recovery code:** when the login lock is first enabled, the
  app shows a one-time **recovery code** (`ASM-XXXX-XXXX-XXXX-XXXX`) — write
  it in the shop diary or save it in your phone. Only a secure hash of the
  code is stored, so it can never be shown again. If the Admin forgets the
  PIN: login screen → **Forgot PIN?** → enter the recovery code → set a new
  Admin PIN (a fresh recovery code is then issued; the old one stops
  working). A Cashier who forgets their PIN asks the Admin to reset it in
  **Users & Roles → Change PIN**. Changing your own PIN (or another Admin's)
  requires the current PIN; the login form locks for 30 seconds after 5
  wrong PIN/code attempts. Existing shops upgrading without a recovery code
  get a dashboard reminder to create one.
- Note: the **encrypted-backup password cannot be reset** — by design.
  Nobody can open a `.afzalbackup` file without its password, so keep that
  password safe too.
- **Lifetime data safety:** choose a Google Drive / OneDrive / USB backup
  folder once and a backup copy is saved there automatically every day
  (dated copies, last 30 kept) — restore your full shop on any PC, any time
- **Encrypted backup export** (`.afzalbackup`, AES-256 + scrypt password
  protection) plus plain JSON export/import
- Automatic daily backups on the PC (last 30 kept) with **automatic
  recovery** if the data file is ever damaged, and a dashboard reminder
  if backups are not set up or go stale

## Your data & backups — secure for lifetime, access any time

Your shop data lives on your PC in
`%APPDATA%\Afzal Shop Manager\afzal-shop-data.json` (paste that path into
File Explorer's address bar), written atomically so a power cut cannot corrupt
it. The app itself needs no internet and no account. To keep that data safe
**for lifetime** and reachable **whenever you need it**, set up the backup
folder once:

1. Install **Google Drive for Desktop** (free) and sign in with your Google
   account — or use OneDrive, which is already on most Windows PCs, or a USB
   drive you keep plugged in.
2. In the app open **Settings → Data safety → Choose backup folder** and pick
   a folder inside Google Drive (e.g. `My Drive\Afzal Shop Backup`), OneDrive,
   or your USB drive.
3. Done. From then on, every save also copies a backup there automatically:
   `afzal-shop-latest.json` (always your newest data) plus one dated file per
   day, last 30 days kept. Google Drive uploads them to your account by itself.

**Restore on any PC, any time:** install Afzal Shop Manager, sign in to the
same Google Drive, then **Settings → Import backup** and choose
`afzal-shop-latest.json`. Products, stock, bills, udhaar, everything comes
back exactly as it was. The dashboard reminds you if no backup folder is set
or the last copy is more than 7 days old.

**Extra protection:** **Settings → Export encrypted backup** creates a
password-locked `.afzalbackup` file (AES-256 encryption). Keep it anywhere —
nobody can open it without your password, and the password is never stored.
Plain **Export backup** / **Import backup** (JSON) also remain available.

**Honest limits:** this is automatic backup + restore-anywhere, **not live
multi-PC sync** — use the app on one shop PC, and restore from the backup if
you move. The backup folder copies are plain files inside *your* Drive/USB
folder, so keep your Google account password safe and turn on 2-step
verification. If the PC's data file is ever damaged, the app automatically
recovers from the newest valid local auto-backup (last 30 days kept on the PC)
and tells you which date it recovered from.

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

## Code signing policy

Only Windows installers and portable executables built by GitHub Actions from
tagged releases of this public repository are published for download. No
locally built binaries are released. The project is maintained by **Afzal**
(author, reviewer and release approver). Free code signing for this
open-source project is being arranged through the SignPath Foundation; until
signed builds are published, Windows may warn that the publisher is unknown
(see the install note above).

## Licence

MIT — see [LICENSE](LICENSE). Made by **Afzal**.
