# Pocket Pup

Nellie's care tracker and virtual pup. Real care (meals, walks, training, meds) drives the pup; mini-games are extra fun on top.

## How the code is split

The app is being built **logic first, visuals later**:

| Folder | What's in it |
|---|---|
| `core/` | The "brain": data model, saving, backup and restore (and later care logging, pup stats, family and mini-game rules). Plain JavaScript, no design, no page code. |
| `lab/` | A plain, unstyled test page for trying the logic. `lab/pocket-pup-lab.html` opens straight from disk. |
| `tests/` | Automated checks for the core. |
| `Nellie's Tracker.html` | The existing v1 tracker, untouched. Pocket Pup uses the same data layout and can restore its backups. |

When the design is chosen, the real screens import from `core/index.js` and add the look on top. Nothing in `core/` needs to change.

## Saved data

Data is stored as documents by path, the same layout as Nellie's Tracker:

- `tracker/nellie`: Nellie's profile (`dog`) plus vet, meds, tricks and other shared info
- `days/YYYY-MM-DD`: each day's care log (`am`/`pm` meals, `walks`, `meds`, `potty`, `training`)
- `pup/state`: the virtual pup (stats come in a later step)
- `family/<person>` and `feed/<id>`: people and family updates

Rules: missing fields are filled with defaults, unknown fields are never dropped, and restoring a backup either only adds what's missing ("merge", the default) or replaces everything after handing back a copy of the current data ("replace").

Storage is swappable: `createMemoryStorage()` for tests, `createLocalStorage()` for the browser, and later a shared online store for the family.

## Commands

```
npm test            # run the checks (Node 18+)
npm run build:lab   # rebuild lab/pocket-pup-lab.html after changing core/ or lab/
```
