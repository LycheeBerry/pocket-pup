// The Family page, plus settings for the pup and your profile.
import { uid } from '../core/index.js';
import { S, auth, load, savePerson, person, petName, COLORS } from './state.js';
import { $, esc, face, btn, field, row, chips, chosen, stepped, openSheet, closeSheet, sheetOpen, toast, cups } from './ui.js';
import { BACKGROUNDS, bodyPic, headPic, lookOf, bgOf, roomFor, roomPic, live, scenery } from './pup.js';
import { M, allParts, kindName, paintHeads } from './looks.js';
import { roomPicker, routineForm, readRoutine, resizeMeals, limitMeals, startPup, resume } from './setup.js';
import { saves } from './device.js';

let render = () => {};
export const setRender = (fn) => { render = fn; };
const plural = (n, a) => `${n} ${a}${n === 1 ? '' : 's'}`;
const again = async (message) => { closeSheet(); await load(); render(); if (message) toast(message); };

export function familyPage() {
  const name = S.settings.familyName || 'Just me for now';
  return `<div class="scene ${roomPic('home')}" role="img" aria-label="${esc(S.pups.map((p) => petName(p)).join(', '))} at home">${S.pups.slice(0, 4).map((p) => `<i class="${bodyPic(lookOf(p))}"></i>`).join('')}</div>
    <div class="hd"><h2 class="fam">${esc(name)}</h2><button type="button" data-a="renameFamily">Rename</button></div>
    <h2>Pups</h2><div class="list">${S.pups.map((p) => `<button class="li" type="button" data-a="petSettings" data-k="${p.id}"><i class="${headPic(lookOf(p))}"></i><span><b>${esc(petName(p))}</b><small>${plural(p.routine.meals.length, 'meal')}, ${plural(p.routine.walkGoal, 'walk')} a day</small></span>›</button>`).join('')}</div>
    ${btn('addPup', '+ Add another pup', 'ghost')}
    <h2>People</h2><div class="list">${S.people.map((p) => `<button class="li" type="button" data-a="editPerson" data-k="${esc(p.id)}">${face(p, 44)}<span><b>${esc(p.name)}</b><small>${esc(p.role === 'Owner' ? 'Owner' : 'No app, others log for them')}</small></span>›</button>`).join('')}</div>
    ${btn('invite', 'Invite someone')}${btn('addPerson', '+ Add someone without the app', 'ghost')}`;
}

const personForm = (p) => `${field('fName', 'Name', `type="text" maxlength="30" value="${esc(p?.name)}"`)}<div class="lab">Color</div><div class="sw" id="colors">${COLORS.map((c, i) => `<button type="button" data-a="pickColor" data-k="${c}" aria-label="Color ${i + 1}" aria-pressed="${c === (p?.color || COLORS[S.people.length % COLORS.length])}" style="background:${c}"></button>`).join('')}</div>`;
let editing = null; // the person or pup the open pop-up is about

const settingsPup = () => S.pups.find((p) => p.id === editing) || S.pup;
function petSettings() {
  const p = settingsPup();
  const link = (a, pic, title, sub) => `<button class="li" type="button" data-a="${a}"><i class="${pic}"></i><span><b>${title}</b><small>${sub}</small></span>›</button>`;
  openSheet(esc(petName(p)), `<div class="list">${link('looks', headPic(lookOf(p)), esc(kindName(lookOf(p))), 'Change name, breed, fur, collar or eyes')}${link('rooms', roomPic(roomFor(bgOf(p))), BACKGROUNDS.find(([k]) => k === bgOf(p))[1], 'Change the background')}</div>
    <div class="lab">Every day</div><div class="list">${p.routine.meals.map((m) => row(esc(m.label), `<b>${cups(m.cups || 1)}</b>`)).join('')}${row('Walks', `<b>${p.routine.walkGoal}</b>`)}</div>
    ${btn('routine', 'Change the routine', 'ghost')}`);
}
function looksSheet(still) {
  const y = still ? $('sheet').scrollTop : 0;
  const name = $('petName')?.value ?? petName(settingsPup());
  const was = still && document.activeElement ? { ...document.activeElement.dataset } : {};
  openSheet('Make your pup', `${field('petName', 'Name', `type="text" maxlength="20" autocomplete="off" value="${esc(name)}"`)}${allParts()}${btn('saveLooks', 'Save')}`);
  paintHeads($('sheet'));
  $('sheet').scrollTop = y;
  if (was.a) [...$('sheet').querySelectorAll(`[data-a="${was.a}"]`)].find((b) => b.dataset.k === was.k && b.dataset.i === was.i)?.focus({ preventScroll: true });
}
let routine = null;
const routineSheet = () => { openSheet('Daily routine', `${routineForm(routine)}${btn('saveRoutine', 'Save')}`); limitMeals(); };

