// The main screen, and the pop-up forms for logging care.
import { uid, mealTime, timeOn } from '../core/index.js';
import { S, person, petName, load } from './state.js';
import { $, esc, time, clock, ago, until, cups, HUE, pict, face, btn, chips, chosen, field, stepper, stepped, row, openSheet, closeSheet, sheetOpen, toast } from './ui.js';
import { lookOf, bgOf, roomFor, roomPic, headPic, asleep, live, say, scenery } from './pup.js';

let render = () => {};
export const setRender = (fn) => { render = fn; };

const MOOD_WORD = (v) => (v >= 70 ? 'Happy' : v >= 40 ? 'Okay' : 'Sad');

function doing({ food, health, mood }) {
  if (!food.last) return 'Waiting for a first meal';
  if (food.value < 35) return 'Getting hungry';
  if (health.value < 50) return 'Needs some care';
  if (mood.value < 40) return 'Could use a cuddle';
  return mood.value < 70 ? 'Taking it easy' : 'Doing great today';
}

export function home() {
  const { food, health, mood } = S.status;
  const track = S.pup.routine.track;
  const name = petName();
  const meter = (k, label, value, text) => `<div class="mtr" role="img" aria-label="${label}: ${value}%, ${text}">${pict(k)}<div class="bar"><i style="width:${value}%;background:${HUE[k][0]}"></i></div><span>${text}</span></div>`;
  const big = (a, k, title, sub) => `<button type="button" data-a="${a}" style="background:${HUE[k][1]}">${pict(k)}<span><b>${title}</b><small>${sub}</small></span></button>`;
  const foodText = !food.last ? 'New' : food.dueIn === null ? 'Full' : food.dueIn <= 0 ? 'Due' : food.value >= 97 ? 'Full' : until(food.dueIn);
  const med = health.nextMed;
  const medText = !health.meds.length ? 'Meds and potty' : !med ? 'Meds all done' : med.due ? 'Meds due now' : `Meds in ${until(med.at - Date.now())}`;
  const walkText = S.settings.walk ? 'Out now' : health.lastWalk ? `Out ${ago(health.lastWalk.at)}` : 'No walks yet';
  return `<div class="sky ${roomPic(S.visit || roomFor(bgOf(S.pup)))}" id="sky">
    <div class="bub" id="bub">${asleep() ? 'Zzz' : 'Hi!'}</div>
    <button class="pup" id="pup" type="button" data-a="pet" aria-label="Pet ${esc(name)}"><b></b></button>
    <div class="mtrs">${meter('bowl', 'Food', food.value, foodText)}${meter('heart', 'Health and care', health.value, `${health.value}%`)}${meter('smile', 'Mood', mood.value, MOOD_WORD(mood.value))}</div>
  </div>
  <div class="panel">
    ${S.settings.walk ? `<div class="walkbar">Walk in progress <span data-timer></span>${btn('walk', 'Open', '')}</div>` : ''}
    ${S.pups.length > 1 ? `<div class="pets">${S.pups.map((p) => `<button type="button" data-a="switch" data-k="${p.id}" aria-pressed="${p.id === S.pup.id}"><i class="${headPic(lookOf(p))}"></i>${esc(petName(p))}</button>`).join('')}</div>` : ''}
    <div class="nm"><h1>${esc(name)}</h1><span>${doing(S.status)}</span></div>
    <div class="four" id="four">
      ${big('food', 'bowl', 'Food', food.last ? `Fed ${ago(food.last.at)}` : 'Log a meal')}
      ${track.walks ? big('walk', 'paw', 'Walk', walkText) : big('potty', 'paw', 'Potty', 'Pee or poop')}
      ${big('health', 'heart', 'Health', medText)}
      ${big('mood', 'smile', 'Mood', mood.last ? `${MOOD_WORD(mood.value)} today` : `How is ${esc(name)}?`)}
    </div>
    ${btn('extras', 'More to log', 'mores')}
    <div class="hd"><h2>Family feed</h2>${S.feed.length ? '<button type="button" data-a="tab" data-k="feed">See all</button>' : ''}</div>
    ${S.feed.length ? S.feed.slice(0, 4).map(post).join('') : '<p class="empty">Meals, walks and notes show up here for the whole family.</p>'}
  </div>`;
}

