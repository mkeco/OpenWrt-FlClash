import { glyph } from './icons';
import type { Store } from './store';
import { escapeHtml, showToast } from './utils';

const ACCENTS: Array<{ id: string; label: string; color: string }> = [
  { id: 'vermilion', label: '朱红', color: '#ff504e' },
  { id: 'blue', label: '晴蓝', color: '#2f83ff' },
  { id: 'purple', label: '丁香', color: '#d43be9' },
  { id: 'pink', label: '绯红', color: '#ff4962' },
  { id: 'orange', label: '琥珀', color: '#ff9a49' },
  { id: 'yellow', label: '流金', color: '#e0b300' },
  { id: 'green', label: '翠绿', color: '#3fd060' },
  { id: 'graphite', label: '石墨', color: '#8e8e93' },
];

const STYLES: Array<{ id: string; label: string }> = [
  { id: 'vivid', label: '鲜明' },
  { id: 'tinted', label: '着色' },
  { id: 'soft', label: '柔和' },
  { id: 'monochrome', label: '极简黑灰' },
];

function attachLightDismissFallback(dialog: HTMLDialogElement): void {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const outside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
  dialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && outside(e)) dialog.close();
  });
}

function openNativeModal(id: string, title: string, bodyHtml: string, onMount: (dlg: HTMLDialogElement) => void): void {
  let dlg = document.getElementById(id) as HTMLDialogElement | null;
  if (dlg) dlg.remove();
  dlg = document.createElement('dialog');
  dlg.id = id;
  dlg.setAttribute('closedby', 'any');
  dlg.setAttribute('aria-labelledby', `${id}-title`);
  dlg.innerHTML = `
    <div class="dialog-box">
      <div class="dialog-head">
        <h2 id="${id}-title">${escapeHtml(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="关闭">${glyph('close')}</button>
      </div>
      ${bodyHtml}
    </div>
  `;
  document.body.appendChild(dlg);
  attachLightDismissFallback(dlg);

  dlg.querySelector('[data-close]')?.addEventListener('click', () => dlg?.close());
  dlg.addEventListener('close', () => {
    if (dlg) dlg.returnValue = '';
    dlg?.remove();
  });

  onMount(dlg);
  dlg.showModal();
}

export function openThemeDialog(): void {
  const curAccent = document.documentElement.dataset.accent || 'vermilion';
  const curStyle = document.documentElement.dataset.style || 'vivid';
  const curScheme = localStorage.getItem('flclash-color-scheme') || 'system';

  const body = `
    <div class="setting-list">
      <div>
        <small style="color:var(--on-surface-variant);display:block;margin-bottom:8px;font-weight:600">外观模式</small>
        <div class="mode-segs" id="scheme-segs">
          <button type="button" class="seg-btn ${curScheme === 'system' ? 'active' : ''}" data-scheme="system">跟随系统</button>
          <button type="button" class="seg-btn ${curScheme === 'dark' ? 'active' : ''}" data-scheme="dark">深色</button>
          <button type="button" class="seg-btn ${curScheme === 'light' ? 'active' : ''}" data-scheme="light">浅色</button>
        </div>
      </div>
      <div>
        <small style="color:var(--on-surface-variant);display:block;margin-bottom:8px;font-weight:600">主题色（FlClash 官方色板）</small>
        <div class="swatch-grid">
          ${ACCENTS.map(
            (a) => `<button type="button" class="swatch-btn ${curAccent === a.id ? 'active' : ''}" data-accent-pick="${a.id}">
              <span class="swatch-dot" style="background:${a.color}"></span><span>${a.label}</span>
            </button>`,
          ).join('')}
        </div>
      </div>
      <div>
        <small style="color:var(--on-surface-variant);display:block;margin-bottom:8px;font-weight:600">风格质感</small>
        <div class="swatch-grid">
          ${STYLES.map(
            (s) => `<button type="button" class="swatch-btn ${curStyle === s.id ? 'active' : ''}" data-style-pick="${s.id}" style="justify-content:center">${s.label}</button>`,
          ).join('')}
        </div>
      </div>
    </div>
  `;

  openNativeModal('fl-theme-dlg', '外观与主题', body, (dlg) => {
    dlg.addEventListener('click', (e) => {
      const target = (e.target as HTMLElement).closest('button');
      if (!target) return;
      const scheme = target.dataset.scheme;
      if (scheme) {
        const meta = document.querySelector('meta[name="color-scheme"]');
        if (scheme === 'system') {
          localStorage.removeItem('flclash-color-scheme');
          if (meta) meta.setAttribute('content', 'light dark');
        } else {
          localStorage.setItem('flclash-color-scheme', scheme);
          if (meta) meta.setAttribute('content', scheme);
        }
        dlg.querySelectorAll('[data-scheme]').forEach((b) => b.classList.toggle('active', b === target));
      }
      const accent = target.dataset.accentPick;
      if (accent) {
        document.documentElement.dataset.accent = accent;
        localStorage.setItem('flclash-accent', accent);
        dlg.querySelectorAll('[data-accent-pick]').forEach((b) => b.classList.toggle('active', b === target));
      }
      const style = target.dataset.stylePick;
      if (style) {
        document.documentElement.dataset.style = style;
        localStorage.setItem('flclash-style', style);
        dlg.querySelectorAll('[data-style-pick]').forEach((b) => b.classList.toggle('active', b === target));
      }
    });
  });
}

