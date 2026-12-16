#!/usr/bin/env bash
# Applies every migration to a throwaway local Postgres database and runs the
# SQL test files in supabase/tests/*.test.sql against it.
#
# Requirements: a local Postgres 15+ server you can reach with psql.
#   PGHOST / PGPORT / PGUSER select the server (defaults: localhost:5432, postgres).
#   DB_TEST_NAME selects the scratch database name (default: vaidyadesk_test).
# The scratch database is dropped and recreated on every run.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DB="${DB_TEST_NAME:-vaidyadesk_test}"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -d postgres -c "drop database if exists ${DB}" -c "create database ${DB}"

# Roles are cluster-wide; create them only once.
if ! "${PSQL[@]}" -d postgres -tAc "select 1 from pg_roles where rolname = 'service_role'" | grep -q 1; then
  "${PSQL[@]}" -d postgres -c "create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;"
fi

# Supabase stand-ins (auth, storage, publication) minus the role creation above.
grep -v '^create role' "$ROOT/supabase/tests/supabase_stub.sql" | "${PSQL[@]}" -d "$DB" -f -

for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "migrate  $(basename "$f")"
  "${PSQL[@]}" -d "$DB" -f "$f"
done

shopt -s nullglob
status=0
for t in "$ROOT"/supabase/tests/*.test.sql; do
  if "${PSQL[@]}" -d "$DB" -f "$t" >/dev/null; then
    echo "pass     $(basename "$t")"
  else
    echo "FAIL     $(basename "$t")"
    status=1
  fi
done
exit $status