export function post(p) {
  const by = person(p.by);
  const pet = S.pups.find((x) => x.id === p.pupId);
  return `<article class="post">${face(by)}<div><p><b>${esc(by.name)}</b> ${esc(p.text.replaceAll('{pup}', petName(pet)))}</p><time>${time(p.ts)}</time></div></article>`;
}

export function feedPage() {
  let day = '';
  const today = new Date().toDateString();
  return btn('note', 'Write an update', 'ghost') + (S.feed.map((p) => {
    const d = new Date(p.ts).toDateString();
    const head = d === day ? '' : `<h2 class="day">${d === today ? 'Today' : new Date(p.ts).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</h2>`;
    day = d;
    return head + post(p);
  }).join('') || '<p class="empty">Nothing here yet. Everything your family logs shows up on this page.</p>');
}

// ---- shared form parts -----------------------------------------------------------

const localTime = (t) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
const when = () => `<label class="row"><span>Time</span><input type="datetime-local" id="fAt" value="${localTime(Date.now())}" max="${localTime(Date.now())}"></label>`;
const who = (label = 'By') => (S.people.length > 1
  ? `<label class="row"><span>${label}</span><select id="fBy">${S.people.map((p) => `<option value="${esc(p.id)}"${p.id === S.account.id ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : '');
const note = (hint = 'Optional') => field('fNote', 'Note', `type="text" maxlength="200" placeholder="${hint}"`);
const label = (t) => `<div class="lab">${t}</div>`;
const list = (...parts) => parts.flat().filter(Boolean).join(', ');

// Time, person and note from the open form. An untouched time means "right now".
function base() {
  const at = $('fAt');
  const picked = at && at.value !== at.defaultValue ? new Date(at.value).getTime() : Date.now();
  return {
    at: Number.isFinite(picked) ? Math.min(picked, Date.now()) : Date.now(),
    by: $('fBy')?.value || S.account.id,
    note: $('fNote')?.value.trim() || '',
  };
}

// Close the form, show the change, and let the pup react.
async function saved(log, message, { room = null, acts = ['happy'], keep = false } = {}) {
  if (!keep) closeSheet();
  S.tab = 'home';
  await load();
  S.visit = room || (asleep() && !keep ? 'home' : null);
  render();
  scenery();
  say(acts[0] === 'eat' ? '' : 'Thanks!');
  live(acts);
  if (keep) medsSheet();
  toast(message, log && (async () => {
    await log.undo();
    await load();
    render();
    if (sheetOpen() && keep) medsSheet();
  }));
}

const menu = (title, items) => openSheet(title, `<div class="grid2">${items.map(([a, name, sub]) => `<button class="opt" type="button" data-a="${a}"><b>${name}</b><small>${sub}</small></button>`).join('')}</div>`);

// ---- walks ----------------------------------------------------------------------

export const timer = (start) => { const s = Math.max(0, Math.floor((Date.now() - start) / 1000)); const p = (n) => String(n).padStart(2, '0'); return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
const setWalk = async (walk) => { await S.db.updateSettings({ walk }); await load(); render(); };
const walkPup = () => S.pups.find((p) => p.id === S.settings.walk?.pupId) || S.pup;

function walkSheet() {
  const w = S.settings.walk;
  if (!w) return menu('Walk', [['startWalk', 'Start walk', 'Times it for you'], ['pastWalk', 'Add a past walk', 'Type in the details']]);
  return openSheet(`Walking with ${esc(petName(walkPup()))}`, `<div class="timer" data-timer>${timer(w.start)}</div>
    <p class="mid0">Started at ${time(w.start)}</p>${label('Quick taps')}
    <div class="grid2">${['pee', 'poop'].map((k) => `<button class="opt" type="button" data-a="tapPotty" data-k="${k}"><b>${k === 'pee' ? 'Pee' : 'Poop'}</b><small>${w[k]}</small></button>`).join('')}</div>
    ${btn('endWalk', 'End walk')}${btn('close', 'Keep walking', 'ghost')}`);
}
function walkForm(done) {
  openSheet(done ? 'Walk done!' : 'Add a walk', `${done ? '' : when()}
    ${row('Minutes', stepper('fMin', done ? done.min : 25, done ? 1 : 5, 'min'))}${row('Pee', stepper('fPee', done?.pee || 0, 1, ''))}${row('Poop', stepper('fPoop', done?.poop || 0, 1, ''))}
    ${who('Walked by')}${label('How did it go?')}${chips('how', ['Great', 'Pulled a lot', 'Scared', 'Reactive'], 'Great')}
    ${field('fWhere', 'Where', 'type="text" maxlength="60" placeholder="Optional"')}${note()}
    ${btn('saveWalk', 'Save walk')}${done ? btn('dropWalk', "Don't save this walk", 'ghost') : ''}`);
  $('fMin').dataset.max = 600;
  $('fMin').dataset.min = 1;
}

// ---- meds -------------------------------------------------------------------------

function medsSheet() {
  const { meds } = S.status.health;
  openSheet('Meds today', `${meds.map((m) => `<div class="med"><div><b>${esc(m.name)}</b><small>${esc(list(m.dose, `daily at ${clock(m.time)}`))}</small></div>${m.given ? '<span class="ok">Given</span>' : btn('giveMed', 'Give', 'give', `data-k="${esc(m.id)}"`)}</div>`).join('') || '<p class="empty">No meds yet. Add one and it shows here every day.</p>'}
    ${btn('newMed', '+ Add a med', 'ghost')}`);
}

// ---- which buttons do what ----------------------------------------------------------

export function mealSheet() {
  const { meals } = S.pup.routine;
  const next = S.status.food.next?.meal || [...meals].sort((a, b) => Math.abs(timeOn(Date.now(), mealTime(a)) - Date.now()) - Math.abs(timeOn(Date.now(), mealTime(b)) - Date.now()))[0];
  openSheet('Log a meal', `${when()}${who('Fed by')}${label('Meal')}${chips('meal', [...meals.map((m) => m.label), 'Extra'], next?.label || 'Extra')}
    ${row('Amount', stepper('fCups', next?.cups || 1, 0.25, 'cup'))}
    ${field('fFood', 'Food', `type="text" maxlength="60" placeholder="Kibble, wet food..." value="${esc(S.pup.profile.food)}"`)}
    ${label('All eaten?')}${chips('ate', ['All', 'Most', 'Some', 'None'], 'All')}${label('Extras')}${chips('extras', ['Topper', 'Supplement', 'Water refilled'], '', true)}
    ${note()}${btn('saveMeal', 'Save meal')}`);
}

const simple = (title, body, action) => openSheet(title, `${body}${when()}${who()}${note()}${btn(action, 'Save')}`);
const need = (group, message) => { const v = chosen(group); if (!v.length) toast(message); return v; };

export const homeActions = {
  pet() { if (asleep()) say('Mmf... Zzz'); else { say('Woof!'); live(['happy', 'bow']); } },
  async switch(t) { await S.db.setActivePup(t.dataset.k); await load(); render(); live(['wag']); },

  food: () => menu('Food', [['meal', 'Meal', S.pup.routine.meals.map((m) => esc(m.label)).join(', ') || 'Any time'], ['treat', 'Treat', 'Snacks and chews'], ['water', 'Water', 'Bowl refilled']]),
  health: () => menu('Health', [['meds', 'Meds', S.status.health.meds.length ? `${S.status.health.meds.filter((m) => !m.given).length} left today` : 'Add the first one'], ['potty', 'Pee or poop', 'How it looked'], ['symptom', 'Symptom', 'Anything off']]),
  extras: () => menu('More', [['potty', 'Pee or poop', 'How it looked'], ['weight', 'Weight', 'Keep an eye on it'], ['groom', 'Grooming', 'Bath, brush, nails'], ['note', 'Note', 'Share to the feed']]),

  meal: mealSheet,
  async saveMeal() {
    const m = S.pup.routine.meals.find((x) => x.label === chosen('meal')[0]);
    const food = $('fFood').value.trim();
    const ate = (chosen('ate')[0] || 'All').toLowerCase();
    const extras = chosen('extras');
    const b = base();
    const amount = stepped('fCups');
    if (food && food !== S.pup.profile.food) await S.db.updatePup(S.pup.id, { profile: { food } });
    const how = { all: 'ate it all', most: 'ate most of it', some: 'ate some', none: "didn't eat" }[ate];
    const log = await S.care.logMeal(S.pup.id, { ...b, mealId: m?.id || null, food, cups: amount, ate, extras },
      { text: `Fed {pup} ${m ? m.label.toLowerCase() : 'an extra meal'}: ${list(`${cups(amount)}${food ? ` ${food}` : ''}`, how, extras.map((x) => x.toLowerCase()), b.note)}` });
    await saved(log, 'Meal logged', ate === 'none' ? { acts: ['tilt'] } : { room: 'kitchen', acts: ['eat'] });
    document.dispatchEvent(new CustomEvent('meal-saved'));
  },

  treat: () => simple('Treat', label('What') + chips('what', ['Chew', 'Training treat', 'Human food', 'Other'], 'Chew'), 'saveTreat'),
  async saveTreat() {
    const [what] = need('what', 'Pick a treat first.');
    if (!what) return;
    const b = base();
    await saved(await S.care.log(S.pup.id, 'treats', { ...b, what }, { text: `Gave {pup} a treat: ${list(what.toLowerCase(), b.note)}` }), 'Treat logged', { room: 'kitchen', acts: ['eat'] });
  },
  water: () => simple('Water', '', 'saveWater'),
  async saveWater() { const b = base(); await saved(await S.care.log(S.pup.id, 'water', b, { text: `Refilled {pup}'s water${b.note ? `: ${b.note}` : ''}` }), 'Water logged'); },

  walk: walkSheet,
  async startWalk() { await setWalk({ pupId: S.pup.id, start: Date.now(), pee: 0, poop: 0 }); walkSheet(); },
  pastWalk: () => walkForm(),
  async tapPotty(t) { const w = S.settings.walk; await setWalk({ ...w, [t.dataset.k]: w[t.dataset.k] + 1 }); walkSheet(); },
  endWalk() { const w = S.settings.walk; walkForm({ ...w, min: Math.max(1, Math.round((Date.now() - w.start) / 60000)) }); },
  async dropWalk() { await setWalk(null); closeSheet(); toast('Walk not saved'); },
  async saveWalk() {
    const w = S.settings.walk && !$('fAt') ? S.settings.walk : null;
    const b = base();
    const e = { ...b, min: stepped('fMin'), pee: stepped('fPee'), poop: stepped('fPoop'), how: chosen('how')[0] || '', where: $('fWhere').value.trim() };
    if (w) e.start = w.start;
    const count = (n, k) => (n ? `${k} ×${n}` : '');
    const log = await S.care.log(w ? walkPup().id : S.pup.id, 'walks', e, { text: `Walked {pup} for ${list(`${e.min} min${e.where ? ` at ${e.where}` : ''}`, count(e.pee, 'pee'), count(e.poop, 'poop'), e.how.toLowerCase(), e.note)}` });
    if (w) await S.db.updateSettings({ walk: null });
    await saved(log, 'Walk saved', { room: 'yard', acts: ['walk', 'walk', 'bow'] });
  },

  meds: medsSheet,
  async giveMed(t) {
    const m = S.pup.meds.find((x) => x.id === t.dataset.k);
    await saved(await S.care.log(S.pup.id, 'meds', { medId: m.id, name: m.name, by: S.account.id }, { text: `Gave {pup} ${m.name}` }), `${m.name} given`, { keep: true });
  },
  newMed: () => openSheet('Add a med', `${field('fName', 'Name', 'type="text" maxlength="60" placeholder="Allergy pill"')}${field('fDose', 'How much', 'type="text" maxlength="40" placeholder="1 tablet"')}${field('fTime', 'Time each day', 'type="time" value="08:00"')}${btn('saveMed', 'Add med')}`),
  async saveMed() {
    const name = $('fName').value.trim();
    if (!name) return toast('Give the med a name first.');
    await S.db.updatePup(S.pup.id, { meds: [...S.pup.meds, { id: uid(), createdAt: Date.now(), name, dose: $('fDose').value.trim(), time: $('fTime').value || '08:00' }] });
    await load();
    render();
    return medsSheet();
  },

  potty: () => simple('Pee or poop', `${chips('type', ['Pee', 'Poop', 'Both'], 'Pee')}${label('How did it look?')}${chips('look', ['Hard', 'Firm', 'Normal', 'Soft', 'Runny', 'Not sure'], 'Normal')}${label('Anything unusual?')}${chips('flags', ['Mucus', 'Blood', 'Odd color', 'Worms', 'Strained'], '', true)}`, 'savePotty'),
  async savePotty() {
    const [type] = need('type', 'Pick pee, poop or both.');
    if (!type) return;
    const b = base();
    const flags = chosen('flags');
    const look = chosen('look')[0] || '';
    await saved(await S.care.log(S.pup.id, 'potty', { ...b, type, look, flags }, { text: `Potty for {pup}: ${list(type === 'Both' ? 'pee and poop' : type.toLowerCase(), look.toLowerCase(), flags.map((f) => f.toLowerCase()), b.note)}` }), 'Potty logged');
  },
  symptom: () => simple('Symptom', chips('what', ['Vomited', 'Diarrhea', 'Scratching', 'Limping', 'Coughing', 'Not eating', 'Other'], '', true), 'saveSymptom'),
  async saveSymptom() {
    const what = need('what', 'Pick what you noticed.');
    if (!what.length) return;
    const b = base();
    await saved(await S.care.log(S.pup.id, 'symptoms', { ...b, what }, { text: `Noticed for {pup}: ${list(what.map((w) => w.toLowerCase()), b.note)}` }), 'Symptom logged', { acts: ['rest'] });
  },

  mood() {
    const now = MOOD_WORD(S.status.mood.value);
    openSheet('Mood and behavior', `${label(`How is ${esc(petName())} feeling?`)}<div class="fcs">${[['happy', 'Happy'], ['neutral', 'Okay'], ['sad', 'Sad']].map(([k, n]) => `<button type="button" data-a="pickMood" data-k="${k}" aria-pressed="${n === now}"><i class="${headPic(lookOf(S.pup), k)}"></i>${n}</button>`).join('')}</div>
      ${label('More about it')}${chips('words', ['Playful', 'Calm', 'Tired', 'Anxious', 'Reactive', 'Clingy'], '', true)}${note()}${btn('saveMood', 'Save')}`);
  },
  pickMood(t) { t.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === t))); },
  async saveMood() {
    const feeling = document.querySelector('.fcs [aria-pressed=true]').dataset.k;
    const words = chosen('words');
    const b = base();
    const log = await S.care.log(S.pup.id, 'mood', { ...b, feeling, words }, { text: `{pup}'s mood: ${list({ happy: 'happy', neutral: 'okay', sad: 'sad' }[feeling], words.map((w) => w.toLowerCase()), b.note)}` });
    await saved(log, 'Mood logged', { acts: [feeling === 'happy' ? 'happy' : 'rest'] });
    say({ happy: '♥', neutral: 'Okay!', sad: 'Cuddles?' }[feeling]);
  },

  weight: () => simple('Weight', field('fWeight', `Weight (${S.settings.weightUnit})`, 'type="text" inputmode="decimal" placeholder="24.5"'), 'saveWeight'),
  async saveWeight() {
    const n = Number($('fWeight').value.replace(',', '.'));
    if (!(n > 0 && n <= 400)) return toast('Enter a weight, like 24.5.');
    const b = base();
    const unit = S.settings.weightUnit;
    return saved(await S.care.log(S.pup.id, 'weight', { ...b, value: n, unit }, { text: `Weighed {pup}: ${list(`${n} ${unit}`, b.note)}` }), 'Weight logged');
  },
  groom: () => simple('Grooming', chips('what', ['Bath', 'Brush', 'Nails', 'Ears', 'Teeth', 'Haircut'], '', true), 'saveGroom'),
  async saveGroom() {
    const what = need('what', 'Pick what you did.');
    if (!what.length) return;
    const b = base();
    await saved(await S.care.log(S.pup.id, 'grooming', { ...b, what }, { text: `Grooming for {pup}: ${list(what.map((w) => w.toLowerCase()), b.note)}` }), 'Grooming logged');
  },
  note: () => openSheet('Write an update', `${field('fNote', 'What happened?', 'type="text" maxlength="200"')}${btn('saveNote', 'Share with the family')}`),
  async saveNote() {
    const text = $('fNote').value.trim();
    if (!text) return toast('Write something first.');
    await S.care.post({ by: S.account.id, pupId: S.pup.id, text, kind: 'note' });
    closeSheet();
    await load();
    render();
    return toast('Shared');
  },

  upNext() {
    const { food, health } = S.status;
    const rows = [
      food.next && [`${esc(food.next.meal.label)}`, food.dueIn <= 0 ? 'Due now' : time(food.next.at)],
      ...health.meds.filter((m) => !m.given && (m.due || m.at > Date.now())).map((m) => [esc(m.name), m.due ? 'Due now' : time(m.at)]),
      health.walksLeft && ['Walks left today', health.walksLeft],
    ].filter(Boolean);
    openSheet('Coming up', `${rows.map(([a, b]) => row(a, `<b>${b}</b>`)).join('') || '<p class="empty">Nothing due. Nice work!</p>'}<p class="hint">Phone notifications come later, once accounts are connected.</p>`);
  },
};
