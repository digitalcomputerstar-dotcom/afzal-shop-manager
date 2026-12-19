'use strict';
const test = require('node:test');
const assert = require('node:assert');
const BC = require('../src/backupCrypto.js');
const B = require('../src/backupUtils.js');
const C = require('../src/core.js');

const SAMPLE = JSON.stringify({
  version: 1, setupDone: true,
  settings: { shopName: 'City General Store', currency: 'Rs.' },
  products: [{ id: 'p1', name: 'Sugar 1kg', stock: 8 }],
  sales: [{ id: 's1', invoiceNo: 'INV-00001', total: 170 }]
});

test('encrypted backup: roundtrip restores exact data', () => {
  const envelope = BC.encryptText(SAMPLE, 'my-shop-password');
  assert.strictEqual(BC.isEncryptedBackup(envelope), true);
  assert.strictEqual(BC.decryptText(envelope, 'my-shop-password'), SAMPLE);
  /* Envelope must not leak the plain data. */
  assert.ok(!envelope.includes('City General Store'));
  assert.ok(!envelope.includes('Sugar'));
});

test('encrypted backup: each export uses fresh salt/IV', () => {
  const a = JSON.parse(BC.encryptText(SAMPLE, 'password-1'));
  const b = JSON.parse(BC.encryptText(SAMPLE, 'password-1'));
  assert.notStrictEqual(a.salt, b.salt);
  assert.notStrictEqual(a.iv, b.iv);
  assert.notStrictEqual(a.data, b.data);
  assert.strictEqual(a.format, 'afzal-shop-encrypted-backup');
  assert.strictEqual(a.kdf, 'scrypt');
});

test('encrypted backup: wrong password fails with clear error', () => {
  const envelope = BC.encryptText(SAMPLE, 'correct-password');
  assert.throws(() => BC.decryptText(envelope, 'wrong-password'),
    /Wrong password, or the backup file is damaged\./);
  assert.throws(() => BC.decryptText(envelope, ''), /Enter the backup password\./);
});

test('encrypted backup: tampered data is detected (GCM tag)', () => {
  const env = JSON.parse(BC.encryptText(SAMPLE, 'correct-password'));
  const bytes = Buffer.from(env.data, 'base64');
  bytes[0] ^= 0xff; /* flip bits in the ciphertext */
  env.data = bytes.toString('base64');
  assert.throws(() => BC.decryptText(JSON.stringify(env), 'correct-password'),
    /Wrong password, or the backup file is damaged\./);
  const env2 = JSON.parse(BC.encryptText(SAMPLE, 'correct-password'));
  env2.tag = Buffer.alloc(16, 7).toString('base64'); /* forged tag */
  assert.throws(() => BC.decryptText(JSON.stringify(env2), 'correct-password'),
    /Wrong password, or the backup file is damaged\./);
});

test('encrypted backup: short password rejected, plain JSON not encrypted', () => {
  assert.throws(() => BC.encryptText(SAMPLE, '12345'), /at least 6 characters/);
  assert.strictEqual(BC.isEncryptedBackup(SAMPLE), false);
  assert.strictEqual(BC.isEncryptedBackup('not json at all'), false);
  assert.strictEqual(BC.isEncryptedBackup(''), false);
  assert.throws(() => BC.decryptText(SAMPLE, 'whatever'),
    /not an encrypted Afzal Shop Manager backup/);
});

test('backup file names use the calendar date', () => {
  assert.strictEqual(B.localBackupName(new Date(2026, 11, 19)), 'backup-2026-12-19.json');
  assert.strictEqual(B.externalBackupName(new Date(2026, 0, 5)),
    'afzal-shop-backup-2026-01-05.json');
  assert.strictEqual(B.EXTERNAL_LATEST_NAME, 'afzal-shop-latest.json');
});

