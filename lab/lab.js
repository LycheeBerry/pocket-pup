// Wiring for the plain lab page. Uses window.PocketPup (the core logic).
(async () => {
  const PP = window.PocketPup;
  const db = PP.createPocketPupDB(PP.createLocalStorage(localStorage));
  await db.init();
  const $ = (s) => document.querySelector(s);
  const form = $('#profile');
  const PROFILE = ['name', 'species', 'breed', 'color', 'birthday', 'food', 'portion', 'tagline', 'goalWeight'];

  $('#trackBoxes').innerHTML = PP.CARE_TYPES.map((t) => `<label><input type="checkbox" name="track-${t}"> ${t}</label><br>`).join('');

  async function render() {
    const pups = await db.listPups();
    const active = await db.getActivePup();
    const s = await db.getSettings();
    $('#pupPick').innerHTML = pups.length
      ? pups.map((p) => `<option value="${p.id}">${p.profile.name.replace(/</g, '&lt;')}</option>`).join('')
      : '<option value="">No pups yet. Add one below.</option>';
    $('#pupPick').value = active ? active.id : '';
    $('#archiveBtn').disabled = !active;
    $('#unit').value = s.weightUnit;
    document.querySelectorAll('.unitLabel').forEach((el) => { el.textContent = s.weightUnit; });
    form.hidden = !active;
    if (active) {
      for (const k of PROFILE) form.elements[k].value = active.profile[k] ?? '';
      form.elements.meals.value = active.routine.meals.map((m) => m.label).join('\n');
      form.elements.walkGoal.value = active.routine.walkGoal;
      for (const t of PP.CARE_TYPES) form.elements['track-' + t].checked = !!active.routine.track[t];
    }
    const out = { settings: s, pups: [] };
    for (const p of await db.listPups({ includeArchived: true })) out.pups.push({ ...p, state: await db.getPupState(p.id), days: await db.listDays(p.id) });
    $('#raw').textContent = JSON.stringify(out, null, 2);
  }

  $('#pupPick').onchange = async (e) => { if (e.target.value) await db.setActivePup(e.target.value); render(); };
  $('#unit').onchange = async (e) => { await db.updateSettings({ weightUnit: e.target.value }); render(); };
  $('#archiveBtn').onclick = async () => {
    const a = await db.getActivePup();
    if (a && confirm(`Archive ${a.profile.name}? Their history is kept and you can bring them back.`)) { await db.archivePup(a.id); render(); }
  };
  $('#addPup').onsubmit = async (e) => {
    e.preventDefault();
    const r = await db.createPup({ profile: { name: e.target.elements.name.value, species: e.target.elements.species.value } });
    $('#addMsg').textContent = r.ok ? 'Added.' : Object.values(r.errors).join(' ');
    if (r.ok) { e.target.elements.name.value = ''; await db.setActivePup(r.pup.id); render(); }
  };

  form.onsubmit = async (e) => {
    e.preventDefault();
    const a = await db.getActivePup(); if (!a) return;
    const profile = Object.fromEntries(PROFILE.map((k) => [k, form.elements[k].value]));
    const routine = {
      meals: form.elements.meals.value.split('\n'),
      walkGoal: form.elements.walkGoal.value,
      track: Object.fromEntries(PP.CARE_TYPES.map((t) => [t, form.elements['track-' + t].checked])),
    };
    const r = await db.updatePup(a.id, { profile, routine });
    $('#profileMsg').textContent = r.ok ? 'Saved.' : Object.values(r.errors).join(' ');
    if (r.ok) render();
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
    render();
  };

  let pendingText = null;
  $('#restoreFile').onchange = async (e) => {
    const file = e.target.files[0]; if (!file) return;
    const text = await file.text();
    const read = db.readBackup(text);
    $('#restoreBox').hidden = false;
    $('#restoreGo').disabled = !read.ok;
    if (!read.ok) { pendingText = null; $('#restoreSummary').textContent = read.error; return; }
    pendingText = text;
    const s = read.summary;
    $('#restoreSummary').textContent = `${s.from} backup${s.exportedAt ? ' from ' + new Date(s.exportedAt).toLocaleDateString() : ''}: ${s.pups.join(', ') || 'no pups'}, ${s.days} days of care, ${s.familyUpdates} family updates.`;
  };
  $('#restoreCancel').onclick = () => { pendingText = null; $('#restoreBox').hidden = true; $('#restoreFile').value = ''; };
  $('#restoreGo').onclick = async () => {
    if (!pendingText) return;
    const mode = document.querySelector('input[name=mode]:checked').value;
    const r = await db.restoreBackup(pendingText, { mode });
    if (!r.ok) { $('#restoreSummary').textContent = r.error; return; }
    if (mode === 'replace') download(r.safetyBackup, `pocket-pup-before-restore-${PP.dateKey()}.json`);
    $('#restoreSummary').textContent = 'Backup restored.';
    pendingText = null; $('#restoreFile').value = '';
    render();
  };

  $('#refreshBtn').onclick = render;
  $('#resetBtn').onclick = async () => {
    if (!confirm('Erase all Pocket Pup test data saved in this browser? Back up first if you want to keep it.')) return;
    for (const k of Object.keys(localStorage)) if (k.startsWith('pocketpup:')) localStorage.removeItem(k);
    await db.init(); render();
  };

  render();
})();