export const familyActions = {
  renameFamily: () => openSheet('Family name', `${field('fFamily', 'Name', `type="text" maxlength="30" value="${esc(S.settings.familyName || `${S.account.name}'s family`)}"`)}${btn('saveFamilyName', 'Save')}`),
  async saveFamilyName() { const v = $('fFamily').value.trim(); if (v) await S.db.updateSettings({ familyName: v, solo: false }); await again('Saved'); },
  addPup: () => startPup(),

  invite: () => openSheet('Invite someone', '<p>Invite links turn on when accounts are connected, because the other person needs to sign in on their own phone.</p><p>Until then, you can add people here so meals and walks show who did them.</p>' + btn('addPerson', 'Add someone')),
  addPerson() { editing = null; openSheet('Add someone', `${personForm()}${btn('savePersonForm', 'Add')}`); $('fName').focus(); },
  editPerson(t) {
    editing = t.dataset.k;
    if (editing === S.account.id) return familyActions.me();
    return openSheet(esc(person(editing).name), `${personForm(person(editing))}${btn('savePersonForm', 'Save')}`);
  },
  pickColor(t) { $('colors').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === t))); },
  async savePersonForm() {
    const name = $('fName').value.trim();
    if (!name) return toast('Give them a name first.');
    const old = S.people.find((p) => p.id === editing);
    await savePerson({ role: 'Helper', ...old, id: editing || uid(), name, color: $('colors').querySelector('[aria-pressed=true]').dataset.k });
    if (editing === S.account.id) S.account = await auth.rename(name);
    return again(old ? 'Saved' : `${name} added`);
  },
  me() {
    editing = S.account.id;
    openSheet('Your profile', `${personForm(person(editing))}${row('Email', `<b class="long">${esc(S.account.email)}</b>`)}<div class="lab">Weight in</div>${chips('unit', ['lb', 'kg'], S.settings.weightUnit)}
      ${btn('saveMe', 'Save')}${btn('backup', 'Download a backup', 'ghost')}${btn('signOut', 'Sign out', 'ghost')}
      <p class="hint">${saves ? 'Preview: everything is saved on this device only for now.' : "Preview: this browser isn't letting us save, so everything resets when you close it."}</p>`);
  },
  async saveMe() { await S.db.updateSettings({ weightUnit: chosen('unit')[0] || S.settings.weightUnit }); await familyActions.savePersonForm(); },
  async backup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await S.db.exportBackup(), null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'pocket-pup-backup.json' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  async signOut() { closeSheet(); auth.signOut(); await resume(); },

  petSettings(t) { editing = t.dataset.k || S.pup.id; petSettings(); },
  looks() {
    Object.assign(M, { look: lookOf(settingsPup()), q: '', group: 'pop', part: 'Breed', root: () => $('sheet'), redraw: () => looksSheet(true) });
    looksSheet();
  },
  async saveLooks() {
    const res = await S.db.updatePup(settingsPup().id, { look: M.look, profile: { name: $('petName').value, breed: kindName(M.look) } });
    if (!res.ok) return toast(Object.values(res.errors)[0]);
    await again('Saved');
    live(['wag']);
    return undefined;
  },
  rooms: () => openSheet('Background', `${roomPicker(bgOf(settingsPup()))}<p class="hint">"Follow my day" changes from morning to night with the real time.</p>`),
  async room(t) { await S.db.updatePup(settingsPup().id, { background: t.dataset.k }); S.visit = null; await again(); scenery(); live(); },
  routine() { const { meals, walkGoal } = settingsPup().routine; routine = { meals, walkGoal }; routineSheet(); },
  async saveRoutine() { await S.db.updatePup(settingsPup().id, { routine: readRoutine(routine) }); await again('Routine saved'); },
};
export function familyStepped(id) {
  if (id !== 'rMeals' || !sheetOpen()) return;
  const n = stepped('rMeals');
  routine = resizeMeals(readRoutine(routine), n);
  routineSheet();
}