test('prune keeps newest 30 dated backups, never touches other files', () => {
  const names = ['afzal-shop-latest.json', 'notes.txt'];
  for (let d = 1; d <= 35; d++) {
    names.push('afzal-shop-backup-2026-11-' + String(d).padStart(2, '0') + '.json');
  }
  const prune = B.filesToPrune(names, 30, B.EXTERNAL_BACKUP_RE);
  assert.strictEqual(prune.length, 5);
  assert.strictEqual(prune[0], 'afzal-shop-backup-2026-11-01.json');
  assert.strictEqual(prune[4], 'afzal-shop-backup-2026-11-05.json');
  assert.ok(!prune.includes('afzal-shop-latest.json'));
  assert.deepStrictEqual(B.filesToPrune(names.slice(0, 10), 30, B.EXTERNAL_BACKUP_RE), []);
  /* Local pattern prunes local names only. */
  const local = [];
  for (let d = 1; d <= 31; d++) local.push('backup-2026-11-' + String(d).padStart(2, '0') + '.json');
  assert.deepStrictEqual(B.filesToPrune(local, 30, B.LOCAL_BACKUP_RE),
    ['backup-2026-11-01.json']);
});

test('recovery picks newest valid backup, skips corrupt ones', () => {
  const good = (shop) => JSON.stringify({ settings: { shopName: shop }, products: [] });
  const picked = B.selectRecoveryBackup([
    { name: 'backup-2026-12-17.json', text: good('Old'), modified: '2026-12-17T10:00:00Z' },
    { name: 'backup-2026-12-19.json', text: '{corrupt json', modified: '2026-12-19T10:00:00Z' },
    { name: 'backup-2026-12-18.json', text: good('Newest valid'), modified: '2026-12-18T10:00:00Z' },
    { name: 'random.json', text: good('Ignored name'), modified: '2026-12-20T10:00:00Z' }
  ]);
  assert.strictEqual(picked.name, 'backup-2026-12-18.json');
  assert.strictEqual(picked.date, '2026-12-18');
  assert.ok(picked.text.includes('Newest valid'));
  assert.strictEqual(B.selectRecoveryBackup([]), null);
  assert.strictEqual(B.selectRecoveryBackup([
    { name: 'backup-2026-12-19.json', text: '[]' },
    { name: 'backup-2026-12-18.json', text: '' }
  ]), null);
});

test('valid shop data check', () => {
  assert.strictEqual(B.isValidShopDataText(SAMPLE), true);
  assert.strictEqual(B.isValidShopDataText('{}'), true);
  assert.strictEqual(B.isValidShopDataText('[]'), false);
  assert.strictEqual(B.isValidShopDataText('"text"'), false);
  assert.strictEqual(B.isValidShopDataText('{broken'), false);
  assert.strictEqual(B.isValidShopDataText(''), false);
  assert.strictEqual(B.isValidShopDataText(null), false);
});

test('backup reminder: folder, staleness and export rules', () => {
  const now = '2026-12-19T12:00:00.000Z';
  assert.deepStrictEqual(
    C.backupReminderNeeded({ folder: null, lastExternalBackupAt: null, lastExportAt: null }, now),
    { needed: true, reason: 'no-folder' });
  assert.deepStrictEqual(
    C.backupReminderNeeded({ folder: 'G:\\My Drive\\Shop', lastExternalBackupAt: null,
      lastExportAt: '2026-12-19T10:00:00.000Z' }, now),
    { needed: true, reason: 'never-backed-up' });
  assert.deepStrictEqual(
    C.backupReminderNeeded({ folder: 'G:\\My Drive\\Shop',
      lastExternalBackupAt: '2026-12-01T10:00:00.000Z',
      lastExportAt: '2026-12-19T10:00:00.000Z' }, now),
    { needed: true, reason: 'stale' });
  assert.deepStrictEqual(
    C.backupReminderNeeded({ folder: 'G:\\My Drive\\Shop',
      lastExternalBackupAt: '2026-12-19T10:00:00.000Z', lastExportAt: null }, now),
    { needed: true, reason: 'never-exported' });
  assert.deepStrictEqual(
    C.backupReminderNeeded({ folder: 'G:\\My Drive\\Shop',
      lastExternalBackupAt: '2026-12-18T10:00:00.000Z',
      lastExportAt: '2026-12-10T10:00:00.000Z' }, now),
    { needed: false, reason: '' });
});
