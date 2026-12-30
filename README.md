# Pocket Pup

A care tracker and virtual pet for any owner. Each household can add any number of pets (dogs by default, any species allowed), each with its own profile and care routine. Real care (meals, walks, training, meds) drives the virtual pet; mini-games are extra fun on top. It started as Nellie's Tracker and can import its backups.

## How the code is split

| Folder | What's in it |
|---|---|
| `index.html`, `app/` | The app people see. Plain JavaScript modules, no build step. |
| `core/` | The "brain": data model, saving, care logging, meters, backup and restore. No design, no page code. |
| `art/` | The drawing scripts for the pups and rooms. `npm run build:art` joins them into `app/art.js`, plus `app/storybook.js` for the opening screen. |
| `lab/` | A plain, unstyled test page for trying the logic. `lab/pocket-pup-lab.html` opens straight from disk. |
| `tests/` | Automated checks for the core. |

Inside `app/`:

- `main.js` starts everything and passes taps to the right screen
- `home.js` main screen, feed and the logging forms
- `parade.js` the pups on the opening screen (loads only there)
- `setup.js` sign in, create a family, create a pup, first meal
- `family.js` Family page, pup settings and profile
- `looks.js` breed list, search and colors; `pup.js` the moving pup
- `auth.js` accounts

**Accounts are a preview.** `app/auth.js` keeps profiles on the device and accepts any 6-digit code. It proves nothing about who someone is. Supabase replaces the inside of that file next, along with the storage adapter in `app/state.js`.

## Saved data

One storage holds one household. Documents are stored by path:

- `app/settings`: household settings (active pet, lb or kg)
- `pups/<id>`: one pet's `profile` (name, species, breed...), `routine` (meals by name, walks per day, which care types to track) and sections like vet, meds and tricks
- `pups/<id>/days/YYYY-MM-DD`: that pet's care log for a day (`meals` keyed by meal, `walks`, `meds`, `potty`, `training`)
- `pupState/<id>`: the virtual pet (stats come in a later step)
- `family/<person>` and `feed/<id>`: people and family updates

The meters come from the logs (`core/care.js`): food runs down from the last meal to the next one, health is the share of today's walks and meds done so far, and mood is the last one logged.

Rules: missing fields are filled with defaults, unknown fields are never dropped, pets are archived rather than deleted, and restoring a backup either only adds what's missing ("merge", the default) or replaces everything after handing back a copy of the current data ("replace"). Nellie's Tracker backups become one pet with a Breakfast/Dinner routine.

Storage is swappable: `createMemoryStorage()` for tests, `createLocalStorage()` for the browser, and later Supabase, shared online with sign-in.

## Commands

```
npm start           # open the app at http://localhost:3000
npm test            # run the checks (Node 18+)
npm run build:art   # rebuild app/art.js after changing art/
npm run build:lab   # rebuild lab/pocket-pup-lab.html after changing core/ or lab/
```
