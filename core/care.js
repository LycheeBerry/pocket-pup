// Real care drives the pup: logging what an owner did, and turning those
// logs into the three meters on the main screen. No visuals here.

import { dateKey, uid } from './util.js';
import { PATHS } from './model.js';

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const MEAL_TIMES = { breakfast: '07:00', lunch: '12:00', dinner: '18:00' };
const MOODS = { happy: 90, neutral: 55, sad: 20 };

// "07:30" on the calendar day of `day` -> timestamp (local time).
export function timeOn(day, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(day);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

// Calendar-day math that stays right when the clocks change.
export function shiftDay(ts, n) {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

export const mealTime = (meal) => meal.time || MEAL_TIMES[meal.id] || '12:00';

const entries = (days, kind) => days.flatMap((d) => Object.values(d[kind] || {}));
const latest = (list) => list.reduce((a, b) => (!a || b.at > a.at ? b : a), null);

// Next routine meal that hasn't been logged and comes after the last one.
function nextMeal(pup, days, last, now) {
  const slots = [];
  for (const n of [-1, 0, 1, 2]) {
    const day = shiftDay(now, n);
    const log = days.find((d) => d.date === dateKey(new Date(day)));
    for (const meal of pup.routine.meals) {
      if (!log?.meals[meal.id]) slots.push({ meal, at: timeOn(day, mealTime(meal)) });
    }
  }
  return slots.filter((s) => s.at > last).sort((a, b) => a.at - b.at)[0] || null;
}

// Everything the main screen shows about one pup.
// days: the last few daily logs, any order, including today.
export function careStatus(pup, days, now = Date.now()) {
  const today = days.find((d) => d.date === dateKey(new Date(now)));
  const { track, meals, walkGoal } = pup.routine;

  // Food: full after a meal, empty when the next one is due.
  const lastMeal = latest(entries(days, 'meals').filter((m) => m.ate !== 'none' && m.at <= now));
  let food = { value: 18, last: null, next: null, dueIn: null };
  if (lastMeal) {
    const next = meals.length ? nextMeal(pup, days, lastMeal.at, now) : null;
    const dueIn = next ? next.at - now : null;
    const value = next ? Math.round(Math.min(1, Math.max(0.08, dueIn / (next.at - lastMeal.at))) * 100) : 100;
    food = { value, last: lastMeal, next, dueIn };
  }

  // Health: how much of the care due so far today is done. Never drops
  // below 40, because a missed walk shouldn't make anyone feel awful.
  const walksToday = Object.values(today?.walks || {}).length;
  // On a pup's first day, only the time since they joined counts.
  const start = Math.max(timeOn(now, '07:00'), pup.createdAt || 0);
  const dayPart = Math.min(1, Math.max(0, (now - start) / (13 * HOUR)));
  const walksDue = track.walks ? Math.floor(walkGoal * dayPart) : 0;
  const given = new Set(Object.values(today?.meds || {}).map((m) => m.medId));
  const meds = track.meds
    ? pup.meds.map((m) => {
      const at = timeOn(now, m.time || '08:00');
      return { ...m, at, given: given.has(m.id), due: at <= now && at >= (m.createdAt || 0) };
    }).sort((a, b) => a.at - b.at)
    : [];
  const medsDue = meds.filter((m) => m.due);
  const due = walksDue + medsDue.length;
  const missed = Math.max(0, walksDue - walksToday) + medsDue.filter((m) => !m.given).length;
  const unwell = Object.keys(today?.symptoms || {}).length > 0;
  const health = {
    value: Math.max(40, Math.round(100 - (due ? (60 * missed) / due : 0)) - (unwell ? 25 : 0)),
    walksToday, walksLeft: track.walks ? Math.max(0, walkGoal - walksToday) : 0,
    lastWalk: latest(entries(days, 'walks').filter((w) => w.at <= now)),
    meds, nextMed: meds.find((m) => !m.given && (m.due || m.at > now)) || null,
  };

  // Mood: what someone logged in the last day; pups are happy by default.
  const lastMood = latest(entries(days, 'mood').filter((m) => m.at <= now && now - m.at < 24 * HOUR));
  const value = lastMood ? MOODS[lastMood.feeling] ?? 75 : 75;
  const mood = { value, last: lastMood };

  const feeling = mood.value < 40 || food.value < 20 ? 'sad'
    : mood.value >= 70 && food.value >= 35 && health.value >= 50 ? 'happy' : 'neutral';
  return { food, health, mood, feeling };
}

// Logging. Every log is one entry in that pup's day plus one line in the
// family feed, and returns an undo that removes exactly those two.
export function createCare(db, { now = () => Date.now() } = {}) {
  const { storage } = db;

  async function log(pupId, kind, entry, { text, id = uid() } = {}) {
    const at = entry.at ?? now();
    const date = dateKey(new Date(at));
    await db.patchDay(pupId, date, { [kind]: { [id]: { ...entry, at } } });
    const feedId = text ? await post({ pupId, by: entry.by, text, kind, ts: at }) : null;
    return {
      id,
      async undo() {
        await db.patchDay(pupId, date, { [kind]: { [id]: null } });
        if (feedId) await storage.delete(PATHS.feed(feedId));
      },
    };
  }

  // The first breakfast of the day is saved as "breakfast", so two people
  // can see it's done. Seconds and extras get their own entry.
  async function logMeal(pupId, entry, opts = {}) {
    const day = await db.getDay(pupId, dateKey(new Date(entry.at ?? now())));
    const slot = entry.mealId && !day.meals[entry.mealId] ? entry.mealId : uid();
    return log(pupId, 'meals', entry, { ...opts, id: slot });
  }

  async function post(item) {
    const id = uid();
    await storage.set(PATHS.feed(id), { ts: now(), ...item });
    return id;
  }

  async function listFeed(limit = 100) {
    return (await storage.list('feed'))
      .map((r) => ({ id: r.id, ...r.data }))
      .sort((a, b) => b.ts - a.ts)
      .slice(0, limit);
  }

  async function recentDays(pupId, count = 3) {
    return Promise.all(Array.from({ length: count }, (_, i) => db.getDay(pupId, dateKey(new Date(shiftDay(now(), -i))))));
  }

  async function status(pupId) {
    const pup = await db.getPup(pupId);
    return pup && careStatus(pup, await recentDays(pupId), now());
  }

  return { log, logMeal, post, listFeed, recentDays, status };
}
