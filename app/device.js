// This device's storage. If the browser blocks saving (some private windows
// and previews do), the app still runs, but forgets everything on close.
function memory() {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
  };
}

function open() {
  try {
    const ls = globalThis.localStorage;
    ls.setItem('pocketpup-test', '1');
    ls.removeItem('pocketpup-test');
    return { store: ls, saves: true };
  } catch {
    return { store: memory(), saves: false };
  }
}

export const { store, saves } = open();
