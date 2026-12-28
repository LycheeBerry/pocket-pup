# Supabase setup

Nothing here runs by itself. The setup is one file, reviewed first and then run once by hand.

## What it adds

| Table | Holds | Who can see it |
| --- | --- | --- |
| `profiles` | Name and character | You, and people in your families |
| `families` | Family name and owner | Its members |
| `family_members` | Who is in, and what they can do | Its members |
| `invites` | Open and used invites, never the code itself | The owner |
| `notifications` | The bell, such as "Sam joined" | You |
| `family_docs` | Pets, routines and care logs | Its members |

Roles: **owner** does everything, **carer** ("Log care") adds and edits logs, and **viewer** ("Just look") only looks. Only the owner adds pets, invites or removes people.

An invite code is ten characters, works once and runs out after 7 days. Someone with a working code can see the family name, the owner's name and the pets' names before signing up. Without a code, a signed-out visitor sees nothing.

## Turning it on

1. **Run the setup.** In the Supabase dashboard, open **SQL Editor**, paste all of [`accounts_families_invites.sql`](migrations/20261228142000_accounts_families_invites.sql) and press **Run**. If anything fails, nothing is changed.
2. **Turn on Google sign-in.** Follow [Supabase's Google guide](https://supabase.com/docs/guides/auth/social-login/auth-google). It needs a free Google Cloud client. Paste its ID and secret into Supabase only, never into this repository or a chat.
3. **Set the site address.** Under **Authentication > URL Configuration**, set Site URL to the Vercel address and add it to the redirect URLs.

Emailed codes come later. Supabase's built-in email [only reaches the project's own team](https://supabase.com/docs/guides/auth/auth-smtp), so they need an email-sending service first.

The app needs only the **Project URL** and the **publishable** key, which are safe in a web page. The secret key, the `service_role` key and the database password must never go in the app, this repository or a chat.

## What the app calls

`create_family(name)`, `create_invite(family_id, role)`, `cancel_invite(invite_id)`, `preview_invite(code)`, `accept_invite(code)`, `set_member_role(family_id, user_id, role)`, `remove_member(family_id, user_id)` and `save_doc(family_id, path, data, seen_rev)`. Errors marked `P0001` are written to be shown to people as they are.

## Testing

`npm run test:db` runs the setup on a throwaway local Postgres and checks what the owner, a carer, a viewer, a stranger and a signed-out visitor can each do.

## Not covered yet

- Connecting `core/` to Supabase (see below).
- Phone push notifications. The bell inside the app is covered.
- Passing a family to a new owner, and deleting an account.

## Notes for connecting the app

- **Two people logging at once:** read `data` and `rev` from `family_docs`, merge, then call `save_doc` with that `rev` as `seen_rev` (0 if there was no document). A `null` answer means someone else saved first and nothing was written, so read again, merge again and retry.
- **Keep per-person things out of `app/settings`.** Only the owner can change it. The pup being viewed belongs on the device, and a walk in progress needs its own path, such as `walks/<user id>`, or carers can't save it.
- **People come from `family_members` and `profiles`**, not `family/<person>`, which nothing here checks.
