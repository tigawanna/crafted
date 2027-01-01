#!/bin/sh
# Runs the server on this computer with the settings in .env. Node reads the
# file, because a shell would trip over an & in a database URL.
set -eu
cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
  echo "apps/go-api/.env is missing. Copy .env.example, or your old apps/nest/.env." >&2
  exit 1
fi
# Not `go run`: it does not pass a stop on, and the server would keep the port.
go build -o bin/go-api .
exec node --env-file=.env -e '
  const { spawn } = require("node:child_process");
  const server = spawn("bin/go-api", { stdio: "inherit" });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
  server.on("exit", (code) => process.exit(code ?? 1));
'
