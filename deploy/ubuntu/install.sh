#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
docker compose version
docker info >/dev/null
settings=deploy/ubuntu/host.env
services=deploy/ubuntu/services.env
if [[ ! -f "$settings" ]]; then
  read -rp 'NUC IPv4 address (use localhost for local access only): ' host
  read -erp 'Absolute path to the mounted music library: ' music
  [[ "$host" == localhost || "$host" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || exit 1
  [[ "$music" = /* && -d "$music" && "$music" != / ]] || exit 1
  data="$HOME/.local/share/disckeeper"
  mkdir -p "$data"
  printf 'DISCKEEPER_HOST=%s\nDISCKEEPER_BIND=%s\nDISCKEEPER_DATA=%s\nDISCKEEPER_MUSIC=%s\nDISCKEEPER_UID=%s\nDISCKEEPER_GID=%s\n' \
    "$host" "$host" "$data" "$music" "$(id -u)" "$(id -g)" > "$settings"
fi
if [[ ! -f "$services" ]]; then
  read -rsp 'Discogs token: ' token
  echo
  [[ -n "$token" ]] || exit 1
  read -rsp 'YouTube API key (optional): ' youtube
  echo
  printf 'DISCOGS_TOKEN=%s\nYOUTUBE_API_KEY=%s\n' "$token" "$youtube" > "$services"
fi
compose=(docker compose --env-file "$settings")
"${compose[@]}" config --quiet
if [[ -f images.tar ]]; then
  docker load -i images.tar
else
  "${compose[@]}" build
fi
"${compose[@]}" stop web api
"${compose[@]}" run --rm --no-deps api node prepare.mjs
"${compose[@]}" up -d --wait --no-build
"${compose[@]}" exec -T web cat /data/caddy/pki/authorities/local/root.crt > "$HOME/disckeeper-root.crt"
host=$(sed -n 's/^DISCKEEPER_HOST=//p' "$settings")
port=$(sed -n 's/^DISCKEEPER_PORT=//p' "$settings")
url="https://$host:${port:-443}"
curl --retry 5 --retry-connrefused --fail --silent --show-error --cacert "$HOME/disckeeper-root.crt" "$url/api/health"
printf '\nOpen %s/ after trusting the local CA in %s/disckeeper-root.crt\n' "$url" "$HOME"
