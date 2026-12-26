import './styles/palette.css';
import './styles/app.css';
import { openAddRuleDialog, openApiConfigDialog, openSubscriptionDialog, openThemeDialog } from './dialogs';
import { glyph } from './icons';
import { Store } from './store';
import type { HostInitPayload, NavPage, ProxyMode } from './api/types';
import { copyText, escapeHtml, showToast } from './utils';
import {
  patchFastMetrics,
  renderDashboard,
  renderProfiles,
  renderProxies,
  renderRequests,
  renderTools,
  renderTraffic,
} from './views';

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: keyof typeof import('./icons').GLYPHS }> = [
  { id: 'dashboard', label: '仪表盘', icon: 'dashboard' },
  { id: 'proxies', label: '代理', icon: 'proxies' },
  { id: 'profiles', label: '配置', icon: 'profiles' },
  { id: 'requests', label: '请求', icon: 'requests' },
  { id: 'traffic', label: '流量统计', icon: 'traffic' },
  { id: 'tools', label: '工具', icon: 'tools' },
];

const store = new Store();
const root = document.getElementById('app')!;

function currentTitle(page: NavPage): string {
  return NAV_ITEMS.find((n) => n.id === page)?.label ?? '仪表盘';
}

function renderView(): string {
  switch (store.state.page) {
    case 'dashboard': return renderDashboard(store);
    case 'proxies': return renderProxies(store);
    case 'profiles': return renderProfiles(store);
    case 'requests': return renderRequests(store);
    case 'traffic': return renderTraffic(store);
    case 'tools': return renderTools(store);
  }
}

function renderApp(): void {
  const s = store.state;
  const rs = s.routerStatus;
  const online = rs ? rs.running : s.apiConnected;
  const coreLabel = rs ? `${rs.core_name} ${rs.core_version}` : (s.coreVersion ? `Core ${s.coreVersion}` : '等待连接');

  const scrollEl = root.querySelector('.content');
  const prevScroll = scrollEl ? scrollEl.scrollTop : 0;

  root.innerHTML = `
    <div class="shell ${s.sidebarCollapsed ? 'collapsed' : ''}">
      <aside class="sidebar" aria-label="主导航">
        <div class="side-top">
          <div class="side-brand">
            <span class="side-brand-dot" aria-hidden="true"></span>
            <span>FlClash</span>
          </div>
          <button type="button" class="icon-btn" data-action="toggle-sidebar" aria-label="折叠侧边栏" title="折叠/展开侧边栏">
            ${glyph('sidebar')}
          </button>
        </div>
        <nav class="nav-list">
          ${NAV_ITEMS.map(
            (n) => `<button type="button" class="nav-item ${s.page === n.id ? 'active' : ''}" data-nav="${n.id}" aria-current="${s.page === n.id ? 'page' : 'false'}">
              ${glyph(n.icon, s.page === n.id ? 'filled' : '')}
              <span>${n.label}</span>
            </button>`,
          ).join('')}
        </nav>
        <div class="side-foot">
          <div class="side-core-pill ${online ? '' : 'off'}" title="${escapeHtml(coreLabel)}">
            <i></i><span>${escapeHtml(coreLabel)}</span>
          </div>
          <span style="padding-left:4px">${store.openwrt.available || new URLSearchParams(window.location.search).get('demo') === '1' ? 'OpenWrt LuCI 已直连' : '独立面板模式'}</span>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <h1 class="topbar-title">${currentTitle(s.page)}</h1>
          <div class="topbar-actions">
            ${s.embedded ? `<button type="button" class="surface-fab" data-action="open-standalone" aria-label="新标签全屏打开" title="新标签全屏打开">${glyph('expand')}</button>` : ''}
            <button type="button" class="status-fab ${online ? '' : 'offline'}" data-action="api-config" aria-label="核心连接状态" title="${online ? '核心在线（点击查看接口设置）' : '核心未连接（点击配置接口）'}">
              ${glyph('check')}
            </button>
            <button type="button" class="surface-fab" data-action="open-theme" aria-label="外观与主题" title="外观与主题色">
              ${glyph('edit')}
            </button>
          </div>
        </header>
        <main class="content">${renderView()}</main>
      </div>
    </div>
  `;

  const nextScroll = root.querySelector('.content');
  if (nextScroll && prevScroll > 0) nextScroll.scrollTop = prevScroll;
}

