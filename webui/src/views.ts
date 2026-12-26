import { COOKIE12_PATH, COOKIE9_PATH, SERVICE_ICONS, glyph } from './icons';
import type { Store } from './store';
import type { ClashConnection } from './api/types';
import {
  buildSparklinePath,
  countryFlagEmoji,
  escapeHtml,
  formatBytes,
  formatDuration,
  formatSpeed,
  formatTimeAgo,
} from './utils';

function connTarget(c: ClashConnection): string {
  const host = c.metadata.host || c.metadata.sniffHost || c.metadata.destinationIP || '—';
  return c.metadata.destinationPort ? `${host}:${c.metadata.destinationPort}` : host;
}

function connChain(c: ClashConnection): string {
  return c.chains?.length ? c.chains[0] : 'DIRECT';
}

function renderConnectionsTableRows(list: ClashConnection[], showClose = false): string {
  if (!list.length) {
    return `<tr><td colspan="${showClose ? 8 : 7}" class="empty-state">暂无数据</td></tr>`;
  }
  return list
    .slice(0, 60)
    .map((c) => {
      const dl = formatBytes(c.download).full;
      const ul = formatBytes(c.upload).full;
      const startSec = c.start ? Math.max(0, Math.floor((Date.now() - Date.parse(c.start)) / 1000)) : 0;
      const src = c.metadata.sourceIP || 'LAN';
      const proto = `${(c.metadata.network || 'tcp').toUpperCase()}${c.metadata.type ? ` · ${c.metadata.type}` : ''}`;
      return `<tr>
        <td data-label="来源" class="mono">${escapeHtml(src)}</td>
        <td data-label="目标" class="mono" title="${escapeHtml(connTarget(c))}">${escapeHtml(connTarget(c))}</td>
        <td data-label="协议">${escapeHtml(proto)}</td>
        <td data-label="出口"><span class="chip ${connChain(c) === 'DIRECT' ? '' : 'primary'}">${escapeHtml(connChain(c))}</span></td>
        <td data-label="下载">${dl}</td>
        <td data-label="上传">${ul}</td>
        <td data-label="时长">${formatDuration(startSec)}</td>
        ${showClose ? `<td data-label="操作"><button type="button" class="icon-btn" style="width:28px;height:28px" data-close-conn="${escapeHtml(c.id)}" aria-label="断开连接">${glyph('close')}</button></td>` : ''}
      </tr>`;
    })
    .join('');
}

function renderDnsRows(store: Store): string {
  const list = store.state.dnsQueries;
  if (!list.length) {
    return '<tr><td colspan="3" class="empty-state">暂无 DNS 日志（内核需开启 info 日志级别或实时查询触发）</td></tr>';
  }
  return list
    .slice(0, 60)
    .map((q) => {
      const t = new Date(q.time).toLocaleTimeString('zh-CN', { hour12: false });
      return `<tr>
        <td data-label="时间" class="mono">${t}</td>
        <td data-label="域名" class="mono">${escapeHtml(q.host)}</td>
        <td data-label="详情" title="${escapeHtml(q.detail)}">${escapeHtml(q.detail)}</td>
      </tr>`;
    })
    .join('');
}

