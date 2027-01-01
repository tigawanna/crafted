#!/bin/sh
# Floods the real server with 10,000 requests at once, in several ways, on
# disposable PGBoxDB databases. Extra arguments go to `go test`, such as
# -run OneUser.
set -eu
cd "$(dirname "$0")/.."
POSTGRES_URL="$(PGBOXDB_PORT="${PGBOXDB_PORT:-55430}" pnpm --dir ../.. exec pgboxdb run --json |
  node -e 'process.stdout.write(JSON.parse(require("fs").readFileSync(0, "utf8")).url)')"
export POSTGRES_URL STRESS=1
ulimit -n 65536 2>/dev/null || true # two open files per connection
exec go test -count=1 -v -timeout 10m ./internal/stress "$@"
