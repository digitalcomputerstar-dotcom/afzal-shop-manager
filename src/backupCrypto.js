'use strict';
/* Password-encrypted backup files (.afzalbackup).
   Pure Node crypto, no Electron: scrypt KDF + AES-256-GCM.
   The password is never stored anywhere; it is only used in memory
   to derive the key for one encrypt/decrypt operation. */
const crypto = require('crypto');

const FORMAT = 'afzal-shop-encrypted-backup';
const VERSION = 1;
/* scrypt cost: N=16384, r=8, p=1 is the standard interactive-login
   recommendation (~16 MB, well under a second on a shop PC). */
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LEN = 32; // AES-256

function deriveKey(password, salt) {
  return crypto.scryptSync(String(password), salt, KEY_LEN, SCRYPT);
}

/* Encrypt text -> JSON envelope string safe to write to a .afzalbackup file. */
function encryptText(plainText, password) {
  if (typeof plainText !== 'string') throw new Error('Nothing to encrypt.');
  if (!password || String(password).length < 6) {
    throw new Error('Backup password must be at least 6 characters.');
  }
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12); // 96-bit IV, recommended for GCM
  const key = deriveKey(password, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    kdf: 'scrypt',
    cipher: 'aes-256-gcm',
    salt: salt.toString('base64'),
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: data.toString('base64')
  }, null, 2);
}

function parseEnvelope(text) {
  let obj = null;
  try { obj = JSON.parse(String(text)); } catch (e) { return null; }
  if (!obj || typeof obj !== 'object' || obj.format !== FORMAT) return null;
  return obj;
}

function isEncryptedBackup(text) {
  return parseEnvelope(text) !== null;
}

/* Decrypt an envelope string. Throws a clear error on a wrong password
   or a tampered/damaged file (GCM authentication tag mismatch). */
function decryptText(envelopeText, password) {
  const env = parseEnvelope(envelopeText);
  if (!env) throw new Error('This is not an encrypted Afzal Shop Manager backup.');
  if (env.version !== VERSION) {
    throw new Error('Unsupported encrypted backup version: ' + env.version);
  }
  if (!password) throw new Error('Enter the backup password.');
  let plain;
  try {
    const salt = Buffer.from(String(env.salt || ''), 'base64');
    const iv = Buffer.from(String(env.iv || ''), 'base64');
    const tag = Buffer.from(String(env.tag || ''), 'base64');
    const data = Buffer.from(String(env.data || ''), 'base64');
    if (!salt.length || !iv.length || !tag.length || !data.length) {
      throw new Error('missing fields');
    }
    const key = deriveKey(password, salt);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    plain = Buffer.concat([decipher.update(data), decipher.final()]);
  } catch (e) {
    throw new Error('Wrong password, or the backup file is damaged.');
  }
  return plain.toString('utf8');
}

module.exports = { encryptText, decryptText, isEncryptedBackup, FORMAT, VERSION };
