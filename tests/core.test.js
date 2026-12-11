import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createMemoryStorage, createLocalStorage, createPocketPupDB,
  normalizeShared, normalizeDay, deepMerge, dateKey, PATHS,
} from '../core/index.js';

const fixedNow = () => new Date('2026-12-11T15:00:00').getTime();
const newDB = (initial) => createPocketPupDB(createMemoryStorage(initial), { now: fixedNow });

// A tiny localStorage stand-in for tests.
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

test('first run creates Nellie with her defaults', async () => {
  const db = newDB();
  const r = await db.init();
  assert.deepEqual(r.created, [PATHS.shared, PATHS.pup]);
  const p = await db.getProfile();
  assert.equal(p.name, 'Nellie');
  assert.equal(p.breed, 'Chow Chow');
  assert.equal(p.color, 'Black');
  assert.equal(p.goalWeightLb, 40);
  assert.deepEqual((await db.init()).created, [], 'init is safe to run again');
});

test('profile edits save, accept decimals, and reject bad input without saving', async () => {
  const db = newDB(); await db.init();
  let r = await db.updateProfile({ goalWeightLb: '41.8', tagline: '  shy but brave ' });
  assert.equal(r.ok, true);
  assert.equal(r.profile.goalWeightLb, 41.8);
  assert.equal(r.profile.tagline, 'shy but brave');
  r = await db.updateProfile({ name: '   ', food: 'kibble' });
  assert.equal(r.ok, false);
  assert.ok(r.errors.name);
  assert.equal((await db.getProfile()).food, '', 'nothing saved when any field is invalid');
  assert.equal((await db.updateProfile({ birthday: 'May 5' })).ok, false);
  assert.equal((await db.updateProfile({ birthday: '2021-05-05' })).ok, true);
});

test('unknown fields are never dropped (data from newer versions survives)', () => {
  const s = normalizeShared({ dog: { name: 'Nellie', favoriteToy: 'duck' }, futureThing: [1, 2] });
  assert.equal(s.dog.favoriteToy, 'duck');
  assert.deepEqual(s.futureThing, [1, 2]);
  assert.equal(s.dog.breed, 'Chow Chow', 'missing fields get defaults');
  const d = normalizeDay({ am: { by: 'me', at: 1 }, sniffs: 3, walks: { a: { by: 'x' }, b: null } }, '2026-12-11');
  assert.equal(d.sniffs, 3);
  assert.deepEqual(Object.keys(d.walks), ['a'], 'null tombstones are hidden');
});

test('daily logs: two entries at the same moment both survive, null undoes one', async () => {
  const db = newDB(); await db.init();
  const date = '2026-12-11';
  await db.patchDay(date, { walks: { w1: { by: 'lily', at: 1 } } });
  await db.patchDay(date, { walks: { w2: { by: 'randy', at: 1 } } });
  await db.patchDay(date, { am: { by: 'leeann', at: 2 } });
  let day = await db.getDay(date);
  assert.deepEqual(Object.keys(day.walks).sort(), ['w1', 'w2']);
  assert.equal(day.am.by, 'leeann');
  day = await db.patchDay(date, { walks: { w1: null } });
  assert.deepEqual(Object.keys(day.walks), ['w2']);
  const empty = await db.getDay('2026-12-10');
  assert.equal(empty.am, null);
  await assert.rejects(() => db.getDay('yesterday'));
  assert.equal((await db.listDays()).length, 1);
});

