# OpenWrt-FlClash

将 **FlClash**（Rust 高性能内核 **[Concord](https://github.com/concord-net/concord)** + **1:1 FlClash 现代面板**）无缝带到 **OpenWrt** 路由器。  
底层基于 **[OpenWrt-nikki](https://github.com/nikkinikki-org/OpenWrt-nikki)** 成熟的 `nftables / TUN / Fake-IP` 透明代理底盘，三层解耦、每日自动同步上游并经 GitHub Actions 编译发版。

![OpenWrt-FlClash Dashboard](docs/preview-dark.png)

## 特性

- **Concord Rust 内核**：直接替代 Go 版 Mihomo，ARM64 实测内存降低 ~3 倍（~50 MB），重启与热重载仅需 2 秒；完整支持 VLESS + Reality（含后量子 `X25519MLKEM768`）、Fake-IP、Sniffer、Redirect 与 TUN。
- **1:1 FlClash 内嵌界面**：直接集成进 OpenWrt LuCI（**`服务 → FlClash`**），免填接口地址与密钥，整包仅 ~200 KB（含离线字体与官方 8 色 × 4 风格主题）。
- **开箱即用、零双开冲突**：安装后仅显示唯一的 `FlClash` 菜单；内置 Fake-IP / 防 IPv6 泄漏默认配置，保存或更新订阅时自动将服务器 IP 加入防火墙直连白名单，局域网设备忘关本地 FlClash 也不冲突。
- **全自动同步上游**：GitHub Actions 每日检测 `concord-net/concord` 与 `nikkinikki-org/OpenWrt-nikki` 新版本，自动编译发布 `openwrt-24.10`（`.ipk`）与 `openwrt-25.12`（`.apk`）。

## 一键安装

支持 **OpenWrt 24.10（`opkg`）** 与 **OpenWrt 25.12+（`apk`）**，架构支持 **`aarch64_generic`** / **`x86_64`**：

```sh
sh -c "$(curl -fsSL https://raw.githubusercontent.com/mkeco/OpenWrt-FlClash/main/scripts/install.sh)"
```

安装完成后登录 OpenWrt 后台，进入 **服务 → FlClash** 导入订阅即可使用（同时支持 `http://<路由器IP>:9090/ui/` 独立全屏访问）。

## 致谢与协议

本项目基于 [GPL-3.0-or-later](LICENSE) 开源，感谢以下上游项目（详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)）：

- [concord-net/FlClash](https://github.com/concord-net/FlClash) — 视觉设计系统、色板令牌与图标
- [concord-net/concord](https://github.com/concord-net/concord) — Rust 高性能代理内核
- [nikkinikki-org/OpenWrt-nikki](https://github.com/nikkinikki-org/OpenWrt-nikki) — OpenWrt 透明代理与 `nftables` 底盘
