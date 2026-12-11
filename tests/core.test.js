import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createMemoryStorage, createLocalStorage, createPocketPupDB,
  normalizePup, normalizeDay, deepMerge, dateKey, PATHS,
} from '../core/index.js';
import { buildLab } from '../scripts/build-lab.mjs';

const fixedNow = () => new Date('2026-12-11T15:00:00').getTime();
const newDB = () => createPocketPupDB(createMemoryStorage(), { now: fixedNow });

function fakeLocalStorage() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

test('a new household starts empty, with no dog built in', async () => {
  const db = newDB();
  const s = await db.init();
  assert.equal(s.activePupId, null);
  assert.deepEqual(await db.listPups(), []);
  assert.equal(await db.getActivePup(), null);
  await db.init(); // safe to run again
});

test('any owner can add their own pups, each with their own routine', async () => {
  const db = newDB(); await db.init();
  assert.equal((await db.createPup({ profile: { name: '  ' } })).ok, false);
  const a = await db.createPup({ profile: { name: 'Biscuit', breed: 'Corgi', goalWeight: '12,5' } });
  assert.equal(a.ok, true);
  assert.equal(a.pup.profile.goalWeight, 12.5);
  assert.deepEqual(a.pup.routine.meals.map((m) => m.label), ['Breakfast', 'Dinner'], 'sensible default routine');
  const b = await db.createPup({
    profile: { name: 'Mochi' },
    routine: { meals: ['Breakfast', 'Lunch', 'Dinner'], walkGoal: 3, track: { meds: false, potty: false } },
  });
  assert.equal(b.ok, true);
  assert.deepEqual(b.pup.routine.meals.map((m) => m.id), ['breakfast', 'lunch', 'dinner']);
  assert.equal(b.pup.routine.track.meds, false);
  assert.equal(b.pup.routine.track.walks, true);
  assert.deepEqual((await db.listPups()).map((p) => p.profile.name), ['Biscuit', 'Mochi']);
  assert.equal((await db.getActivePup()).profile.name, 'Biscuit', 'first pup becomes the active one');
  await db.setActivePup(b.pup.id);
  assert.equal((await db.getActivePup()).profile.name, 'Mochi');
});

test('species: dogs by default, other pets get a routine without walks', async () => {
  const db = newDB(); await db.init();
  const dog = (await db.createPup({ profile: { name: 'Biscuit' } })).pup;
  assert.equal(dog.profile.species, 'dog');
  assert.equal(dog.routine.track.walks, true);
  const cat = (await db.createPup({ profile: { name: 'Miso', species: ' Cat ' } })).pup;
  assert.equal(cat.profile.species, 'cat');
  assert.equal(cat.routine.track.walks, false);
  assert.equal(cat.routine.walkGoal, 0);
  assert.equal(cat.routine.track.meals, true);
  const leash = (await db.createPup({ profile: { name: 'Leash cat', species: 'cat' }, routine: { track: { walks: true }, walkGoal: 1 } })).pup;
  assert.equal(leash.routine.track.walks, true, 'owner choices win');
});

test('editing a pup: decimals work, bad input saves nothing, meal ids stay stable', async () => {
  const db = newDB(); await db.init();
  const { pup } = await db.createPup({ profile: { name: 'Nellie', breed: 'Chow Chow' } });
  let r = await db.updatePup(pup.id, { profile: { goalWeight: '41.8', tagline: ' shy but brave ' } });
  assert.equal(r.ok, true);
  assert.equal(r.pup.profile.goalWeight, 41.8);
  assert.equal(r.pup.profile.tagline, 'shy but brave');
  r = await db.updatePup(pup.id, { profile: { name: '', food: 'kibble' } });
  assert.equal(r.ok, false);
  assert.ok(r.errors.name);
  assert.equal((await db.getPup(pup.id)).profile.food, '');
  r = await db.updatePup(pup.id, { routine: { meals: ['Dinner', 'Second breakfast', 'Breakfast'] } });
  assert.deepEqual(r.pup.routine.meals.map((m) => m.id), ['dinner', 'second-breakfast', 'breakfast']);
  assert.equal((await db.updatePup(pup.id, { routine: { walkGoal: 20 } })).ok, false);
  assert.equal((await db.updatePup(pup.id, { profile: { birthday: 'May 5' } })).ok, false);
  r = await db.updatePup(pup.id, { routine: { track: { grooming: false } } });
  assert.equal(r.pup.routine.track.grooming, false);
  assert.equal(r.pup.routine.track.meals, true, 'other switches untouched');
});

