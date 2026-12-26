include $(TOPDIR)/rules.mk

PKG_NAME:=concord-core
PKG_VERSION:=0.1.1.3
PKG_RELEASE:=1
CONCORD_TAG:=v0.1.1%2B3

PKG_LICENSE:=GPL-3.0-or-later
PKG_MAINTAINER:=OpenWrt-FlClash

ifeq ($(ARCH),aarch64)
  CONCORD_ARCH:=aarch64-unknown-linux-musl
  PKG_HASH:=05bb3193f2be25218bdc68857bb457c1333444fcf826c213e30964d8f2698a12
else ifeq ($(ARCH),x86_64)
  CONCORD_ARCH:=x86_64-unknown-linux-musl
  PKG_HASH:=fe3855ab200091af5bee9807839037959765fdaa38fd67553a9657b7375ccabc
endif

PKG_SOURCE:=concord-v$(PKG_VERSION)-$(CONCORD_ARCH)
PKG_SOURCE_URL:=https://github.com/concord-net/concord/releases/download/$(CONCORD_TAG)/
RSTRIP:=:

include $(INCLUDE_DIR)/package.mk

define Package/concord-core
  SECTION:=net
  CATEGORY:=Network
  TITLE:=Concord Rust proxy core (FlClash engine) for OpenWrt Nikki
  URL:=https://github.com/concord-net/concord
  DEPENDS:=@(aarch64||x86_64) +ca-bundle +ip-full +kmod-inet-diag +kmod-tun +libstdcpp +libgcc
  PROVIDES:=mihomo
  CONFLICTS:=mihomo-meta mihomo-alpha
  ALTERNATIVES:=\
    400:/usr/bin/mihomo:/usr/libexec/concord-mihomo-shim
endef

define Package/concord-core/description
  High-performance Rust proxy core from the FlClash ecosystem (Concord),
  packaged as a drop-in mihomo provider for OpenWrt-nikki with a POSIX CLI shim.
endef

define Build/Prepare
	mkdir -p $(PKG_BUILD_DIR)
	cp $(DL_DIR)/$(PKG_SOURCE) $(PKG_BUILD_DIR)/concord
	chmod +x $(PKG_BUILD_DIR)/concord
endef

define Build/Compile
endef

define Package/concord-core/install
	$(INSTALL_DIR) $(1)/usr/libexec
	$(INSTALL_BIN) $(PKG_BUILD_DIR)/concord $(1)/usr/libexec/concord
	$(INSTALL_BIN) ./files/concord-mihomo-shim $(1)/usr/libexec/concord-mihomo-shim
endef

$(eval $(call BuildPackage,concord-core))
