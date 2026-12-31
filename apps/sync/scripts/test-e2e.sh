#!/bin/sh
# Runs every Go test, including the ones that need Postgres, on disposable
# PGBoxDB databases. Extra arguments go to `go test`.
set -eu
cd "$(dirname "$0")/.."
POSTGRES_URL="$(PGBOXDB_PORT="${PGBOXDB_PORT:-55430}" pnpm --dir ../.. exec pgboxdb run --json |
  node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0, "utf8")).url)')"
export POSTGRES_URL
# -count=1: Go would otherwise repeat a cached result instead of asking Postgres.
exec go test -count=1 ./... "$@"
