#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
wrangler_args=(
  wrangler dev
  --config dist/server/wrangler.json
  --persist-to .wrangler/state
)

if [[ -f "${project_root}/.dev.vars" ]]; then
  wrangler_args+=(--env-file "${project_root}/.dev.vars")
fi

exec bash "${project_root}/scripts/sites-env.sh" -- "${wrangler_args[@]}" "$@"
