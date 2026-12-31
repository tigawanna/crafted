#!/bin/sh
# Runs the server on this computer with the settings in .env. Node reads the
# file, because a shell would trip over an & in a database URL.
set -eu
cd "$(dirname "$0")/.."
if [ ! -f .env ]; then
  echo "apps/sync/.env is missing. Copy .env.example, or your old apps/nest/.env." >&2
  exit 1
fi
exec node --env-file=.env -e '
  const { spawn } = require("node:child_process");
  const server = spawn("go", ["run", "."], { stdio: "inherit" });
  // Pass a stop on to the server, and end when it ends.
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
  server.on("exit", (code) => process.exit(code ?? 1));
'
