// Pocket Pup's data layer: pups, daily care logs, backup and restore.
// Works with any storage adapter from storage.js. No visuals here.
//
// One storage holds one household. A household can have any number of
// pups; each has its own profile, routine and care logs.

import { clone, isObj, isDateKey, deepMerge, dateKey, uid } from './util.js';
import {
  PATHS, normalizeSettings, normalizePup, defaultPup, normalizeDay, emptyDay,
  normalizePupState, cleanProfilePatch, cleanRoutinePatch, defaultRoutine, SCHEMA_VERSION,
} from './model.js';

export const BACKUP_APP = 'pocket-pup';
const TRACKER_APP = 'nellies-tracker';

export function createPocketPupDB(storage, { now = () => Date.now() } = {}) {
  if (!storage) throw new Error('A storage adapter is required');

  // ---- household settings -----------------------------------------------

  async function getSettings() { return normalizeSettings(await storage.get(PATHS.settings)); }

  async function updateSettings(patch) {
    const p = { ...patch };
    if ('weightUnit' in p && !['lb', 'kg'].includes(p.weightUnit)) return { ok: false, errors: { weightUnit: 'Pick lb or kg.' } };
    const next = normalizeSettings(deepMerge(await storage.get(PATHS.settings), p));
    await storage.set(PATHS.settings, next);
    return { ok: true, errors: {}, settings: next };
  }

  // Safe to call on every open.
  async function init() {
    if (!(await storage.get(PATHS.settings))) await storage.set(PATHS.settings, normalizeSettings({}));
    return getSettings();
  }

  // ---- pups --------------------------------------------------------------

  async function listPups({ includeArchived = false } = {}) {
    const rows = await storage.list('pups');
    return rows
      .map((r) => normalizePup(r.data, r.id))
      .filter((p) => includeArchived || !p.archived)
      .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  }

  async function getPup(id) {
    const raw = await storage.get(PATHS.pup(id));
    return raw ? normalizePup(raw, id) : null;
  }

  // Add a pup. profile needs at least a name; routine is optional.
  // Returns { ok, pup, errors }.
  async function createPup({ profile = {}, routine } = {}) {
    const p = cleanProfilePatch({ name: '', ...profile });
    const species = p.value.species || 'dog';
    const r = routine ? cleanRoutinePatch(routine, defaultRoutine(species)) : { value: {}, errors: {} };
    const errors = { ...p.errors, ...r.errors };
    if (Object.keys(errors).length) return { ok: false, errors };
    const id = uid();
    const base = defaultPup(id);
    const start = defaultRoutine(species);
    const pup = normalizePup({
      ...base, createdAt: now(),
      profile: { ...base.profile, ...p.value },
      routine: { ...start, ...r.value, track: { ...start.track, ...(r.value.track || {}) } },
    }, id);
    await storage.set(PATHS.pup(id), pup);
    await storage.set(PATHS.pupState(id), { ...normalizePupState({}), createdAt: now() });
    const s = await getSettings();
    if (!s.activePupId) await updateSettings({ activePupId: id });
    return { ok: true, errors: {}, pup };
  }

  // Edit a pup: { profile, routine, ...other sections }.
  // Nothing is saved if any field is invalid. Returns { ok, pup, errors }.
  async function updatePup(id, patch = {}) {
    const cur = await getPup(id);
    if (!cur) return { ok: false, errors: { pup: "That pup wasn't found." } };
    const { profile, routine, id: _ignore, ...rest } = patch;
    const p = profile ? cleanProfilePatch(profile) : { value: {}, errors: {} };
    const r = routine ? cleanRoutinePatch(routine, cur.routine) : { value: {}, errors: {} };
    const errors = { ...p.errors, ...r.errors };
    if (Object.keys(errors).length) return { ok: false, errors, pup: cur };
    const next = normalizePup({
      ...deepMerge(cur, rest),
      profile: { ...cur.profile, ...p.value },
      routine: { ...cur.routine, ...r.value, track: { ...cur.routine.track, ...(r.value.track || {}) } },
    }, id);
    await storage.set(PATHS.pup(id), next);
    return { ok: true, errors: {}, pup: next };
  }

  // Pups are archived, never deleted, so their history is kept.
  async function archivePup(id, archived = true) {
    const res = await updatePup(id, { archived });
    if (res.ok && archived) {
      const s = await getSettings();
      if (s.activePupId === id) {
        const other = (await listPups())[0];
        await updateSettings({ activePupId: other ? other.id : null });
      }
    }
    return res;
  }

  async function getActivePup() {
    const s = await getSettings();
    return (s.activePupId && (await getPup(s.activePupId))) || null;
  }

  async function setActivePup(id) {
    if (!(await getPup(id))) return { ok: false, errors: { pup: "That pup wasn't found." } };
    return updateSettings({ activePupId: id });
  }

  // ---- daily logs -------------------------------------------------------

  function checkDate(date) { if (!isDateKey(date)) throw new Error(`Bad date: ${date}`); }

  async function getDay(pupId, date = dateKey(new Date(now()))) {
    checkDate(date);
    return normalizeDay(await storage.get(PATHS.day(pupId, date)), date);
  }

  // Merge a patch into a day. A null value removes that entry (undo).
  async function patchDay(pupId, date, patch) {
    checkDate(date);
    if (!(await storage.get(PATHS.pup(pupId)))) throw new Error(`Unknown pup: ${pupId}`);
    const cur = (await storage.get(PATHS.day(pupId, date))) || emptyDay(date);
    const next = { ...deepMerge(cur, patch), date };
    await storage.set(PATHS.day(pupId, date), next);
    return normalizeDay(next, date);
  }

  async function listDays(pupId) {
    return (await storage.list(PATHS.days(pupId)))
      .map((r) => normalizeDay(r.data, r.data?.date || r.id))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  // ---- virtual pup state ------------------------------------------------

  async function getPupState(pupId) { return normalizePupState(await storage.get(PATHS.pupState(pupId))); }

  async function savePupState(pupId, state) {
    const next = { ...normalizePupState(state), lastUpdated: now() };
    await storage.set(PATHS.pupState(pupId), next);
    return next;
  }

  // ---- backup & restore -------------------------------------------------

  async function exportBackup() {
    await updateSettings({ lastBackup: now() });
    const out = {
      app: BACKUP_APP, version: SCHEMA_VERSION, exportedAt: new Date(now()).toISOString(),
      settings: await getSettings(), pups: {}, family: {}, feed: [],
    };
    for (const pup of await listPups({ includeArchived: true })) {
      const days = {};
      for (const r of await storage.list(PATHS.days(pup.id))) days[r.data?.date || r.id] = r.data;
      out.pups[pup.id] = { pup, state: await storage.get(PATHS.pupState(pup.id)), days };
    }
    for (const r of await storage.list('family')) out.family[r.id] = r.data;
    out.feed = (await storage.list('feed')).map((r) => ({ id: r.id, ...r.data })).sort((a, b) => (b.ts || 0) - (a.ts || 0));
    return out;
  }

  // Reads a backup from Pocket Pup or from Nellie's Tracker.
  // Returns { ok, error?, backup?, summary? } and never touches storage.
  function readBackup(input) {
    let data = input;
    const bad = { ok: false, error: "That file isn't a Pocket Pup backup." };
    if (typeof input === 'string') { try { data = JSON.parse(input); } catch { return bad; } }
    if (!isObj(data)) return bad;
    let backup;
    if (data.app === TRACKER_APP && isObj(data.shared)) backup = fromTracker(data);
    else if (data.app === BACKUP_APP && isObj(data.pups)) backup = fromPocketPup(data);
    else return bad;
    const pups = Object.values(backup.pups);
    const summary = {
      from: data.app === TRACKER_APP ? "Nellie's Tracker" : 'Pocket Pup',
      exportedAt: data.exportedAt || null,
      pups: pups.map((p) => p.pup.profile.name || 'Unnamed pup'),
      days: pups.reduce((n, p) => n + Object.keys(p.days).length, 0),
      familyUpdates: backup.feed.length,
      people: Object.keys(backup.family).length,
    };
    return { ok: true, backup, summary };
  }

  // mode "merge" (default): keeps everything already saved and only adds
  //   what's missing. Where both have a value, the saved one wins.
  // mode "replace": makes the data match the backup exactly. A safety
  //   backup of the current data is returned first so nothing is lost.
  async function restoreBackup(input, { mode = 'merge' } = {}) {
    if (!['merge', 'replace'].includes(mode)) return { ok: false, error: `Unknown restore mode: ${mode}` };
    const read = readBackup(input);
    if (!read.ok) return read;
    const b = read.backup;
    const safety = await exportBackup();

    if (mode === 'replace') {
      for (const pup of await listPups({ includeArchived: true })) {
        for (const r of await storage.list(PATHS.days(pup.id))) await storage.delete(r.path);
        await storage.delete(PATHS.pupState(pup.id));
        await storage.delete(PATHS.pup(pup.id));
      }
      for (const col of ['family', 'feed']) for (const r of await storage.list(col)) await storage.delete(r.path);
    }
    for (const [id, { pup, state, days }] of Object.entries(b.pups)) {
      const mine = mode === 'merge' ? await storage.get(PATHS.pup(id)) : null;
      await storage.set(PATHS.pup(id), normalizePup(mine ? mergeLists(pup, mine) : pup, id));
      const myState = mode === 'merge' ? await storage.get(PATHS.pupState(id)) : null;
      if (!myState) await storage.set(PATHS.pupState(id), normalizePupState(state || { createdAt: now() }));
      for (const [d, v] of Object.entries(days)) {
        const myDay = mode === 'merge' ? await storage.get(PATHS.day(id, d)) : null;
        await storage.set(PATHS.day(id, d), { ...fillMissing(v, myDay || {}), date: d });
      }
    }
    for (const [pid, v] of Object.entries(b.family)) {
      const mine = mode === 'merge' ? await storage.get(PATHS.person(pid)) : null;
      await storage.set(PATHS.person(pid), fillMissing(v, mine || {}));
    }
    for (const { id, ...rest } of b.feed) {
      if (mode === 'replace' || !(await storage.get(PATHS.feed(id)))) await storage.set(PATHS.feed(id), rest);
    }
    const s = await getSettings();
    if (mode === 'replace' && b.settings) await storage.set(PATHS.settings, normalizeSettings({ ...b.settings, lastBackup: s.lastBackup }));
    if (!s.activePupId || !(await getPup((await getSettings()).activePupId))) {
      const first = (await listPups())[0];
      await updateSettings({ activePupId: first ? first.id : null });
    }
    return { ok: true, summary: read.summary, safetyBackup: safety };
  }

  return {
    storage, init, getSettings, updateSettings,
    listPups, getPup, createPup, updatePup, archivePup, getActivePup, setActivePup,
    getDay, patchDay, listDays,
    getPupState, savePupState,
    exportBackup, readBackup, restoreBackup,
  };
}

// ---- backup formats -------------------------------------------------------

function fromPocketPup(data) {
  const pups = {};
  for (const [id, entry] of Object.entries(data.pups)) {
    if (!isObj(entry) || !isObj(entry.pup)) continue;
    const days = Object.fromEntries(Object.entries(isObj(entry.days) ? entry.days : {}).filter(([d]) => isDateKey(d)));
    pups[id] = { pup: entry.pup, state: isObj(entry.state) ? entry.state : null, days };
  }
  return {
    settings: isObj(data.settings) ? data.settings : null,
    pups,
    family: isObj(data.family) ? data.family : {},
    feed: Array.isArray(data.feed) ? data.feed.filter((f) => isObj(f) && f.id) : [],
  };
}

// Nellie's Tracker kept one dog in a "shared" doc with am/pm meals.
// Turn it into one Pocket Pup pup with a Breakfast/Dinner routine.
// A stable id means restoring the same tracker backup twice merges.
export function fromTracker(data) {
  const s = data.shared;
  const dog = isObj(s.dog) ? s.dog : {};
  const id = 'tracker-' + String(dog.name || 'pup').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const { dog: _d, meta: _m, ...sections } = s;
  const pup = {
    ...sections,
    id,
    createdAt: Date.parse(data.exportedAt) || null,
    profile: {
      name: dog.name || '', species: 'dog', breed: dog.breed || '', color: dog.color || '', birthday: dog.birthday || '',
      food: dog.food || '', portion: dog.portion || '', tagline: dog.tagline || '',
      goalWeight: dog.goalWeight ?? dog.goalWeightLb ?? null,
    },
    routine: { walkGoal: Number.isInteger(dog.walkGoal) ? dog.walkGoal : 2 },
    importedFrom: TRACKER_APP,
  };
  const days = {};
  for (const [d, v] of Object.entries(isObj(data.days) ? data.days : {})) {
    if (!isDateKey(d) || !isObj(v)) continue;
    const { am, pm, ...rest } = v;
    const meals = { ...(isObj(v.meals) ? v.meals : {}) };
    if (am) meals.breakfast = am;
    if (pm) meals.dinner = pm;
    days[d] = { ...rest, meals, date: d };
  }
  return {
    settings: null,
    pups: { [id]: { pup, state: null, days } },
    family: isObj(data.family) ? data.family : {},
    feed: Array.isArray(data.feed) ? data.feed.filter((f) => isObj(f) && f.id).map((f) => ({ pupId: id, ...f })) : [],
  };
}

// ---- merge helpers ----------------------------------------------------------

// Saved values win; the backup only fills keys that are missing or empty.
function fillMissing(backup, mine) {
  const out = isObj(backup) ? clone(backup) : {};
  for (const [k, v] of Object.entries(isObj(mine) ? mine : {})) {
    if (v == null || v === '') continue; // empty fields get filled from the backup
    out[k] = isObj(v) && isObj(out[k]) ? fillMissing(out[k], v) : clone(v);
  }
  return out;
}

// Like fillMissing, but lists of items are joined by id so no saved item
// is dropped and backup items that aren't saved yet are added.
function mergeLists(backup, mine) {
  const b = isObj(backup) ? backup : {};
  const m = isObj(mine) ? mine : {};
  const out = fillMissing(b, Object.fromEntries(Object.entries(m).filter(([, v]) => !Array.isArray(v))));
  for (const k of new Set([...Object.keys(b), ...Object.keys(m)])) {
    if (!Array.isArray(b[k]) && !Array.isArray(m[k])) continue;
    const mineArr = Array.isArray(m[k]) ? m[k] : [];
    const ids = new Set(mineArr.map((x) => x && x.id).filter(Boolean));
    const seen = new Set(mineArr.map((x) => JSON.stringify(x)));
    const extra = (Array.isArray(b[k]) ? b[k] : []).filter((x) => (x && x.id ? !ids.has(x.id) : !seen.has(JSON.stringify(x))));
    out[k] = [...clone(mineArr), ...clone(extra)];
  }
  return out;
}