export function openSubscriptionDialog(store: Store): void {
  const sub = store.state.routerStatus?.subscription;
  const body = `
    <form id="sub-form" class="setting-list">
      <label style="display:flex;flex-direction:column;gap:6px">
        <small style="color:var(--on-surface-variant);font-weight:600">订阅名称</small>
        <input class="field-input wide" name="name" value="${escapeHtml(sub?.name || '我的订阅')}" required autofocus>
      </label>
      <label style="display:flex;flex-direction:column;gap:6px">
        <small style="color:var(--on-surface-variant);font-weight:600">订阅链接（Clash / Mihomo YAML）</small>
        <input class="field-input wide mono" name="url" type="url" value="${escapeHtml(sub?.url || '')}" placeholder="http://..." required>
      </label>
      <div class="dialog-actions">
        <button type="button" class="pill-btn" data-cancel>取消</button>
        <button type="submit" class="pill-btn primary">保存并拉取更新</button>
      </div>
    </form>
  `;

  openNativeModal('fl-sub-dlg', '编辑订阅配置', body, (dlg) => {
    dlg.querySelector('[data-cancel]')?.addEventListener('click', () => dlg.close());
    dlg.querySelector('#sub-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!store.openwrt.available) {
        showToast('请在 OpenWrt LuCI 后台内打开以保存订阅', true);
        return;
      }
      const fd = new FormData(e.target as HTMLFormElement);
      const name = String(fd.get('name') || '').trim();
      const url = String(fd.get('url') || '').trim();
      dlg.close();
      showToast('正在保存并拉取订阅...');
      try {
        const res = await store.openwrt.saveSubscription(sub?.section || 'subscription', name, url);
        if (res.ok) {
          showToast('订阅已更新，路由器正在热重载');
          window.setTimeout(() => { store.refreshRouterStatus(); store.refreshClashStatic(); }, 3500);
        } else {
          showToast('订阅拉取失败，请检查地址', true);
        }
      } catch (err) {
        showToast(`保存失败: ${(err as Error).message}`, true);
      }
    });
  });
}

