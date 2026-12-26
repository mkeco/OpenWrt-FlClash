#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT_DIR/upstream.env"
MAKEFILE="$ROOT_DIR/packages/concord-core/Makefile"

source "$ENV_FILE"

gh_latest_tag() {
  local repo="$1"
  if [ -n "${GITHUB_TOKEN:-}" ]; then
    curl -fsSL -H "Authorization: Bearer $GITHUB_TOKEN" "https://api.github.com/repos/$repo/releases/latest" \
      | sed -n 's/.*"tag_name":[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1
  else
    curl -fsSL "https://api.github.com/repos/$repo/releases/latest" \
      | sed -n 's/.*"tag_name":[[:space:]]*"\([^"]*\)".*/\1/p' | head -n 1
  fi
}

echo "Checking upstream releases..."
NEW_NIKKI="$(gh_latest_tag "$NIKKI_REPO")"
NEW_CONCORD_TAG="$(gh_latest_tag "$CONCORD_REPO")"

if [ -z "$NEW_NIKKI" ] || [ -z "$NEW_CONCORD_TAG" ]; then
  echo "Failed to fetch upstream tags." >&2
  exit 1
fi

# Concord release asset filenames replace '+' with '.' and strip leading 'v'
NEW_CONCORD_FILE_VER="${NEW_CONCORD_TAG#v}"
NEW_CONCORD_FILE_VER="${NEW_CONCORD_FILE_VER//+/.}"
ENCODED_TAG="${NEW_CONCORD_TAG//+/%2B}"

SUMS_URL="https://github.com/$CONCORD_REPO/releases/download/$ENCODED_TAG/SHA256SUMS"
SUMS="$(curl -fsSL "$SUMS_URL" || true)"

SHA_ARM64="$(printf '%s\n' "$SUMS" | awk -v f="concord-v${NEW_CONCORD_FILE_VER}-aarch64-unknown-linux-musl" '$2 == f || $2 == "*"f {print $1; exit}')"
SHA_X64="$(printf '%s\n' "$SUMS" | awk -v f="concord-v${NEW_CONCORD_FILE_VER}-x86_64-unknown-linux-musl" '$2 == f || $2 == "*"f {print $1; exit}')"
[ -n "$SHA_ARM64" ] || SHA_ARM64="skip"
[ -n "$SHA_X64" ] || SHA_X64="skip"

echo "Upstream OpenWrt-nikki : $NIKKI_VERSION -> $NEW_NIKKI"
echo "Upstream Concord       : $CONCORD_TAG -> $NEW_CONCORD_TAG ($NEW_CONCORD_FILE_VER)"
echo "Concord SHA256 aarch64 : $SHA_ARM64"
echo "Concord SHA256 x86_64  : $SHA_X64"

CHANGED=0
if [ "$NIKKI_VERSION" != "$NEW_NIKKI" ] || [ "$CONCORD_TAG" != "$NEW_CONCORD_TAG" ] || [ "$CONCORD_SHA256_AARCH64" != "$SHA_ARM64" ]; then
  CHANGED=1
fi

cat > "$ENV_FILE" <<EOF
# Upstream versions tracked automatically by scripts/sync-upstream.sh & GitHub Actions
NIKKI_REPO="$NIKKI_REPO"
NIKKI_VERSION="$NEW_NIKKI"

CONCORD_REPO="$CONCORD_REPO"
CONCORD_TAG="$NEW_CONCORD_TAG"
CONCORD_FILE_VER="$NEW_CONCORD_FILE_VER"
CONCORD_SHA256_AARCH64="$SHA_ARM64"
CONCORD_SHA256_X86_64="$SHA_X64"

FLCLASH_REPO="$FLCLASH_REPO"
FLCLASH_REF="$FLCLASH_REF"

OPENWRT_BRANCHES="$OPENWRT_BRANCHES"
OPENWRT_ARCHS="$OPENWRT_ARCHS"
EOF

# Sync packages/concord-core/Makefile cleanly
cat > "$MAKEFILE" <<EOF
include \$(TOPDIR)/rules.mk

PKG_NAME:=concord-core
PKG_VERSION:=$NEW_CONCORD_FILE_VER
PKG_RELEASE:=1
CONCORD_TAG:=$ENCODED_TAG

PKG_LICENSE:=GPL-3.0-or-later
PKG_MAINTAINER:=OpenWrt-FlClash

ifeq (\$(ARCH),aarch64)
  CONCORD_ARCH:=aarch64-unknown-linux-musl
  PKG_HASH:=$SHA_ARM64
else ifeq (\$(ARCH),x86_64)
  CONCORD_ARCH:=x86_64-unknown-linux-musl
  PKG_HASH:=$SHA_X64
endif

PKG_SOURCE:=concord-v\$(PKG_VERSION)-\$(CONCORD_ARCH)
PKG_SOURCE_URL:=https://github.com/$CONCORD_REPO/releases/download/\$(CONCORD_TAG)/
RSTRIP:=:

include \$(INCLUDE_DIR)/package.mk

define Package/concord-core
  SECTION:=net
  CATEGORY:=Network
  TITLE:=Concord Rust proxy core (FlClash engine) for OpenWrt Nikki
  URL:=https://github.com/$CONCORD_REPO
  DEPENDS:=@(aarch64||x86_64) +ca-bundle +ip-full +kmod-inet-diag +kmod-tun +libstdcpp +libgcc
  PROVIDES:=mihomo
  CONFLICTS:=mihomo-meta mihomo-alpha
  ALTERNATIVES:=\\
    400:/usr/bin/mihomo:/usr/libexec/concord-mihomo-shim
endef

define Package/concord-core/description
  High-performance Rust proxy core from the FlClash ecosystem (Concord),
  packaged as a drop-in mihomo provider for OpenWrt-nikki with a POSIX CLI shim.
endef

define Build/Prepare
	mkdir -p \$(PKG_BUILD_DIR)
	cp \$(DL_DIR)/\$(PKG_SOURCE) \$(PKG_BUILD_DIR)/concord
	chmod +x \$(PKG_BUILD_DIR)/concord
endef

define Build/Compile
endef

define Package/concord-core/install
	\$(INSTALL_DIR) \$(1)/usr/libexec
	\$(INSTALL_BIN) \$(PKG_BUILD_DIR)/concord \$(1)/usr/libexec/concord
	\$(INSTALL_BIN) ./files/concord-mihomo-shim \$(1)/usr/libexec/concord-mihomo-shim
endef

\$(eval \$(call BuildPackage,concord-core))
EOF

if [ -n "${GITHUB_OUTPUT:-}" ]; then
  echo "changed=$CHANGED" >> "$GITHUB_OUTPUT"
  echo "nikki_version=$NEW_NIKKI" >> "$GITHUB_OUTPUT"
  echo "concord_tag=$NEW_CONCORD_TAG" >> "$GITHUB_OUTPUT"
fi

echo "Done (changed=$CHANGED)."
