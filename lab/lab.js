// Wiring for the plain lab page. Uses window.PocketPup (the core logic).
(async () => {
  const PP = window.PocketPup;
  const db = PP.createPocketPupDB(PP.createLocalStorage(localStorage));
  await db.init();
  const $ = (s) => document.querySelector(s);
  const form = $('#profile');

  async function showProfile() {
    const p = await db.getProfile();
    for (const el of form.elements) if (el.name) el.value = p[el.name] ?? '';
  }

  async function showRaw() {
    const shared = await db.getShared();
    const days = await db.listDays();
    const pup = await db.getPup();
    $('#raw').textContent = JSON.stringify({ profile: shared.dog, pup, days, meta: shared.meta }, null, 2);
  }

  form.onsubmit = async (e) => {
    e.preventDefault();
    const patch = {};
    for (const el of form.elements) if (el.name) patch[el.name] = el.value;
    const r = await db.updateProfile(patch);
    $('#profileMsg').textContent = r.ok ? 'Saved.' : Object.values(r.errors).join(' ');
    if (r.ok) { await showProfile(); await showRaw(); }
  };

  function download(obj, name) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  $('#backupBtn').onclick = async () => {
    download(await db.exportBackup(), `pocket-pup-backup-${PP.dateKey()}.json`);
    $('#backupMsg').textContent = 'Backup saved. Keep the file somewhere safe.';
    showRaw();
  };

  let pending = null;
  $('#restoreFile').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const read = db.readBackup(await file.text());
    $('#restoreBox').hidden = false;
    if (!read.ok) { pending = null; $('#restoreSummary').textContent = read.error; $('#restoreGo').disabled = true; return; }
    pending = read.backup; $('#restoreGo').disabled = false;
    const s = read.summary;
    $('#restoreSummary').textContent = `${s.from} backup${s.exportedAt ? ' from ' + new Date(s.exportedAt).toLocaleDateString() : ''}: ${s.days} days of care, ${s.familyUpdates} family updates, ${s.vetVisits} vet visits, ${s.tricks} tricks.`;
  };
  $('#restoreCancel').onclick = () => { pending = null; $('#restoreBox').hidden = true; $('#restoreFile').value = ''; };
  $('#restoreGo').onclick = async () => {
    if (!pending) return;
    const mode = document.querySelector('input[name=mode]:checked').value;
    const r = await db.restoreBackup({ app: pending.from, ...pending }, { mode });
    if (!r.ok) { $('#restoreSummary').textContent = r.error; return; }
    if (mode === 'replace') download(r.safetyBackup, `pocket-pup-before-restore-${PP.dateKey()}.json`);
    $('#restoreSummary').textContent = 'Backup restored.';
    pending = null; $('#restoreFile').value = '';
    await showProfile(); await showRaw();
  };

  $('#refreshBtn').onclick = showRaw;
  $('#resetBtn').onclick = async () => {
    if (!confirm('Erase all Pocket Pup test data saved in this browser? Back up first if you want to keep it.')) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith('pocketpup:')) localStorage.removeItem(k);
    await db.init(); await showProfile(); await showRaw();
  };

  await showProfile(); await showRaw();
})();