export function renderDashboard(store: Store): string {
  const s = store.state;
  const rs = s.routerStatus;
  const running = rs ? rs.running : s.apiConnected;
  const up = formatSpeed(s.upBps);
  const down = formatSpeed(s.downBps);
  const peakUp = formatSpeed(s.peakUpBps).full;
  const peakDown = formatSpeed(s.peakDownBps).full;
  const upSpark = buildSparklinePath(s.upHistory);
  const downSpark = buildSparklinePath(s.downHistory);

  const exitIp = s.exitInfo?.ip || (running ? '检测中...' : '未连接');
  const flag = s.exitInfo?.countryCode ? countryFlagEmoji(s.exitInfo.countryCode) : '🌐';
  const org = s.exitInfo?.org || (running ? (rs?.core_name || 'OpenWrt FlClash') : '—');
  const regionTag = s.exitInfo?.city ? `${s.exitInfo.countryCode} · ${s.exitInfo.city}` : (running ? '双ISP 9929' : '离线');

  const groups = store.getSelectableGroups();
  const nodes = store.getLeafNodes();
  const okCount = s.services.filter((x) => x.ok).length;
  const failCount = s.services.length - okCount;

  const coreMb = rs?.memory.core_rss_kb
    ? rs.memory.core_rss_kb / 1024
    : s.coreMemBytes / (1024 * 1024);
  const sysUsedMb = rs?.memory.sys_used_kb ? rs.memory.sys_used_kb / 1024 : coreMb;
  const sysTotalMb = rs?.memory.sys_total_kb ? rs.memory.sys_total_kb / 1024 : Math.max(256, coreMb * 3);
  const corePct = Math.min(100, (coreMb / Math.max(1, sysTotalMb)) * 100);
  const sysOtherPct = Math.min(100 - corePct, (Math.max(0, sysUsedMb - coreMb) / Math.max(1, sysTotalMb)) * 100);

  const tcpOn = (rs?.tcp_mode || 'redirect') !== 'off' && running;
  const tunOn = (rs?.udp_mode || 'tun') === 'tun' || rs?.tcp_mode === 'tun';
  const routerIp = rs?.router_ip || window.location.hostname || '192.168.1.1';
  const subName = rs?.subscription.name || '未命名订阅';
  const subUpdated = rs?.subscription.update ? formatTimeAgo(rs.subscription.update) : '本地缓存';
  const needsOnboarding = Boolean(rs && (!rs.subscription.url || rs.subscription.url.includes('example.com/default.yaml')));

  return `
    ${needsOnboarding
      ? `<div class="card" style="margin-bottom:14px;flex-direction:row;align-items:center;justify-content:space-between;background:color-mix(in srgb,var(--primary) 12%,var(--card));border-color:color-mix(in srgb,var(--primary) 35%,transparent)">
          <div>
            <b style="font-size:15px">欢迎使用 OpenWrt-FlClash</b>
            <div style="font-size:12.5px;color:var(--on-surface-variant);margin-top:2px">尚未导入订阅链接，粘贴你的 Clash / Mihomo 订阅即可一键拉取规则并自动启动 Concord 内核。</div>
          </div>
          <button type="button" class="pill-btn primary" data-action="edit-sub">${glyph('plus')}<span>立即导入订阅</span></button>
        </div>`
      : ''}
    <div class="bento">
      <!-- Row 1: Hero Status & Exit IP (6) + Upload (3) + Download (3) -->
      <section class="card span-6 hero-card ${running ? 'running' : ''}" id="hero-card">
        <svg class="hero-halo" viewBox="0 0 1000 1000" aria-hidden="true"><path d="${COOKIE12_PATH}"/></svg>
        <div class="card-head" style="position:relative;z-index:1">
          ${glyph('status')}
          <span>状态</span>
          <span class="chip ${running ? 'ok' : ''}" id="hero-status-chip">${running ? '运行中' : '未运行'}</span>
          ${rs ? `<span class="chip" style="margin-left:auto">${escapeHtml(rs.core_name)} ${escapeHtml(rs.core_version)}</span>` : ''}
        </div>
        <div class="hero-main">
          <div class="hero-left">
            <div class="hero-exit">
              <div class="flag-orb" aria-hidden="true">${flag}</div>
              <div>
                <div class="exit-ip mono">${escapeHtml(exitIp)}</div>
                <div class="exit-tags">
                  <span class="chip">${escapeHtml(regionTag)}</span>
                  ${running ? '<span class="chip ok">优</span>' : ''}
                  ${rs && !rs.ipv6 ? '<span class="chip">零 IPv6 泄漏</span>' : ''}
                </div>
              </div>
            </div>
            <div class="hero-meta">
              <div class="hero-meta-item">
                <small>运行时长</small>
                <b id="hero-uptime">${running ? formatDuration(rs?.uptime_sec ?? 0) : '—'}</b>
              </div>
              <div class="hero-meta-item">
                <small>组织</small>
                <b>${escapeHtml(org)}</b>
              </div>
            </div>
          </div>
          <button type="button" class="power-btn ${s.powerBusy ? 'busy' : ''}" data-action="toggle-power" aria-label="${running ? '停止代理' : '启动代理'}" title="${running ? '停止 OpenWrt FlClash' : '启动 OpenWrt FlClash'}">
            <svg class="power-btn-bg" viewBox="0 0 1000 1000" aria-hidden="true"><path d="${COOKIE9_PATH}"/></svg>
            ${glyph('power')}
          </button>
        </div>
      </section>

      <section class="card span-3 speed-card up">
        <svg class="sparkline" viewBox="0 0 200 54" preserveAspectRatio="none" aria-hidden="true">
          <path class="fill" id="spark-up-fill" d="${upSpark.fill}"/>
          <path class="line" id="spark-up-line" d="${upSpark.line}"/>
        </svg>
        <div class="card-head">
          ${glyph('arrowUp')}
          <span>上传</span>
          <span class="speed-peak">峰值 <span id="peak-up">${peakUp}</span></span>
        </div>
        <div class="speed-val"><span id="val-up-num">${up.num}</span><small id="val-up-unit">${up.unit}</small></div>
        <div class="speed-total">累计 <span id="total-up">${formatBytes(s.uploadTotal).full}</span></div>
      </section>

      <section class="card span-3 speed-card down">
        <svg class="sparkline" viewBox="0 0 200 54" preserveAspectRatio="none" aria-hidden="true">
          <path class="fill" id="spark-down-fill" d="${downSpark.fill}"/>
          <path class="line" id="spark-down-line" d="${downSpark.line}"/>
        </svg>
        <div class="card-head">
          ${glyph('arrowDown')}
          <span>下载</span>
          <span class="speed-peak">峰值 <span id="peak-down">${peakDown}</span></span>
        </div>
        <div class="speed-val"><span id="val-down-num">${down.num}</span><small id="val-down-unit">${down.unit}</small></div>
        <div class="speed-total">累计 <span id="total-down">${formatBytes(s.downloadTotal).full}</span></div>
      </section>

      <!-- Row 2: Outbound Mode (6) + Transparent Proxy Controls (6) -->
      <section class="card span-6 mode-card">
        <div class="mode-label">${glyph('split')}<span>出站</span></div>
        <div class="mode-segs" role="group" aria-label="出站模式">
          <button type="button" class="seg-btn ${s.mode === 'rule' ? 'active' : ''}" data-mode="rule">${glyph('rules')}<span>规则</span></button>
          <button type="button" class="seg-btn ${s.mode === 'global' ? 'active' : ''}" data-mode="global">${glyph('proxies')}<span>全局</span></button>
          <button type="button" class="seg-btn ${s.mode === 'direct' ? 'active' : ''}" data-mode="direct">${glyph('target')}<span>直连</span></button>
        </div>
      </section>

      <div class="span-6 switches-card">
        <div class="switch-pill-card">
          <div class="switch-icon-box ${tcpOn ? 'on' : ''}">${glyph('shuffle')}</div>
          <div class="switch-info">
            <b>透明代理</b>
            <small>端口 ${rs?.redir_port || 7891}</small>
          </div>
          <button type="button" class="m3-switch" role="switch" aria-checked="${tcpOn ? 'true' : 'false'}" aria-label="切换透明代理总开关" data-action="toggle-power"></button>
        </div>
        <div class="switch-pill-card">
          <div class="switch-icon-box ${tunOn ? 'on' : ''}">${glyph('vpn')}</div>
          <div class="switch-info">
            <b>虚拟网卡</b>
            <small>${tunOn ? 'UDP · Fake-IP' : '已切换 TProxy'}</small>
          </div>
          <button type="button" class="m3-switch" role="switch" aria-checked="${tunOn ? 'true' : 'false'}" aria-label="切换 UDP 虚拟网卡模式" data-switch="udp_mode" data-next="${tunOn ? 'tproxy' : 'tun'}"></button>
        </div>
      </div>

      <!-- Row 3: 4 Equal Bento Cards -->
      <section class="card span-3 bento-mid">
        <div class="card-head">
          ${glyph('devices')}
          <span>内网 IP</span>
          <div class="card-head-end">
            <button type="button" class="icon-btn" style="width:28px;height:28px" data-copy="${escapeHtml(routerIp)}" aria-label="复制路由器 IP">${glyph('copy')}</button>
          </div>
        </div>
        <div class="mid-big mono">${escapeHtml(routerIp)}</div>
        <div class="inset-row">
          <div>
            <b>局域网代理</b>
            <small>${(rs?.lan_proxy ?? s.allowLan) ? '已开启' : '已关闭'}</small>
          </div>
          <button type="button" class="m3-switch" role="switch" aria-checked="${(rs?.lan_proxy ?? s.allowLan) ? 'true' : 'false'}" aria-label="局域网代理开关" data-switch="lan_proxy" data-next="${(rs?.lan_proxy ?? s.allowLan) ? '0' : '1'}"></button>
        </div>
      </section>

      <section class="card span-3 bento-mid">
        <div class="card-head">
          ${glyph('profiles')}
          <span>配置</span>
          <div class="card-head-end">
            <button type="button" class="icon-btn" style="width:28px;height:28px" data-action="update-sub" aria-label="更新订阅" title="拉取最新订阅">${glyph('sync')}</button>
            <button type="button" class="icon-btn" style="width:28px;height:28px" data-nav="profiles" aria-label="查看配置详情">${glyph('chevronForward')}</button>
          </div>
        </div>
        <div>
          <div style="font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(subName)}</div>
          <div class="profile-sub-row">
            <span>更新于 ${escapeHtml(subUpdated)}</span>
            <span>远程</span>
          </div>
        </div>
        <div class="profile-stats">
          <div class="profile-stat"><b>${groups.length}</b><small>策略组</small></div>
          <div class="profile-stat"><b>${nodes.length}</b><small>代理</small></div>
          <div class="profile-stat"><b>${s.rules.length}</b><small>规则</small></div>
        </div>
      </section>

      <section class="card span-3 bento-mid">
        <div class="card-head">
          ${glyph('radar')}
          <span>服务状态</span>
          <span class="chip ${failCount === 0 ? 'ok' : 'warn'}">${failCount === 0 ? '全部正常' : `${failCount} 项异常`}</span>
          <div class="card-head-end">
            <button type="button" class="icon-btn" style="width:28px;height:28px" data-action="probe-services" aria-label="重新测速" title="探测海外服务延迟">${glyph('bolt')}</button>
          </div>
        </div>
        <div class="service-grid">
          ${s.services
            .map(
              (sv) => `<div class="service-tile" title="${escapeHtml(sv.name)}">
                <span class="service-tile-ico">${SERVICE_ICONS[sv.id] || ''}<i class="service-dot ${sv.ok ? 'ok' : ''}"></i></span>
                <span class="service-ms ${sv.ok ? '' : 'fail'}">${s.probingServices ? '检测中' : sv.ok ? `${sv.ms} ms` : '超时'}</span>
              </div>`,
            )
            .join('')}
        </div>
      </section>

      <section class="card span-3 bento-mid">
        <div class="card-head">
          ${glyph('memory')}
          <span>内存信息</span>
          <div class="card-head-end">
            <button type="button" class="icon-btn" style="width:28px;height:28px" data-nav="tools" aria-label="系统详情">${glyph('chevronForward')}</button>
          </div>
        </div>
        <div class="mid-big"><span id="mem-total-used">${sysUsedMb.toFixed(1)}</span><small>MB</small></div>
        <div class="mem-bar" aria-label="内存占用分布">
          <div class="mem-seg-sys" id="mem-bar-sys" style="width:${sysOtherPct.toFixed(1)}%"></div>
          <div class="mem-seg-core" id="mem-bar-core" style="width:${Math.max(2, corePct).toFixed(1)}%"></div>
        </div>
        <div class="mem-legend">
          <span><i style="background:var(--primary)"></i>系统 <b id="mem-sys-val">${Math.max(0, sysUsedMb - coreMb).toFixed(0)} MB</b></span>
          <span><i style="background:color-mix(in srgb,var(--primary) 42%,var(--on-surface))"></i>内核 <b id="mem-core-val">${coreMb.toFixed(1)} MB</b></span>
        </div>
      </section>

      <!-- Row 4: Live Connections Table (8) + Proxy Groups (4) -->
      <section class="card span-8 activity-card">
        <div class="tablist" role="tablist" aria-label="连接与请求标签">
          <button type="button" class="tab-btn" role="tab" aria-selected="${s.activityTab === 'live'}" data-act-tab="live">
            <b id="tab-live-count">${s.connections.length}</b><span>实时连接</span>
          </button>
          <button type="button" class="tab-btn" role="tab" aria-selected="${s.activityTab === 'recent'}" data-act-tab="recent">
            <b id="tab-recent-count">${s.recentRequests.length}</b><span>最近请求</span>
          </button>
          <button type="button" class="tab-btn" role="tab" aria-selected="${s.activityTab === 'dns'}" data-act-tab="dns">
            <b id="tab-dns-count">${s.dnsQueries.length}</b><span>DNS查询</span>
          </button>
        </div>
        <div tabindex="0" role="region" aria-label="活动连接表格" class="table-wrapper">
          <table class="data-table">
            <thead id="dash-table-head">
              ${s.activityTab === 'dns'
                ? '<tr><th>时间</th><th>域名</th><th>详情</th></tr>'
                : '<tr><th>来源</th><th>目标</th><th>协议</th><th>出口</th><th>下载</th><th>上传</th><th>时长</th></tr>'}
            </thead>
            <tbody id="dash-table-body">
              ${s.activityTab === 'live'
                ? renderConnectionsTableRows(s.connections)
                : s.activityTab === 'recent'
                  ? renderConnectionsTableRows(s.recentRequests)
                  : renderDnsRows(store)}
            </tbody>
          </table>
        </div>
      </section>

      <section class="card span-4 activity-card">
        <div class="card-head">
          ${glyph('nodeGroup')}
          <span>策略组</span>
          <span class="chip">${groups.length}</span>
          <div class="card-head-end">
            <button type="button" class="icon-btn" style="width:28px;height:28px" data-nav="proxies" aria-label="管理全部代理">${glyph('chevronForward')}</button>
          </div>
        </div>
        <div class="group-list">
          ${groups.length
            ? groups
                .map((g) => {
                  const selected = g.now || '—';
                  const nodeInfo = s.proxies[selected];
                  const lastDelay = nodeInfo?.history?.at(-1)?.delay ?? 0;
                  return `<button type="button" class="group-row" data-nav="proxies">
                    <div class="group-avatar">${escapeHtml(g.name.slice(0, 1).toUpperCase())}</div>
                    <div class="group-info">
                      <b>${escapeHtml(g.name)}</b>
                      <small>${escapeHtml(selected)}</small>
                    </div>
                    ${lastDelay > 0 ? `<span class="chip ok">${lastDelay} ms</span>` : `<span class="chip">${escapeHtml(g.type)}</span>`}
                  </button>`;
                })
                .join('')
            : '<div class="empty-state">未获取到策略组（请确认核心已启动）</div>'}
        </div>
      </section>
    </div>
  `;
}

