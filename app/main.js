// Starts the app, draws the page that's showing, and passes taps along.
import { S, load, person } from './state.js';
import { $, esc, IC, face, formActions, sheetOpen, closeSheet, undoLast } from './ui.js';
import * as home from './home.js';
import * as setup from './setup.js';
import * as family from './family.js';
import { lookActions, lookInput } from './looks.js';
import { drawPup, scenery, live, dayPart, bgOf } from './pup.js';

const soon = (what) => () => `<div class="soon"><b>This page is next</b><p>${what}</p></div>`;
const TABS = [
  ['home', 'Home', home.home],
  ['feed', 'Feed', home.feedPage],
  ['vet', 'Vet', soon('Visits, shots and med history will live here. Daily meds already work under Health on the main screen.')],
  ['stats', 'Stats', soon('Charts for meals, walks, mood and weight will live here. What you log now will show up in them.')],
  ['family', 'Family', family.familyPage],
];

function render() {
  if (!S.pup) return;
  const [key, title, page] = TABS.find(([k]) => k === S.tab);
  const atHome = key === 'home';
  $('view').className = `view${atHome ? ' h' : ''}`;
  $('view').innerHTML = page();
  $('top').className = `top${atHome ? ' o' : ''}`;
  $('top').innerHTML = `${atHome ? `<button class="ib" type="button" data-a="rooms" aria-label="Change background">${IC.picture}</button><span></span>` : `<h1>${title}</h1>`}
    <button class="ib me" type="button" data-a="me" aria-label="Your profile">${face(person(S.account.id), 44)}</button>
    <button class="ib" type="button" data-a="upNext" aria-label="Coming up">${IC.bell}</button>
    <button class="ib" type="button" data-a="petSettings" aria-label="${esc(S.pup.profile.name)}'s settings">${IC.gear}</button>`;
  $('tabs').innerHTML = TABS.map(([k, name]) => `<button class="tab" type="button" data-a="tab" data-k="${k}"${k === key ? ' aria-current="page"' : ''}>${IC[k]}${name}</button>`).join('');
  slide();
  tick();
  drawPup();
}

// On the main screen the round buttons sit on the picture and scroll with it.
const slide = () => { $('top').style.transform = S.tab === 'home' ? `translateY(${-$('view').scrollTop}px)` : ''; };
const tick = () => { if (S.settings.walk) document.querySelectorAll('[data-timer]').forEach((e) => { e.textContent = home.timer(S.settings.walk.start); }); };

const close = () => { closeSheet(); setup.backToSpotlight(); };
const actions = {
  ...formActions, ...lookActions, ...home.homeActions, ...setup.setupActions, ...family.familyActions,
  close,
  undo: undoLast,
  tab(t) { S.tab = t.dataset.k; render(); $('view').scrollTop = 0; slide(); },
  // The gear is about the pup on screen; the picture button too.
  rooms(t) { if (t.closest('#top')) family.familyActions.petSettings({ dataset: {} }); family.familyActions.rooms(); },
  room: (t) => (setup.setupOpen() ? setup.pickRoom(t.dataset.k) : family.familyActions.room(t)),
};

let busy = false; // a double tap must not log the same meal twice
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-a]');
  if (!t || busy) return;
  busy = true;
  try { await actions[t.dataset.a](t); } finally { busy = false; }
});
document.addEventListener('input', (e) => { lookInput(e.target); if ($('err')) $('err').textContent = ''; });
document.addEventListener('change', (e) => { if (e.target.type === 'color') lookActions.redraw(); });
document.addEventListener('stepped', (e) => { if (setup.setupOpen()) setup.setupStepped(e.target.id); else family.familyStepped(e.target.id); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheetOpen()) close();
  if (e.key === 'Enter' && e.target.matches('#flow input:not([type=search])')) setup.setupEnter();
});
$('view').addEventListener('scroll', slide, { passive: true });

setInterval(tick, 1000);
// Meters run down with the real time, and the meadow follows the day.
let part = dayPart();
async function freshen() {
  if (!S.pup || sheetOpen() || setup.setupOpen()) return;
  await load();
  render();
  if (part !== dayPart()) { part = dayPart(); if (bgOf(S.pup) === 'auto') { scenery(); live(); } }
}
setInterval(freshen, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) freshen(); });

home.setRender(render);
setup.setRender(render);
family.setRender(render);
setup.resume();
