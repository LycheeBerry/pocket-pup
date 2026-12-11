# Pocket Pup

A care tracker and virtual pet for any owner. Each household can add any number of pets (dogs by default, any species allowed), each with its own profile and care routine. Real care (meals, walks, training, meds) drives the virtual pet; mini-games are extra fun on top. It started as Nellie's Tracker and can import its backups.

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

One storage holds one household. Documents are stored by path:

- `app/settings`: household settings (active pet, lb or kg)
- `pups/<id>`: one pet's `profile` (name, species, breed...), `routine` (meals by name, walks per day, which care types to track) and sections like vet, meds and tricks
- `pups/<id>/days/YYYY-MM-DD`: that pet's care log for a day (`meals` keyed by meal, `walks`, `meds`, `potty`, `training`)
- `pupState/<id>`: the virtual pet (stats come in a later step)
- `family/<person>` and `feed/<id>`: people and family updates

Rules: missing fields are filled with defaults, unknown fields are never dropped, pets are archived rather than deleted, and restoring a backup either only adds what's missing ("merge", the default) or replaces everything after handing back a copy of the current data ("replace"). Nellie's Tracker backups become one pet with a Breakfast/Dinner routine.

Storage is swappable: `createMemoryStorage()` for tests, `createLocalStorage()` for the browser, and later a shared online store with sign-in.

## Commands

```
npm test            # run the checks (Node 18+)
npm run build:lab   # rebuild lab/pocket-pup-lab.html after changing core/ or lab/
```
