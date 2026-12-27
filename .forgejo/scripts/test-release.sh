#!/usr/bin/env bash
# Exercise activation and rollback with real file operations, no network services.
set -euo pipefail
script_dir=$(cd "$(dirname "$0")" && pwd)
root=$(mktemp -d)
trap 'rm -rf -- "$root"' EXIT
export PAILINK_SITE_DIR="$root/site"
store="$root/.pailink-releases"
export process_state="$root/process-state"
mkdir -p "$store" "$root/bin" "$process_state"

# Stub the service manager, dependency installation and the live HTTP probes.
# Real release preflight is executed separately on the PM2 host.
for command in npm node sleep; do
  printf '#!/bin/sh\nexit 0\n' > "$root/bin/$command"
done
cat > "$root/bin/pm2" <<'SH'
#!/usr/bin/env bash
set -eu
[[ $1 == reload ]] || exit 0
app=${2#pailink-}
build=$(cat "$PAILINK_SITE_DIR/frontend/.next/BUILD_ID")
if [[ ${STALE_APP:-} == "$app" && ${STALE_BUILD:-} == "$build" ]]; then exit 0; fi
if [[ $app == backend ]]; then
  marker="$PAILINK_SITE_DIR/backend/src/.pailink-release"
  if [[ -f $marker ]]; then cat "$marker"; fi > "$process_state/backend"
else
  echo "$build" > "$process_state/frontend"
fi
SH
cat > "$root/bin/curl" <<'SH'
#!/usr/bin/env bash
url=${!#}
case "$url" in
*/api/health)
  printf 'HTTP/1.1 200 OK\r\n'
  if [[ -s $process_state/backend ]]; then printf 'X-Pailink-Release: %s\r\n' "$(cat "$process_state/backend")"; fi ;;
*/_next/data/*)
  if [[ $url == */_next/data/"$(cat "$process_state/frontend")"/* ]]; then
    if [[ $url == */docs.json ]]; then echo '{"notFound":true}'; else echo '{"pageProps":{},"__N_SSP":true}'; fi
  else
    echo '{}'
    exit 22
  fi ;;
*/api/content/status*)
  [[ $(cat "$PAILINK_SITE_DIR/frontend/.next/BUILD_ID") != "${FAIL_BUILD:-}" ]] ;;
*/_next/static/*)
  [[ -f "$PAILINK_SITE_DIR/frontend/.next/static/${url#*/_next/static/}" ]] ;;