test('archiving keeps the pup and its history', async () => {
  const db = newDB(); await db.init();
  const a = (await db.createPup({ profile: { name: 'A' } })).pup;
  const b = (await db.createPup({ profile: { name: 'B' } })).pup;
  await db.patchDay(a.id, '2026-12-11', { walks: { w: { by: 'me', at: 1 } } });
  await db.archivePup(a.id);
  assert.deepEqual((await db.listPups()).map((p) => p.id), [b.id]);
  assert.equal((await db.getActivePup()).id, b.id);
  assert.equal((await db.listDays(a.id)).length, 1);
  await db.archivePup(a.id, false);
  assert.equal((await db.listPups()).length, 2);
});

test('unknown fields are never dropped (data from newer versions survives)', () => {
  const p = normalizePup({ profile: { name: 'X', favoriteToy: 'duck' }, futureThing: [1, 2] }, 'p1');
  assert.equal(p.profile.favoriteToy, 'duck');
  assert.deepEqual(p.futureThing, [1, 2]);
  assert.deepEqual(p.tricks, []);
  const d = normalizeDay({ meals: { breakfast: { by: 'me' } }, sniffs: 3, walks: { a: { by: 'x' }, b: null } }, '2026-12-11');
  assert.equal(d.sniffs, 3);
  assert.deepEqual(Object.keys(d.walks), ['a'], 'null tombstones are hidden');
});

test('daily logs are per pup; same-moment entries both survive; null undoes', async () => {
  const db = newDB(); await db.init();
  const a = (await db.createPup({ profile: { name: 'A' } })).pup;
  const b = (await db.createPup({ profile: { name: 'B' } })).pup;
  const date = '2026-12-11';
  await db.patchDay(a.id, date, { walks: { w1: { by: 'lily', at: 1 } } });
  await db.patchDay(a.id, date, { walks: { w2: { by: 'randy', at: 1 } } });
  await db.patchDay(a.id, date, { meals: { breakfast: { by: 'leeann', at: 2 } } });
  let day = await db.getDay(a.id, date);
  assert.deepEqual(Object.keys(day.walks).sort(), ['w1', 'w2']);
  assert.equal(day.meals.breakfast.by, 'leeann');
  assert.deepEqual((await db.getDay(b.id, date)).walks, {}, "one pup's log doesn't show on another");
  day = await db.patchDay(a.id, date, { walks: { w1: null } });
  assert.deepEqual(Object.keys(day.walks), ['w2']);
  await assert.rejects(() => db.getDay(a.id, 'yesterday'));
  await assert.rejects(() => db.patchDay('nope', date, {}));
  assert.equal((await db.listDays(a.id)).length, 1);
});

test('backup round trip restores every pup', async () => {
  const db = newDB(); await db.init();
  const a = (await db.createPup({ profile: { name: 'Biscuit', tagline: 'loaf' }, routine: { meals: ['Brekkie'] } })).pup;
  await db.createPup({ profile: { name: 'Mochi' } });
  await db.updateSettings({ weightUnit: 'kg' });
  await db.patchDay(a.id, '2026-12-10', { meals: { brekkie: { by: 'me', at: 5 } } });
  await db.storage.set(PATHS.feed('f1'), { ts: 5, by: 'me', kind: 'msg', text: 'hi' });
  await db.storage.set(PATHS.person('me'), { nickname: 'Me' });
  const backup = JSON.stringify(await db.exportBackup());

  const db2 = newDB(); await db2.init();
  await db2.createPup({ profile: { name: 'Someone else' } });
  const r = await db2.restoreBackup(backup, { mode: 'replace' });
  assert.equal(r.ok, true);
  assert.deepEqual(r.summary.pups, ['Biscuit', 'Mochi']);
  assert.deepEqual((await db2.listPups()).map((p) => p.profile.name), ['Biscuit', 'Mochi']);
  assert.equal((await db2.getPup(a.id)).routine.meals[0].label, 'Brekkie');
  assert.equal((await db2.getDay(a.id, '2026-12-10')).meals.brekkie.by, 'me');
  assert.equal((await db2.storage.get(PATHS.feed('f1'))).text, 'hi');
  assert.equal((await db2.getSettings()).weightUnit, 'kg');
  assert.equal(r.safetyBackup.pups[Object.keys(r.safetyBackup.pups)[0]].pup.profile.name, 'Someone else', 'replace hands back what was there before');
});

const trackerBackup = () => ({
  app: 'nellies-tracker', version: 1, exportedAt: '2026-11-22T00:00:00Z',
  shared: {
    dog: { name: 'Nellie', breed: 'Chow Chow', food: 'salmon kibble', walkGoal: 2 },
    vet: { name: 'Happy Paws' },
    tricks: [{ id: 't1', name: 'Sit' }, { id: 't2', name: 'Paw' }],
    meta: { lastBackup: 1 },
  },
  days: {
    '2026-11-20': { am: { by: 'mom', at: 1 }, pm: { by: 'randy', at: 2 }, walks: { w: { by: 'lily', at: 3 } } },
    junk: {},
  },
  feed: [{ id: 'f9', ts: 1, text: 'old note' }], family: { lily: { nickname: 'Sis' } },
});

