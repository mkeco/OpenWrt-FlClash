include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-flclash
PKG_VERSION:=0.1.0
PKG_RELEASE:=1
PKG_LICENSE:=GPL-3.0-or-later

LUCI_TITLE:=FlClash 1:1 Web UI & LuCI integration for OpenWrt (Concord / Mihomo)
LUCI_DEPENDS:=+luci-base +nikki +curl +yq
LUCI_PKGARCH:=all
LUCI_URL:=https://github.com/mkeco/OpenWrt-FlClash
LUCI_MAINTAINER:=OpenWrt-FlClash
LUCI_MINIFY_JS:=0
LUCI_MINIFY_CSS:=0

include $(TOPDIR)/feeds/luci/luci.mk

# call BuildPackage - OpenWrt buildroot signature
