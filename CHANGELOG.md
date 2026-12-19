# Changelog

## v1.0.3 — In-app print preview + Save as PDF

- **Print preview:** receipts (80mm/A4), barcode labels, customer/supplier
  statements and reports now open in an in-app preview first, showing the
  exact document on a white page (80mm receipts at receipt width) before
  anything is sent to the printer. This fixes the Windows print dialog's
  "This app doesn't support print preview" dead end — the preview is now
  inside the app, and pressing **Print** in the preview opens the normal
  Windows printer dialog.
- **Save as PDF:** the preview gains a **Save as PDF** button that saves
  the document as a PDF file (A4, or 80mm-wide for thermal receipts),
  named after the document (e.g. `Receipt INV-0001.pdf`) — handy for
  WhatsApp-ing a bill or keeping digital copies.

## v1.0.2 — Login recovery (forgot PIN)

- **Recovery code:** enabling the login lock (first-run setup or Users &
  Roles) now generates a one-time recovery code
  (`ASM-XXXX-XXXX-XXXX-XXXX`, unambiguous characters, ~79 bits of entropy).
  It is shown once with a Copy button and an "I have saved this code"
  confirmation; only its SHA-256 hash is stored, never the plain code.
  Users & Roles shows recovery status (set/not set + created date) with
  Generate/Regenerate (regenerating invalidates the old code). Shops
  upgrading from v1.0.1 without a code get a dashboard reminder (Admin
  only, dismissible for the day) until one is created.
- **Forgot PIN flow:** login screen gains **Forgot PIN?** — enter the
  recovery code (any case, dashes/spaces optional), choose the Admin user,
  set a new PIN; a fresh recovery code is then issued and the used one
  stops working. Cashiers are told to ask the Admin to reset their PIN.
- **Attempt protection:** 5 wrong PIN or recovery-code attempts lock the
  login form for 30 seconds with a countdown (in-memory only, so it can
  never permanently lock the shop out).
- **Safer PIN change:** changing your own PIN, or another Admin's, requires
  the current PIN; Admin resetting a Cashier's PIN does not. New PINs are
  typed twice to confirm.
- Reminder in README: the encrypted-backup password cannot be reset, by
  design.

## v1.0.1 — Lifetime data safety

- **Backup folder (Google Drive / OneDrive / USB):** choose a folder once in
  Settings → Data safety; every save automatically copies a backup there
  (`afzal-shop-latest.json` + dated daily copies, last 30 kept), so shop data
  survives PC loss and can be restored on any PC at any time via Import
  backup. Backup status (last copy time, OK/failed) shown in Settings, with
  **Backup now**, change/remove folder, and a one-time warning toast if a
  copy fails (saving itself never fails because of the backup folder).
- **Encrypted backup export/import:** password-protected `.afzalbackup`
  files (scrypt key derivation + AES-256-GCM); wrong password or a tampered
  file gives a clear error and changes nothing. The password is never stored.
- **Corruption recovery:** if the main data file is missing or damaged, the
  newest valid local auto-backup is restored automatically and the app tells
  you which date it recovered from.
- **Backup reminder:** dashboard banner (Admin only, dismissible for the day)
  when no backup folder is set, the last folder copy is over 7 days old, or
  a manual backup was never exported.
- Local auto-backups now keep the **last 30 days** (was 7), each day's file
  holding that day's latest state.

## v1.0.0 — First release

- **Billing / POS:** product search, barcode/SKU entry, product grid, cart with
  quantity/price/line-discount editing, Retail/Wholesale price-mode switch
  (reprices cart, manual prices kept, mode remembered), invoice discount,
  tax toggle, Cash/Card/
  Bank/Udhaar payments, change calculation, hold & resume bills, 80mm thermal
  and A4 receipt printing, F2/F9 keyboard shortcuts.
- **Sales history:** search, view, reprint, sales returns with restocking and
  udhaar adjustment, admin void with restocking.
- **Inventory:** full product CRUD (SKU, barcode with auto-generate, category,
  brand, unit, cost/sale/wholesale price, stock, min-stock, expiry, supplier),
  search/filters, stock adjustment with searchable log viewer + CSV export,
  CSV import/export, printable scannable Code 128 barcode labels.
- **Purchases:** multi-item purchases from suppliers, automatic stock + cost
  updates, paid vs payable tracking.
- **Customers / Udhaar:** opening balance, full ledger, receive payment,
  printable statement.
- **Suppliers:** opening balance, payable ledger, pay supplier, printable statement.
- **Expenses:** categories, monthly totals.
- **Reports:** date-range sales/COGS/gross & net profit, payment-method
  breakdown, top products, category sales, stock valuation, balance lists,
  CSV export and printing.
- **Dashboard:** today/month sales, profit, stock value, udhaar, payable,
  low-stock and expiry alerts, 7-day sales chart, recent invoices.
- **Users & roles:** Admin/Cashier with PIN login lock (PINs stored as SHA-256
  hashes only); Cashier restrictions on Settings, product deletion, voiding
  and profit figures.
- **Backup:** export/import JSON backup, automatic daily backups (last 7 kept).
- **Professional UI & themes:** Light / Dark / Teal themes (top-bar switcher +
  Settings, persisted), SVG icon sidebar (collapsible), top bar with search,
  save indicator and user chip, icon stat cards, sticky table headers,
  animated modals/toasts; receipts always print black-on-white.
- **Offline-first:** all data stays on the shop PC; no internet, no account,
  no locked features.
