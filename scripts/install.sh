#!/bin/sh
# One-line installer for OpenWrt-FlClash (Concord Rust core + Nikki transparent proxy chassis + 1:1 FlClash LuCI UI)
# Supports OpenWrt 24.10 (opkg) and OpenWrt 25.12+ (apk) on aarch64_generic and x86_64.
#
# Usage:
#   sh -c "$(curl -fsSL https://raw.githubusercontent.com/mkeco/OpenWrt-FlClash/main/scripts/install.sh)"

set -e

REPO="${REPO:-mkeco/OpenWrt-FlClash}"

if [ ! -f /etc/openwrt_release ]; then
	echo "[ERROR] This installer is for OpenWrt routers only." >&2
	exit 1
fi

. /etc/openwrt_release
ARCH="${DISTRIB_ARCH}"
case "$ARCH" in
	aarch64_*) PKG_ARCH="aarch64_generic" ;;
	x86_64)    PKG_ARCH="x86_64" ;;
	*)
		echo "[ERROR] Unsupported architecture: $ARCH (supported: aarch64, x86_64)" >&2
		exit 1
		;;
esac

if command -v apk >/dev/null 2>&1; then
	PKG_MGR="apk"
	BRANCH="openwrt-25.12"
	PKG_EXT="apk"
elif command -v opkg >/dev/null 2>&1; then
	PKG_MGR="opkg"
	BRANCH="openwrt-24.10"
	PKG_EXT="ipk"
else
	echo "[ERROR] Neither apk nor opkg found." >&2
	exit 1
fi

echo "==> Detected OpenWrt ($DISTRIB_RELEASE) arch=$PKG_ARCH manager=$PKG_MGR"
TAG="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/latest" | sed -n 's/.*"tag_name":[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1)"
if [ -z "$TAG" ]; then
	echo "[ERROR] Failed to query latest release from github.com/$REPO" >&2
	exit 1
fi

TARBALL="openwrt-flclash_${PKG_ARCH}-${BRANCH}.tar.gz"
URL="https://github.com/$REPO/releases/download/$TAG/$TARBALL"
TMPDIR="/tmp/openwrt-flclash-install"
rm -rf "$TMPDIR"
mkdir -p "$TMPDIR"

echo "==> Downloading $TARBALL ($TAG)..."
curl -fsSL --retry 3 -o "$TMPDIR/$TARBALL" "$URL"
tar -xzf "$TMPDIR/$TARBALL" -C "$TMPDIR"

echo "==> Installing concord-core + nikki (headless engine) + luci-app-flclash..."
if [ "$PKG_MGR" = "apk" ]; then
	apk update
	apk del luci-app-nikki mihomo-meta mihomo-alpha >/dev/null 2>&1 || true
	apk add --allow-untrusted "$TMPDIR"/concord-core*.apk "$TMPDIR"/nikki*.apk "$TMPDIR"/luci-app-flclash*.apk
else
	opkg update
	opkg remove luci-app-nikki mihomo-meta mihomo-alpha >/dev/null 2>&1 || true
	opkg install "$TMPDIR"/concord-core*.ipk "$TMPDIR"/nikki*.ipk "$TMPDIR"/luci-app-flclash*.ipk
fi

rm -rf "$TMPDIR"
/etc/init.d/rpcd restart >/dev/null 2>&1 || true
rm -f /tmp/luci-indexcache* /tmp/luci-modulecache/* >/dev/null 2>&1 || true

echo ""
echo "============================================================"
echo " OpenWrt-FlClash installed successfully!"
echo " Open LuCI -> Services -> FlClash (服务 -> FlClash)"
echo "============================================================"
