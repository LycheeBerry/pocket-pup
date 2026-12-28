// The shape of Pocket Pup's saved data, and how to read it safely.
//
// Pocket Pup is for any dog owner: one household can have any number of
// pups, and each pup has its own profile and care routine. Nothing here is
// specific to one dog.
//
// Rule: never lose logged data. "normalize" functions only ADD missing
// fields with defaults. They never drop keys they don't recognise, so data
// written by a newer version survives a round trip through this one.

import { clone, isObj, isDateKey } from './util.js';

export const SCHEMA_VERSION = 2;

// Document paths. One storage = one household.
export const PATHS = {
  settings: 'app/settings',                    // household settings
  pup: (id) => `pups/${id}`,                   // profile, routine, vet, meds, tricks...
  day: (id, date) => `pups/${id}/days/${date}`,// one pup's care log for one day
  days: (id) => `pups/${id}/days`,             // (collection)
  pupState: (id) => `pupState/${id}`,          // virtual-pup state (stats come later)
  person: (pid) => `family/${pid}`,
  feed: (id) => `feed/${id}`,
};

// Care types an owner can switch on or off for each pup.
export const CARE_TYPES = ['meals', 'walks', 'meds', 'potty', 'training', 'grooming', 'weight'];

export function defaultSettings() {
  return { schemaVersion: SCHEMA_VERSION, activePupId: null, weightUnit: 'lb' };
}

export function normalizeSettings(raw) {
  const d = isObj(raw) ? clone(raw) : {};
  const out = { ...defaultSettings(), ...d, schemaVersion: SCHEMA_VERSION };
  if (!['lb', 'kg'].includes(out.weightUnit)) out.weightUnit = 'lb';
  return out;
}

// Species is a plain field so Pocket Pup can grow past dogs without a
// data change. Dogs are the default. Owners can type any species.
export const SPECIES = ['dog', 'cat', 'rabbit', 'bird', 'other'];

// Starting routine for a new pet. Walks are on for dogs and off otherwise;
// owners can switch any care type on or off afterwards.
export function defaultRoutine(species = 'dog') {
  const isDog = species === 'dog';
  return {
    meals: [{ id: 'breakfast', label: 'Breakfast', time: '07:00', cups: 1 }, { id: 'dinner', label: 'Dinner', time: '18:00', cups: 1 }],
    walkGoal: isDog ? 2 : 0,
    track: Object.fromEntries(CARE_TYPES.map((t) => [t, isDog || t !== 'walks'])),
  };
}

export function defaultProfile() {
  return { name: '', species: 'dog', breed: '', color: '', birthday: '', food: '', portion: '', tagline: '', goalWeight: null };
}

// A pup doc. Extra sections (vet, meds, tricks, symptoms...) match
// Nellie's Tracker so its data can come over unchanged.
export function defaultPup(id) {
  return {
    id, archived: false, createdAt: null,
    profile: defaultProfile(),
    routine: defaultRoutine(),
    vet: {}, insurance: {}, membership: {}, emergency: {}, split: {},
    appts: [], meds: [], bills: [], notes: [], symptoms: [], premeds: [], grooming: [],
    costs: [], contribs: [], adventures: [], tricks: [], weights: [],
  };
}

export function normalizePup(raw, id) {
  const base = defaultPup(id);
  const d = isObj(raw) ? clone(raw) : {};
  const out = { ...d, id: d.id || id };
  for (const [k, def] of Object.entries(base)) {
    if (k === 'id' || k === 'createdAt') continue;
    if (Array.isArray(def)) out[k] = Array.isArray(d[k]) ? d[k] : [];
    else if (isObj(def)) out[k] = { ...def, ...(isObj(d[k]) ? d[k] : {}) };
    else if (!(k in d)) out[k] = def;
  }
  out.createdAt = d.createdAt ?? null;
  const r = out.routine;
  r.meals = Array.isArray(r.meals) ? r.meals.filter((m) => isObj(m) && m.id) : defaultRoutine().meals;
  r.track = { ...defaultRoutine().track, ...(isObj(r.track) ? r.track : {}) };
  return out;
}

