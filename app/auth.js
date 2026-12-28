// Accounts. PREVIEW ONLY: profiles live on this device and any 6 digits work
// as the code. Supabase replaces the inside of this file; the screens only
// use the functions below, so they won't need to change.
import { uid } from '../core/index.js';
import { store } from './device.js';

export const PREVIEW = true;
const ACCOUNTS = 'pocketpup-accounts';
const SESSION = 'pocketpup-session';

const clean = (email) => String(email).trim().toLowerCase();
const accounts = () => { try { return JSON.parse(store.getItem(ACCOUNTS)) || {}; } catch { return {}; } };
const save = (all) => store.setItem(ACCOUNTS, JSON.stringify(all));

export const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(email));

export function current() {
  const id = store.getItem(SESSION);
  return Object.values(accounts()).find((a) => a.id === id) || null;
}

export async function hasProfile(email) { return Object.hasOwn(accounts(), clean(email)); }

export async function sendCode(email) {
  return validEmail(email) ? { ok: true } : { ok: false, error: 'Check that email address.' };
}

// Signs in, creating the profile first if this email is new.
export async function verifyCode(email, code, name = '') {
  if (!/^\d{6}$/.test(String(code).trim())) return { ok: false, error: 'The code is 6 numbers.' };
  const all = accounts();
  const key = clean(email);
  if (!Object.hasOwn(all, key)) all[key] = { id: uid(), email: key, name: name.trim() || 'Me', createdAt: Date.now() };
  save(all);
  store.setItem(SESSION, all[key].id);
  return { ok: true, account: all[key] };
}

export async function rename(name) {
  const me = current();
  const all = accounts();
  if (!me || !name.trim()) return me;
  all[me.email] = { ...me, name: name.trim() };
  save(all);
  return all[me.email];
}

export function signOut() { store.removeItem(SESSION); }
