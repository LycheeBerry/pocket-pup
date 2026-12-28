// Making a pup: the dog list with search, colors, collars and eyes.
// Used one question at a time during setup, and all together in settings.
import { KINDS, natural, pupLook } from './art.js';
import { esc, IC, btn } from './ui.js';
import { REST, HEAD } from './pup.js';

// The pup being made. `redraw` repaints whichever screen is showing it.
export const M = { look: null, q: '', group: 'pop', part: 'Breed', redraw() {}, root: () => document };

export const kindName = (look) => look.label || look.kind;

const FUR = [['', 'Natural'], ['#fdf9f2', 'White'], ['#f3e2cb', 'Cream'], ['#ecba7a', 'Golden'], ['#d98a4e', 'Red'], ['#a8714c', 'Brown'], ['#6e4a38', 'Chocolate'], ['#8d939b', 'Grey'], ['#443b37', 'Black']];
const COLORS = {
  fur: FUR,
  marks: FUR,
  wearColor: [['#f48fb4', 'Pink'], ['#e88a9a', 'Rose'], ['#d9606a', 'Red'], ['#efa066', 'Orange'], ['#f3cd68', 'Yellow'], ['#8fbf95', 'Green'], ['#8fb9dd', 'Blue'], ['#b9a5d6', 'Purple'], ['#5b4f4b', 'Black']],
  eyes: [['', 'Natural'], ['#4a2c20', 'Dark'], ['#c98a45', 'Amber'], ['#a5a05a', 'Hazel'], ['#6fae7c', 'Green'], ['#7fb8dd', 'Blue'], ['#9aa5ad', 'Grey'], [['#7fb8dd', '#a9713f'], 'Two colors']],
};
const same = (a, b) => String(a) === String(b);
const fill = (c) => (Array.isArray(c) ? `linear-gradient(90deg,${c[0]} 50%,${c[1]} 50%)` : c);

function palette(key) {
  const now = M.look[key];
  const own = !COLORS[key].some(([c]) => same(c, now));
  return `<div class="pal">${COLORS[key].map(([c, n], i) => `<button type="button" data-a="color" data-k="${key}" data-i="${i}" aria-pressed="${same(c, now)}"><i style="background:${fill(c || natural(M.look).show[key])}"></i>${n}</button>`).join('')}<label class="${own ? 'on' : ''}"><i style="background:${own ? esc(now) : 'conic-gradient(#f28b9b,#f3cd68,#9cc29a,#8fb9dd,#b9a5d6,#f28b9b)'}"></i>Any color<input type="color" data-k="${key}" value="${own ? esc(now) : '#d98a4e'}" aria-label="Pick any color"></label></div>`;
}

// ---- search -----------------------------------------------------------------------

const norm = (t) => t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const WORDS = new Map(KINDS.map((k) => [k, norm([k.n, k.p || '', k.a, k.mix ? 'mix mixed' : ''].join(' ')).split(' ')]));

// True when two words are only a typo apart ("rotwieler").
export function near(a, b) {
  if (Math.abs(a.length - b.length) > 2) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] !== b[j - 1]));
    prev = cur;
  }
  return prev[b.length] <= (a.length > 6 ? 2 : 1);
}

export function findKinds(query, group = 'pop') {
  const q = norm(query);
  if (!q) {
    if (group === 'pop') return KINDS.filter((k) => !k.mix).slice(0, 24);
    return group === 'mix' ? KINDS.filter((k) => k.mix) : [...KINDS].sort((a, b) => a.n.localeCompare(b.n));
  }
  const words = q.split(' ').filter((w) => w !== 'x' && w !== 'and');
  const joined = q.replace(/ /g, '');
  const hits = KINDS.filter((k) => WORDS.get(k).join('').includes(joined) || words.every((w) => WORDS.get(k).some((v) => v.startsWith(w))));
  const rank = (k) => (norm(k.n) === q ? 0 : norm(k.n).startsWith(q) ? 1 : k.mix ? 3 : 2);
  return (hits.length ? hits : KINDS.filter((k) => words.every((w) => w.length > 3 && WORDS.get(k).some((v) => near(w, v)))))
    .sort((a, b) => rank(a) - rank(b));
}

