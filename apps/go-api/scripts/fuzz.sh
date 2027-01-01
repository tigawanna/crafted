#!/bin/sh
# Makes up input for the server and looks for anything that breaks it, on a
# disposable PGBoxDB database. Takes how long each of the three runs: fuzz.sh 30s
#
# What it finds is saved in testdata/fuzz and fails every test run until fixed.
set -eu
cd "$(dirname "$0")/.."
time="${1:-30s}"
POSTGRES_URL="$(PGBOXDB_PORT="${PGBOXDB_PORT:-55430}" pnpm --dir ../.. exec pgboxdb run --json |
  node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0, "utf8")).url)')"
export POSTGRES_URL
go test -run '^$' -fuzz '^FuzzDecode$' -fuzztime "$time" -parallel 4 ./internal/events
go test -run '^$' -fuzz '^FuzzPush$' -fuzztime "$time" -parallel 4 ./internal/server
go test -run '^$' -fuzz '^FuzzRequests$' -fuzztime "$time" -parallel 4 ./internal/server
