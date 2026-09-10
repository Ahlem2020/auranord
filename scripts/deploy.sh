#!/usr/bin/env bash
# Update the production demo: build locally, ship, migrate, restart, verify.
#
#   scripts/deploy.sh              full deploy
#   SKIP_BUILD=1 scripts/deploy.sh reuse the existing dist/ (faster redeploy)
#
# Override any of these via env: REMOTE, REMOTE_DIR, SERVICE, HEALTH_URL.
set -euo pipefail

REMOTE="${REMOTE:-root@164.68.113.104}"
REMOTE_DIR="${REMOTE_DIR:-/opt/aura-nord-demo}"
SERVICE="${SERVICE:-aura-nord-demo}"
# the public URL, so the check covers Cloudflare and the tunnel, not just the
# container — set HEALTH_URL=http://164.68.113.104:4173 to test the origin alone
HEALTH_URL="${HEALTH_URL:-https://auranord.se}"

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${project_root}"

step() { printf '\n\033[1m==> %s\033[0m\n' "$1"; }
fail() { printf '\n\033[31mFAILED: %s\033[0m\n' "$1" >&2; exit 1; }

step "Checking connection to ${REMOTE}"
ssh -o BatchMode=yes -o ConnectTimeout=10 "${REMOTE}" "test -d '${REMOTE_DIR}'" \
  || fail "cannot reach ${REMOTE} or ${REMOTE_DIR} is missing"

if [[ "${SKIP_BUILD:-}" == "1" ]]; then
  step "Skipping build (SKIP_BUILD=1)"
  [[ -f dist/server/wrangler.json ]] || fail "no existing build in dist/ — run without SKIP_BUILD"
else
  step "Typechecking"
  npm run typecheck || fail "typecheck failed — not deploying"

  step "Building"
  npm run build || fail "build failed"
  [[ -f dist/server/wrangler.json ]] || fail "build produced no dist/server/wrangler.json"
fi

# .wrangler (D1 data) and .dev.vars stay on the server; they are mounted into the container
step "Uploading to ${REMOTE}:${REMOTE_DIR}"
rsync -az --delete-after \
  --exclude node_modules --exclude .git --exclude .sites-runtime \
  --exclude .wrangler --exclude .dev.vars --exclude '*.log' --exclude frames \
  ./ "${REMOTE}:${REMOTE_DIR}/"

step "Building image"
ssh -o BatchMode=yes "${REMOTE}" "cd '${REMOTE_DIR}' && docker compose build" \
  || fail "image build failed"

# Migrations run against the mounted D1 file, so the app must not hold it open.
step "Applying database migrations"
ssh -o BatchMode=yes "${REMOTE}" "cd '${REMOTE_DIR}' \
  && docker compose stop \
  && docker compose run --rm --no-deps '${SERVICE}' npm run db:migrate:local" \
  || fail "migrations failed — app is stopped, fix then re-run"

step "Starting ${SERVICE}"
ssh -o BatchMode=yes "${REMOTE}" "cd '${REMOTE_DIR}' && docker compose up -d"

step "Waiting for ${HEALTH_URL}"
for attempt in $(seq 1 20); do
  code="$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 "${HEALTH_URL}/" || true)"
  if [[ "${code}" == "200" ]]; then
    printf '\n\033[32mDeployed — %s is serving (HTTP 200)\033[0m\n' "${HEALTH_URL}"
    ssh -o BatchMode=yes "${REMOTE}" "cd '${REMOTE_DIR}' && docker compose ps"
    exit 0
  fi
  printf '  attempt %s/20 — got "%s", retrying...\n' "${attempt}" "${code}"
  sleep 3
done

printf '\n\033[31mHealth check never returned 200. Recent logs:\033[0m\n' >&2
# the tunnel is now in the path, so a non-200 can be the connector rather than the app
ssh -o BatchMode=yes "${REMOTE}" "cd '${REMOTE_DIR}' && docker compose logs --tail 40; \
  echo '--- cloudflared ---'; docker logs --tail 20 cloudflared 2>&1 || echo 'cloudflared container is not running'" >&2
fail "deploy finished but ${HEALTH_URL} is not healthy"
