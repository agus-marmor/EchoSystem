#!/usr/bin/env bash
set -Eeuo pipefail

image="${1:?Pass the production image tagged with its commit SHA}"
root="/home/ubuntu/echosystem"
current="echosystem-api"
previous="echosystem-api-previous"

if [[ ! "$image" =~ ^ghcr\.io/agus-marmor/echosystem-api:[a-f0-9]{40}$ ]]; then
  echo "Unexpected image name or tag."
  exit 1
fi

# Prevent simultaneous deployments on the VM.
exec 9>"$root/deploy.lock"
flock -n 9 || {
  echo "Another deployment is running."
  exit 1
}

docker_cmd() {
  sudo -n docker "$@"
}

test -r "$root/api.env"
docker_cmd image inspect "$image" >/dev/null

if docker_cmd container inspect "$previous" >/dev/null 2>&1; then
  echo "A previous deployment container remains. Inspect it before retrying."
  exit 1
fi

wait_for_health() {
  for attempt in {1..30}; do
    if curl --max-time 3 -fsS \
      http://127.0.0.1:5000/health >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  return 1
}

old_saved=false
replacement_started=false

rollback() {
  result=$?
  trap - EXIT

  if (( result != 0 )); then
    echo "Deployment failed."

    if [[ "$replacement_started" == true ]]; then
      docker_cmd logs --tail 50 "$current" || true
      docker_cmd rm -f "$current" || true
    fi

    if [[ "$old_saved" == true ]]; then
      if docker_cmd rename "$previous" "$current" &&
         docker_cmd start "$current" >/dev/null &&
         wait_for_health; then
        echo "Previous API container restored."
      else
        echo "Rollback failed. Manual intervention is required."
      fi
    fi
  fi

  exit "$result"
}

trap rollback EXIT

if docker_cmd container inspect "$current" >/dev/null 2>&1; then
  old_image="$(docker_cmd inspect --format '{{.Image}}' "$current")"
  docker_cmd tag "$old_image" echosystem-api:rollback
  docker_cmd rename "$current" "$previous"
  old_saved=true
  docker_cmd stop "$previous" >/dev/null
fi

replacement_started=true

docker_cmd run -d \
  --name "$current" \
  --restart unless-stopped \
  --env-file "$root/api.env" \
  -p 127.0.0.1:5000:5000 \
  "$image"

wait_for_health

curl --retry 3 --retry-delay 2 --max-time 10 \
  -fsS https://api.echosystem.social/health >/dev/null

curl --retry 3 --retry-delay 2 --max-time 10 \
  -fsS https://api.echosystem.social/api/auth/ok >/dev/null

status="$(curl --max-time 10 -sS -o /dev/null -w '%{http_code}' \
  https://api.echosystem.social/api/me)"

[[ "$status" == "401" ]]

if [[ "$old_saved" == true ]]; then
  docker_cmd rm "$previous" >/dev/null
fi

trap - EXIT
echo "API deployment verified: $image"