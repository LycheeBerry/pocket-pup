#!/bin/sh
# Tests the setup on a throwaway local Postgres. Needs Postgres 15 or newer; touches nothing else.
set -e
cd "$(dirname "$0")"
BIN=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
[ -n "$BIN" ] && PATH="$BIN:$PATH"
T=$(mktemp -d); chmod 755 "$T"; AS=""
if [ "$(id -u)" = 0 ]; then chown postgres "$T"; AS="runuser -u postgres --"; fi
trap '$AS "$BIN/pg_ctl" -D "$T/db" -m immediate stop >/dev/null 2>&1; rm -rf "$T"' EXIT
$AS "$BIN/initdb" -D "$T/db" -A trust -U postgres >/dev/null
$AS "$BIN/pg_ctl" -D "$T/db" -o "-k $T -c listen_addresses=''" -l "$T/log" -w start >/dev/null
P="psql -X -q -v ON_ERROR_STOP=1 -h $T -U postgres"
$P -f practice_auth.sql
for f in ../migrations/*.sql; do $P -f "$f"; done
$P -f access.sql 2>&1 | grep -v '^$' | sed 's/^psql:[^ ]* NOTICE:  //' | grep -E 'ok |FAILED|ERROR|passed' | tee "$T/out"
grep -q 'All access checks passed' "$T/out"
# Two people using one invite at the same moment: exactly one gets in.
$P -At -c "set role authenticated; set request.jwt.claim.sub='00000000-0000-0000-0000-000000000001'; select code from public.create_invite((select id from public.families))" | tail -1 > "$T/code"
C=$(cat "$T/code")
for n in 3 4; do ( $P -c "begin; set local role authenticated; set local request.jwt.claim.sub='00000000-0000-0000-0000-00000000000$n'; select public.accept_invite('$C'); select pg_sleep(1); commit" >/dev/null 2>&1 || true ) & done; wait
[ "$($P -At -c "select count(*) from public.family_members where role='carer'")" = 1 ] && echo "ok  one invite lets in one person, even at the same moment"
