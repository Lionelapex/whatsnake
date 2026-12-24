#!/usr/bin/env bash
# Tests the migration on a throwaway PostgreSQL. Needs the PostgreSQL server programs
# (Ubuntu: sudo apt install postgresql). Touches no existing database.
#   bash supabase/tests/run.sh
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
bin="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
[ -x "$bin/initdb" ] || bin="$(dirname "$(command -v initdb)")"

work="$(mktemp -d /tmp/snakedb.XXXXXX)"
as() { "$@"; }
if [ "$(id -u)" = 0 ]; then # PostgreSQL refuses to run as root
  chown postgres "$work"
  as() { runuser -u postgres -- "$@"; }
fi
stop() { as "$bin/pg_ctl" -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"; }
trap stop EXIT

cd /
as "$bin/initdb" -D "$work/data" -U test_superuser -A trust -E UTF8 --locale=C >/dev/null
as "$bin/pg_ctl" -D "$work/data" -w -l "$work/log" -o "-k $work -c listen_addresses='' -c timezone=UTC" start >/dev/null
export PGHOST="$work" PGUSER=test_superuser PGOPTIONS='-c client_min_messages=warning'
sql() { psql -X -q -v ON_ERROR_STOP=1 "$@"; }
sql -d postgres -c 'create database snake_test'
export PGDATABASE=snake_test

sql -f - < "$here/00_supabase_stub.sql"
for f in "$here"/../migrations/*.sql; do
  { echo 'set role migrator;'; cat "$f"; } | sql -f -
done

out="$(sql -f - < "$here/01_tests.sql" 2>&1)" || { echo "$out" | tail -20; echo 'Test script stopped early.'; exit 1; }
echo "$out" | sed -n 's/^.*NOTICE:  //p' > "$work/results"

# 40 requests at the same moment from one device: exactly 20 may get through.
sql -c 'truncate private.rate_limits'
device=dddddddd-0000-4000-8000-00000000aaaa
for _ in $(seq 40); do
  sql -c "set role anon" -c "select public.record_scan('[{\"id\":\"1\",\"p\":1}]', false, 'camera', 'v1', p_anon_device_id => '$device')" >/dev/null 2>&1 &
done
wait
n="$(sql -At -c "select count(*) from public.scans where anon_device_id = '$device'")"
if [ "$n" = 20 ]; then echo 'ok - 40 requests at once: exactly 20 accepted'; else echo "FAILED - 40 requests at once: $n accepted"; fi >> "$work/results"

# Space for exactly one more photo, 15 devices at once: exactly 1 may get it.
sql -c 'truncate private.rate_limits' -c 'delete from public.photo_contributions' \
  -c "update private.photo_settings set max_total_bytes = 614400 + (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects)"
for _ in $(seq 15); do
  sql -c "set role anon" -c "select public.start_photo_upload(gen_random_uuid(), gen_random_uuid(), null, '[{\"id\":\"1\",\"p\":1}]', 'camera', 'v1', 'c1', now())" >/dev/null 2>&1 &
done
wait
n="$(sql -At -c 'select count(*) from public.photo_contributions')"
if [ "$n" = 1 ]; then echo 'ok - photos: 15 at once for the last space: exactly 1 accepted'; else echo "FAILED - photos: last space: $n accepted"; fi >> "$work/results"

cat "$work/results"
passed="$(grep -c '^ok' "$work/results" || true)"; failed="$(grep -c '^FAILED' "$work/results" || true)"
echo "PostgreSQL $(sql -At -c 'show server_version'): $passed passed, $failed failed"
[ "$failed" = 0 ] && [ "$passed" -gt 0 ]