// Delegated interactions
root.addEventListener('click', async (ev) => {
  const el = (ev.target as HTMLElement).closest('button');
  if (!el) return;

  const nav = el.dataset.nav as NavPage | undefined;
  if (nav) {
    store.state.page = nav;
    renderApp();
    if (nav === 'tools' && store.openwrt.available && !store.state.routerLogs) {
      store.fetchRouterLogs();
    }
    return;
  }

  const logTab = el.dataset.logTab as 'app' | 'core' | undefined;
  if (logTab) {
    store.state.logTab = logTab;
    renderApp();
    if (store.openwrt.available && !store.state.routerLogs) {
      store.fetchRouterLogs();
    }
    return;
  }

  const delBypass = el.dataset.delBypass;
  if (delBypass) {
    if (!store.openwrt.available) return;
    const next = (store.state.routerStatus?.reserved_ips ?? []).filter((ip) => ip !== delBypass);
    try {
      await store.openwrt.saveReservedIps(next);
      showToast(`已移除 ${delBypass}，正在重载防火墙...`);
      window.setTimeout(() => store.refreshRouterStatus(), 3500);
    } catch (err) {
      showToast(`移除失败: ${(err as Error).message}`, true);
    }
    return;
  }

  const actTab = el.dataset.actTab as 'live' | 'recent' | 'dns' | undefined;
  if (actTab) {
    store.state.activityTab = actTab;
    renderApp();
    return;
  }

  const mode = el.dataset.mode as ProxyMode | undefined;
  if (mode) {
    store.state.mode = mode;
    renderApp();
    try {
      await store.clash.setMode(mode);
      if (store.openwrt.available) {
        store.openwrt.setSwitch('mode', mode).catch(() => {});
      }
      showToast(`已切换为 ${mode === 'rule' ? '规则' : mode === 'global' ? '全局' : '直连'} 模式`);
    } catch (err) {
      showToast(`切换失败: ${(err as Error).message}`, true);
    }
    return;
  }

  const swKey = el.dataset.switch;
  const swNext = el.dataset.next;
  if (swKey && swNext !== undefined) {
    if (!store.openwrt.available) {
      if (swKey === 'lan_proxy' || swKey === 'allow_lan') {
        try {
          await store.clash.setAllowLan(swNext === '1');
          store.state.allowLan = swNext === '1';
          renderApp();
          showToast('已更新局域网代理设置');
        } catch (err) {
          showToast(`更新失败: ${(err as Error).message}`, true);
        }
      } else {
        showToast('此路由器底层开关请在 OpenWrt LuCI 内操作', true);
      }
      return;
    }
    showToast('正在应用设置并重载路由器...');
    try {
      await store.openwrt.setSwitch(swKey, swNext);
      window.setTimeout(() => store.refreshRouterStatus(), 3500);
    } catch (err) {
      showToast(`应用失败: ${(err as Error).message}`, true);
    }
    return;
  }

  const copyVal = el.dataset.copy;
  if (copyVal) {
    await copyText(copyVal);
    showToast(`已复制 ${copyVal}`);
    return;
  }

  const selGroup = el.dataset.selectGroup;
  const selNode = el.dataset.selectNode;
  if (selGroup && selNode) {
    try {
      await store.clash.selectProxy(selGroup, selNode);
      await store.refreshClashStatic();
      showToast(`${selGroup} 已切换至 ${selNode}`);
    } catch (err) {
      showToast(`节点切换失败: ${(err as Error).message}`, true);
    }
    return;
  }

  const testGroup = el.dataset.testGroup;
  if (testGroup) {
    const group = store.state.proxies[testGroup];
    if (!group?.all?.length) return;
    showToast(`正在测试 ${testGroup} 延迟...`);
    await Promise.all(
      group.all.map(async (name) => {
        store.state.proxyTesting[name] = true;
        renderApp();
        try {
          await store.clash.testProxyDelay(name);
        } catch { /* timeout */ }
        store.state.proxyTesting[name] = false;
      }),
    );
    await store.refreshClashStatic();
    return;
  }

  const closeConn = el.dataset.closeConn;
  if (closeConn) {
    try {
      await store.clash.closeConnection(closeConn);
      showToast('连接已断开');
    } catch { /* noop */ }
    return;
  }

  const delRuleIdx = el.dataset.delRule;
  if (delRuleIdx !== undefined) {
    if (!store.openwrt.available) return;
    const idx = Number(delRuleIdx);
    const rules = (store.state.routerStatus?.custom_rules ?? []).filter((_, i) => i !== idx);
    try {
      await store.openwrt.saveRules(rules.length > 0, rules);
      showToast('规则已删除，正在重载...');
      window.setTimeout(() => { store.refreshRouterStatus(); store.refreshClashStatic(); }, 3500);
    } catch (err) {
      showToast(`删除失败: ${(err as Error).message}`, true);
    }
    return;
  }

  switch (el.dataset.action) {
    case 'toggle-sidebar':
      store.state.sidebarCollapsed = !store.state.sidebarCollapsed;
      localStorage.setItem('flclash-sidebar-collapsed', store.state.sidebarCollapsed ? '1' : '0');
      renderApp();
      break;
    case 'open-theme':
      openThemeDialog();
      break;
    case 'api-config':
      openApiConfigDialog(store);
      break;
    case 'open-standalone':
      window.parent.postMessage({ type: 'flclash:open-standalone' }, window.location.origin);
      break;
    case 'edit-sub':
      openSubscriptionDialog(store);
      break;
    case 'add-rule':
      openAddRuleDialog(store);
      break;
    case 'probe-services':
      store.probeServices();
      break;
    case 'close-all-conns':
      try {
        await store.clash.closeAllConnections();
        showToast('已断开全部连接');
      } catch (err) {
        showToast(`操作失败: ${(err as Error).message}`, true);
      }
      break;
    case 'update-sub':
      if (!store.openwrt.available) {
        showToast('更新订阅需要在 OpenWrt LuCI 内操作', true);
        break;
      }
      store.state.subUpdating = true;
      renderApp();
      showToast('正在从云端拉取最新订阅...');
      try {
        const r = await store.openwrt.updateSubscription(store.state.routerStatus?.subscription.section || 'subscription');
        showToast(r.ok ? '订阅更新成功，正在重载...' : '订阅拉取失败', !r.ok);
        window.setTimeout(() => { store.refreshRouterStatus(); store.refreshClashStatic(); }, 3500);
      } catch (err) {
        showToast(`更新失败: ${(err as Error).message}`, true);
      } finally {
        store.state.subUpdating = false;
        renderApp();
      }
      break;
    case 'toggle-power': {
      if (!store.openwrt.available) {
        showToast('启停路由器服务需要在 OpenWrt LuCI 内操作', true);
        break;
      }
      const next = !(store.state.routerStatus?.running ?? false);
      store.state.powerBusy = true;
      renderApp();
      showToast(next ? '正在启动 OpenWrt FlClash...' : '正在停止 OpenWrt FlClash...');
      try {
        await store.openwrt.toggle(next);
        window.setTimeout(async () => {
          await store.refreshRouterStatus();
          if (next) {
            store.startPolling();
          }
          store.state.powerBusy = false;
          renderApp();
        }, next ? 7000 : 2000);
      } catch (err) {
        store.state.powerBusy = false;
        renderApp();
        showToast(`操作失败: ${(err as Error).message}`, true);
      }
      break;
    }
    case 'load-logs':
      store.fetchRouterLogs();
      break;
    case 'restart-router':
      if (!store.openwrt.available) {
        showToast('重启服务需要在 OpenWrt LuCI 内操作', true);
        break;
      }
      showToast('正在重启 FlClash 服务...');
      try {
        await store.openwrt.restart();
        window.setTimeout(() => store.startPolling(), 7000);
      } catch (err) {
        showToast(`重启失败: ${(err as Error).message}`, true);
      }
      break;
  }
});

