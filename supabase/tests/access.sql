-- Checks who can do what. Any failure stops the run.
\set ON_ERROR_STOP on
\set QUIET on
create schema t; grant usage on schema t to anon, authenticated;
create table t.v (k text primary key, v text); grant all on t.v to anon, authenticated;
create function t.get(text) returns text language sql stable as $$ select v from t.v where k = $1 $$;
create function t.is(got anyelement, want anyelement, what text) returns void language plpgsql as $$
begin if got is distinct from want then raise exception 'FAILED: % (got %, wanted %)', what, got, want; end if;
  raise notice 'ok  %', what; end $$;
-- Runs a statement that must be refused.
create function t.refused(q text, what text) returns void language plpgsql as $$
begin
  begin execute q; exception when insufficient_privilege or raise_exception or check_violation then raise notice 'ok  %', what; return; end;
  raise exception 'FAILED, was allowed: %', what; end $$;
-- Counts the rows a statement changed.
create function t.rows(q text) returns int language plpgsql as $$ declare n int; begin execute q; get diagnostics n = row_count; return n; end $$;

insert into auth.users (id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001', '{"display_name":"Jamie"}'),
 ('00000000-0000-0000-0000-000000000002', '{"full_name":"Sam"}'),
 ('00000000-0000-0000-0000-000000000003', '{"name":"Stranger"}'),
 ('00000000-0000-0000-0000-000000000004', null),
 ('00000000-0000-0000-0000-000000000005', '{"name":"Viewer"}');
select t.is((select count(*)::int from public.profiles), 5, 'every new account gets a profile, even with no name');
select t.is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0, 'every table has row level security');

