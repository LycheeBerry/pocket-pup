import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPocketPupDB, createMemoryStorage, createCare, careStatus, timeOn, shiftDay } from '../core/index.js';
import { buildArt } from '../scripts/build-art.mjs';

const DAY = new Date(2026, 11, 28).getTime();
const at = (hhmm, day = 0) => timeOn(shiftDay(DAY, day), hhmm);

// A pup who joined a week ago, with a clock the test can move.
async function setup(routine, meds = []) {
  let now = at('06:00', -7);
  const clock = { now: () => now };
  const db = createPocketPupDB(createMemoryStorage(), clock);
  await db.init();
  const { pup } = await db.createPup({ profile: { name: 'Biscuit' }, routine });
  if (meds.length) await db.updatePup(pup.id, { meds });
  const care = createCare(db, clock);
  return { db, care, id: pup.id, go: (t) => { now = t; }, status: () => care.status(pup.id) };
}

test('food is full after a meal and runs down to the next one', async () => {
  const t = await setup();
  t.go(at('08:00'));
  assert.equal((await t.status()).food.last, null);
  assert.equal((await t.status()).feeling, 'sad', 'a pup with no meals yet is hungry');
  await t.care.logMeal(t.id, { by: 'me', mealId: 'breakfast', ate: 'all' });
  assert.equal((await t.status()).food.value, 100);
  t.go(at('13:00'));
  const half = (await t.status()).food;
  assert.equal(half.value, 50);
  assert.equal(half.next.meal.id, 'dinner');
  t.go(at('19:00'));
  assert.equal((await t.status()).food.value, 8);
});

test('an early breakfast counts as breakfast, and a skipped one moves on', async () => {
  const t = await setup();
  t.go(at('06:00'));
  await t.care.logMeal(t.id, { by: 'me', mealId: 'breakfast' });
  assert.equal((await t.status()).food.next.at, at('18:00'));
  t.go(at('17:00'));
  await t.care.logMeal(t.id, { by: 'me', mealId: 'dinner' });
  assert.equal((await t.status()).food.next.at, at('07:00', 1), 'dinner is done, so breakfast tomorrow');
});

test('a meal nobody ate does not fill the bowl meter', async () => {
  const t = await setup();
  t.go(at('08:00'));
  await t.care.logMeal(t.id, { by: 'me', mealId: 'breakfast', ate: 'none' });
  assert.equal((await t.status()).food.last, null);
});

test('two breakfasts are both kept', async () => {
  const t = await setup();
  t.go(at('08:00'));
  await t.care.logMeal(t.id, { by: 'me', mealId: 'breakfast' });
  await t.care.logMeal(t.id, { by: 'sam', mealId: 'breakfast' });
  assert.equal(Object.keys((await t.db.getDay(t.id, '2026-12-28')).meals).length, 2);
});

test('health follows the walks and meds due so far, and stays gentle', async () => {
  const t = await setup({ walkGoal: 2 }, [{ id: 'm1', name: 'Allergy pill', time: '08:00' }]);
  t.go(at('07:30'));
  assert.equal((await t.status()).health.value, 100, 'nothing is due yet');
  t.go(at('09:00'));
  assert.equal((await t.status()).health.value, 40);
  await t.care.log(t.id, 'meds', { medId: 'm1', by: 'me' });
  assert.equal((await t.status()).health.value, 100);
  t.go(at('21:00'));
  await t.care.log(t.id, 'walks', { min: 20, by: 'me' });
  const h = (await t.status()).health;
  assert.equal(h.walksLeft, 1);
  assert.equal(h.value, 80);
});

test('a pup who joined this afternoon has not missed anything', async () => {
  const t = await setup();
  const pup = { ...(await t.db.getPup(t.id)), createdAt: at('15:00'), meds: [{ id: 'm', name: 'Pill', time: '08:00', createdAt: at('15:05') }] };
  const { health } = careStatus(pup, [await t.db.getDay(t.id, '2026-12-28')], at('16:00'));
  assert.equal(health.value, 100);
  assert.equal(health.nextMed, null);
});

test('mood changes the resting face', async () => {
  const t = await setup();
  t.go(at('08:00'));
  await t.care.logMeal(t.id, { by: 'me', mealId: 'breakfast' });
  assert.equal((await t.status()).feeling, 'happy');
  for (const feeling of ['sad', 'neutral', 'happy']) {
    t.go(at('08:00') + 1000 * (['sad', 'neutral', 'happy'].indexOf(feeling) + 1));
    await t.care.log(t.id, 'mood', { feeling, by: 'me' });
    assert.equal((await t.status()).feeling, feeling);
  }
});

test('undo removes the log and its line in the feed', async () => {
  const t = await setup();
  t.go(at('08:00'));
  const log = await t.care.logMeal(t.id, { by: 'me', mealId: 'breakfast' }, { text: 'Fed {pup}' });
  assert.equal((await t.care.listFeed()).length, 1);
  await log.undo();
  assert.equal((await t.care.listFeed()).length, 0);
  assert.equal((await t.status()).food.last, null);
});

test('meal times and quarter cups are kept in the routine', async () => {
  const t = await setup({ meals: [{ label: 'Breakfast', time: '06:30', cups: 0.75 }, { label: 'Dinner', time: '99:00', cups: 1.3 }] });
  const { meals } = (await t.db.getPup(t.id)).routine;
  assert.deepEqual(meals[0], { id: 'breakfast', label: 'Breakfast', time: '06:30', cups: 0.75 });
  assert.equal(meals[1].time, '18:00', 'a time that makes no sense keeps the old one');
  assert.equal(meals[1].cups, 1.25);
  await t.db.updatePup(t.id, { routine: { meals: [{ id: 'breakfast', label: 'Brekkie' }] } });
  assert.deepEqual((await t.db.getPup(t.id)).routine.meals, [{ id: 'breakfast', label: 'Brekkie', time: '06:30', cups: 0.75 }]);
});

test('the drawings file is up to date', () => {
  assert.equal(readFileSync(new URL('../app/art.js', import.meta.url), 'utf8'), buildArt(), 'run: npm run build:art');
});
