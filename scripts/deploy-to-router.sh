#!/usr/bin/env bash
set -euo pipefail

# Safe deployment script for OpenWrt routers.
# Usage:
#   ./scripts/deploy-to-router.sh root@192.168.1.1 --ui-only
#   ./scripts/deploy-to-router.sh root@192.168.1.1 --with-concord
#   ./scripts/deploy-to-router.sh root@192.168.1.1 --rollback-mihomo

TARGET="${1:-root@192.168.1.1}"
MODE="${2:---ui-only}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
source "$ROOT_DIR/upstream.env"

if [ "$MODE" = "--rollback-mihomo" ]; then
  echo "Rolling back /usr/bin/mihomo -> /usr/libexec/mihomo on $TARGET..."
  ssh -o ConnectTimeout=5 "$TARGET" '
    set -e
    [ -x /usr/libexec/mihomo ] || { echo "/usr/libexec/mihomo not found" >&2; exit 1; }
    ln -sf /usr/libexec/mihomo /usr/bin/mihomo
    /etc/init.d/nikki restart
    /usr/bin/mihomo -v
  '
  echo "Rollback complete."
  exit 0
fi

echo "=== 1. Building 1:1 FlClash Web UI ==="
(cd "$ROOT_DIR/webui" && npm run build)

echo "=== 2. Packaging LuCI FlClash UI overlay ==="
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT
mkdir -p \
  "$STAGE/www/luci-static/resources/flclash-ui" \
  "$STAGE/www/luci-static/resources/view/flclash" \
  "$STAGE/usr/share/luci/menu.d" \
  "$STAGE/usr/share/rpcd/acl.d" \
  "$STAGE/usr/share/rpcd/ucode"

cp -a "$ROOT_DIR/webui/dist/." "$STAGE/www/luci-static/resources/flclash-ui/"
cp -a "$ROOT_DIR/packages/luci-app-flclash/htdocs/luci-static/resources/view/flclash/app.js" \
  "$STAGE/www/luci-static/resources/view/flclash/app.js"
cp -a "$ROOT_DIR/packages/luci-app-flclash/root/usr/share/luci/menu.d/luci-app-flclash.json" \
  "$STAGE/usr/share/luci/menu.d/"
cp -a "$ROOT_DIR/packages/luci-app-flclash/root/usr/share/rpcd/acl.d/luci-app-flclash.json" \
  "$STAGE/usr/share/rpcd/acl.d/"
cp -a "$ROOT_DIR/packages/luci-app-flclash/root/usr/share/rpcd/ucode/luci.flclash" \
  "$STAGE/usr/share/rpcd/ucode/"

echo "=== 3. Deploying OpenWrt-FlClash LuCI UI to $TARGET ==="
COPYFILE_DISABLE=1 tar -C "$STAGE" -czf - www usr | ssh -o ConnectTimeout=5 "$TARGET" '
  set -e
  # Remove any legacy flnikki preview files
  rm -rf /www/luci-static/resources/view/flnikki \
    /usr/share/luci/menu.d/luci-app-flnikki-ui.json \
    /usr/share/rpcd/acl.d/luci-app-flnikki-ui.json \
    /usr/share/rpcd/ucode/luci.flnikki
  rm -rf /www/luci-static/resources/flclash-ui/*

  tar -C / -xozf -
  chown -R root:root /www/luci-static/resources/flclash-ui /www/luci-static/resources/view/flclash \
    /usr/share/luci/menu.d/luci-app-flclash.json \
    /usr/share/rpcd/acl.d/luci-app-flclash.json \
    /usr/share/rpcd/ucode/luci.flclash
  chmod 0755 /usr/share/rpcd/ucode/luci.flclash

  # Mirror FlClash UI into /etc/nikki/run/ui so :9090/ui/ serves the exact same 1:1 UI
  if [ -d /etc/nikki/run ]; then
    rm -rf /etc/nikki/run/ui
    mkdir -p /etc/nikki/run/ui
    cp -a /www/luci-static/resources/flclash-ui/. /etc/nikki/run/ui/
  fi

  /etc/init.d/rpcd restart
  rm -f /tmp/luci-indexcache* /tmp/luci-modulecache/* 2>/dev/null || true
  echo "OpenWrt-FlClash LuCI UI deployed cleanly."
'

if [ "$MODE" = "--with-concord" ]; then
  echo "=== 4. Switching core to Concord Rust ($CONCORD_TAG) with automatic rollback ==="
  ENCODED_TAG="${CONCORD_TAG//+/%2B}"
  CONCORD_URL="https://github.com/$CONCORD_REPO/releases/download/$ENCODED_TAG/concord-v${CONCORD_FILE_VER}-aarch64-unknown-linux-musl"

  scp -o ConnectTimeout=5 "$ROOT_DIR/packages/concord-core/files/concord-mihomo-shim" \
    "$TARGET:/usr/libexec/concord-mihomo-shim"

  ssh -o ConnectTimeout=5 "$TARGET" "
    set -e
    chmod +x /usr/libexec/concord-mihomo-shim
    if [ ! -x /usr/libexec/concord ]; then
      curl -fsSL --retry 3 --max-time 90 -o /tmp/concord.new '$CONCORD_URL'
      chmod +x /tmp/concord.new
      mv -f /tmp/concord.new /usr/libexec/concord
    fi
    /usr/libexec/concord --version

    # Ensure GeoSite.dat hardlink exists before switching
    if [ -f /etc/nikki/run/geosite.dat ] && [ ! -f /etc/nikki/run/GeoSite.dat ]; then
      ln /etc/nikki/run/geosite.dat /etc/nikki/run/GeoSite.dat 2>/dev/null || cp -f /etc/nikki/run/geosite.dat /etc/nikki/run/GeoSite.dat
    fi

    # Pre-validate live config with Concord BEFORE stopping Mihomo
    /usr/libexec/concord -t -c /etc/nikki/run/config.yaml

    # Stop Go Mihomo, switch /usr/bin/mihomo to Concord shim, and start
    /etc/init.d/nikki stop
    ln -sf /usr/libexec/concord-mihomo-shim /usr/bin/mihomo
    /etc/init.d/nikki start

    OK=0
    for i in \$(seq 1 20); do
      sleep 2
      if pidof concord >/dev/null 2>&1 && nft list tables 2>/dev/null | grep -q nikki; then
        CODE=\$(curl -sS --max-time 6 -o /dev/null -w '%{http_code}' https://www.google.com/generate_204 || echo 000)
        echo \"Check #\$i: concord running, nft loaded, google HTTP=\$CODE\"
        if [ \"\$CODE\" = '204' ]; then
          OK=1
          break
        fi
      else
        echo \"Check #\$i: waiting for Concord startup...\"
      fi
    done

    if [ \"\$OK\" != '1' ]; then
      echo 'Concord cutover failed! Printing logs and rolling back to Mihomo...' >&2
      cat /var/log/nikki/app.log 2>/dev/null | tail -n 30 || true
      cat /var/log/nikki/core.log 2>/dev/null | tail -n 30 || true
      /etc/init.d/nikki stop || true
      ln -sf /usr/libexec/mihomo /usr/bin/mihomo
      /etc/init.d/nikki start
      exit 1
    fi
    echo 'Concord Rust core cutover SUCCEEDED! Google HTTP 204 verified.'
  "
fi

echo "=== Deployment finished ==="