\set jamie 'set role authenticated; set request.jwt.claim.sub = ''00000000-0000-0000-0000-000000000001'';'
\set sam 'set role authenticated; set request.jwt.claim.sub = ''00000000-0000-0000-0000-000000000002'';'
\set stranger 'set role authenticated; set request.jwt.claim.sub = ''00000000-0000-0000-0000-000000000003'';'
\set viewer 'set role authenticated; set request.jwt.claim.sub = ''00000000-0000-0000-0000-000000000005'';'
\set visitor 'set role anon; set request.jwt.claim.sub = '''';'

:jamie
insert into t.v select 'fam', public.create_family('  Jamie''s family ')::text;
select t.is((select name from public.families), 'Jamie''s family', 'owner sees the new family');
select t.refused($$select public.create_family('  ')$$, 'a family needs a name');
insert into public.family_docs (family_id, path, data) values
 (t.get('fam')::uuid, 'pups/p1', '{"profile":{"name":"Biscuit"},"archived":false}'),
 (t.get('fam')::uuid, 'pups/p2', '{"profile":{"name":"Old"},"archived":true}'),
 (t.get('fam')::uuid, 'app/settings', '{}');
insert into t.v select 'code', code from public.create_invite(t.get('fam')::uuid);
insert into t.v select 'vcode', code from public.create_invite(t.get('fam')::uuid, 'viewer');
with i as (select * from public.create_invite(t.get('fam')::uuid)) insert into t.v select 'ccode', code from i union all select 'cid', invite_id::text from i;
insert into t.v select 'ecode', code from public.create_invite(t.get('fam')::uuid);
select t.is(t.get('code') ~ '^[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$', true, 'codes look right');
select t.refused($$select public.create_invite(t.get('fam')::uuid, 'owner')$$, 'nobody can be invited as owner');
select t.refused('select code_hash from public.invites', 'the code fingerprint can''t be read');
select t.is((select count(*)::int from (select id, role, expires_at from public.invites) x), 4, 'owner sees open invites');
select public.cancel_invite(t.get('cid')::uuid);
select t.refused($$select public.cancel_invite(t.get('cid')::uuid)$$, 'an invite can only be cancelled once');
reset role; update public.invites set expires_at = now() - interval '1 minute' where code_hash = private.hash_code(t.get('ecode'));

:visitor
select t.is((select row(family_name, invited_by, role, pets)::text from public.preview_invite(lower(replace(t.get('code'), '-', ' ')))),
  '("Jamie''s family",Jamie,carer,{Biscuit})', 'a visitor with the code sees the family, inviter and current pets');
select t.is((select count(*)::int from public.preview_invite('AAAAA-AAAAA')), 0, 'a wrong code shows nothing');
select t.is((select count(*)::int from public.preview_invite(t.get('ccode'))), 0, 'a cancelled code shows nothing');
select t.is((select count(*)::int from public.preview_invite(t.get('ecode'))), 0, 'an expired code shows nothing');
select t.refused('select * from public.' || x, 'signed-out visitors can''t read ' || x)
  from unnest(array['profiles','families','family_members','invites','notifications','family_docs']) x;
select t.refused($$select public.create_family('x')$$, 'signed-out visitors can''t create a family');
select t.refused($$select public.accept_invite(t.get('code'))$$, 'signed-out visitors can''t join');

:stranger
select t.is((select count(*)::int from public.profiles), 1, 'a stranger sees only their own profile');
select t.is((select count(*)::int from public.families), 0, 'a stranger sees no families');
select t.is((select count(*)::int from public.family_members), 0, 'a stranger sees no members');
select t.is((select count(*)::int from public.family_docs), 0, 'a stranger sees no pets or logs');
select t.is((select count(*)::int from (select id from public.invites) x), 0, 'a stranger sees no invites');
select t.refused($$select public.save_doc(t.get('fam')::uuid, 'feed/x', '{}')$$, 'a stranger can''t add logs');
select t.refused($$select public.save_doc(t.get('fam')::uuid, 'pups/p1', '{}')$$, 'a stranger can''t save over a pet');
select t.refused($$insert into public.family_members values (t.get('fam')::uuid, auth.uid(), 'carer')$$, 'nobody can add themselves to a family');
select t.refused($$select public.create_invite(t.get('fam')::uuid)$$, 'a stranger can''t invite');
select t.refused($$select public.remove_member(t.get('fam')::uuid, '00000000-0000-0000-0000-000000000001')$$, 'a stranger can''t remove anyone');
select t.refused($$select private.handle_new_user()$$, 'inner functions can''t be called');
select t.refused($$select public.accept_invite(t.get('ccode'))$$, 'a cancelled invite can''t be used');
select t.refused($$select public.accept_invite(t.get('ecode'))$$, 'an expired invite can''t be used');

:sam
select t.is(public.accept_invite(t.get('code'))::text, t.get('fam'), 'Sam joins with the code');
select t.is(public.accept_invite(t.get('code'))::text, t.get('fam'), 'Sam tapping the link again is fine');
select t.is(public.accept_invite(t.get('vcode'))::text, t.get('fam'), 'Sam trying another invite changes nothing');
select t.is((select count(*)::int from public.profiles), 2, 'Sam now sees Jamie');
select t.is((select count(*)::int from public.family_docs), 3, 'Sam sees the pets');
select t.is((select count(*)::int from public.notifications), 0, 'Sam doesn''t see the owner''s alert');
insert into public.family_docs (family_id, path, data) values (t.get('fam')::uuid, 'pups/p1/days/2026-12-28', '{"meals":{}}');
select t.is((select updated_by::text from public.family_docs where path like '%days%'), '00000000-0000-0000-0000-000000000002', 'logs record who wrote them');
select t.is(t.rows($$update public.family_docs set data = '{"profile":{"name":"Biscuit"},"meds":[]}' where path = 'pups/p1'$$), 1, 'a carer can update a pet');
select public.save_doc(t.get('fam')::uuid, 'pups/p1', '{"profile":{"name":"Biscuit"},"meds":["x"]}');
select t.is((select data -> 'meds' ->> 0 from public.family_docs where path = 'pups/p1'), 'x', 'saving over a pet works for a carer');
select t.refused($$select public.save_doc(t.get('fam')::uuid, 'pups/p9', '{}')$$, 'a carer can''t add a pet');
select t.refused($$update public.family_docs set path = 'pups/p9' where path like '%days%'$$, 'a log can''t be turned into a pet');
select t.is(t.rows($$delete from public.family_docs where path = 'pups/p1'$$), 0, 'a carer can''t delete a pet');
select t.is(t.rows($$update public.family_docs set data = '{}' where path = 'app/settings'$$), 0, 'a carer can''t change family settings');
select t.refused($$select public.save_doc(t.get('fam')::uuid, 'app/settings', '{}')$$, 'a carer can''t save over family settings');
select t.is(public.save_doc(t.get('fam')::uuid, 'pups/p1/days/d1', '{"a":1}', 0), 1::bigint, 'the first save of a day works');
select t.is(public.save_doc(t.get('fam')::uuid, 'pups/p1/days/d1', '{"b":1}', 0), null::bigint, 'a second "first save" is turned away');
select t.is(public.save_doc(t.get('fam')::uuid, 'pups/p1/days/d1', '{"a":1,"b":1}', 1), 2::bigint, 'a save based on the latest copy works');
select t.is(public.save_doc(t.get('fam')::uuid, 'pups/p1/days/d1', '{"c":1}', 1), null::bigint, 'a save based on an old copy is turned away');
select t.is((select data from public.family_docs where path = 'pups/p1/days/d1'), '{"a":1,"b":1}'::jsonb, 'and nothing was lost');
select t.refused($$update public.family_docs set rev = 9 where path = 'pups/p1/days/d1'$$, 'nobody can set a revision by hand');
delete from public.family_docs where path = 'pups/p1/days/d1';
select t.is(t.rows($$update public.families set name = 'Mine'$$), 0, 'a carer can''t rename the family');
select t.refused($$update public.families set owner_id = auth.uid()$$, 'nobody can take over a family');
select t.refused($$update public.family_members set role = 'owner'$$, 'nobody can promote themselves');
select t.refused($$select public.set_member_role(t.get('fam')::uuid, auth.uid(), 'viewer')$$, 'a carer can''t change roles');
select t.refused($$select public.create_invite(t.get('fam')::uuid)$$, 'a carer can''t invite');
select t.is(t.rows($$update public.profiles set display_name = 'Hacked' where id <> auth.uid()$$), 0, 'nobody can edit someone else');
select t.is(t.rows($$update public.profiles set avatar = '{"hair":"bob"}' where id = auth.uid()$$), 1, 'people can save their own character');

:stranger
select t.refused($$select public.accept_invite(t.get('code'))$$, 'a used invite can''t be used by someone else');

:viewer
select t.is(public.accept_invite(t.get('vcode'))::text, t.get('fam'), 'the invite Sam tried still works for its real guest');
select t.is((select count(*)::int from public.family_docs), 4, 'a "just look" member sees pets and logs');
select t.refused($$insert into public.family_docs (family_id, path, data) values (t.get('fam')::uuid, 'feed/x', '{}')$$, 'a "just look" member can''t add logs');
select t.is(t.rows($$update public.family_docs set data = '{}'$$), 0, 'a "just look" member can''t change anything');

:jamie
select t.is((select count(*)::int from public.notifications where kind = 'member_joined'), 2, 'the owner is alerted once per person who joined');
select t.is(t.rows('update public.notifications set read_at = now()'), 2, 'the owner can mark alerts read');
select t.refused($$select public.remove_member(t.get('fam')::uuid, auth.uid())$$, 'the owner can''t leave the family without one');
select public.set_member_role(t.get('fam')::uuid, '00000000-0000-0000-0000-000000000002', 'viewer');
:sam
select t.is(t.rows($$update public.family_docs set data = '{}' where path like '%days%'$$), 0, 'a changed role takes effect right away');
:jamie
select public.remove_member(t.get('fam')::uuid, '00000000-0000-0000-0000-000000000002');
select t.is((select count(*)::int from public.family_docs where path like '%days%'), 1, 'logs stay after someone is removed');
:sam
select t.is((select count(*)::int from public.family_docs), 0, 'a removed person sees nothing');
select t.refused($$select public.accept_invite(t.get('code'))$$, 'a removed person can''t reuse the old invite');
:viewer
select public.remove_member(t.get('fam')::uuid, auth.uid());
select t.is((select count(*)::int from public.families), 0, 'anyone but the owner can leave');
\echo All access checks passed.
