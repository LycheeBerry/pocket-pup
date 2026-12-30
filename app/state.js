// What the screens are showing right now, loaded from the saved data.
import { createPocketPupDB, createLocalStorage, createCare, PATHS } from '../core/index.js';
import { store } from './device.js';
import * as auth from './auth.js';

export const S = {
  account: null, db: null, care: null,
  settings: {}, people: [], pups: [], pup: null, status: null, feed: [],
  tab: 'home',
  visit: null, // a room the pup is visiting for a moment, like the kitchen
};

// Each account has its own household, so two people can share a computer.
export function openHousehold(account) {
  S.account = account;
  S.db = account && createPocketPupDB(createLocalStorage(store, `pocketpup:${account.id}:`));
  S.care = account && createCare(S.db);
  S.tab = 'home';
}

export async function load() {
  if (!S.db) return;
  S.settings = await S.db.init();
  S.pups = await S.db.listPups();
  S.pup = (await S.db.getActivePup()) || S.pups[0] || null;
  S.status = S.pup && await S.care.status(S.pup.id);
  S.feed = await S.care.listFeed();
  S.people = (await S.db.storage.list('family'))
    .map((r) => ({ id: r.id, ...r.data }))
    .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
}

export const COLORS = ['#c24e70', '#3f6fae', '#2b7a62', '#96620c', '#7459b3', '#a8523a'];

export async function savePerson(person) {
  const { id, ...rest } = person;
  await S.db.storage.set(PATHS.person(id), { joinedAt: Date.now(), color: COLORS[S.people.length % COLORS.length], ...rest });
}

// The owner is always in their own family.
export async function addMe() {
  const { id, name } = S.account;
  if (!(await S.db.storage.get(PATHS.person(id)))) await savePerson({ id, name, role: 'Owner' });
}

export const person = (id) => S.people.find((p) => p.id === id) || { id, name: 'Someone', color: '#7a6474' };
export const petName = (pup = S.pup) => pup?.profile.name || 'Your pup';
export { auth };
