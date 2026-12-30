// The opening screen: a different pup strolls in, does something, a card shows
// what the app would log for it, then they wander off and the next one comes.
import { Soft, Scene } from './storybook.js';

const PACE = 0.68; // lower is faster
const wait = (ms) => new Promise((r) => { setTimeout(r, ms * PACE); });

const COLORS = {
  bandana: ['#D97A8C', '#5F8FB4', '#6FA06A', '#D99A3A', '#8E79BC'],
  collar: ['#A9643C', '#C24E70', '#3F6E8C', '#4C4448', '#5E8A5A'],
  bowtie: ['#5F8FB4', '#C24E70', '#4F8A6E', '#D99A3A', '#574A6B'],
  flowers: ['#F0A0B0', '#C4B2E2', '#F6C46A', '#9CC7DE', '#F28F7C'],
  harness: ['#4F9A94', '#D97A8C', '#5B7FB8', '#D9823A', '#6B5B8C'],
  sweater: ['#C9566B', '#4F8A6E', '#4C74A0', '#D99A3A', '#8E79BC'],
  raincoat: ['#F2C24B', '#E58A9A', '#7FB3CC', '#8FBF8A', '#E5764F'],
  puffer: ['#7C9BD0', '#D97A8C', '#6FA06A', '#E0A03C', '#5B5266'],
  beanie: ['#5E9A82', '#C9566B', '#4C74A0', '#D9823A', '#8E79BC'],
  party: ['#E58AA0', '#6FA9C8', '#8E79BC', '#7DB58A', '#F0A04C'],
};
const BREEDS = ['corgi', 'golden', 'frenchie', 'husky', 'poodle', 'dachshund', 'beagle', 'pug', 'shepherd', 'shiba', 'rottie', 'pom', 'aussie', 'chihuahua', 'spotty', 'lab', 'curly'];
// Other coats that look right on these breeds.
const FURS = {
  lab: ['#5b3a28', '#55494a'], curly: ['#f3e3c8', '#c9763f'], golden: ['#c9763f', '#f3e3c8'], corgi: ['#8a5a3c', '#55494a'],
  dachshund: ['#55494a'], chihuahua: ['#55494a', '#8a5a3c'], frenchie: ['#9aa0a8'], poodle: ['#9aa0a8', '#c9763f'],
};
const HATS = ['beanie', 'party'];

const any = (list) => list[Math.floor(Math.random() * list.length)];
// Everything comes up once before anything repeats.
function shuffled(list) {
  let left = [];
  let last;
  return () => {
    if (!left.length) {
      left = [...list];
      for (let i = left.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [left[i], left[j]] = [left[j], left[i]];
      }
      if (left[0] === last) left.push(left.shift());
    }
    last = left.shift();
    return last;
  };
}
const nextBreed = shuffled(BREEDS);
const nextOutfit = shuffled(Object.keys(COLORS));
const nextAct = shuffled(['ball', 'eat', 'nap', 'fly']);
function newPup() {
  const breed = nextBreed();
  let outfit = nextOutfit();
  if (breed === 'poodle' && HATS.includes(outfit)) outfit = 'sweater'; // no room above the curls
  return { breed, outfit, wearColor: any(COLORS[outfit]), fur: FURS[breed] && Math.random() < 0.5 ? any(FURS[breed]) : undefined };
}

// ---- drawings ------------------------------------------------------------------------

const open = { eyes: 'open', mouth: 'open' };
const joy = { eyes: 'happy', mouth: 'open' };
const hold = { eyes: 'open', mouth: 'none' };
const SHOTS = {
  w0: { pose: 'walk', face: open }, w1: { pose: 'walk', step: 8, face: open }, w2: { pose: 'walk', step: -8, face: open },
  h0: { pose: 'walk', face: hold }, h1: { pose: 'walk', step: 8, face: hold }, h2: { pose: 'walk', step: -8, face: hold },
  sit: { face: open }, look: { tilt: -6, face: open }, joy: { face: joy }, got: { face: { eyes: 'happy', mouth: 'none' } },
  eat: { pose: 'eat', face: open }, eat2: { pose: 'eat', face: joy, dip: 4 },
  sleep: { pose: 'lie', face: { eyes: 'sleep', mouth: 'shut' } }, wake: { pose: 'lie', face: open },
};
const NEEDS = { ball: ['look', 'sit', 'got', 'h0', 'h1', 'h2'], eat: ['eat', 'eat2', 'joy'], nap: ['sleep', 'wake', 'joy'], fly: ['look', 'sit', 'joy'] };

