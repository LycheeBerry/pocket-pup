// The shape of Pocket Pup's saved data, and how to read it safely.
//
// Rule from the project plan: never lose logged data. So "normalize"
// functions only ever ADD missing fields with defaults. They never drop
// keys they don't recognise, so data written by a newer version (or by
// Nellie's Tracker) survives a round trip through this one.

import { clone, isObj, isDateKey } from './util.js';

export const SCHEMA_VERSION = 1;

// Document paths, shared with Nellie's Tracker.
export const PATHS = {
  shared: 'tracker/nellie', // profile, vet, meds list, tricks... (one doc)
  pup: 'pup/state',         // virtual-pup state (stats arrive in step 3)
  day: (date) => `days/${date}`,
  family: (pid) => `family/${pid}`,
  feed: (id) => `feed/${id}`,
};
export const COLLECTIONS = ['days', 'family', 'feed'];

export function defaultDog() {
  return {
    name: 'Nellie',
    breed: 'Chow Chow',
    color: 'Black',
    birthday: '',      // YYYY-MM-DD or ''
    food: '',
    portion: '',
    tagline: '',
    walkGoal: 2,       // walks per day
    goalWeightLb: 40,
  };
}

// Same top-level keys as Nellie's Tracker's shared doc.
export function defaultShared() {
  return {
    dog: defaultDog(),
    vet: { name: '', phone: '', address: '' },
    insurance: {}, membership: {},
    appts: [], meds: [], bills: [], notes: [], symptoms: [], premeds: [], grooming: [],
    meta: {}, costs: [], split: {}, contribs: [], emergency: {}, adventures: [], tricks: [],
  };
}

export function normalizeShared(raw) {
  const base = defaultShared();
  const d = isObj(raw) ? clone(raw) : {};
  const out = { ...d }; // keep unknown keys
  for (const [k, def] of Object.entries(base)) {
    if (Array.isArray(def)) out[k] = Array.isArray(d[k]) ? d[k] : [];
    else out[k] = { ...def, ...(isObj(d[k]) ? d[k] : {}) };
  }
  out.meta = { ...out.meta, schemaVersion: SCHEMA_VERSION };
  return out;
}

// A day's care log. Maps are keyed by entry id so two people logging
// at the same moment never overwrite each other.
export function emptyDay(date) {
  return { date, am: null, pm: null, walks: {}, meds: {}, potty: {}, training: {} };
}

export function normalizeDay(raw, date) {
  const d = isObj(raw) ? clone(raw) : {};
  const out = { ...emptyDay(date), ...d, date: d.date || date };
  for (const k of ['walks', 'meds', 'potty', 'training']) {
    const m = isObj(out[k]) ? out[k] : {};
    // Old data can hold null tombstones; hide them when reading.
    out[k] = Object.fromEntries(Object.entries(m).filter(([, v]) => v != null));
  }
  return out;
}

export function defaultPupState() {
  return { schemaVersion: SCHEMA_VERSION, createdAt: null, stats: {}, lastUpdated: null };
}

export function normalizePupState(raw) {
  const d = isObj(raw) ? clone(raw) : {};
  return { ...defaultPupState(), ...d, stats: isObj(d.stats) ? d.stats : {} };
}

// ---- profile validation -------------------------------------------------

const TEXT_FIELDS = ['name', 'breed', 'color', 'food', 'portion', 'tagline'];

// Turns form input into clean profile values. Returns { value, errors }.
// Accepts strings from inputs ("41.8") as well as numbers.
export function cleanDogPatch(patch) {
  const value = {};
  const errors = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (TEXT_FIELDS.includes(k)) {
      const s = String(v ?? '').trim().slice(0, 200);
      if (k === 'name' && !s) errors.name = 'She needs a name.';
      else value[k] = s;
    } else if (k === 'birthday') {
      const s = String(v ?? '').trim();
      if (s && !isDateKey(s)) errors.birthday = 'Use a date like 2021-05-14.';
      else value.birthday = s;
    } else if (k === 'goalWeightLb') {
      const n = Number(String(v).replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0 || n > 300) errors.goalWeightLb = 'Enter a weight in pounds, like 40 or 41.8.';
      else value.goalWeightLb = Math.round(n * 10) / 10;
    } else if (k === 'walkGoal') {
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0 || n > 10) errors.walkGoal = 'Pick 0 to 10 walks a day.';
      else value.walkGoal = n;
    } else {
      value[k] = clone(v); // unknown fields pass through untouched
    }
  }
  return { value, errors };
}