export function openAddRuleDialog(store: Store): void {
  const groups = ['PROXY', 'DIRECT', ...store.getSelectableGroups().map((g) => g.name).filter((n) => n !== 'PROXY')];
  const body = `
    <form id="rule-form" class="setting-list">
      <label style="display:flex;flex-direction:column;gap:6px">
        <small style="color:var(--on-surface-variant);font-weight:600">规则类型</small>
        <select class="field-select" name="type">
          <option value="DOMAIN-SUFFIX">DOMAIN-SUFFIX（域名后缀）</option>
          <option value="DOMAIN">DOMAIN（精确域名）</option>
          <option value="DOMAIN-KEYWORD">DOMAIN-KEYWORD（域名关键字）</option>
          <option value="GEOSITE">GEOSITE（规则集）</option>
          <option value="IP-CIDR">IP-CIDR（IP 网段）</option>
          <option value="GEOIP">GEOIP（地区 IP）</option>
        </select>
      </label>
      <label style="display:flex;flex-direction:column;gap:6px">
        <small style="color:var(--on-surface-variant);font-weight:600">匹配内容</small>
        <input class="field-input wide mono" name="matcher" placeholder="例如：example.com 或 1.2.3.4/32" required autofocus>
      </label>
      <label style="display:flex;flex-direction:column;gap:6px">
        <small style="color:var(--on-surface-variant);font-weight:600">目标策略</small>
        <select class="field-select" name="node">
          ${groups.map((g) => `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`).join('')}
        </select>
      </label>
      <div class="dialog-actions">
        <button type="button" class="pill-btn" data-cancel>取消</button>
        <button type="submit" class="pill-btn primary">添加置顶规则</button>
      </div>
    </form>
  `;

  openNativeModal('fl-rule-dlg', '添加路由器置顶规则', body, (dlg) => {
    dlg.querySelector('[data-cancel]')?.addEventListener('click', () => dlg.close());
    dlg.querySelector('#rule-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!store.openwrt.available) {
        showToast('请在 OpenWrt LuCI 后台内打开以写入规则', true);
        return;
      }
      const fd = new FormData(e.target as HTMLFormElement);
      const existing = store.state.routerStatus?.custom_rules ?? [];
      const next = [
        ...existing,
        {
          enabled: true,
          type: String(fd.get('type') || 'DOMAIN-SUFFIX'),
          matcher: String(fd.get('matcher') || '').trim(),
          node: String(fd.get('node') || 'PROXY'),
          no_resolve: String(fd.get('type')) === 'IP-CIDR',
        },
      ];
      dlg.close();
      try {
        await store.openwrt.saveRules(true, next);
        showToast('置顶规则已保存，路由器正在重载生效');
        window.setTimeout(() => { store.refreshRouterStatus(); store.refreshClashStatic(); }, 3500);
      } catch (err) {
        showToast(`写入失败: ${(err as Error).message}`, true);
      }
    });
  });
}

export function openApiConfigDialog(store: Store): void {
  const body = `
    <form id="api-form" class="setting-list">
      <label style="display:flex;flex-direction:column;gap:6px">
        <small style="color:var(--on-surface-variant);font-weight:600">核心 REST API 地址</small>
        <input class="field-input wide mono" name="base" value="${escapeHtml(store.clash.baseUrl)}" placeholder="http://192.168.1.1:9090" required autofocus>
      </label>
      <label style="display:flex;flex-direction:column;gap:6px">
        <small style="color:var(--on-surface-variant);font-weight:600">API 密钥（Secret）</small>
        <input class="field-input wide mono" name="secret" type="password" value="${escapeHtml(store.clash.secret)}" placeholder="输入 API 密钥">
      </label>
      <div class="dialog-actions">
        <button type="button" class="pill-btn" data-cancel>取消</button>
        <button type="submit" class="pill-btn primary">连接</button>
      </div>
    </form>
  `;

  openNativeModal('fl-api-dlg', '核心接口连接设置', body, (dlg) => {
    dlg.querySelector('[data-cancel]')?.addEventListener('click', () => dlg.close());
    dlg.querySelector('#api-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target as HTMLFormElement);
      store.updateConnectionConfig(String(fd.get('base') || '').trim(), String(fd.get('secret') || '').trim());
      dlg.close();
      showToast('正在重新连接核心 API...');
    });
  });
}
