// Getting started: sign in or create a profile, start a family, make a pup,
// set the routine, then log a first meal. One question on each screen.
import { defaultRoutine, mealTime } from '../core/index.js';
import { S, auth, openHousehold, load, addMe, petName } from './state.js';
import { $, esc, PRINT, btn, field, row, stepper, stepped, openSheet, toast, hideToast } from './ui.js';
import { M, PART, finder, spot, kindName, paintHeads } from './looks.js';
import { BACKGROUNDS, bodyPic, headPic, lookOf, newLook, roomFor, roomPic, live } from './pup.js';
import { mealSheet } from './home.js';

const PUP_STEPS = ['breed', 'fur', 'wear', 'eyes', 'name', 'room', 'routine'];
const TRAIL = [...PUP_STEPS, 'meal'];

let step = null; // the screen showing, or null when setup is closed
let draft = {};
let first = true; // making the first pup, so finish with a first meal
let render = () => {};
export const setRender = (fn) => { render = fn; };
export const setupOpen = () => step !== null;

// ---- pieces -------------------------------------------------------------------------

// Paw prints walking left to right; one fills in with each step.
function trail(at, still) {
  const steps = first ? TRAIL : PUP_STEPS;
  const done = steps.indexOf(at) + 1;
  const w = 4 + steps.length * 28.5;
  return `<div class="steps" role="img" aria-label="Step ${done} of ${steps.length}"><svg viewBox="0 0 ${w} 40" style="width:${Math.round(w * 0.86)}px">${steps.map((_, k) => `<g class="${k < done ? 'on' : ''}${k === done - 1 && !still ? ' new' : ''}"><g transform="translate(${15 + k * 28.5} ${k % 2 ? 29 : 11}) rotate(${k % 2 ? 96 : 84}) scale(.88)">${PRINT}</g></g>`).join('')}</svg></div>`;
}
const head = (at, still) => `<div class="trow">${trail(at, still)}${btn('skip', first ? 'Skip' : 'Cancel', 'skip')}</div>`;
const foot = (label, action = 'next', back = true) => `<div class="foot${back ? ' two' : ''}">${back ? btn('back', 'Back', 'bk') : ''}${btn(action, label)}</div>`;
const plain = (title, body, bottom, art = '') => `<div class="full"><div class="mid lone">${art}<h1>${title}</h1>${body}</div>${bottom}</div>`;
const ask = (at, still, title, top, body, back = true) => `<div class="full">${head(at, still)}<div class="ask"><h1>${title}</h1>${top}</div><div class="mid ans">${body}</div>${foot('Next', 'next', back)}</div>`;
const preview = (text) => (auth.PREVIEW ? `<p class="hint">${text}</p>` : '');
const orGoogle = `<div class="or">or</div>${btn('google', 'Continue with Google', 'ghost')}`;
const greeter = () => spot(false, S.pup ? lookOf(S.pup) : newLook());

export const roomPicker = (now) => `<div class="th">${BACKGROUNDS.map(([k, n]) => `<button type="button" data-a="room" data-k="${k}" aria-pressed="${now === k}"><i class="${roomPic(roomFor(k))}"></i>${n}</button>`).join('')}</div>`;

// ---- the pup's day --------------------------------------------------------------------

const MEALS = [['Dinner'], ['Breakfast', 'Dinner'], ['Breakfast', 'Lunch', 'Dinner'], ['Breakfast', 'Lunch', 'Dinner', 'Evening snack']];
const MEAL_AT = { Breakfast: '07:00', Lunch: '12:00', Dinner: '18:00', 'Evening snack': '21:00' };
export const routineForm = (r) => `${row('Meals a day', stepper('rMeals', r.meals.length, 1, ''))}
  ${r.meals.map((m, i) => `<div class="row meal"><label><span>${esc(m.label)}</span><input type="time" id="rTime${i}" value="${mealTime(m)}" aria-label="${esc(m.label)} time"></label>${stepper(`rCups${i}`, m.cups || 1, 0.25, 'cup')}</div>`).join('')}
  ${row('Walks a day', stepper('rWalks', r.walkGoal, 1, ''))}`;