export function renderProxies(store: Store): string {
  const s = store.state;
  const groups = store.getSelectableGroups();
  if (!groups.length) {
    return `<div class="card"><div class="empty-state">暂无策略组数据，请确认核心 API（${escapeHtml(store.clash.baseUrl)}）已连接。</div></div>`;
  }
  return `
    <div class="section-stack">
      ${groups
        .map(
          (g) => `<section class="card">
            <div class="card-head">
              ${glyph('nodeGroup')}
              <span style="font-size:16px;color:var(--on-surface)">${escapeHtml(g.name)}</span>
              <span class="chip">${escapeHtml(g.type)}</span>
              <span class="chip primary">当前：${escapeHtml(g.now || '—')}</span>
              <div class="card-head-end">
                <button type="button" class="pill-btn" data-test-group="${escapeHtml(g.name)}">
                  ${glyph('bolt')}<span>测速</span>
                </button>
              </div>
            </div>
            <div class="node-grid">
              ${(g.all || [])
                .map((name) => {
                  const item = s.proxies[name];
                  const delay = item?.history?.at(-1)?.delay ?? 0;
                  const testing = s.proxyTesting[name];
                  const delayCls = delay <= 0 ? '' : delay < 260 ? 'delay-good' : delay < 600 ? 'delay-mid' : 'delay-bad';
                  return `<button type="button" class="node-card ${g.now === name ? 'selected' : ''}" data-select-group="${escapeHtml(g.name)}" data-select-node="${escapeHtml(name)}">
                    <div class="node-card-top">
                      <span class="node-card-name" title="${escapeHtml(name)}">${escapeHtml(name)}</span>
                      ${g.now === name ? '<span class="chip ok">已选</span>' : ''}
                    </div>
                    <div class="node-card-meta">
                      <span>${escapeHtml(item?.type || 'Proxy')}${item?.udp ? ' · UDP' : ''}</span>
                      <span class="${delayCls}">${testing ? '测速中...' : delay > 0 ? `${delay} ms` : '点击切换'}</span>
                    </div>
                  </button>`;
                })
                .join('')}
            </div>
          </section>`,
        )
        .join('')}
    </div>
  `;
}

