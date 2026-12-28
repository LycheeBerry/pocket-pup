-- Pocket Pup: accounts, families, invites and shared pet data.
--
-- How access works:
--   * Signed-out visitors can do one thing only: preview an invite they hold the code for.
--   * Signed-in people see only themselves, their families, and the people in those families.
--   * Every table has row level security and explicit grants, so this is safe
--     whatever the project's "automatic" API settings are.
--   * Anything with rules (creating a family, inviting, joining, removing) goes through a
--     function. The public functions are thin wrappers. The real work is in the "private"
--     schema, which the API does not expose.
--
-- Runs as one transaction: if any part fails, nothing is changed.

begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

-- ---------------------------------------------------------------- tables --

create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  avatar       jsonb not null default '{}'::jsonb
                 check (jsonb_typeof(avatar) = 'object' and octet_length(avatar::text) <= 8192),
  created_at   timestamptz not null default now()
);

create table public.families (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  -- An account that owns a family can't be deleted by accident along with the family's history.
  owner_id   uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);
create index families_owner_idx on public.families (owner_id);

-- owner: everything. carer: can log care ("Log care"). viewer: can only look ("Just look").
create table public.family_members (
  family_id uuid not null references public.families (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  role      text not null check (role in ('owner', 'carer', 'viewer')),
  joined_at timestamptz not null default now(),
  primary key (family_id, user_id)
);
create index family_members_user_idx on public.family_members (user_id);
create unique index family_members_one_owner on public.family_members (family_id) where role = 'owner';

-- The code itself is never stored, only a fingerprint (hash) of it.
create table public.invites (
  id           uuid primary key default gen_random_uuid(),
  family_id    uuid not null references public.families (id) on delete cascade,
  code_hash    bytea not null unique,
  role         text not null check (role in ('carer', 'viewer')),
  created_by   uuid references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '7 days',
  cancelled_at timestamptz,
  used_at      timestamptz,
  used_by      uuid references public.profiles (id) on delete set null
);
create index invites_family_idx on public.invites (family_id);

-- The bell in the app.
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  family_id  uuid references public.families (id) on delete cascade,
  kind       text not null check (kind in ('member_joined')),
  actor_id   uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at    timestamptz
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

-- Pets, routines and care logs, stored by path exactly as core/ already does
-- ("pups/<id>", "pups/<id>/days/<date>", "feed/<id>"...), one set per family.
create table public.family_docs (
  family_id  uuid not null references public.families (id) on delete cascade,
  path       text not null check (path ~ '^[A-Za-z0-9_-]+(/[A-Za-z0-9_.-]+)+$' and char_length(path) <= 300),
  collection text not null generated always as (regexp_replace(path, '/[^/]+$', '')) stored,
  data       jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 1048576),
  rev        bigint not null default 1,  -- goes up by one on every save
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  primary key (family_id, path)
);
create index family_docs_collection_idx on public.family_docs (family_id, collection);

-- -------------------------------------------------------- private helpers --

