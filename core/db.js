// Pocket Pup's data layer: load, save, back up and restore.
// Works with any storage adapter from storage.js. No visuals here.

import { clone, isObj, isDateKey, deepMerge, dateKey } from './util.js';
import {
  PATHS, COLLECTIONS, normalizeShared, normalizeDay, emptyDay,
  normalizePupState, cleanDogPatch, SCHEMA_VERSION,
} from './model.js';

export const BACKUP_APP = 'pocket-pup';
const TRACKER_APP = 'nellies-tracker';

export function createPocketPupDB(storage, { now = () => Date.now() } = {}) {
  if (!storage) throw new Error('A storage adapter is required');

  // ---- profile & shared doc ---------------------------------------------

  async function getShared() {
    return normalizeShared(await storage.get(PATHS.shared));
  }

  async function updateShared(patch) {
    const next = normalizeShared(deepMerge(await storage.get(PATHS.shared), patch));
    await storage.set(PATHS.shared, next);
    return next;
  }

  // First run: create Nellie's profile and the pup. Safe to call every time.
  async function init() {
    const created = [];
    if (!(await storage.get(PATHS.shared))) {
      await storage.set(PATHS.shared, normalizeShared({}));
      created.push(PATHS.shared);
    }
    if (!(await storage.get(PATHS.pup))) {
      await storage.set(PATHS.pup, { ...normalizePupState({}), createdAt: now() });
      created.push(PATHS.pup);
    }
    return { created };
  }

  async function getProfile() {
    return (await getShared()).dog;
  }

  // Returns { ok, profile, errors }. Nothing is saved if any field is invalid.
  async function updateProfile(patch) {
    const { value, errors } = cleanDogPatch(patch);
    if (Object.keys(errors).length) return { ok: false, errors, profile: await getProfile() };
    const shared = await updateShared({ dog: value });
    return { ok: true, errors: {}, profile: shared.dog };
  }

  // ---- daily logs -------------------------------------------------------

  async function getDay(date = dateKey(new Date(now()))) {
    if (!isDateKey(date)) throw new Error(`Bad date: ${date}`);
    return normalizeDay(await storage.get(PATHS.day(date)), date);
  }

  // Merge a patch into a day. A null value removes that entry (undo).
  async function patchDay(date, patch) {
    if (!isDateKey(date)) throw new Error(`Bad date: ${date}`);
    const cur = (await storage.get(PATHS.day(date))) || emptyDay(date);
    const next = deepMerge(cur, patch);
    next.date = date;
    await storage.set(PATHS.day(date), next);
    return normalizeDay(next, date);
  }

  async function listDays() {
    const rows = await storage.list('days');
    return rows
      .map((r) => normalizeDay(r.data, r.data?.date || r.id))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  // ---- pup state --------------------------------------------------------

  async function getPup() {
    return normalizePupState(await storage.get(PATHS.pup));
  }

  async function savePup(state) {
    const next = { ...normalizePupState(state), lastUpdated: now() };
    await storage.set(PATHS.pup, next);
    return next;
  }

  // ---- backup & restore -------------------------------------------------

  async function exportBackup() {
    const out = {
      app: BACKUP_APP,
      version: SCHEMA_VERSION,
      exportedAt: new Date(now()).toISOString(),
      shared: await getShared(),
      pup: await getPup(),
      days: {}, family: {}, feed: [],
    };
    for (const r of await storage.list('days')) out.days[r.data?.date || r.id] = r.data;
    for (const r of await storage.list('family')) out.family[r.id] = r.data;
    out.feed = (await storage.list('feed'))
      .map((r) => ({ id: r.id, ...r.data }))
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));
    // Remember when the last backup was made (for a gentle monthly reminder).
    await updateShared({ meta: { lastBackup: now() } });
    return out;
  }

  // Reads a backup from Pocket Pup or from Nellie's Tracker.
  // Returns { ok, error?, backup?, summary? } and never touches storage.
  function readBackup(input) {
    let data = input;
    if (typeof input === 'string') {
      try { data = JSON.parse(input); } catch { return { ok: false, error: "That file isn't a Pocket Pup backup." }; }
    }
    if (!isObj(data) || ![BACKUP_APP, TRACKER_APP].includes(data.app) || !isObj(data.shared)) {
      return { ok: false, error: "That file isn't a Pocket Pup backup." };
    }
    const backup = {
      from: data.app,
      exportedAt: data.exportedAt || null,
      shared: data.shared,
      pup: isObj(data.pup) ? data.pup : null,
      days: Object.fromEntries(Object.entries(isObj(data.days) ? data.days : {}).filter(([d]) => isDateKey(d))),
      family: isObj(data.family) ? data.family : {},
      feed: Array.isArray(data.feed) ? data.feed.filter((f) => isObj(f) && f.id) : [],
    };
    const summary = {
      from: backup.from === TRACKER_APP ? "Nellie's Tracker" : 'Pocket Pup',
      exportedAt: backup.exportedAt,
      days: Object.keys(backup.days).length,
      familyUpdates: backup.feed.length,
      people: Object.keys(backup.family).length,
      vetVisits: (backup.shared.appts || []).length,
      tricks: (backup.shared.tricks || []).length,
    };
    return { ok: true, backup, summary };
  }

  // mode "merge" (default): keeps everything already saved and only adds
  //   what's missing. Where both have a value, the saved one wins.
  // mode "replace": makes the data match the backup exactly. A safety
  //   backup of the current data is returned first so nothing is lost.
  async function restoreBackup(input, { mode = 'merge' } = {}) {
    const read = readBackup(input);
    if (!read.ok) return read;
    const b = read.backup;
    const safety = await exportBackup();

    if (mode === 'replace') {
      for (const col of COLLECTIONS) for (const r of await storage.list(col)) await storage.delete(r.path);
      await storage.set(PATHS.shared, normalizeShared(b.shared));
      await storage.set(PATHS.pup, normalizePupState(b.pup || (await storage.get(PATHS.pup))));
      for (const [d, v] of Object.entries(b.days)) await storage.set(PATHS.day(d), { ...clone(v), date: d });
      for (const [id, v] of Object.entries(b.family)) await storage.set(PATHS.family(id), clone(v));
      for (const { id, ...rest } of b.feed) await storage.set(PATHS.feed(id), rest);
    } else if (mode === 'merge') {
      await storage.set(PATHS.shared, normalizeShared(mergeShared(b.shared, await storage.get(PATHS.shared))));
      if (b.pup && !(await storage.get(PATHS.pup))) await storage.set(PATHS.pup, normalizePupState(b.pup));
      for (const [d, v] of Object.entries(b.days)) {
        const mine = await storage.get(PATHS.day(d));
        await storage.set(PATHS.day(d), { ...fillMissing(v, mine || {}), date: d });
      }
      for (const [id, v] of Object.entries(b.family)) {
        const mine = await storage.get(PATHS.family(id));
        await storage.set(PATHS.family(id), fillMissing(v, mine || {}));
      }
      for (const { id, ...rest } of b.feed) {
        if (!(await storage.get(PATHS.feed(id)))) await storage.set(PATHS.feed(id), rest);
      }
    } else {
      return { ok: false, error: `Unknown restore mode: ${mode}` };
    }
    return { ok: true, summary: read.summary, safetyBackup: safety };
  }

  return {
    storage, init,
    getShared, updateShared, getProfile, updateProfile,
    getDay, patchDay, listDays,
    getPup, savePup,
    exportBackup, readBackup, restoreBackup,
  };
}