test('backup round trip restores everything', async () => {
  const db = newDB(); await db.init();
  await db.updateProfile({ tagline: 'fluffy bear' });
  await db.patchDay('2026-12-10', { pm: { by: 'leeann', at: 5 } });
  await db.storage.set(PATHS.feed('f1'), { ts: 5, by: 'leeann', kind: 'msg', text: 'hi' });
  await db.storage.set(PATHS.family('leeann'), { nickname: 'Leeann' });
  const backup = JSON.stringify(await db.exportBackup());

  const db2 = newDB(); await db2.init();
  const r = await db2.restoreBackup(backup, { mode: 'replace' });
  assert.equal(r.ok, true);
  assert.equal(r.summary.days, 1);
  assert.equal((await db2.getProfile()).tagline, 'fluffy bear');
  assert.equal((await db2.getDay('2026-12-10')).pm.by, 'leeann');
  assert.equal((await db2.storage.get(PATHS.feed('f1'))).text, 'hi');
  assert.ok(r.safetyBackup, 'replace hands back a copy of what was there before');
});

test('merge restore never overwrites or removes saved data', async () => {
  const db = newDB(); await db.init();
  await db.patchDay('2026-12-11', { am: { by: 'lily', at: 9 } });
  await db.updateShared({ tricks: [{ id: 't1', name: 'Sit' }] });
  const backup = {
    app: 'nellies-tracker', version: 1, exportedAt: '2026-11-22T00:00:00Z',
    shared: { dog: { name: 'Nellie', food: 'salmon kibble' }, tricks: [{ id: 't1', name: 'OLD' }, { id: 't2', name: 'Paw' }] },
    days: { '2026-12-11': { am: { by: 'mom', at: 1 }, pm: { by: 'randy', at: 2 } }, '2026-11-20': { am: { by: 'mom', at: 1 } }, 'junk': {} },
    feed: [{ id: 'f9', ts: 1, text: 'old note' }], family: {},
  };
  const r = await db.restoreBackup(backup);
  assert.equal(r.ok, true);
  assert.equal(r.summary.from, "Nellie's Tracker");
  const day = await db.getDay('2026-12-11');
  assert.equal(day.am.by, 'lily', 'saved value wins');
  assert.equal(day.pm.by, 'randy', 'missing value is filled from backup');
  assert.equal((await db.getDay('2026-11-20')).am.by, 'mom');
  const shared = await db.getShared();
  assert.deepEqual(shared.tricks.map((t) => t.name), ['Sit', 'Paw']);
  assert.equal(shared.dog.food, 'salmon kibble');
  assert.equal((await db.listDays()).length, 2, 'bad day keys are ignored');
});

test('bad backup files are refused and nothing changes', async () => {
  const db = newDB(); await db.init();
  for (const bad of ['not json', '{}', JSON.stringify({ app: 'other', shared: {} }), null]) {
    const r = await db.restoreBackup(bad);
    assert.equal(r.ok, false);
    assert.match(r.error, /isn't a Pocket Pup backup/);
  }
  assert.equal((await db.getProfile()).name, 'Nellie');
});

test('localStorage adapter saves, lists by collection and ignores other apps', async () => {
  const ls = fakeLocalStorage();
  ls.setItem('nt-photo', 'tracker data');
  const db = createPocketPupDB(createLocalStorage(ls), { now: fixedNow });
  await db.init();
  await db.patchDay('2026-12-11', { am: { by: 'x', at: 1 } });
  await db.updateProfile({ tagline: 'saved' });
  const again = createPocketPupDB(createLocalStorage(ls), { now: fixedNow });
  assert.equal((await again.getProfile()).tagline, 'saved', 'survives a reload');
  assert.equal((await again.listDays()).length, 1);
  assert.equal(ls.getItem('nt-photo'), 'tracker data');
});

test('helpers', () => {
  assert.equal(dateKey(new Date(2026, 0, 5)), '2026-01-05');
  assert.deepEqual(deepMerge({ a: { b: 1, c: 2 } }, { a: { c: null, d: 3 } }), { a: { b: 1, d: 3 } });
});

test('the lab page is up to date with the core code', async () => {
  const { readFileSync } = await import('node:fs');
  const { buildLab } = await import('../scripts/build-lab.mjs');
  const built = readFileSync(new URL('../lab/pocket-pup-lab.html', import.meta.url), 'utf8');
  assert.equal(built, buildLab(), 'run: npm run build:lab');
});