// A day's care log. Maps are keyed by entry id (or meal id) so two people
// logging at the same moment never overwrite each other.
export const LOGS = ['meals', 'walks', 'meds', 'potty', 'training', 'mood', 'treats', 'water', 'symptoms', 'weight', 'grooming'];

export function emptyDay(date) {
  return { date, ...Object.fromEntries(LOGS.map((k) => [k, {}])) };
}

export function normalizeDay(raw, date) {
  const d = isObj(raw) ? clone(raw) : {};
  const out = { ...emptyDay(date), ...d, date: d.date || date };
  for (const k of LOGS) {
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

// ---- validation of what owners type in ----------------------------------

const TEXT_FIELDS = ['name', 'breed', 'color', 'food', 'portion', 'tagline'];

// Turns form input into clean profile values. Returns { value, errors }.
// Accepts strings from inputs ("41.8") as well as numbers.
export function cleanProfilePatch(patch) {
  const value = {};
  const errors = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (TEXT_FIELDS.includes(k)) {
      const s = String(v ?? '').trim().slice(0, 200);
      if (k === 'name' && !s) errors.name = 'Your pup needs a name.';
      else value[k] = s;
    } else if (k === 'species') {
      const sp = String(v ?? '').trim().toLowerCase().slice(0, 40);
      value.species = sp || 'dog';
    } else if (k === 'birthday') {
      const s = String(v ?? '').trim();
      if (s && !isDateKey(s)) errors.birthday = 'Use a date like 2021-05-14.';
      else value.birthday = s;
    } else if (k === 'goalWeight') {
      const s = String(v ?? '').trim();
      if (!s) { value.goalWeight = null; continue; }
      const n = Number(s.replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0 || n > 400) errors.goalWeight = 'Enter a weight, like 40 or 18.5.';
      else value.goalWeight = Math.round(n * 10) / 10;
    } else {
      value[k] = clone(v); // unknown fields pass through untouched
    }
  }
  return { value, errors };
}

const slug = (s) => String(s).toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'meal';

// Routine edits: meals (list of labels or {id,label,time,cups}), walkGoal, track.
// Existing meal ids are kept so past logs stay linked to the right meal.
export function cleanRoutinePatch(patch, current = defaultRoutine()) {
  const value = {};
  const errors = {};
  if (patch && 'meals' in patch) {
    const list = Array.isArray(patch.meals) ? patch.meals : [];
    if (list.length > 8) errors.meals = 'Up to 8 meals a day.';
    const used = new Set();
    const meals = [];
    for (const m of list) {
      const label = String(isObj(m) ? m.label : m ?? '').trim().slice(0, 40);
      if (!label) continue;
      const saved = (current.meals || []).find((x) => (isObj(m) && m.id ? x.id === m.id : x.label.toLowerCase() === label.toLowerCase()));
      let id = (isObj(m) && m.id) || saved?.id || slug(label);
      for (let i = 2; used.has(id); i++) id = `${slug(label)}-${i}`;
      used.add(id);
      const meal = { id, label };
      const time = [isObj(m) && m.time, saved?.time].find((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t));
      const cups = Number((isObj(m) && m.cups) || saved?.cups);
      if (time) meal.time = time;
      if (cups > 0 && cups <= 20) meal.cups = Math.round(cups * 4) / 4 || 0.25; // quarter cups
      meals.push(meal);
    }
    if (!errors.meals) value.meals = meals;
  }
  if (patch && 'walkGoal' in patch) {
    const n = Number(patch.walkGoal);
    if (!Number.isInteger(n) || n < 0 || n > 10) errors.walkGoal = 'Pick 0 to 10 walks a day.';
    else value.walkGoal = n;
  }
  if (patch && isObj(patch.track)) {
    value.track = {};
    for (const [k, v] of Object.entries(patch.track)) if (CARE_TYPES.includes(k)) value.track[k] = !!v;
  }
  return { value, errors };
}
