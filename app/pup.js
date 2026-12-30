// The pup on the main screen: backgrounds, resting faces, and moving around.
import { pupLook, ROOMS } from './art.js';
import { $ } from './ui.js';
import { S } from './state.js';

export const newLook = () => ({ kind: 'Golden retriever', label: '', fur: '', marks: '', wear: 'bandana', wearColor: '#e88a9a', eyes: '' });
export const lookOf = (pup) => ({ ...newLook(), ...pup?.look });
export const bgOf = (pup) => (BACKGROUNDS.some(([k]) => k === pup?.background) ? pup.background : 'auto');

// "auto" is one meadow that follows the real time of day.
export const BACKGROUNDS = [['auto', 'Follow my day'], ['dream', 'Dreamy clouds'], ['cottage', 'Cozy cottage'], ['simple', 'Soft and simple'], ['winter', 'Snowy day'], ['beach', 'Beach day'], ['stars', 'Starry sky'], ['home', 'Living room'], ['kitchen', 'Kitchen'], ['yard', 'Backyard'], ['night', 'Bedtime']];
export const dayPart = (h = new Date().getHours()) => (h < 6 || h >= 21 ? 'night' : h < 10 ? 'morning' : h < 17 ? 'day' : 'sunset');
export const roomFor = (bg) => (bg === 'auto' ? `meadow:${dayPart()}` : bg);
const place = () => S.visit || roomFor(bgOf(S.pup));
export const asleep = () => /^night$|:night$/.test(place());

// Drawings used as pictures become a CSS class the first time they're needed.
const made = new Map();
const sheet = document.head.appendChild(document.createElement('style'));
function picture(key, draw) {
  if (!made.has(key)) {
    const name = `p${made.size}`;
    made.set(key, name);
    const svg = draw().replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    sheet.append(`.${name}{background-image:url("data:image/svg+xml,${encodeURIComponent(svg)}")}`);
  }
  return made.get(key);
}
export const roomPic = (room) => `pic ${picture(`room ${room}`, () => `<svg width="380" height="290" viewBox="0 0 380 290">${ROOMS[room.split(':')[0]](room.split(':')[1])}</svg>`)}`;

// Resting faces, shown whenever the pup isn't eating or sleeping.
export const REST = {
  happy: { face: { eyes: 'open', mouth: 'open' } },
  neutral: { face: { eyes: 'open', mouth: 'flat', brow: 'flat' } },
  sad: { droop: 6, face: { eyes: 'open', mouth: 'sad', brow: 'sad' } },
};
export const HEAD = '18 -14 264 218';
export const bodyPic = (look) => `pp ${picture(`body ${JSON.stringify(look)}`, () => pupLook(look, { ...REST.happy, vb: '-14 -14 336 326' }))}`;
export const headPic = (look, mood = 'happy') => `pp ${picture(`head ${mood}${JSON.stringify(look)}`, () => pupLook(look, { ...REST[mood], vb: HEAD }))}`;

// ---- moving around -----------------------------------------------------------
// Each pose is drawn once, then shown or hidden.

const shut = { eyes: 'sleep', mouth: 'shut', brow: '' };
const eating = { eyes: 'happy', mouth: 'none', brow: '' };
const POSE = {
  sit: {}, happy: { face: { eyes: 'happy', mouth: 'open', brow: '' } },
  t1: { tilt: 4 }, t2: { tilt: 8 }, ll: { tilt: -3, face: { x: 137 } }, lr: { tilt: 3, face: { x: 147 } },
  w0: { pose: 'walk' }, w1: { pose: 'walk', step: 8 }, w2: { pose: 'walk', step: -8 },
  e0: { pose: 'eat', face: eating }, e1: { pose: 'eat', dip: 6, face: eating },
  bow: { pose: 'bow' }, sleep: { pose: 'lie', face: shut },
};
const dog = { x: 0, flip: 1, pose: 'sit', wag: false, run: 0, box: document.createElement('i'), drawn: {}, key: '' };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const feeling = () => S.status?.feeling || 'happy';

