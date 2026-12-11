// Storage adapters. Every adapter stores JSON documents by path
// (for example "tracker/nellie" or "days/2026-12-11"), the same layout
// Nellie's Tracker uses, so both apps can share one set of data later.
//
// Adapter interface (all async):
//   get(path)            -> data object or null
//   set(path, data)      -> replaces the document
//   delete(path)
//   list(collection)     -> [{ path, id, data }] for "days", "feed", ...
//
// Swap in an artifact-db or Supabase adapter later without touching the logic.

import { clone } from './util.js';

const colOf = (path) => path.split('/').slice(0, -1).join('/');
const idOf = (path) => path.split('/').pop();

function checkPath(path) {
  if (typeof path !== 'string' || !/^[\w-]+(\/[\w.-]+)+$/.test(path)) {
    throw new Error(`Bad document path: ${path}`);
  }
}

export function createMemoryStorage(initial = {}) {
  const docs = new Map(Object.entries(clone(initial)));
  return {
    async get(path) { checkPath(path); return docs.has(path) ? clone(docs.get(path)) : null; },
    async set(path, data) { checkPath(path); docs.set(path, clone(data)); },
    async delete(path) { checkPath(path); docs.delete(path); },
    async list(col) {
      return [...docs.entries()]
        .filter(([p]) => colOf(p) === col)
        .map(([p, d]) => ({ path: p, id: idOf(p), data: clone(d) }));
    },
  };
}

// Browser storage (localStorage or anything with the same methods).
// Keys are namespaced so other apps on the same site can't collide.
export function createLocalStorage(ls = globalThis.localStorage, prefix = 'pocketpup:') {
  if (!ls) throw new Error('localStorage is not available');
  const key = (p) => prefix + p;
  return {
    async get(path) {
      checkPath(path);
      const raw = ls.getItem(key(path));
      if (raw == null) return null;
      try { return JSON.parse(raw); } catch { return null; }
    },
    async set(path, data) { checkPath(path); ls.setItem(key(path), JSON.stringify(data)); },
    async delete(path) { checkPath(path); ls.removeItem(key(path)); },
    async list(col) {
      const out = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (!k || !k.startsWith(prefix)) continue;
        const p = k.slice(prefix.length);
        if (colOf(p) !== col) continue;
        try { out.push({ path: p, id: idOf(p), data: JSON.parse(ls.getItem(k)) }); } catch { /* skip unreadable */ }
      }
      return out;
    },
  };
}