const BALL = '<svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="13.5" fill="#bcd658"/><path d="M26 7.200A13.500 13.500 0 1 1 5.500 24.500A16 16 0 0 0 26 7.200Z" fill="#8fab3a" opacity=".45"/><path d="M4 8.500Q14 15 4 21.500M26 8.500Q16 15 26 21.500" stroke="#fffbe8" stroke-width="2.200" fill="none" stroke-linecap="round"/></svg>';
const FLY = '<svg viewBox="0 0 40 34"><g class="wing"><path d="M20 17C14 0-2 0 2 12C4 19 14 20 20 18C12 20 4 26 10 31C15 34 20 26 20 19Z" fill="#b39edb"/><path d="M17 15C13 6 5 5 6 11C8 16 13 16 17 15Z" fill="#d9ccf2"/></g><g class="wing"><path d="M20 17C26 0 42 0 38 12C36 19 26 20 20 18C28 20 36 26 30 31C25 34 20 26 20 19Z" fill="#b39edb"/><path d="M23 15C27 6 35 5 34 11C32 16 27 16 23 15Z" fill="#d9ccf2"/></g><path d="M20 10V27M20 10Q17 4 14 4M20 10Q23 4 26 4" stroke="#5a4038" stroke-width="2.200" stroke-linecap="round" fill="none"/></svg>';
const TICK = '<svg viewBox="0 0 22 22"><circle cx="11" cy="11" r="11" fill="#5f9e6e"/><path d="M6 11.500L9.500 15L16 7.500" stroke="#fff" stroke-width="2.600" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// Only things the app really tracks.
const LOGGED = {
  eat: ['Dinner', '1.25 cups, ate it all', '#ffe3a3', '<path d="M3 13H23L21 21Q20.500 22 19.500 22H6.500Q5.500 22 5 21Z" fill="#c24e70"/><path d="M5 12Q7 7 11 9Q13 5 16 8Q20 7 21 12Z" fill="#8a5a3c"/>'],
  ball: ['Training', 'Practiced fetch', '#e6f0bd', '<circle cx="13" cy="13" r="9" fill="#a9c94a"/><path d="M5.500 8.500Q12 13 5.500 17.500M20.500 8.500Q14 13 20.500 17.500" stroke="#fff" stroke-width="1.800" fill="none"/>'],
  nap: ['Mood', 'Calm and rested', '#ffd9e0', '<circle cx="13" cy="13" r="9.500" fill="#e58a9c"/><path d="M7.500 11.500Q9.500 9 11 11.500M15 11.500Q16.500 9 18.500 11.500M8.500 15.500Q13 20.500 17.500 15.500" stroke="#fff" stroke-width="1.900" fill="none" stroke-linecap="round"/>'],
  fly: ['Walk', '20 minutes, 0.8 miles', '#cfe6f3', '<g fill="#3f7ba6"><ellipse cx="13" cy="17" rx="5.200" ry="4.400"/><ellipse cx="6" cy="12" rx="2.200" ry="2.900"/><ellipse cx="10.500" cy="7.500" rx="2.200" ry="3"/><ellipse cx="15.500" cy="7.500" rx="2.200" ry="3"/><ellipse cx="20" cy="12" rx="2.200" ry="2.900"/></g>'],
};

// ---- the parade ------------------------------------------------------------------------