*) exit 0 ;;
esac
SH
real_mv=$(command -v mv)
export real_mv
cat > "$root/bin/mv" <<'SH'
#!/usr/bin/env bash
set -e
"$real_mv" "$@"
# Simulate losing the deploy shell immediately after a successful atomic rename.
if [[ -n ${INTERRUPT_AFTER_MOVE:-} && ${!#} == "$INTERRUPT_AFTER_MOVE" ]]; then
  kill -KILL "$PPID"
fi
SH
chmod +x "$root/bin/"*
export PATH="$root/bin:$PATH"

make_app() {
  local dest=$1 version=$2 dir file
  mkdir -p "$dest/frontend/.next/static/$version"
  printf '%s\n' "$version" > "$dest/frontend/.next/BUILD_ID"
  : > "$dest/frontend/.next/static/$version/_buildManifest.js"
  for dir in backend/src backend/public backend/system-default backend/node_modules backend/scripts frontend/src frontend/public frontend/node_modules; do
    mkdir -p "$dest/$dir"
    echo "$version" > "$dest/$dir/version"
  done
  for file in backend/package{,-lock}.json frontend/package{,-lock}.json frontend/{next,postcss,tailwind}.config.js frontend/{start.js,tsconfig.json}; do
    echo "$version" > "$dest/$file"
  done
}

stage() {
  local dir="$store/release.$1"
  mkdir -p "$dir"
  make_app "$dir/incoming" "$1"
  cp "$script_dir/release.sh" "$dir/"
}

make_app "$PAILINK_SITE_DIR" old
pm2 reload pailink-backend
pm2 reload pailink-frontend
mkdir -p "$PAILINK_SITE_DIR/backend/uploads"
echo 'local data' > "$PAILINK_SITE_DIR/backend/uploads/upload"
echo 'local config' > "$PAILINK_SITE_DIR/.env"
echo 'existing logo' > "$PAILINK_SITE_DIR/frontend/public/site-logo"
stage first-failure
if STALE_APP=backend STALE_BUILD=first-failure bash "$store/release.first-failure/release.sh" deploy; then
  echo 'Expected the unmarked original backend to fail candidate verification' >&2
  exit 1
fi
[[ ! -s $process_state/backend && $(cat "$process_state/frontend") == old ]]
[[ -z $(cat "$store/active") && -z $(cat "$store/pending") ]]
stage second
bash "$store/release.second/release.sh" deploy
[[ -f $PAILINK_SITE_DIR/frontend/.next/static/old/_buildManifest.js ]]
[[ -f $PAILINK_SITE_DIR/frontend/public/site-logo ]]
[[ $(cat "$PAILINK_SITE_DIR/backend/node_modules/version") == second ]]

stage third
bash "$store/release.third/release.sh" deploy
[[ -f $PAILINK_SITE_DIR/frontend/.next/static/second/_buildManifest.js ]]
[[ ! -f $PAILINK_SITE_DIR/frontend/.next/static/old/_buildManifest.js ]]
bash "$store/release.third/release.sh" rollback
[[ $(cat "$PAILINK_SITE_DIR/frontend/.next/BUILD_ID") == second ]]
[[ -f $PAILINK_SITE_DIR/frontend/.next/static/third/_buildManifest.js ]]

stage broken
if FAIL_BUILD=broken bash "$store/release.broken/release.sh" deploy; then
  echo 'Expected post-reload health failure' >&2
  exit 1
fi
for file in backend/{src/version,node_modules/version,package-lock.json} frontend/{src/version,node_modules/version,.next/BUILD_ID}; do
  [[ $(cat "$PAILINK_SITE_DIR/$file") == second ]]
done
[[ $(cat "$PAILINK_SITE_DIR/backend/uploads/upload") == 'local data' ]]
[[ $(cat "$PAILINK_SITE_DIR/.env") == 'local config' ]]
[[ -z $(cat "$store/pending") && $(cat "$store/active") == "$store/release.second" ]]

# Both HTTP services and the static manifest still answer on the old process.
for app in backend frontend; do
  build="stale-$app"
  stage "$build"
  if STALE_APP="$app" STALE_BUILD="$build" bash "$store/release.$build/release.sh" deploy; then
    echo "Expected stale $app process to fail the version check" >&2
    exit 1
  fi
  [[ $(cat "$process_state/frontend") == second && $(cat "$process_state/backend") == release.second ]]
  [[ $(cat "$PAILINK_SITE_DIR/frontend/.next/BUILD_ID") == second && -z $(cat "$store/pending") ]]
done

# Include a path that the old installation did not ship.
mv "$PAILINK_SITE_DIR/backend/scripts" "$root/old-scripts"
stage interrupted
interrupted="$store/release.interrupted"
bash "$interrupted/release.sh" deploy
for stop_at in "$interrupted/displaced/backend/src" "$PAILINK_SITE_DIR/frontend/.next"; do
  if INTERRUPT_AFTER_MOVE="$stop_at" bash "$interrupted/release.sh" rollback; then
    echo 'Expected an interrupted rollback' >&2
    exit 1
  fi
  [[ $(cat "$store/pending") == "$interrupted" ]]
done
bash "$interrupted/release.sh" rollback
for file in backend/{src/version,node_modules/version,package-lock.json} frontend/{src/version,node_modules/version,.next/BUILD_ID}; do
  [[ $(cat "$PAILINK_SITE_DIR/$file") == second ]]
done
[[ ! -e $PAILINK_SITE_DIR/backend/scripts && -d $interrupted/displaced/backend/scripts ]]
[[ -f $PAILINK_SITE_DIR/frontend/.next/static/interrupted/_buildManifest.js ]]
[[ -z $(cat "$store/pending") && $(cat "$store/active") == "$store/release.second" ]]
echo 'Release activation, retained chunks, stale process detection and interrupted rollback recovery passed.'