root.addEventListener('change', async (ev) => {
  const sel = (ev.target as HTMLElement).closest('select[data-select-switch]') as HTMLSelectElement | null;
  if (!sel) return;
  if (!store.openwrt.available) {
    showToast('此设置需在 OpenWrt LuCI 内修改', true);
    return;
  }
  showToast('正在保存并重载路由器...');
  try {
    await store.openwrt.setSwitch(sel.dataset.selectSwitch!, sel.value);
    window.setTimeout(() => store.refreshRouterStatus(), 4000);
  } catch (err) {
    showToast(`修改失败: ${(err as Error).message}`, true);
  }
});

root.addEventListener('input', (ev) => {
  const input = ev.target as HTMLInputElement;
  if (input.dataset.reqSearch !== undefined) {
    store.state.requestSearch = input.value;
    patchFastMetrics(store);
  } else if (input.dataset.ruleSearch !== undefined) {
    store.state.ruleSearch = input.value;
    renderApp();
    const nextInput = root.querySelector<HTMLInputElement>('input[data-rule-search]');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(nextInput.value.length, nextInput.value.length);
    }
  }
});

root.addEventListener('submit', async (ev) => {
  const form = ev.target as HTMLFormElement;
  if (form.id !== 'bypass-ip-form') return;
  ev.preventDefault();
  if (!store.openwrt.available) {
    showToast('请在 OpenWrt LuCI 内操作', true);
    return;
  }
  const fd = new FormData(form);
  let ip = String(fd.get('ip') || '').trim();
  if (!ip.includes('/')) ip += '/32';
  const list = [...new Set([...(store.state.routerStatus?.reserved_ips ?? []), ip])];
  try {
    await store.openwrt.saveReservedIps(list);
    showToast(`已将 ${ip} 加入防火墙直连白名单`);
    form.reset();
    window.setTimeout(() => store.refreshRouterStatus(), 3500);
  } catch (err) {
    showToast(`保存失败: ${(err as Error).message}`, true);
  }
});

// Listen for cross-tab color-scheme updates
window.addEventListener('storage', (ev) => {
  if (ev.key === 'flclash-color-scheme') {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', ev.newValue || 'light dark');
  }
});

// Handshake with OpenWrt LuCI host iframe
let hostInitialized = false;
window.addEventListener('message', (ev) => {
  if (ev.origin !== window.location.origin) return;
  if (ev.data?.type === 'flclash:init' && ev.data.payload) {
    hostInitialized = true;
    store.applyHostInit(ev.data.payload as HostInitPayload);
  }
});

store.subscribe(renderApp);
store.subscribeFast(() => patchFastMetrics(store));

renderApp();

if (window.parent !== window) {
  window.parent.postMessage({ type: 'flclash:ready' }, window.location.origin);
  // Fallback if opened inside a non-LuCI iframe
  window.setTimeout(() => {
    if (!hostInitialized) store.startPolling();
  }, 800);
} else {
  store.startPolling();
}