// Runs until the yard leaves the page.
export async function parade(yard, card) {
  if (!yard?.isConnected) return;
  const set = document.createElement('div');
  set.className = 'set';
  set.innerHTML = Scene.html();
  yard.replaceChildren(set);
  // Fill the width; on short screens keep the dog house in view, on tall ones add sky.
  new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: h } = yard;
    set.style.transform = `scale(${Math.max(w / 432, Math.min(h / 590, w / 372))})`;
  }).observe(yard);

  const prop = (cls, html) => {
    const e = document.createElement('div');
    e.className = `prop ${cls}`;
    e.innerHTML = html;
    set.append(e);
    return e;
  };
  const show = (e, shot, mood = '') => {
    for (const f of e.querySelectorAll('.shot')) f.classList.toggle('on', f.dataset.k === shot);
    e.className = `walker ${mood}`;
  };
  const log = (act) => {
    const [title, detail, color, icon] = LOGGED[act];
    card.innerHTML = `<div class="logged"><span style="background:${color}"><svg viewBox="0 0 26 26">${icon}</svg></span><span><b>${title}</b><small>${detail}</small></span>${TICK}</div>`;
  };
  const unlog = () => {
    const e = card.firstElementChild;
    if (!e) return;
    e.style.opacity = 0;
    setTimeout(() => e.remove(), 320);
  };

  const cast = (act) => {
    const pup = newPup();
    const e = document.createElement('div');
    e.className = 'walker';
    const mouth = (k) => (k[0] === 'h' ? 'left:33%;top:55.5%' : k === 'got' ? 'left:40.5%;top:45%' : '');
    e.innerHTML = `<span class="shade"></span><span class="body">${['w0', 'w1', 'w2', ...NEEDS[act]].map((k) => `<span class="shot" data-k="${k}">${Soft.pup(pup, { vb: '-14 -14 336 326', ...SHOTS[k] })}${mouth(k) ? `<span class="mouth" style="${mouth(k)}">${BALL}</span>` : ''}</span>`).join('')}</span>`;
    e.addEventListener('click', () => { e.classList.remove('hop'); void e.offsetWidth; e.classList.add('hop'); });
    return e;
  };

  async function walk(e, from, to, steps) {
    const move = e.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: Math.abs(to - from) * 6.4 * PACE, fill: 'forwards' });
    for (let i = 0; move.playState !== 'finished' && yard.isConnected; i++) {
      show(e, steps + [1, 0, 2, 0][i % 4], 'bob wag');
      await wait(125);
    }
    e.style.transform = `translateX(${to}px)`;
    move.cancel();
  }

  const ACTS = {
    async ball(e) {
      show(e, 'look', 'wag');
      await wait(500);
      const b = prop('ball', BALL);
      show(e, 'sit', 'wag');
      b.animate([
        { transform: 'translate(-230px,-40px) rotate(-400deg)', easing: 'cubic-bezier(.2,.6,.6,1)' },
        { transform: 'translate(-110px,-150px) rotate(-200deg)', offset: 0.5, easing: 'cubic-bezier(.4,0,.8,.5)' },
        { transform: 'translate(0,-18px)' },
      ], { duration: 1050 * PACE, fill: 'forwards' });
      await wait(820);
      e.classList.add('hop');
      await wait(230);
      b.remove();
      show(e, 'got', 'wag');
      log('ball');
      await wait(1700);
    },
    async eat(e) {
      for (let i = 0; i < 4; i++) { show(e, i % 2 ? 'eat2' : 'eat', 'munch wag'); await wait(850); }
      e.bowl.style.visibility = '';
      show(e, 'joy', 'wag hop');
      log('eat');
      await wait(1300);
    },
    async nap(e) {
      show(e, 'wake');
      await wait(700);
      show(e, 'sleep', 'nap');
      const z = prop('zz', '<i>z</i><i>z</i><i>z</i>');
      await wait(4000);
      z.remove();
      show(e, 'wake', 'wag');
      log('nap');
      await wait(900);
      show(e, 'joy', 'wag hop');
      await wait(1200);
    },
    async fly(e) {
      const f = prop('fly', FLY);
      const go = (x, y, turn) => { f.style.transform = `translate(${x}px,${y}px) rotate(${turn}deg)`; };
      go(-190, -60, 0);
      void f.offsetWidth;
      show(e, 'look', 'wag');
      go(-70, -10, 14);
      await wait(850);
      go(60, -46, -10);
      show(e, 'sit', 'wag');
      await wait(850);
      go(0, -30, 8);
      await wait(800);
      go(0, 14, 0);
      await wait(800);
      show(e, 'joy', 'wag');
      log('fly');
      await wait(1700);
      f.style.transitionDuration = '1.2s';
      go(230, -160, 20);
      setTimeout(() => f.remove(), 1300);
      await wait(500);
    },
  };

  // Ends as the pup is nearly off screen; the rest of the walk overlaps the next pup.
  async function turn(act) {
    const e = cast(act);
    while (document.hidden && yard.isConnected) await wait(400);
    set.append(e);
    if (act === 'eat') {
      e.bowl = prop('bowl', Soft.bowl());
      e.bowl.animate([{ opacity: 0 }, { opacity: 1 }], 350);
    }
    await walk(e, 330, 0, 'w');
    if (e.bowl) e.bowl.style.visibility = 'hidden';
    await ACTS[act](e);
    if (e.bowl) { e.bowl.style.opacity = 0; setTimeout(() => e.bowl.remove(), 500); }
    const steps = act === 'ball' ? 'h' : 'w';
    await walk(e, 0, -190, steps);
    unlog();
    walk(e, -190, -340, steps).then(() => e.remove());
  }

  if (matchMedia('(prefers-reduced-motion:reduce)').matches) {
    const e = cast('fly');
    set.append(e);
    show(e, 'sit');
    log('fly');
    return;
  }
  while (yard.isConnected) await turn(nextAct());
}