export function readRoutine(r) {
  return {
    ...r,
    meals: r.meals.map((m, i) => ({ ...m, time: $(`rTime${i}`)?.value || mealTime(m), cups: $(`rCups${i}`) ? stepped(`rCups${i}`) : m.cups })),
    walkGoal: $('rWalks') ? stepped('rWalks') : r.walkGoal,
  };
}
// Changing how many meals there are keeps the times already picked.
export function resizeMeals(r, n) {
  const labels = MEALS[Math.min(MEALS.length, Math.max(1, n)) - 1];
  return { ...r, meals: labels.map((l) => r.meals.find((m) => m.label === l) || { label: l, time: MEAL_AT[l], cups: r.meals[0]?.cups || 1 }) };
}
export const limitMeals = () => { Object.assign($('rMeals').dataset, { min: 1, max: MEALS.length }); $('rWalks').dataset.max = 10; };

// ---- every screen ------------------------------------------------------------------------

const SCREENS = {
  launch: () => `<div class="full launch"><div class="yard" id="yard" aria-hidden="true"></div><div class="hi"><div class="name">Pocket Pup</div><p>The dog tracker for your whole family</p><div id="logged" aria-hidden="true"></div></div><div class="low">${btn('create', 'Get started')}<div class="links">${btn('signin', 'Sign in', 'mores')}${btn('invited', 'I have an invite code', 'mores')}</div></div></div>`,
  profile: () => plain('Create your profile', `${field('sName', 'Your name', `type="text" autocomplete="given-name" maxlength="30" value="${esc(draft.name)}"`)}${field('sEmail', 'Email', `type="email" autocomplete="email" value="${esc(draft.email)}"`)}<p class="err" id="err" role="alert"></p>${btn('sendCode', 'Email me a code')}${orGoogle}${btn('signin', 'Already have a profile? Sign in', 'mores')}`, '', greeter()),
  signin: () => plain('Welcome back', `${field('sEmail', 'Email', `type="email" autocomplete="email" value="${esc(draft.email)}"`)}<p class="err" id="err" role="alert"></p>${btn('sendCode', 'Email me a code')}${orGoogle}${btn('create', 'New here? Create a profile', 'mores')}`, '', greeter()),
  code: () => plain('Check your email', `<p>We sent a 6-digit code to <b>${esc(draft.email)}</b></p>${preview('Preview: no email is sent yet. Type any 6 numbers.')}<input class="nin code" id="sCode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" aria-label="6-digit code"><p class="err" id="err" role="alert"></p>${btn('checkCode', 'Continue')}${btn('back', 'Wrong email? Change it', 'mores')}`, '', greeter()),
  family: () => plain(`Hi ${esc(S.account.name)}! Who looks after your pup?`, `<div class="ways">${[['makeFamily', 'Create a family', 'Share care with other people'], ['invited', 'Join a family', 'I have an invite code'], ['solo', 'Just me for now', 'I can add people later']].map(([a, b, c]) => `<button class="opt" type="button" data-a="${a}"><b>${b}</b><small>${c}</small></button>`).join('')}</div>`, '', greeter()),
  familyName: () => plain('Name your family', `<input class="nin" id="sFamily" type="text" maxlength="30" aria-label="Family name" value="${esc(draft.family ?? `${S.account.name}'s family`)}"><p>Everyone in the family sees the same pups, care logs and photos.</p>`, foot('Next', 'saveFamily'), greeter()),

  breed: (s) => ask('breed', s, 'What kind of dog?', spot(true) + finder(), PART.Breed(), !first),
  fur: (s) => ask('fur', s, 'What color fur?', spot(), PART.Fur()),
  wear: (s) => ask('wear', s, 'What do they wear?', spot(), PART.Collar()),
  eyes: (s) => ask('eyes', s, 'What color eyes?', spot(), PART.Eyes()),
  name: (s) => ask('name', s, "What's their name?", spot(), `<input class="nin" type="text" id="pupName" maxlength="20" autocomplete="off" aria-label="Your pup's name" value="${esc(draft.name)}"><p class="err" id="err" role="alert"></p>`),
  room: (s) => ask('room', s, `Where should ${esc(draft.name)} hang out?`, `<div class="show ${roomPic(roomFor(draft.background))}"><div class="${bodyPic(M.look)}"></div></div>`, roomPicker(draft.background)),
  routine: (s) => ask('routine', s, `${esc(draft.name)}'s day`, '<p>You can change this anytime.</p>', routineForm(draft.routine)),

  more: () => plain(`${esc(petName(S.pups.at(-1)))} is ready!`, `<p>Does anyone else live here?</p><div class="pets big">${S.pups.map((p) => `<span><i class="${headPic(lookOf(p))}"></i>${esc(petName(p))}</span>`).join('')}</div>${btn('another', '+ Add another pup', 'ghost')}`, foot("That's everyone", 'everyone', false), spot(false, lookOf(S.pups.at(-1)))),
};

export function show(next, still = false) {
  const el = $('flow');
  const mid = el.querySelector('.mid');
  const y = still && mid ? mid.scrollTop : 0;
  const was = still && document.activeElement ? { ...document.activeElement.dataset } : null;
  step = next;
  hideToast();
  el.className = 'flow on';
  $('app').classList.remove('touring');
  if (next === 'meal' || next === 'yum') return overlay(next);
  $('app').classList.add('setup');
  el.innerHTML = SCREENS[next](still);
  paintHeads(el);
  if (next === 'routine') limitMeals();
  // The pups and their yard are only needed here, so they load only here.
  if (next === 'launch') import('./parade.js').then((m) => m.parade($('yard'), $('logged'))).catch(() => {});
  if (still) {
    if (el.querySelector('.mid')) el.querySelector('.mid').scrollTop = y;
    if (was.a) [...el.querySelectorAll(`[data-a="${was.a}"]`)].find((b) => b.dataset.k === was.k && b.dataset.i === was.i && b.dataset.for === was.for)?.focus({ preventScroll: true });
  } else {
    const h = el.querySelector('h1');
    if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
  }
  return undefined;
}

// The last step happens on the real main screen, with one button lit up.
function overlay(which) {
  const el = $('flow');
  const app = $('app').getBoundingClientRect();
  $('app').classList.remove('setup');
  $('app').classList.add('touring');
  $('view').scrollTop = 0;
  if (which === 'yum') {
    el.className = 'flow on over';
    el.innerHTML = `${head('meal', true)}<div class="talk">Yum! Logging care fills up my meters.</div>${foot('Start', 'finish', false)}`;
    return;
  }
  const b = $('four').firstElementChild.getBoundingClientRect();
  el.className = 'flow on over dim';
  el.innerHTML = `<button class="hole" type="button" data-a="firstMeal" aria-label="Log a meal" style="left:${b.left - app.left - 5}px;top:${b.top - app.top - 5}px;width:${b.width + 10}px;height:${b.height + 10}px"></button>${head('meal')}<div class="talk">When did I last eat? Tap Food to log it.</div>`;
  el.querySelector('.hole').focus({ preventScroll: true });
}

export function closeSetup() {
  step = null;
  $('flow').className = 'flow';
  $('flow').innerHTML = '';
  $('app').classList.remove('touring', 'setup');
  render();
  live(['wag']);
}

// Called when a pop-up closes, in case the first meal wasn't saved.
export const backToSpotlight = () => { if (step === 'meal') show('meal'); };
document.addEventListener('meal-saved', () => { if (step === 'meal') show('yum'); });
addEventListener('resize', () => { if (step === 'meal' && $('flow').classList.contains('on')) show('meal'); });

// Pick up wherever this account left off.
export async function resume() {
  openHousehold(auth.current());
  if (!S.account) { draft = { name: '', email: '' }; return show('launch'); }
  await load();
  await addMe();
  await load();
  if (S.pups.length) return closeSetup();
  return S.settings.familyName || S.settings.solo ? startPup() : show('family');
}

export function startPup() {
  first = !S.pups.length;
  const last = S.pups.at(-1);
  // A second pup starts with the same routine, so it isn't typed twice.
  const routine = last ? { meals: last.routine.meals, walkGoal: last.routine.walkGoal } : defaultRoutine();
  draft = { name: '', background: 'auto', routine };
  Object.assign(M, { look: newLook(), q: '', group: 'pop', part: 'Breed', root: () => $('flow'), redraw: (go) => show(go ? 'fur' : step, !go) });
  show('breed');
}

async function savePup() {
  const res = await S.db.createPup({ profile: { name: draft.name || 'My pup', breed: kindName(M.look) }, routine: { meals: draft.routine.meals, walkGoal: draft.routine.walkGoal } });
  if (!res.ok) { toast(Object.values(res.errors)[0]); return false; }
  await S.db.updatePup(res.pup.id, { look: M.look, background: draft.background });
  await S.db.setActivePup(res.pup.id);
  S.tab = 'home';
  await load();
  render();
  return true;
}

const fail = (message) => { $('err').textContent = message; };
const joinSoon = () => openSheet('Invites are coming', '<p>Joining someone\'s family needs accounts that work across phones. That\'s the next piece to be connected.</p><p>For now you can create your own profile and try everything else.</p>' + btn('close', 'Got it'));

export const setupActions = {
  create: () => { draft = { ...draft, isNew: true }; show('profile'); },
  signin: () => { draft = { ...draft, isNew: false }; show('signin'); },
  google: () => toast('Google sign-in turns on when accounts are connected.'),
  invited: joinSoon,

  async sendCode() {
    draft.email = $('sEmail').value.trim();
    if ($('sName')) draft.name = $('sName').value.trim();
    if (draft.isNew && !draft.name) return fail('What should we call you?');
    const sent = await auth.sendCode(draft.email);
    if (!sent.ok) return fail(sent.error);
    if (!draft.isNew && !(await auth.hasProfile(draft.email))) {
      draft.isNew = true;
      show('profile');
      return fail("There's no profile with that email yet, so let's make one.");
    }
    return show('code');
  },
  async checkCode() {
    const res = await auth.verifyCode(draft.email, $('sCode').value, draft.name);
    if (!res.ok) return fail(res.error);
    return resume();
  },

  makeFamily: () => show('familyName'),
  async solo() { await S.db.updateSettings({ solo: true }); startPup(); },
  async saveFamily() {
    await S.db.updateSettings({ familyName: $('sFamily').value.trim() || `${S.account.name}'s family`, solo: false });
    startPup();
  },

  async next() {
    if (step === 'name') {
      draft.name = $('pupName').value.trim();
      if (!draft.name) return fail('Your pup needs a name.');
    }
    if (step === 'routine') {
      draft.routine = readRoutine(draft.routine);
      if (await savePup()) show('more');
      return undefined;
    }
    return show(PUP_STEPS[PUP_STEPS.indexOf(step) + 1]);
  },
  back() {
    if (step === 'code') return show(draft.isNew ? 'profile' : 'signin');
    if (step === 'familyName') { draft.family = $('sFamily').value; return show('family'); }
    if (step === 'name') draft.name = $('pupName').value.trim();
    if (step === 'routine') draft.routine = readRoutine(draft.routine);
    return step === 'breed' ? closeSetup() : show(PUP_STEPS[PUP_STEPS.indexOf(step) - 1]);
  },
  // Skipping still leaves a starter pup, so the main screen is never empty.
  async skip() {
    if (PUP_STEPS.includes(step) && first) await savePup();
    closeSetup();
  },
  another: () => startPup(),
  everyone: () => (S.status.food.last ? closeSetup() : (first = true, show('meal'))),
  firstMeal() { $('flow').classList.remove('on'); mealSheet(); },
  finish: closeSetup,
};

export function setupStepped(id) {
  if (step !== 'routine' || id !== 'rMeals') return;
  const n = stepped('rMeals');
  draft.routine = resizeMeals(readRoutine(draft.routine), n);
  show('routine', true);
}
export const pickRoom = (k) => { draft.background = k; show('room', true); };
export function setupEnter() {
  const go = { profile: 'sendCode', signin: 'sendCode', code: 'checkCode', familyName: 'saveFamily', name: 'next' }[step];
  if (go) setupActions[go]();
}
