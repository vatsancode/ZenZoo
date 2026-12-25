#!/usr/bin/env bash
# Releases one version on the server. The pipeline copies this folder to /opt/zenzoo and runs:
#   printf '%s' "$TOKEN" | ssh deploy@server 'bash /opt/zenzoo/deploy.sh <image-tag> <github-user>'
# The registry token comes in on stdin, so it never appears in a process list or a file.
#
# Order matters: pull the new images, migrate the database, start the new version, check it is
# healthy, and only then call it live. If it is not healthy, the previous version is started again.
# Database migrations are NOT undone by a rollback, so each migration must work with the
# version before it too (add things first, remove them in a later release).
set -euo pipefail

TAG="${1:?usage: deploy.sh <image-tag> <registry-user>}"
REGISTRY_USER="${2:?usage: deploy.sh <image-tag> <registry-user>}"
KEEP=3

cd "$(dirname "$0")"
[ -f .env ] || { echo "No .env here. Copy .env.production.example to .env and fill it in." >&2; exit 1; }
set -a; . ./.env; set +a
: "${IMAGE_PREFIX:?IMAGE_PREFIX missing in .env}"
: "${APP_ROLE_PASSWORD:?APP_ROLE_PASSWORD missing in .env}"
REGISTRY_HOST="${IMAGE_PREFIX%%/*}"

IFS= read -r REGISTRY_TOKEN || true
[ -n "${REGISTRY_TOKEN:-}" ] || { echo "No registry token on stdin." >&2; exit 1; }
printf '%s' "$REGISTRY_TOKEN" | docker login "$REGISTRY_HOST" -u "$REGISTRY_USER" --password-stdin >/dev/null
trap 'docker logout "$REGISTRY_HOST" >/dev/null 2>&1 || true' EXIT

PREVIOUS="$(cat .current_tag 2>/dev/null || true)"
export IMAGE_TAG="$TAG"
echo "Releasing $TAG (live now: ${PREVIOUS:-nothing})"

wait_healthy() { # wait_healthy <service> <seconds>
  local id status i
  id="$(docker compose ps -q "$1")"
  [ -n "$id" ] || return 1
  for i in $(seq 1 "$2"); do
    status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id" 2>/dev/null || echo gone)"
    [ "$status" = healthy ] && return 0
    sleep 1
  done
  return 1
}

rollback() {
  echo "Release $TAG failed." >&2
  docker compose logs --tail 40 api admin >&2 || true
  if [ -n "$PREVIOUS" ]; then
    echo "Starting $PREVIOUS again." >&2
    IMAGE_TAG="$PREVIOUS" docker compose up -d --no-build api admin caddy || true
  fi
  exit 1
}

docker compose pull api admin
docker compose up -d postgres
wait_healthy postgres 90 || { echo "Database did not become healthy." >&2; exit 1; }

# The migration runs as the database owner; a failed migration stops here, before the new
# version touches anything.
docker compose --profile tools run --rm migrate

# The first migration creates app_role without a password. Set it (again) from .env every release.
printf "ALTER ROLE app_role PASSWORD :'pw';\n" \
  | docker compose exec -T postgres psql -U postgres -d zenzoo -v ON_ERROR_STOP=1 -v pw="$APP_ROLE_PASSWORD" >/dev/null

docker compose up -d --remove-orphans api admin caddy || rollback
wait_healthy api 90 || rollback
wait_healthy admin 90 || rollback

echo "$PREVIOUS" > .previous_tag
echo "$TAG" > .current_tag
echo "$TAG" >> .tag_history
# Keep .env in step, so a docker compose command run by hand here uses the live version.
if grep -q '^IMAGE_TAG=' .env; then
  sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=$TAG/" .env
else
  printf '\nIMAGE_TAG=%s\n' "$TAG" >> .env
fi
echo "Live: $TAG"

# Keep the newest $KEEP versions on disk (the live one, and the ones to roll back to).
mapfile -t OLD < <(awk '!seen[$0]++' <(tac .tag_history) | tail -n +$((KEEP + 1)))
for old in "${OLD[@]:-}"; do
  [ -n "$old" ] || continue
  docker rmi "$IMAGE_PREFIX/zenzoo-api:$old" "$IMAGE_PREFIX/zenzoo-admin:$old" >/dev/null 2>&1 || true
done
docker image prune -f >/dev/null
