#!/usr/bin/env bash
set -Eeuo pipefail

image="${1:?Pass the frontend image tagged with its commit SHA}"
current="echosystem-web"
previous="echosystem-web-previous"
domain="echosystem.social"

if [[ ! "$image" =~ ^ghcr\.io/agus-marmor/echosystem-web:[a-f0-9]{40}$ ]]; then
  echo "Unexpected frontend image name or tag."
  exit 1
fi

exec 9>"$HOME/echosystem/deploy-web.lock"
flock -n 9 || {
  echo "Another frontend deployment is running."
  exit 1
}

docker_cmd() {
  sudo -n docker "$@"
}

wait_for_frontend() {
  for attempt in {1..30}; do
    if curl --max-time 3 -fsS http://127.0.0.1:3000/ \
      >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  return 1
}

check_https() {
  local path="$1"
  local status

  status="$(curl --max-time 10 --silent --show-error --fail \
    --resolve "$domain:443:127.0.0.1" \
    --output /dev/null --write-out '%{http_code}' \
    "https://$domain$path")"

  [[ "$status" == "200" ]]
}

docker_cmd image inspect "$image" >/dev/null

if docker_cmd container inspect "$previous" >/dev/null 2>&1; then
  echo "A previous frontend container remains. Inspect it before retrying."
  exit 1
fi

old_saved=false
replacement_attempted=false

rollback() {
  local result=$?
  trap - EXIT

  if (( result != 0 )); then
    echo "Frontend deployment failed."

    if [[ "$replacement_attempted" == true ]]; then
      docker_cmd logs --tail 50 "$current" || true
      docker_cmd rm -f "$current" || true
    fi

    if [[ "$old_saved" == true ]]; then
      if docker_cmd rename "$previous" "$current" &&
         docker_cmd start "$current" >/dev/null &&
         wait_for_frontend &&
         check_https /; then
        echo "Previous frontend container restored."
      else
        echo "Frontend rollback failed. Inspect the VM."
      fi
    fi
  fi

  exit "$result"
}

trap rollback EXIT

if docker_cmd container inspect "$current" >/dev/null 2>&1; then
  old_image="$(docker_cmd inspect --format '{{.Image}}' "$current")"
  docker_cmd tag "$old_image" echosystem-web:rollback
  docker_cmd rename "$current" "$previous"
  old_saved=true
  docker_cmd stop "$previous" >/dev/null
fi

replacement_attempted=true

docker_cmd run -d \
  --name "$current" \
  --restart unless-stopped \
  -p 127.0.0.1:3000:3000 \
  "$image"

wait_for_frontend
check_https /
check_https /login

trap - EXIT

if [[ "$old_saved" == true ]]; then
  docker_cmd rm "$previous" >/dev/null
fi

echo "Frontend deployment verified: $image"