export function drawPup() {
  const el = $('pup');
  if (!el || !S.pup) return;
  const look = lookOf(S.pup);
  const rest = REST[feeling()];
  const key = JSON.stringify(look) + feeling();
  if (dog.key !== key) { dog.key = key; dog.box.innerHTML = ''; dog.drawn = {}; }
  if (!dog.drawn[dog.pose]) {
    const p = POSE[dog.pose];
    const d = document.createElement('div');
    d.innerHTML = pupLook(look, { ...rest, ...p, face: { ...rest.face, ...p.face } });
    d.firstChild.setAttribute('aria-hidden', 'true');
    dog.drawn[dog.pose] = dog.box.appendChild(d);
  }
  for (const k in dog.drawn) dog.drawn[k].classList.toggle('on', k === dog.pose);
  if (dog.box.parentNode !== el) el.prepend(dog.box);
  el.style.transform = `translate(${dog.x}px,${dog.pose === 'w0' ? -3 : 0}px) scaleX(${dog.flip})`;
  el.classList.toggle('zz', dog.pose === 'sleep');
  el.classList.toggle('wag', dog.wag);
}

export function say(text) {
  const b = $('bub');
  if (b) { b.textContent = text; b.hidden = !text; }
}
export function scenery() {
  const s = $('sky');
  if (s) s.className = `sky ${roomPic(place())}`;
}

async function frames(id, list, ms, move = 0) {
  for (const f of list) {
    if (dog.run !== id) return false;
    dog.pose = f;
    dog.x += move;
    drawPup();
    await wait(ms);
  }
  return dog.run === id;
}
async function wagging(id, pose, ms) {
  dog.wag = true;
  const ok = await frames(id, [pose], ms);
  if (dog.run === id) { dog.wag = false; drawPup(); }
  return ok;
}
const DO = {
  rest: (id) => frames(id, ['sit'], 1500 + Math.random() * 1800),
  wag: (id) => wagging(id, 'sit', 2000),
  happy: (id) => wagging(id, 'happy', 1500),
  tilt: async (id) => await frames(id, ['t1'], 90) && await frames(id, ['t2'], 1400) && frames(id, ['t1', 'sit'], 90),
  look: async (id) => await frames(id, ['ll'], 1100) && await frames(id, ['sit'], 160) && await frames(id, ['lr'], 1100) && frames(id, ['sit'], 200),
  bow: async (id) => await wagging(id, 'bow', 1900) && DO.wag(id),
  async walk(id, to = (dog.x > 0 ? -1 : 1) * (35 + Math.random() * 25)) {
    const n = Math.max(8, Math.round(Math.abs(to - dog.x) / 5));
    dog.flip = to < dog.x ? 1 : -1;
    const ok = await frames(id, Array.from({ length: n }, (_, i) => ['w1', 'w0', 'w2', 'w0'][i % 4]), 130, (to - dog.x) / n);
    if (ok) { dog.pose = 'sit'; drawPup(); }
    return ok;
  },
  async eat(id) {
    if (dog.x && !(await DO.walk(id, 0))) return false;
    dog.flip = 1;
    if (!(await frames(id, Array.from({ length: 18 }, (_, i) => `e${i % 2}`), 190))) return false;
    say('Yum!');
    return DO.happy(id);
  },
};
const LIKES = {
  sad: ['rest', 'rest', 'look', 'tilt'],
  neutral: ['rest', 'rest', 'look', 'tilt', 'walk'],
  inside: ['rest', 'rest', 'wag', 'tilt', 'look', 'walk', 'bow'],
  outside: ['rest', 'walk', 'walk', 'bow', 'wag', 'look'],
};

// Do these things first, then carry on being a dog. Calling it again
// stops whatever the pup was doing.
export async function live(first = []) {
  const id = ++dog.run;
  dog.wag = false;
  if (dog.pose === 'sleep') dog.pose = 'sit';
  for (const a of first) if (!(await DO[a](id))) return;
  if (S.visit) {
    await wait(1200);
    if (dog.run !== id) return;
    S.visit = null;
    scenery();
  }
  while (dog.run === id) {
    if (asleep()) { Object.assign(dog, { x: 0, flip: 1, pose: 'sleep' }); drawPup(); say('Zzz'); return; }
    if (calm.matches) { dog.pose = 'sit'; drawPup(); return; }
    if (!$('pup') || document.hidden) { await wait(600); continue; }
    const f = feeling();
    const list = LIKES[f] || (/yard|beach|winter|meadow/.test(place()) ? LIKES.outside : LIKES.inside);
    const a = list[Math.floor(Math.random() * list.length)];
    say(a === 'bow' ? 'Play?' : S.status?.food.value < 35 ? 'Hungry!' : f === 'sad' ? 'Cuddles?' : a === 'wag' ? '♥' : '');
    if (!(await DO[a](id))) return;
  }
}
export function visit(room, first) {
  S.visit = room;
  scenery();
  live(first);
}
