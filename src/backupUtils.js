'use strict';
/* Pure backup-file helpers shared by the main process and the tests.
   No Electron, no fs: callers pass file names / contents in. */

const LOCAL_BACKUP_RE = /^backup-(\d{4}-\d{2}-\d{2})\.json$/;
const EXTERNAL_BACKUP_RE = /^afzal-shop-backup-(\d{4}-\d{2}-\d{2})\.json$/;

function dateStamp(d) {
  const dt = d ? new Date(d) : new Date();
  const p = (n) => String(n).padStart(2, '0');
  return dt.getFullYear() + '-' + p(dt.getMonth() + 1) + '-' + p(dt.getDate());
}

function localBackupName(d) { return 'backup-' + dateStamp(d) + '.json'; }
function externalBackupName(d) { return 'afzal-shop-backup-' + dateStamp(d) + '.json'; }
const EXTERNAL_LATEST_NAME = 'afzal-shop-latest.json';

/* Given file names in a backup folder, return the dated backup files
   that should be deleted so only the newest `keep` remain.
   Non-dated files (e.g. afzal-shop-latest.json) are never pruned. */
function filesToPrune(names, keep, pattern) {
  const re = pattern || EXTERNAL_BACKUP_RE;
  const dated = (names || [])
    .filter((n) => re.test(String(n)))
    .slice()
    .sort(); // YYYY-MM-DD in the name sorts chronologically
  const excess = dated.length - Math.max(0, keep || 0);
  return excess > 0 ? dated.slice(0, excess) : [];
}

function isValidShopDataText(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  try {
    const parsed = JSON.parse(text);
    return !!parsed && typeof parsed === 'object' && !Array.isArray(parsed);
  } catch (e) {
    return false;
  }
}

/* Corruption recovery: from backup candidates [{name, text, modified}],
   pick the newest one whose contents are valid shop data.
   "Newest" = latest date in the file name, then latest modified time.
   Returns {name, text, date} or null. */
function selectRecoveryBackup(candidates) {
  const usable = (candidates || [])
    .map((c) => {
      const m = LOCAL_BACKUP_RE.exec(String(c && c.name || '')) ||
        EXTERNAL_BACKUP_RE.exec(String(c && c.name || ''));
      return {
        name: c && c.name,
        text: c && c.text,
        date: m ? m[1] : '',
        modified: (c && c.modified) || ''
      };
    })
    .filter((c) => c.name && isValidShopDataText(c.text))
    .sort((a, b) =>
      String(b.date).localeCompare(String(a.date)) ||
      String(b.modified).localeCompare(String(a.modified)));
  return usable.length ? usable[0] : null;
}

module.exports = {
  LOCAL_BACKUP_RE, EXTERNAL_BACKUP_RE, EXTERNAL_LATEST_NAME,
  dateStamp, localBackupName, externalBackupName,
  filesToPrune, isValidShopDataText, selectRecoveryBackup
};
