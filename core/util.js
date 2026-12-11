// Small helpers shared by the core modules. No DOM, no visuals.

export const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

export const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

// Local calendar date as YYYY-MM-DD (the key used for daily logs).
export function dateKey(d = new Date()) {
  const dt = d instanceof Date ? d : new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const isDateKey = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

// Recursive merge: objects merge key by key, everything else is replaced.
// A value of null deletes that key (used to undo a log entry).
export function deepMerge(base, patch) {
  const out = isObj(base) ? { ...base } : {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (v === null) delete out[k];
    else if (isObj(v) && isObj(out[k])) out[k] = deepMerge(out[k], v);
    else if (isObj(v)) out[k] = deepMerge({}, v);
    else out[k] = clone(v);
  }
  return out;
}
