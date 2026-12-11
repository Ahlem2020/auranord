#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
wrangler_args=(
  wrangler dev
  --config dist/server/wrangler.json
  --persist-to "${PERSIST_TO:-${project_root}/.wrangler/state}"
)

if [[ -f "${project_root}/.dev.vars" ]]; then
  wrangler_args+=(--env-file "${project_root}/.dev.vars")
fi

# PaaS hosts (Hostinger, Railway, Render) assign a port at runtime and route to
# 0.0.0.0, so honour HOST/PORT unless the caller passed them explicitly.
has_flag() {
  local flag="$1"; shift
  for arg in "$@"; do [[ "${arg}" == "${flag}" ]] && return 0; done
  return 1
}

if ! has_flag --port "$@"; then
  wrangler_args+=(--port "${PORT:-4173}")
fi
if ! has_flag --ip "$@"; then
  wrangler_args+=(--ip "${HOST:-0.0.0.0}")
fi

exec bash "${project_root}/scripts/sites-env.sh" -- "${wrangler_args[@]}" "$@"