export function renderProfiles(store: Store): string {
  const s = store.state;
  const rs = s.routerStatus;
  const sub = rs?.subscription;
  const customRules = rs?.custom_rules ?? [];
  const q = s.ruleSearch.trim().toLowerCase();
  const filteredRules = q
    ? s.rules.filter(
        (r) => r.payload.toLowerCase().includes(q) || r.type.toLowerCase().includes(q) || r.proxy.toLowerCase().includes(q),
      )
    : s.rules;

  return `
    <div class="section-stack">
      <section class="card">
        <div class="card-head">
          ${glyph('profiles')}
          <span style="font-size:16px;color:var(--on-surface)">当前生效订阅</span>
          <div class="card-head-end">
            <button type="button" class="pill-btn" data-action="edit-sub">${glyph('edit')}<span>编辑链接</span></button>
            <button type="button" class="pill-btn primary" data-action="update-sub">
              ${glyph('sync')}<span>${s.subUpdating ? '更新中...' : '立即拉取更新'}</span>
            </button>
          </div>
        </div>
        <div class="setting-row">
          <div>
            <b>${escapeHtml(sub?.name || '未命名订阅')}</b>
            <small class="mono">${escapeHtml(sub?.url || '由 OpenWrt FlClash 管理')}</small>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${sub?.used ? `<span class="chip">已用 ${escapeHtml(sub.used)}</span>` : ''}
            <span class="chip">更新于 ${escapeHtml(sub?.update ? formatTimeAgo(sub.update) : '本地缓存')}</span>
            <span class="chip ok">共 ${s.rules.length} 条生效规则</span>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          ${glyph('rules')}
          <span style="font-size:16px;color:var(--on-surface)">路由器置顶自定义规则（Mixin）</span>
          <span class="chip">${customRules.length} 条</span>
          <div class="card-head-end">
            <button type="button" class="pill-btn primary" data-action="add-rule">${glyph('plus')}<span>新增置顶规则</span></button>
          </div>
        </div>
        ${customRules.length
          ? `<div class="setting-list">
              ${customRules
                .map(
                  (r, i) => `<div class="setting-row">
                    <div>
                      <b class="mono">${escapeHtml(r.type)}, ${escapeHtml(r.matcher)}</b>
                      <small>目标策略：${escapeHtml(r.node)}</small>
                    </div>
                    <button type="button" class="icon-btn" data-del-rule="${i}" aria-label="删除规则">${glyph('trash')}</button>
                  </div>`,
                )
                .join('')}
            </div>`
          : '<div class="empty-state" style="padding:20px">暂无路由器本地置顶规则（默认 100% 纯净使用云端 3x-ui 订阅规则）</div>'}
      </section>

      <section class="card">
        <div class="toolbar">
          <div class="card-head" style="margin-right:auto">${glyph('split')}<span style="font-size:16px;color:var(--on-surface)">生效分流规则列表</span><span class="chip">${filteredRules.length}</span></div>
          <div class="search-box">
            ${glyph('search')}
            <input type="search" placeholder="搜索规则（如 google / ai / cn）..." value="${escapeHtml(s.ruleSearch)}" data-rule-search aria-label="搜索规则">
          </div>
        </div>
        <div tabindex="0" role="region" aria-label="生效规则列表" class="table-wrapper tall">
          <table class="data-table">
            <thead><tr><th>#</th><th>类型</th><th>匹配项</th><th>策略</th><th>命中次数</th></tr></thead>
            <tbody>
              ${filteredRules.length
                ? filteredRules
                    .map(
                      (r, i) => `<tr>
                        <td data-label="#">${i + 1}</td>
                        <td data-label="类型" class="mono">${escapeHtml(r.type)}</td>
                        <td data-label="匹配项" class="mono">${escapeHtml(r.payload || '—')}</td>
                        <td data-label="策略"><span class="chip ${r.proxy === 'DIRECT' ? '' : 'primary'}">${escapeHtml(r.proxy)}</span></td>
                        <td data-label="命中次数">${r.extra?.hitCount ?? 0}</td>
                      </tr>`,
                    )
                    .join('')
                : '<tr><td colspan="5" class="empty-state">无匹配规则</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

export function renderRequests(store: Store): string {
  const s = store.state;
  const q = s.requestSearch.trim().toLowerCase();
  const filter = (list: ClashConnection[]) =>
    q ? list.filter((c) => connTarget(c).toLowerCase().includes(q) || connChain(c).toLowerCase().includes(q) || (c.metadata.sourceIP || '').includes(q)) : list;
  const live = filter(s.connections);
  const recent = filter(s.recentRequests);

  return `
    <div class="section-stack">
      <section class="card">
        <div class="toolbar">
          <div class="tablist" role="tablist" aria-label="请求视图标签">
            <button type="button" class="tab-btn" role="tab" aria-selected="${s.activityTab === 'live'}" data-act-tab="live">
              <b id="req-live-count">${s.connections.length}</b><span>实时连接</span>
            </button>
            <button type="button" class="tab-btn" role="tab" aria-selected="${s.activityTab === 'recent'}" data-act-tab="recent">
              <b id="req-recent-count">${s.recentRequests.length}</b><span>最近请求</span>
            </button>
            <button type="button" class="tab-btn" role="tab" aria-selected="${s.activityTab === 'dns'}" data-act-tab="dns">
              <b id="req-dns-count">${s.dnsQueries.length}</b><span>DNS / 日志</span>
            </button>
          </div>
          <div class="search-box" style="margin-left:auto">
            ${glyph('search')}
            <input type="search" placeholder="过滤域名、来源 IP 或节点..." value="${escapeHtml(s.requestSearch)}" data-req-search aria-label="过滤请求">
          </div>
          <button type="button" class="pill-btn" data-action="close-all-conns">${glyph('trash')}<span>断开全部</span></button>
        </div>

        <div tabindex="0" role="region" aria-label="详细请求表" class="table-wrapper tall">
          <table class="data-table">
            <thead>
              ${s.activityTab === 'dns'
                ? '<tr><th>时间</th><th>域名</th><th>详情</th></tr>'
                : '<tr><th>来源</th><th>目标</th><th>协议</th><th>出口</th><th>下载</th><th>上传</th><th>时长</th><th>操作</th></tr>'}
            </thead>
            <tbody id="req-table-body">
              ${s.activityTab === 'live'
                ? renderConnectionsTableRows(live, true)
                : s.activityTab === 'recent'
                  ? renderConnectionsTableRows(recent, false)
                  : renderDnsRows(store)}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

export function renderTraffic(store: Store): string {
  const s = store.state;
  const up = formatSpeed(s.upBps);
  const down = formatSpeed(s.downBps);
  const upSpark = buildSparklinePath(s.upHistory, 400, 96);
  const downSpark = buildSparklinePath(s.downHistory, 400, 96);

  // Aggregate by host across recent+live connections
  const byHost = new Map<string, { dl: number; ul: number; chain: string; count: number }>();
  for (const c of [...s.connections, ...s.recentRequests]) {
    const h = c.metadata.host || c.metadata.destinationIP || 'unknown';
    const cur = byHost.get(h) || { dl: 0, ul: 0, chain: connChain(c), count: 0 };
    cur.dl = Math.max(cur.dl, c.download);
    cur.ul = Math.max(cur.ul, c.upload);
    cur.count++;
    byHost.set(h, cur);
  }
  const topHosts = [...byHost.entries()]
    .sort((a, b) => b[1].dl + b[1].ul - (a[1].dl + a[1].ul))
    .slice(0, 15);

  return `
    <div class="bento">
      <section class="card span-6 speed-card up" style="min-height:220px">
        <svg class="sparkline" style="height:96px" viewBox="0 0 400 96" preserveAspectRatio="none" aria-hidden="true">
          <path class="fill" id="spark-up-fill" d="${upSpark.fill}"/>
          <path class="line" id="spark-up-line" d="${upSpark.line}"/>
        </svg>
        <div class="card-head">${glyph('arrowUp')}<span>实时上传</span><span class="speed-peak">峰值 <span id="peak-up">${formatSpeed(s.peakUpBps).full}</span></span></div>
        <div class="speed-val"><span id="val-up-num">${up.num}</span><small id="val-up-unit">${up.unit}</small></div>
        <div class="speed-total">本次会话累计上传 <b id="total-up">${formatBytes(s.uploadTotal).full}</b></div>
      </section>

      <section class="card span-6 speed-card down" style="min-height:220px">
        <svg class="sparkline" style="height:96px" viewBox="0 0 400 96" preserveAspectRatio="none" aria-hidden="true">
          <path class="fill" id="spark-down-fill" d="${downSpark.fill}"/>
          <path class="line" id="spark-down-line" d="${downSpark.line}"/>
        </svg>
        <div class="card-head">${glyph('arrowDown')}<span>实时下载</span><span class="speed-peak">峰值 <span id="peak-down">${formatSpeed(s.peakDownBps).full}</span></span></div>
        <div class="speed-val"><span id="val-down-num">${down.num}</span><small id="val-down-unit">${down.unit}</small></div>
        <div class="speed-total">本次会话累计下载 <b id="total-down">${formatBytes(s.downloadTotal).full}</b></div>
      </section>

      <section class="card span-12">
        <div class="card-head">${glyph('traffic')}<span style="font-size:16px;color:var(--on-surface)">热门目标流量排行</span></div>
        <div tabindex="0" role="region" aria-label="热门目标流量" class="table-wrapper">
          <table class="data-table">
            <thead><tr><th>目标域名 / IP</th><th>出口策略</th><th>下载流量</th><th>上传流量</th><th>总计</th></tr></thead>
            <tbody>
              ${topHosts.length
                ? topHosts
                    .map(
                      ([h, v]) => `<tr>
                        <td data-label="目标" class="mono">${escapeHtml(h)}</td>
                        <td data-label="出口"><span class="chip ${v.chain === 'DIRECT' ? '' : 'primary'}">${escapeHtml(v.chain)}</span></td>
                        <td data-label="下载">${formatBytes(v.dl).full}</td>
                        <td data-label="上传">${formatBytes(v.ul).full}</td>
                        <td data-label="总计"><b>${formatBytes(v.dl + v.ul).full}</b></td>
                      </tr>`,
                    )
                    .join('')
                : '<tr><td colspan="5" class="empty-state">暂无流量记录</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  `;
}

export function renderTools(store: Store): string {
  const s = store.state;
  const rs = s.routerStatus;
  const reserved = rs?.reserved_ips ?? [];
  const customBypass = reserved.filter(
    (ip) => !/^(0\.|10\.|100\.64\.|127\.|169\.254\.|172\.16\.|192\.168\.|224\.|240\.)/.test(ip),
  );

  return `
    <div class="section-stack">
      <section class="card">
        <div class="card-head">${glyph('tools')}<span style="font-size:16px;color:var(--on-surface)">OpenWrt 路由器核心控制</span></div>
        <div class="setting-list">
          <div class="setting-row">
            <div>
              <b>当前运行内核</b>
              <small>${escapeHtml(rs?.core_name || 'Mihomo / Concord')} · ${escapeHtml(rs?.core_version || s.coreVersion || '未知')}（PID ${rs?.pid || '—'}）</small>
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="pill-btn" data-action="restart-router">${glyph('sync')}<span>重启 FlClash 服务</span></button>
              <button type="button" class="pill-btn" data-action="api-config">核心接口设置</button>
            </div>
          </div>

          <div class="setting-row">
            <div>
              <b>DNS 解析模式</b>
              <small>推荐 Fake-IP（零 DNS 泄漏、秒开海外页面、精准分流）</small>
            </div>
            <select class="field-select" data-select-switch="dns_mode" aria-label="DNS 解析模式">
              <option value="fake-ip" ${(rs?.dns_mode || 'fake-ip') === 'fake-ip' ? 'selected' : ''}>Fake-IP（推荐）</option>
              <option value="redir-host" ${rs?.dns_mode === 'redir-host' ? 'selected' : ''}>Redir-Host</option>
            </select>
          </div>

          <div class="setting-row">
            <div>
              <b>TCP 透明代理模式</b>
              <small>Redirect 性能最高；TUN 模式纯虚拟网卡统一接管</small>
            </div>
            <select class="field-select" data-select-switch="tcp_mode" aria-label="TCP 透明代理模式">
              <option value="redirect" ${(rs?.tcp_mode || 'redirect') === 'redirect' ? 'selected' : ''}>Redirect（推荐）</option>
              <option value="tun" ${rs?.tcp_mode === 'tun' ? 'selected' : ''}>TUN（纯虚拟网卡）</option>
              <option value="tproxy" ${rs?.tcp_mode === 'tproxy' ? 'selected' : ''}>TProxy</option>
            </select>
          </div>

          <div class="setting-row">
            <div>
              <b>IPv6 代理与解析</b>
              <small>跨境电商强烈建议保持关闭，防止本地 IPv6 泄漏</small>
            </div>
            <button type="button" class="m3-switch" role="switch" aria-checked="${rs?.ipv6 ? 'true' : 'false'}" aria-label="IPv6 开关" data-switch="ipv6" data-next="${rs?.ipv6 ? '0' : '1'}"></button>
          </div>

          <div class="setting-row">
            <div>
              <b>开机延迟启动</b>
              <small>路由器断电重启后等待 WAN 口就绪再拉起代理，防止抢跑失败</small>
            </div>
            <select class="field-select" data-select-switch="start_delay" aria-label="开机延迟启动">
              ${[0, 3, 5, 10, 15].map((sec) => `<option value="${sec}" ${(rs?.start_delay ?? 5) === sec ? 'selected' : ''}>${sec === 0 ? '不延迟' : `${sec} 秒${sec === 5 ? '（推荐）' : ''}`}</option>`).join('')}
            </select>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-head">${glyph('vpn')}<span style="font-size:16px;color:var(--on-surface)">防火墙服务器直连白名单（防双开冲突）</span></div>
        <small style="color:var(--on-surface-variant)">每次保存/更新订阅时会自动提取节点 IPv4 加入放行；点击标签上的 × 可移除。</small>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:4px">
          ${customBypass.length
            ? customBypass
                .map(
                  (ip) => `<span class="chip primary mono" style="padding-right:6px">${escapeHtml(ip)}
                    <button type="button" data-del-bypass="${escapeHtml(ip)}" aria-label="移除 ${escapeHtml(ip)}" style="display:inline-grid;place-items:center;width:16px;height:16px;border-radius:50%;color:inherit">×</button>
                  </span>`,
                )
                .join('')
            : '<span class="chip">暂无额外服务器 IP</span>'}
        </div>
        <form id="bypass-ip-form" class="toolbar" style="margin-top:6px">
          <input class="field-input mono" name="ip" placeholder="添加服务器 IP，例如 1.2.3.4/32" style="min-width:240px" required>
          <button type="submit" class="pill-btn primary">${glyph('plus')}<span>加入放行白名单</span></button>
        </form>
      </section>

      <section class="card">
        <div class="toolbar">
          <div class="tablist" role="tablist" aria-label="运行日志类型">
            <button type="button" class="tab-btn" role="tab" aria-selected="${s.logTab === 'app'}" data-log-tab="app">服务启动日志</button>
            <button type="button" class="tab-btn" role="tab" aria-selected="${s.logTab === 'core'}" data-log-tab="core">Concord 内核日志</button>
          </div>
          <button type="button" class="pill-btn" style="margin-left:auto" data-action="load-logs">
            ${glyph('sync')}<span>${s.loadingLogs ? '读取中...' : '刷新日志'}</span>
          </button>
        </div>
        <pre class="log-box mono">${escapeHtml(
          s.routerLogs
            ? (s.logTab === 'app' ? s.routerLogs.app : s.routerLogs.core) || '（当前日志为空）'
            : '点击右上角「刷新日志」直接查看路由器实时启动与内核日志',
        )}</pre>
      </section>
    </div>
  `;
}

/** Fast targeted DOM updates for high-frequency WS streams (zero flicker, preserves scroll & focus) */
export function patchFastMetrics(store: Store): void {
  const s = store.state;
  const up = formatSpeed(s.upBps);
  const down = formatSpeed(s.downBps);

  const setText = (id: string, val: string) => {
    const el = document.getElementById(id);
    if (el && el.textContent !== val) el.textContent = val;
  };

  setText('val-up-num', up.num);
  setText('val-up-unit', up.unit);
  setText('val-down-num', down.num);
  setText('val-down-unit', down.unit);
  setText('peak-up', formatSpeed(s.peakUpBps).full);
  setText('peak-down', formatSpeed(s.peakDownBps).full);
  setText('total-up', formatBytes(s.uploadTotal).full);
  setText('total-down', formatBytes(s.downloadTotal).full);

  const isTraffic = s.page === 'traffic';
  const w = isTraffic ? 400 : 200;
  const h = isTraffic ? 96 : 54;
  const upSpark = buildSparklinePath(s.upHistory, w, h);
  const downSpark = buildSparklinePath(s.downHistory, w, h);
  document.getElementById('spark-up-fill')?.setAttribute('d', upSpark.fill);
  document.getElementById('spark-up-line')?.setAttribute('d', upSpark.line);
  document.getElementById('spark-down-fill')?.setAttribute('d', downSpark.fill);
  document.getElementById('spark-down-line')?.setAttribute('d', downSpark.line);

  const rs = s.routerStatus;
  if (rs?.running) {
    setText('hero-uptime', formatDuration(rs.uptime_sec));
  }

  const coreMb = rs?.memory.core_rss_kb
    ? rs.memory.core_rss_kb / 1024
    : s.coreMemBytes / (1024 * 1024);
  const sysUsedMb = rs?.memory.sys_used_kb ? rs.memory.sys_used_kb / 1024 : coreMb;
  const sysTotalMb = rs?.memory.sys_total_kb ? rs.memory.sys_total_kb / 1024 : Math.max(256, coreMb * 3);
  setText('mem-total-used', sysUsedMb.toFixed(1));
  setText('mem-sys-val', `${Math.max(0, sysUsedMb - coreMb).toFixed(0)} MB`);
  setText('mem-core-val', `${coreMb.toFixed(1)} MB`);
  const corePct = Math.min(100, (coreMb / Math.max(1, sysTotalMb)) * 100);
  const sysPct = Math.min(100 - corePct, (Math.max(0, sysUsedMb - coreMb) / Math.max(1, sysTotalMb)) * 100);
  const barSys = document.getElementById('mem-bar-sys');
  const barCore = document.getElementById('mem-bar-core');
  if (barSys) barSys.style.width = `${sysPct.toFixed(1)}%`;
  if (barCore) barCore.style.width = `${Math.max(2, corePct).toFixed(1)}%`;

  setText('tab-live-count', String(s.connections.length));
  setText('tab-recent-count', String(s.recentRequests.length));
  setText('tab-dns-count', String(s.dnsQueries.length));
  setText('req-live-count', String(s.connections.length));
  setText('req-recent-count', String(s.recentRequests.length));
  setText('req-dns-count', String(s.dnsQueries.length));

  const dashBody = document.getElementById('dash-table-body');
  if (dashBody && s.page === 'dashboard') {
    dashBody.innerHTML =
      s.activityTab === 'live'
        ? renderConnectionsTableRows(s.connections)
        : s.activityTab === 'recent'
          ? renderConnectionsTableRows(s.recentRequests)
          : renderDnsRows(store);
  }

  const reqBody = document.getElementById('req-table-body');
  if (reqBody && s.page === 'requests') {
    const q = s.requestSearch.trim().toLowerCase();
    const filter = (list: ClashConnection[]) =>
      q ? list.filter((c) => connTarget(c).toLowerCase().includes(q) || connChain(c).toLowerCase().includes(q) || (c.metadata.sourceIP || '').includes(q)) : list;
    reqBody.innerHTML =
      s.activityTab === 'live'
        ? renderConnectionsTableRows(filter(s.connections), true)
        : s.activityTab === 'recent'
          ? renderConnectionsTableRows(filter(s.recentRequests), false)
          : renderDnsRows(store);
  }
}
