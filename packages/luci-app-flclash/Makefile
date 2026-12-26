include $(TOPDIR)/rules.mk

PKG_NAME:=luci-app-flclash
PKG_VERSION:=0.1.0
PKG_RELEASE:=1

LUCI_TITLE:=FlClash 1:1 Web UI & LuCI integration for OpenWrt (Concord / Mihomo)
LUCI_DEPENDS:=+luci-base +nikki +curl +yq
LUCI_PKGARCH:=all
PKG_CONFLICTS:=luci-app-nikki

include $(TOPDIR)/feeds/luci/luci.mk

define Package/luci-app-flclash/postinst
#!/bin/sh
if [ -z "$${IPKG_INSTROOT}" ]; then
	if [ -d /www/luci-static/resources/flclash-ui ] && [ -d /etc/nikki/run ]; then
		rm -rf /etc/nikki/run/ui
		mkdir -p /etc/nikki/run/ui
		cp -a /www/luci-static/resources/flclash-ui/* /etc/nikki/run/ui/
	fi
	/etc/init.d/rpcd reload >/dev/null 2>&1 || true
	rm -f /tmp/luci-indexcache* >/dev/null 2>&1 || true
fi
exit 0
endef