create function private.role_in(p_family uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.role from public.family_members m
  where m.family_id = p_family and m.user_id = (select auth.uid());
$$;

create function private.shares_family_with(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.family_members me
    join public.family_members them on them.family_id = me.family_id
    where me.user_id = (select auth.uid()) and them.user_id = p_user);
$$;

-- "abcde fghjk", "ABCDE-FGHJK" and a code typed with O for 0 all count as the same code.
create function private.hash_code(p_code text) returns bytea
language sql immutable set search_path = '' as $$
  select sha256(convert_to(
    translate(regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g'), 'OIL', '011'), 'UTF8'));
$$;

-- Ten random characters (50 bits), without letters that are easy to mix up.
create function private.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  chars constant text := '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  -- The first 6 bytes of a random uuid are fully random.
  b bytea := substring(uuid_send(gen_random_uuid()) from 1 for 6)
          || substring(uuid_send(gen_random_uuid()) from 1 for 4);
  out text := '';
begin
  for i in 0..9 loop
    out := out || substr(chars, (get_byte(b, i) & 31) + 1, 1);
    if i = 4 then out := out || '-'; end if;
  end loop;
  return out;
end $$;

create function private.require_user() returns uuid
language plpgsql stable set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'Please sign in first.' using errcode = '42501'; end if;
  return me;
end $$;

-- A profile for every new account. Kept forgiving: an error here would block sign-up.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(btrim(coalesce(
    new.raw_user_meta_data ->> 'display_name', new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'name', '')), 60))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger pocket_pup_new_user after insert on auth.users
  for each row execute function private.handle_new_user();

-- Accounts made before this setup was run.
insert into public.profiles (id, display_name)
select id, left(btrim(coalesce(raw_user_meta_data ->> 'full_name', raw_user_meta_data ->> 'name', '')), 60)
from auth.users on conflict (id) do nothing;

create function private.stamp_doc() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.rev := case when tg_op = 'UPDATE' then old.rev + 1 else 1 end;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end $$;

create trigger family_docs_stamp before insert or update on public.family_docs
  for each row execute function private.stamp_doc();

-- --------------------------------------------------------------- actions --

create function private.create_family(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user(); fid uuid;
begin
  if (select count(*) from public.families where owner_id = me) >= 10 then
    raise exception 'You can own up to 10 families.' using errcode = 'P0001';
  end if;
  insert into public.families (name, owner_id) values (btrim(p_name), me) returning id into fid;
  insert into public.family_members (family_id, user_id, role) values (fid, me, 'owner');
  return fid;
end $$;

create function private.create_invite(p_family uuid, p_role text)
returns table (invite_id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user(); c text := private.new_code();
begin
  if private.role_in(p_family) is distinct from 'owner' then
    raise exception 'Only the family owner can invite people.' using errcode = '42501';
  end if;
  if (select count(*) from public.invites i where i.family_id = p_family and i.used_at is null
        and i.cancelled_at is null and i.expires_at > now()) >= 20 then
    raise exception 'There are already 20 open invites. Cancel one first.' using errcode = 'P0001';
  end if;
  return query
    insert into public.invites as i (family_id, code_hash, role, created_by)
    values (p_family, private.hash_code(c), p_role, me)
    returning i.id, c, i.expires_at;
end $$;

create function private.cancel_invite(p_invite uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  update public.invites i set cancelled_at = now()
  where i.id = p_invite and i.used_at is null and i.cancelled_at is null
    and private.role_in(i.family_id) = 'owner';
  if not found then raise exception 'That invite is no longer open.' using errcode = 'P0001'; end if;
end $$;

-- What the family sign-up page shows. Returns nothing at all for a wrong, used,
-- cancelled or expired code, so it never reveals which one it was.
create function private.preview_invite(p_code text)
returns table (family_name text, invited_by text, role text, pets text[])
language sql stable security definer set search_path = '' as $$
  select f.name, p.display_name, i.role,
    coalesce((select array_agg(d.data -> 'profile' ->> 'name' order by d.path)
      from public.family_docs d
      where d.family_id = f.id and d.collection = 'pups'
        and coalesce(d.data -> 'profile' ->> 'name', '') <> ''
        and d.data -> 'archived' is distinct from 'true'::jsonb), '{}')
  from public.invites i
  join public.families f on f.id = i.family_id
  join public.profiles p on p.id = f.owner_id
  where i.code_hash = private.hash_code(p_code)
    and i.used_at is null and i.cancelled_at is null and i.expires_at > now();
$$;

-- Joins the family, uses up the invite and tells the owner, all or nothing.
create function private.accept_invite(p_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user(); inv public.invites;
begin
  -- "for update" makes a second person wait, then find the invite already used.
  select * into inv from public.invites i
  where i.code_hash = private.hash_code(p_code)
    and i.used_at is null and i.cancelled_at is null and i.expires_at > now()
  for update;
  if not found then
    -- Tapping your own used link again is fine.
    select i.* into inv from public.invites i
    join public.family_members m on m.family_id = i.family_id and m.user_id = me
    where i.code_hash = private.hash_code(p_code) and i.used_by = me;
    if found then return inv.family_id; end if;
    raise exception 'This invite has run out. Ask for a new one.' using errcode = 'P0001';
  end if;

  insert into public.family_members (family_id, user_id, role)
  values (inv.family_id, me, inv.role) on conflict do nothing;
  -- Already in the family: leave the invite open for the person it was meant for.
  if not found then return inv.family_id; end if;

  update public.invites set used_at = now(), used_by = me where id = inv.id;
  insert into public.notifications (user_id, family_id, kind, actor_id)
  select f.owner_id, f.id, 'member_joined', me from public.families f where f.id = inv.family_id;
  return inv.family_id;
end $$;

create function private.set_member_role(p_family uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_user();
  if private.role_in(p_family) is distinct from 'owner' then
    raise exception 'Only the family owner can change this.' using errcode = '42501';
  end if;
  if p_role is null or p_role not in ('carer', 'viewer') then
    raise exception 'Pick "Log care" or "Just look".' using errcode = 'P0001';
  end if;
  update public.family_members set role = p_role
  where family_id = p_family and user_id = p_user and role <> 'owner';
  if not found then raise exception 'That person can''t be changed.' using errcode = 'P0001'; end if;
end $$;

-- The owner can remove anyone else, and anyone except the owner can leave. Logs stay.
create function private.remove_member(p_family uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.require_user();
begin
  if p_user is distinct from me and private.role_in(p_family) is distinct from 'owner' then
    raise exception 'Only the family owner can remove people.' using errcode = '42501';
  end if;
  delete from public.family_members
  where family_id = p_family and user_id = p_user and role <> 'owner';
  if not found then raise exception 'That person can''t be removed.' using errcode = 'P0001'; end if;
end $$;

-- What the app calls. These run with the caller's own rights.
create function public.create_family(name text) returns uuid
  language sql security invoker set search_path = '' as $$ select private.create_family($1) $$;
create function public.create_invite(family_id uuid, role text default 'carer')
  returns table (invite_id uuid, code text, expires_at timestamptz)
  language sql security invoker set search_path = '' as $$ select * from private.create_invite($1, $2) $$;
create function public.cancel_invite(invite_id uuid) returns void
  language sql security invoker set search_path = '' as $$ select private.cancel_invite($1) $$;
create function public.preview_invite(code text)
  returns table (family_name text, invited_by text, role text, pets text[])
  language sql stable security invoker set search_path = '' as $$ select * from private.preview_invite($1) $$;
create function public.accept_invite(code text) returns uuid
  language sql security invoker set search_path = '' as $$ select private.accept_invite($1) $$;
create function public.set_member_role(family_id uuid, user_id uuid, role text) returns void
  language sql security invoker set search_path = '' as $$ select private.set_member_role($1, $2, $3) $$;
create function public.remove_member(family_id uuid, user_id uuid) returns void
  language sql security invoker set search_path = '' as $$ select private.remove_member($1, $2) $$;

-- Saves one document and returns its new revision. Runs with the caller's own rights,
-- so the family_docs rules below decide what's allowed.
-- seen_rev is the revision the caller read before changing it: 0 for "there wasn't one",
-- or null to save no matter what. If someone else saved in between, nothing is written
-- and the answer is null, so the app can read again, merge and retry.
create function public.save_doc(family_id uuid, path text, data jsonb, seen_rev bigint default null) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare new_rev bigint; now_rev bigint;
begin
  update public.family_docs d set data = $3
    where d.family_id = $1 and d.path = $2 and ($4 is null or d.rev = $4)
    returning d.rev into new_rev;
  if found then return new_rev; end if;

  select d.rev into now_rev from public.family_docs d where d.family_id = $1 and d.path = $2;
  if found then
    if $4 is not null and now_rev <> $4 then return null; end if;
    raise exception 'You can''t change this.' using errcode = '42501';
  end if;
  if $4 > 0 then return null; end if;  -- it was deleted in between

  insert into public.family_docs (family_id, path, data) values ($1, $2, $3)
    on conflict do nothing returning rev into new_rev;
  if found then return new_rev; end if;
  if $4 is not null then return null; end if;  -- someone else created it a moment ago
  update public.family_docs d set data = $3 where d.family_id = $1 and d.path = $2 returning d.rev into new_rev;
  return new_rev;
end $$;

-- ---------------------------------------------------- row level security --

alter table public.profiles       enable row level security;
alter table public.families       enable row level security;
alter table public.family_members enable row level security;
alter table public.invites        enable row level security;
alter table public.notifications  enable row level security;
alter table public.family_docs    enable row level security;

create policy "see yourself and your families' people" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_family_with(id));
create policy "edit yourself" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "see your families" on public.families for select to authenticated
  using (private.role_in(id) is not null);
create policy "owner renames the family" on public.families for update to authenticated
  using (private.role_in(id) = 'owner') with check (private.role_in(id) = 'owner');

create policy "see who is in your families" on public.family_members for select to authenticated
  using (private.role_in(family_id) is not null);

create policy "owner sees invites" on public.invites for select to authenticated
  using (private.role_in(family_id) = 'owner');

create policy "see your notifications" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "mark your notifications read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "family sees pets and logs" on public.family_docs for select to authenticated
  using (private.role_in(family_id) is not null);
-- Only the owner adds or deletes a pet ("pups/<id>") and changes family settings ("app/...").
create policy "owner and carers add" on public.family_docs for insert to authenticated
  with check (private.role_in(family_id) = 'owner'
    or (private.role_in(family_id) = 'carer' and collection not in ('pups', 'app')));
create policy "owner and carers edit" on public.family_docs for update to authenticated
  using (private.role_in(family_id) = 'owner'
    or (private.role_in(family_id) = 'carer' and collection <> 'app'))
  with check (private.role_in(family_id) = 'owner'
    or (private.role_in(family_id) = 'carer' and collection <> 'app'));
create policy "owner and carers delete" on public.family_docs for delete to authenticated
  using (private.role_in(family_id) = 'owner'
    or (private.role_in(family_id) = 'carer' and collection not in ('pups', 'app')));

-- ---------------------------------------------------------------- grants --

revoke all on public.profiles, public.families, public.family_members, public.invites,
  public.notifications, public.family_docs from public, anon, authenticated;

grant select on public.profiles, public.families, public.family_members, public.notifications to authenticated;
grant update (display_name, avatar) on public.profiles to authenticated;
grant update (name) on public.families to authenticated;
grant update (read_at) on public.notifications to authenticated;
-- Everything about an invite except its fingerprint.
grant select (id, family_id, role, created_by, created_at, expires_at, cancelled_at, used_at, used_by)
  on public.invites to authenticated;
grant select, delete on public.family_docs to authenticated;
grant insert (family_id, path, data), update (data) on public.family_docs to authenticated;

revoke all on all functions in schema private from public, anon, authenticated;
revoke all on function public.create_family(text), public.create_invite(uuid, text), public.cancel_invite(uuid),
  public.preview_invite(text), public.accept_invite(text), public.set_member_role(uuid, uuid, text),
  public.remove_member(uuid, uuid), public.save_doc(uuid, text, jsonb, bigint) from public, anon, authenticated;

grant execute on function private.role_in(uuid), private.shares_family_with(uuid), private.create_family(text),
  private.create_invite(uuid, text), private.cancel_invite(uuid), private.accept_invite(text),
  private.set_member_role(uuid, uuid, text), private.remove_member(uuid, uuid), private.stamp_doc() to authenticated;
grant execute on function public.create_family(text), public.create_invite(uuid, text), public.cancel_invite(uuid),
  public.accept_invite(text), public.set_member_role(uuid, uuid, text), public.remove_member(uuid, uuid),
  public.save_doc(uuid, text, jsonb, bigint) to authenticated;
grant execute on function private.preview_invite(text), public.preview_invite(text) to anon, authenticated;

-- Live updates for the bell and the family's logs. Row level security still applies.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications, public.family_docs;
  end if;
end $$;

commit;
