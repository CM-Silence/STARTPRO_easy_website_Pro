#!/usr/bin/env bash
# Runs on the Linux PM2 host, from an uploaded release directory outside the site.
set -Eeuo pipefail

live=${PAILINK_SITE_DIR:-/www/wwwroot/Pailink_OfficialWebsite}
release=$(cd -- "$(dirname -- "$0")" && pwd -P)
store=$(dirname -- "$release")
[[ $live == /* && $live != / && -d $live/backend && -d $live/frontend ]]
[[ $store == "$(dirname -- "$live")/.pailink-releases" && $(basename -- "$release") == release.* ]]
exec 9>"$store/lock"
flock -n 9 || { echo 'Another release is active' >&2; exit 1; }

incoming=$release/incoming
previous=$release/previous
absent=$release/previously-absent
displaced=$release/displaced
# Only application paths move. Configuration, uploads, certificates, PM2 cwd and
# unrelated site-managed files remain at the same absolute paths throughout.
paths=(backend/package.json backend/package-lock.json backend/node_modules backend/src backend/scripts
       backend/public backend/system-default frontend/package.json frontend/package-lock.json
       frontend/node_modules frontend/next.config.js frontend/start.js frontend/src
       frontend/public frontend/tsconfig.json frontend/tailwind.config.js frontend/postcss.config.js frontend/.next)

read_marker() { if [[ -f $1 ]]; then cat -- "$1"; fi; }
mark() { printf '%s\n' "$2" > "$1.tmp"; mv -f -- "$1.tmp" "$1"; }

backend_version() {
  local actual
  actual=$(curl --noproxy '*' -fsS --max-time 3 -D - -o /dev/null http://127.0.0.1:3003/api/health |
    awk 'tolower($1) == "x-pailink-release:" {sub(/\r$/, "", $2); print $2}') || return 1
  [[ $actual == "$1" ]]
}

frontend_version() {
  local build=$1 marker=$2 payload
  # Next checks this URL against the build ID in process memory. Old static
  # chunks can exist on disk at the same time for both running versions.
  if [[ -n $marker ]]; then
    curl --noproxy '*' -fsS --max-time 8 "http://127.0.0.1:3001/_next/data/$build/index.json" |
      grep -q '"__N_SSP":true'
  else
    # Before the first managed release the homepage was static, while /docs
    # used SSR. An empty library returns a valid notFound data response.
    payload=$(curl --noproxy '*' -sS --max-time 8 "http://127.0.0.1:3001/_next/data/$build/docs.json") || return 1
    [[ $payload == '{"notFound":true}' || ( $payload == '{'* && $payload == *'"__N_SSP":true'* ) ]]
  fi
}

health() {
  local build=$1 mode=$2 marker i
  marker=$(read_marker "$live/backend/src/.pailink-release")
  for ((i=0; i<20; i++)); do
    if backend_version "$marker" && frontend_version "$build" "$marker" &&
       curl --noproxy '*' -fsS --max-time 7 http://127.0.0.1:3001/ >/dev/null &&
       curl --noproxy '*' -fsS --max-time 3 "http://127.0.0.1:3001/_next/static/$build/_buildManifest.js" >/dev/null; then
      if [[ $mode == previous ]] || curl --noproxy '*' -fsS --max-time 3 'http://127.0.0.1:3003/api/content/status?lang=zh' >/dev/null; then
        return 0
      fi
    fi
    sleep 2
  done
  return 1
}

reload() {
  pm2 reload pailink-backend
  pm2 reload pailink-frontend
}

remember_chunks() {
  if [[ ! -f $1/.pailink-static-files ]]; then
    (cd -- "$1/static" && find . -type f -print0) > "$1/.pailink-static-files.tmp" &&
      mv -T -- "$1/.pailink-static-files.tmp" "$1/.pailink-static-files"
  fi
}

carry_chunks() {
  remember_chunks "$1" || return 1
  remember_chunks "$2" || return 1
  rsync -a --ignore-existing --from0 --files-from="$1/.pailink-static-files" "$1/static/" "$2/static/"
}

restore() {
  local rel
  mkdir -p -- "$displaced/backend" "$displaced/frontend"
  # Retain chunks for open tabs that have already loaded the newer release.
  if [[ -d $previous/frontend/.next/static && -d $live/frontend/.next/static ]]; then
    carry_chunks "$live/frontend/.next" "$previous/frontend/.next" || echo 'Could not retain failed release chunks' >&2
  fi
  for rel in "${paths[@]}"; do
    # A restored entry no longer has a previous copy. If interrupted between
    # the two renames, the backup still exists and the live slot is empty.
    if [[ -e $previous/$rel || -L $previous/$rel || -e $absent/$rel ]]; then
      if [[ -e $live/$rel || -L $live/$rel ]]; then mv -T -- "$live/$rel" "$displaced/$rel"; fi
      if [[ -e $previous/$rel || -L $previous/$rel ]]; then mv -T -- "$previous/$rel" "$live/$rel"; fi
    fi
  done
  reload
  health "$(cat "$live/frontend/.next/BUILD_ID")" previous
  mark "$store/active" "$(read_marker "$release/prior-active")"
  mark "$store/pending" ''
  echo "Restored previous application for $release"
}

case "${1:-}" in
rollback)
  pending=$(read_marker "$store/pending")
  [[ $pending == "$release" || ( -z $pending && $(read_marker "$store/active") == "$release" ) ]] ||
    { echo 'This release is neither pending nor active' >&2; exit 1; }
  mark "$store/pending" "$release"
  restore
  exit 0
  ;;
deploy) ;;
*) echo 'Usage: release.sh deploy|rollback' >&2; exit 2 ;;
esac

[[ -z $(read_marker "$store/pending") && ! -e $previous ]] ||
  { echo 'Recover the pending release before starting another one' >&2; exit 1; }
for cmd in node npm pm2 rsync curl; do command -v "$cmd" >/dev/null; done
[[ $(stat -c %d "$live/backend") == "$(stat -c %d "$release")" &&
   $(stat -c %d "$live/frontend") == "$(stat -c %d "$release")" ]]
health "$(cat "$live/frontend/.next/BUILD_ID")" previous
for app in backend frontend; do (cd "$incoming/$app" && npm ci --omit=dev); done
pm2 jlist | node "$release/preflight.cjs" "$live" "$incoming"
for rel in "${paths[@]}"; do [[ -e $incoming/$rel ]] || { echo "Missing release file $rel" >&2; exit 1; }; done
mark "$incoming/backend/src/.pailink-release" "$(basename -- "$release")"
# Preserve site-specific public assets absent from the distribution.
for rel in backend/public backend/system-default frontend/public; do
  if [[ -d $live/$rel ]]; then rsync -a --ignore-existing "$live/$rel/" "$incoming/$rel/"; fi
done
carry_chunks "$live/frontend/.next" "$incoming/frontend/.next"
mkdir -p -- "$previous/backend" "$previous/frontend" "$absent/backend" "$absent/frontend"
mark "$release/prior-active" "$(read_marker "$store/active")"
mark "$store/pending" "$release"

on_exit() {
  local status=$?
  trap - EXIT HUP INT TERM
  if ((status != 0)); then
    echo "Activation failed, restoring $release" >&2
    restore
  fi
  exit "$status"
}
trap on_exit EXIT
trap 'exit 1' HUP INT TERM
for rel in "${paths[@]}"; do
  if [[ -e $live/$rel || -L $live/$rel ]]; then
    mv -T -- "$live/$rel" "$previous/$rel"
  else
    : > "$absent/$rel"
  fi
  mv -T -- "$incoming/$rel" "$live/$rel"
done
reload
health "$(cat "$live/frontend/.next/BUILD_ID")" new
mark "$store/active" "$release"
mark "$store/pending" ''
trap - EXIT HUP INT TERM
echo "Release active. Roll back with: bash '$release/release.sh' rollback"