// Saved values win; the backup only fills keys that are missing or empty.
function fillMissing(backup, mine) {
  const out = isObj(backup) ? clone(backup) : {};
  for (const [k, v] of Object.entries(isObj(mine) ? mine : {})) {
    if (v == null || v === '') continue; // empty fields get filled from the backup
    out[k] = isObj(v) && isObj(out[k]) ? fillMissing(out[k], v) : clone(v);
  }
  return out;
}

// Shared doc merge for restore: objects merge (saved values win), and
// lists of items are joined by id so no saved item is dropped.
function mergeShared(backup, mine) {
  const b = isObj(backup) ? backup : {};
  const m = isObj(mine) ? mine : {};
  const out = fillMissing(b, Object.fromEntries(Object.entries(m).filter(([, v]) => !Array.isArray(v))));
  for (const k of new Set([...Object.keys(b), ...Object.keys(m)])) {
    if (!Array.isArray(b[k]) && !Array.isArray(m[k])) continue;
    const mineArr = Array.isArray(m[k]) ? m[k] : [];
    const ids = new Set(mineArr.map((x) => x && x.id).filter(Boolean));
    const seen = new Set(mineArr.map((x) => JSON.stringify(x)));
    const extra = (Array.isArray(b[k]) ? b[k] : []).filter((x) =>
      x && x.id ? !ids.has(x.id) : !seen.has(JSON.stringify(x)));
    out[k] = [...clone(mineArr), ...clone(extra)];
  }
  return out;
}