test("Nellie's Tracker backups become a pup with a Breakfast/Dinner routine", async () => {
  const db = newDB(); await db.init();
  await db.createPup({ profile: { name: 'Biscuit' } });
  const r = await db.restoreBackup(trackerBackup());
  assert.equal(r.ok, true);
  assert.equal(r.summary.from, "Nellie's Tracker");
  assert.deepEqual(r.summary.pups, ['Nellie']);
  const pups = await db.listPups();
  assert.deepEqual(pups.map((p) => p.profile.name).sort(), ['Biscuit', 'Nellie'], 'existing pups kept');
  const nellie = pups.find((p) => p.profile.name === 'Nellie');
  assert.equal(nellie.profile.food, 'salmon kibble');
  assert.equal(nellie.vet.name, 'Happy Paws');
  assert.equal(nellie.tricks.length, 2);
  const day = await db.getDay(nellie.id, '2026-11-20');
  assert.equal(day.meals.breakfast.by, 'mom');
  assert.equal(day.meals.dinner.by, 'randy');
  assert.equal(day.walks.w.by, 'lily');
  assert.equal((await db.listDays(nellie.id)).length, 1, 'bad day keys are ignored');
  assert.equal((await db.storage.get(PATHS.feed('f9'))).pupId, nellie.id);
});

test('merge restore never overwrites or removes saved data', async () => {
  const db = newDB(); await db.init();
  await db.restoreBackup(trackerBackup());
  const [nellie] = await db.listPups();
  await db.patchDay(nellie.id, '2026-11-20', { meals: { breakfast: { by: 'leeann', at: 9 } } });
  await db.updatePup(nellie.id, { tricks: [{ id: 't1', name: 'Sit pretty' }], profile: { tagline: 'mine' } });
  const again = trackerBackup();
  again.shared.tricks.push({ id: 't3', name: 'Spin' });
  again.days['2026-11-21'] = { am: { by: 'mom', at: 1 } };
  await db.restoreBackup(again);
  assert.equal((await db.listPups()).length, 1, 'same tracker backup merges into the same pup');
  const after = await db.getPup(nellie.id);
  assert.deepEqual(after.tricks.map((t) => t.name), ['Sit pretty', 'Paw', 'Spin'], 'saved edit wins; backup items not saved here are added');
  assert.equal(after.profile.tagline, 'mine');
  assert.equal((await db.getDay(nellie.id, '2026-11-20')).meals.breakfast.by, 'leeann', 'saved value wins');
  assert.equal((await db.getDay(nellie.id, '2026-11-21')).meals.breakfast.by, 'mom', 'missing day added');
});

test('bad backup files are refused and nothing changes', async () => {
  const db = newDB(); await db.init();
  await db.createPup({ profile: { name: 'Biscuit' } });
  for (const bad of ['not json', '{}', JSON.stringify({ app: 'other', shared: {} }), null, JSON.stringify({ app: 'pocket-pup' })]) {
    const r = await db.restoreBackup(bad);
    assert.equal(r.ok, false);
    assert.match(r.error, /isn't a Pocket Pup backup/);
  }
  assert.equal((await db.listPups()).length, 1);
});

test('settings: weight unit is lb or kg', async () => {
  const db = newDB(); await db.init();
  assert.equal((await db.getSettings()).weightUnit, 'lb');
  assert.equal((await db.updateSettings({ weightUnit: 'stone' })).ok, false);
  assert.equal((await db.updateSettings({ weightUnit: 'kg' })).settings.weightUnit, 'kg');
});

test('localStorage adapter survives a reload and ignores other apps', async () => {
  const ls = fakeLocalStorage();
  ls.setItem('nt-photo', 'tracker data');
  const db = createPocketPupDB(createLocalStorage(ls), { now: fixedNow });
  await db.init();
  const { pup } = await db.createPup({ profile: { name: 'Biscuit' } });
  await db.patchDay(pup.id, '2026-12-11', { meals: { breakfast: { by: 'x', at: 1 } } });
  const again = createPocketPupDB(createLocalStorage(ls), { now: fixedNow });
  assert.equal((await again.getActivePup()).profile.name, 'Biscuit');
  assert.equal((await again.listDays(pup.id)).length, 1);
  assert.equal(ls.getItem('nt-photo'), 'tracker data');
});

test('helpers', () => {
  assert.equal(dateKey(new Date(2026, 0, 5)), '2026-01-05');
  assert.deepEqual(deepMerge({ a: { b: 1, c: 2 } }, { a: { c: null, d: 3 } }), { a: { b: 1, d: 3 } });
});

test('the lab page is up to date with the core code', () => {
  const built = readFileSync(new URL('../lab/pocket-pup-lab.html', import.meta.url), 'utf8');
  assert.equal(built, buildLab(), 'run: npm run build:lab');
});
