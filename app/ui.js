// Small building blocks every screen shares.
import { icon } from './art.js';

export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const time = (t) => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const clock = (hhmm) => time(new Date(`2000-01-01T${hhmm}`));
export const cups = (n) => `${n} ${n <= 1 ? 'cup' : 'cups'}`;

export function ago(t, now = Date.now()) {
  const m = Math.max(0, Math.round((now - t) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  if (m < 1440) return `${Math.floor(m / 60)}h ago`;
  return m < 2880 ? 'yesterday' : `${Math.floor(m / 1440)} days ago`;
}

export function until(ms) {
  const m = Math.round(ms / 60000);
  if (m <= 0) return 'now';
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h`;
}

const line = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const IC = {
  home: line('<path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z"/>'),
  feed: line('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 13h8M8 17h5"/>'),
  vet: line('<rect x="4" y="6" width="16" height="14" rx="3"/><path d="M9 6V4h6v2M12 10v6M9 13h6"/>'),
  stats: line('<path d="M5 20V11M12 20V5M19 20v-6"/>'),
  family: line('<circle cx="9" cy="9" r="3"/><circle cx="17" cy="10" r="2.5"/><path d="M3 19c1-3.500 4-5 6-5s5 1.500 6 5M15 15c2-.5 5 .5 6 4"/>'),
  bell: line('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>'),
  gear: line('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>'),
  picture: line('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 17l5-5 4 4 3-3 4 4"/><circle cx="15.500" cy="9.500" r="1.300" fill="currentColor"/>', 2.2),
  close: line('<path d="M6 6l12 12M18 6L6 18"/>', 2.4),
  search: line('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500L21 21"/>', 2.6),
};

// One drawn picture and one color for each kind of care.
export const HUE = { bowl: ['#f2bd5c', '#fff3d9'], heart: ['#7fc09a', '#e6f5ea'], smile: ['#f07f9c', '#ffe6ec'], paw: ['#8fbfe0', '#e5f1fa'] };
export const PRINT = '<path d="M0-1C5-1 8 4 7 7.500C6 10.500 2.500 9 0 9S-6 10.500-7 7.500C-8 4-5-1 0-1Z"/><ellipse cx="-9" cy="-1.500" rx="2.700" ry="3.500" transform="rotate(-20 -9 -1.500)"/><ellipse cx="-3.600" cy="-6.800" rx="2.800" ry="3.800"/><ellipse cx="3.600" cy="-6.800" rx="2.800" ry="3.800"/><ellipse cx="9" cy="-1.500" rx="2.700" ry="3.500" transform="rotate(20 9 -1.500)"/>';
export const pict = (k) => `<svg viewBox="-14 -13 28 26" aria-hidden="true">${k === 'paw' ? `<g fill="${HUE.paw[0]}" stroke="#4a322b" stroke-width="2">${PRINT}</g>` : icon(k, 0, 0, 1, ...HUE[k])}</svg>`;

// People are plain initials until the family characters are designed.
export const face = (p, size = 36) => `<span class="face" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px;background:${esc(p.color)}" aria-hidden="true">${esc([...p.name.trim()][0]?.toUpperCase() || '?')}</span>`;

// ---- form pieces -----------------------------------------------------------

export const btn = (a, text, cls = 'cta', data = '') => `<button class="${cls}" type="button" data-a="${a}" ${data}>${text}</button>`;
export const chips = (name, options, picked, many = false) => `<div class="chips" data-g="${name}"${many ? ' data-many' : ''}>${options.map((o) => `<button class="chip" type="button" data-a="chip" data-v="${esc(o)}" aria-pressed="${o === picked}">${esc(o)}</button>`).join('')}</div>`;
export const chosen = (name) => [...document.querySelectorAll(`[data-g="${name}"] [aria-pressed=true]`)].map((b) => b.dataset.v);
export const field = (id, label, attrs = '') => `<label class="fld">${label}<input id="${id}" ${attrs}></label>`;
export const stepper = (id, value, by, unit) => `<div class="step"><button type="button" data-a="less" data-for="${id}" aria-label="Less">−</button><b id="${id}" data-n="${value}" data-by="${by}" data-unit="${unit}" aria-live="polite">${unit === 'cup' ? cups(value) : value}</b><button type="button" data-a="more1" data-for="${id}" aria-label="More">+</button></div>`;
export const stepped = (id) => Number($(id).dataset.n);
export const row = (label, control) => `<div class="row"><span>${label}</span>${control}</div>`;

export const formActions = {
  chip(t) {
    const g = t.closest('.chips');
    const on = t.getAttribute('aria-pressed') === 'true';
    if (!('many' in g.dataset)) g.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', 'false'));
    t.setAttribute('aria-pressed', String(!on));
  },
  less(t) { nudge(t.dataset.for, -1); },
  more1(t) { nudge(t.dataset.for, 1); },
};
function nudge(id, dir) {
  const el = $(id);
  const by = Number(el.dataset.by);
  const low = el.dataset.unit === 'cup' ? by : Number(el.dataset.min || 0);
  const n = Math.min(Number(el.dataset.max || 20), Math.max(low, Number(el.dataset.n) + dir * by));
  el.dataset.n = n;
  el.textContent = el.dataset.unit === 'cup' ? cups(n) : n;
  el.dispatchEvent(new CustomEvent('stepped', { bubbles: true }));
}

// ---- pop-up sheet and little messages ------------------------------------------

let cameFrom = null;
export const sheetOpen = () => $('sheet').classList.contains('on');
export function openSheet(title, body) {
  const s = $('sheet');
  hideToast();
  if (!sheetOpen()) cameFrom = document.activeElement?.dataset?.a;
  s.innerHTML = `<div class="grab"></div><h2 class="sh">${title}<button class="ib" type="button" data-a="close" aria-label="Close">${IC.close}</button></h2>${body}`;
  s.setAttribute('aria-label', title.replace(/<[^>]*>/g, ''));
  s.classList.add('on');
  $('scrim').classList.add('on');
  s.scrollTop = 0;
  s.focus({ preventScroll: true });
}
export function closeSheet() {
  if (!sheetOpen()) return;
  $('sheet').classList.remove('on');
  $('scrim').classList.remove('on');
  document.querySelector(`#view [data-a="${cameFrom}"], #top [data-a="${cameFrom}"]`)?.focus({ preventScroll: true });
}

let undoing = null;
let hide = 0;
export const hideToast = () => $('toast').classList.remove('on');
export function toast(text, undo = null) {
  $('toastText').textContent = text;
  $('undo').hidden = !undo;
  undoing = undo;
  // Over an open pop-up it goes to the top, so it never covers the buttons.
  $('toast').classList.toggle('up', sheetOpen());
  $('toast').classList.add('on');
  clearTimeout(hide);
  hide = setTimeout(hideToast, 5000);
}
export async function undoLast() {
  const u = undoing;
  undoing = null;
  hideToast();
  await u?.();
}