function results() {
  const found = findKinds(M.q, M.group);
  const q = M.q.trim();
  const own = q && found.length < 4 && !found.some((k) => norm(k.n) === norm(q));
  return found.map((k) => `<button type="button" data-a="kind" data-k="${esc(k.n)}" aria-pressed="${!M.look.label && k.n === M.look.kind}"><canvas width="198" height="164" data-head="${esc(k.n)}" aria-hidden="true"></canvas>${k.n}${k.p ? `<small>${k.p}</small>` : ''}</button>`).join('')
    + (own ? `<div class="none"><p>${found.length ? "Don't see yours?" : 'No match in the list yet.'} Use your own words, then pick the colors.</p>${btn('ownKind', `Use "${esc(q)}"`, '')}</div>` : '');
}

// Faces in the list are drawn only when they scroll into view.
const heads = new Map();
const seen = new IntersectionObserver((es) => es.forEach(async (e) => {
  if (!e.isIntersecting) return;
  seen.unobserve(e.target);
  const n = e.target.dataset.head;
  if (!heads.has(n)) {
    const img = new Image();
    img.src = `data:image/svg+xml,${encodeURIComponent(pupLook({ kind: n, wear: 'none' }, { ...REST.happy, vb: HEAD }).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="264" height="218" '))}`;
    heads.set(n, new Promise((ok) => { img.onload = () => ok(img); }));
  }
  e.target.getContext('2d').drawImage(await heads.get(n), 0, 0, 198, 164);
}), { rootMargin: '120px' });
export const paintHeads = (root) => root.querySelectorAll('[data-head]').forEach((c) => seen.observe(c));

// ---- the parts --------------------------------------------------------------------

export const finder = () => `<div class="find">${IC.search}<input type="search" id="kindSearch" placeholder="Search breeds and mixes" aria-label="Search breeds and mixes" autocomplete="off" maxlength="30" value="${esc(M.q)}"></div><div class="grp">${[['pop', 'Popular'], ['mix', 'Mixes'], ['all', 'A to Z']].map(([k, n]) => `<button type="button" data-a="group" data-k="${k}" aria-pressed="${!M.q.trim() && M.group === k}">${n}</button>`).join('')}</div>`;
export const PART = {
  Breed: () => `<div class="kd">${results()}</div>`,
  Fur: () => `<div class="lab">Main color</div>${palette('fur')}${natural(M.look).show.marks ? `<div class="lab">Markings</div>${palette('marks')}` : ''}`,
  Collar: () => `<div class="wr">${[['collar', 'Collar'], ['bandana', 'Bandana'], ['bow', 'Bow tie'], ['none', 'None']].map(([k, n]) => `<button type="button" data-a="wear" data-k="${k}" aria-pressed="${M.look.wear === k}">${n}</button>`).join('')}</div>${M.look.wear === 'none' ? '' : `<div class="lab">Color</div>${palette('wearColor')}`}`,
  Eyes: () => `<div class="lab">Eye color</div>${palette('eyes')}`,
};
export const spot = (small, look = M.look) => `<div class="spot${small ? ' sm' : ''}"><div class="mkPup">${pupLook(look, REST.happy)}</div></div>`;
export const allParts = () => `<div class="mk">${spot(true)}<div class="mkt">${Object.keys(PART).map((n) => `<button type="button" data-a="part" data-k="${n}" aria-pressed="${n === M.part}">${n}</button>`).join('')}</div></div>${M.part === 'Breed' ? finder() : ''}<div class="ans">${PART[M.part]()}</div>`;

const relook = (change) => { Object.assign(M.look, change); M.redraw(); };
const toTop = () => { const m = M.root().querySelector('.mid'); if (m) m.scrollTop = 0; };

export const lookActions = {
  redraw: () => M.redraw(),
  kind: (t) => relook({ kind: t.dataset.k, label: '', fur: '', marks: '', eyes: '' }),
  ownKind() { M.look.label = M.q.trim(); M.q = ''; M.part = 'Fur'; M.redraw('next'); },
  group(t) { M.group = t.dataset.k; M.q = ''; toTop(); M.redraw(); },
  part(t) { M.part = t.dataset.k; M.redraw(); },
  wear: (t) => relook({ wear: t.dataset.k }),
  color: (t) => relook({ [t.dataset.k]: COLORS[t.dataset.k][t.dataset.i][0] }),
};

export function lookInput(el) {
  if (el.id === 'kindSearch') {
    M.q = el.value;
    const list = M.root().querySelector('.kd');
    list.innerHTML = results();
    paintHeads(list);
    toTop();
    M.root().querySelectorAll('.grp button').forEach((b) => b.setAttribute('aria-pressed', String(!M.q.trim() && b.dataset.k === M.group)));
  } else if (el.type === 'color' && el.dataset.k) {
    M.look[el.dataset.k] = el.value;
    M.root().querySelector('.mkPup').innerHTML = pupLook(M.look, REST.happy);
  }
}
