import { ClashClient } from './api/clash';
import { OpenWrtClient } from './api/openwrt';
import type {
  ClashConnection,
  ClashLogEntry,
  ClashProxyItem,
  ClashRuleItem,
  ExitInfo,
  HostInitPayload,
  NavPage,
  ProxyMode,
  RouterStatus,
  ServiceProbe,
} from './api/types';

export interface AppState {
  page: NavPage;
  sidebarCollapsed: boolean;
  embedded: boolean;
  apiConnected: boolean;
  powerBusy: boolean;
  subUpdating: boolean;
  probingServices: boolean;

  routerStatus: RouterStatus | null;
  coreVersion: string;
  mode: ProxyMode;
  allowLan: boolean;

  upBps: number;
  downBps: number;
  peakUpBps: number;
  peakDownBps: number;
  uploadTotal: number;
  downloadTotal: number;
  upHistory: number[];
  downHistory: number[];

  coreMemBytes: number;
  proxies: Record<string, ClashProxyItem>;
  rules: ClashRuleItem[];
  connections: ClashConnection[];
  recentRequests: ClashConnection[];
  logs: ClashLogEntry[];
  dnsQueries: Array<{ time: number; host: string; detail: string }>;

  exitInfo: ExitInfo | null;
  services: ServiceProbe[];

  activityTab: 'live' | 'recent' | 'dns';
  logTab: 'app' | 'core';
  routerLogs: { app: string; core: string } | null;
  loadingLogs: boolean;
  requestSearch: string;
  ruleSearch: string;
  proxyTesting: Record<string, boolean>;
}

const MAX_POINTS = 32;

export class Store {
  state: AppState;
  clash: ClashClient;
  openwrt: OpenWrtClient;
  private listeners = new Set<() => void>();
  private fastListeners = new Set<() => void>();
  private statusTimer: number | undefined;
  private seenConnIds = new Set<string>();

  constructor() {
    const savedBase = localStorage.getItem('flclash-api-base') || this.guessDefaultApiBase();
    const savedSecret = localStorage.getItem('flclash-api-secret') || '';

    this.clash = new ClashClient(savedBase, savedSecret);
    this.openwrt = new OpenWrtClient();

    this.state = {
      page: 'dashboard',
      sidebarCollapsed: localStorage.getItem('flclash-sidebar-collapsed') === '1',
      embedded: new URLSearchParams(window.location.search).get('embedded') === '1',
      apiConnected: false,
      powerBusy: false,
      subUpdating: false,
      probingServices: false,

      routerStatus: null,
      coreVersion: '',
      mode: 'rule',
      allowLan: true,

      upBps: 0,
      downBps: 0,
      peakUpBps: 0,
      peakDownBps: 0,
      uploadTotal: 0,
      downloadTotal: 0,
      upHistory: new Array(MAX_POINTS).fill(0),
      downHistory: new Array(MAX_POINTS).fill(0),

      coreMemBytes: 0,
      proxies: {},
      rules: [],
      connections: [],
      recentRequests: [],
      logs: [],
      dnsQueries: [],

      exitInfo: null,
      services: [
        { id: 'google', name: 'Google', ok: false, code: 0, ms: 0 },
        { id: 'github', name: 'GitHub', ok: false, code: 0, ms: 0 },
        { id: 'youtube', name: 'YouTube', ok: false, code: 0, ms: 0 },
        { id: 'chatgpt', name: 'ChatGPT', ok: false, code: 0, ms: 0 },
      ],

      activityTab: 'live',
      logTab: 'app',
      routerLogs: null,
      loadingLogs: false,
      requestSearch: '',
      ruleSearch: '',
      proxyTesting: {},
    };
  }

  private guessDefaultApiBase(): string {
    const q = new URLSearchParams(window.location.search);
    const paramBase = q.get('api');
    if (paramBase) return paramBase;
    if (window.location.port === '5173') {
      return `${window.location.origin}/clash-api`;
    }
    if (window.location.port === '9090') {
      return window.location.origin;
    }
    return `${window.location.protocol}//${window.location.hostname || '192.168.1.1'}:9090`;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  subscribeFast(fn: () => void): () => void {
    this.fastListeners.add(fn);
    return () => this.fastListeners.delete(fn);
  }

  emit(): void {
    for (const fn of this.listeners) fn();
  }

  emitFast(): void {
    for (const fn of this.fastListeners) fn();
  }

  applyHostInit(payload: HostInitPayload): void {
    this.state.embedded = payload.embedded;
    if (payload.apiBase) {
      this.clash.configure(payload.apiBase, payload.apiSecret || '');
    }
    if (payload.ubusUrl && payload.ubusSession) {
      this.openwrt.configure(payload.ubusUrl, payload.ubusSession);
    }
    if (payload.initialStatus) {
      this.state.routerStatus = payload.initialStatus;
      this.state.mode = payload.initialStatus.mode || 'rule';
      this.state.allowLan = payload.initialStatus.allow_lan;
    }
    this.startPolling();
  }

  updateConnectionConfig(apiBase: string, secret: string): void {
    localStorage.setItem('flclash-api-base', apiBase);
    localStorage.setItem('flclash-api-secret', secret);
    this.clash.configure(apiBase, secret);
    this.startPolling();
  }

  startPolling(): void {
    if (new URLSearchParams(window.location.search).get('demo') === '1') {
      this.loadDemoPreview();
      return;
    }
    this.refreshClashStatic();
    this.connectStreams();
    if (this.openwrt.available) {
      this.refreshRouterStatus();
      this.refreshExitInfo();
      this.probeServices();
    }
    window.clearInterval(this.statusTimer);
    this.statusTimer = window.setInterval(() => {
      if (this.openwrt.available) {
        this.refreshRouterStatus();
      } else if (this.state.routerStatus?.running) {
        this.state.routerStatus.uptime_sec += 5;
        this.emitFast();
      }
    }, 5000);
  }

  private loadDemoPreview(): void {
    const now = new Date().toISOString();
    this.state.apiConnected = true;
    this.state.coreVersion = 'v0.1.1';
    this.state.mode = 'rule';
    this.state.upBps = 218 * 1024;
    this.state.downBps = 4.6 * 1024 * 1024;
    this.state.peakUpBps = 640 * 1024;
    this.state.peakDownBps = 11.4 * 1024 * 1024;
    this.state.uploadTotal = 382 * 1024 * 1024;
    this.state.downloadTotal = 6.4 * 1024 * 1024 * 1024;
    this.state.upHistory = [42,68,55,90,120,95,140,180,130,210,190,165,240,310,260,220,185,205,290,340,260,195,175,215,280,250,210,185,240,225,200,218].map((v) => v * 1024);
    this.state.downHistory = [1.2,1.8,2.1,1.6,2.9,3.4,4.2,3.8,5.1,6.4,5.8,4.9,7.2,8.6,9.1,7.8,6.2,5.4,6.9,8.4,7.6,6.1,4.8,5.2,6.7,5.9,4.3,3.9,5.1,4.8,4.4,4.6].map((v) => v * 1024 * 1024);
    this.state.routerStatus = {
      enabled: true, running: true, pid: 12579, core_bin: 'concord',
      core_name: 'Concord (Rust)', core_version: 'v0.1.1', uptime_sec: 15842,
      router_ip: '192.168.1.1', api_port: 9090, api_secret: '', mode: 'rule',
      start_delay: 5, tcp_mode: 'redirect', udp_mode: 'tun', dns_mode: 'fake-ip',
      ipv6: false, lan_proxy: true, allow_lan: true, redir_port: 7891, mixed_port: 7890,
      rule_mixin_enabled: false,
      subscription: { section: 'subscription', name: 'US-LosAngeles-ISP', url: 'https://sub.example.invalid/profile.yaml', update: now, upload: '382 MB', download: '6.4 GB', used: '6.8 GB', total: '2 TB', expire: '' },
      memory: { core_rss_kb: 49356, sys_total_kb: 4194304, sys_used_kb: 389120, sys_avail_kb: 3805184 },
      reserved_ips: ['192.168.0.0/16'], custom_rules: [],
    };
    this.state.exitInfo = { ok: true, ip: '203.0.113.42', country: 'United States', countryCode: 'US', city: 'Los Angeles', org: 'Example Fiber ISP', isp: 'Example ISP' };
    this.state.services = [
      { id: 'google', name: 'Google', ok: true, code: 204, ms: 168 },
      { id: 'github', name: 'GitHub', ok: true, code: 200, ms: 192 },
      { id: 'youtube', name: 'YouTube', ok: true, code: 204, ms: 174 },
      { id: 'chatgpt', name: 'ChatGPT', ok: true, code: 200, ms: 185 },
    ];
    this.state.proxies = {
      PROXY: { name: 'PROXY', type: 'Selector', now: 'LA-9929-ISP', all: ['LA-9929-ISP', 'HK-CN2-GIA', 'JP-IIJ', 'DIRECT'] },
      'LA-9929-ISP': { name: 'LA-9929-ISP', type: 'VLESS', udp: true, history: [{ time: now, delay: 168 }] },
      'HK-CN2-GIA': { name: 'HK-CN2-GIA', type: 'VLESS', udp: true, history: [{ time: now, delay: 38 }] },
      'JP-IIJ': { name: 'JP-IIJ', type: 'VLESS', udp: true, history: [{ time: now, delay: 72 }] },
    };
    this.state.rules = Array.from({ length: 19 }, (_, i) => ({ type: 'GEOSITE', payload: i === 0 ? 'category-ai-!cn' : 'google', proxy: 'PROXY' }));
    const mkConn = (id: string, src: string, host: string, proto: string, chain: string, dl: number, ul: number): import('./api/types').ClashConnection => ({
      id, metadata: { network: proto, type: proto === 'udp' ? 'Tun' : 'Redirect', sourceIP: src, sourcePort: '52410', destinationIP: '203.0.113.10', destinationPort: '443', host },
      download: dl, upload: ul, start: new Date(Date.now() - 48000).toISOString(), chains: [chain], rule: 'GeoSite', rulePayload: 'google',
    });
    this.state.connections = [
      mkConn('1', '192.168.1.24', 'www.youtube.com', 'tcp', 'LA-9929-ISP', 142 * 1024 * 1024, 3.2 * 1024 * 1024),
      mkConn('2', '192.168.1.24', 'api.openai.com', 'tcp', 'LA-9929-ISP', 4.8 * 1024 * 1024, 620 * 1024),
      mkConn('3', '192.168.1.38', 'github.com', 'tcp', 'LA-9929-ISP', 18.4 * 1024 * 1024, 1.1 * 1024 * 1024),
      mkConn('4', '192.168.1.42', 'play.googleapis.com', 'udp', 'LA-9929-ISP', 64.2 * 1024 * 1024, 480 * 1024),
      mkConn('5', '192.168.1.19', 'www.baidu.com', 'tcp', 'DIRECT', 2.4 * 1024 * 1024, 148 * 1024),
    ];
    this.state.recentRequests = [...this.state.connections];
    this.emit();
  }

  private connectStreams(): void {
    this.clash.connectStreams({
      onState: (connected) => {
        if (this.state.apiConnected !== connected) {
          this.state.apiConnected = connected;
          if (connected) this.refreshClashStatic();
          this.emit();
        }
      },
      onTraffic: (up, down) => {
        this.state.upBps = up;
        this.state.downBps = down;
        if (up > this.state.peakUpBps) this.state.peakUpBps = up;
        if (down > this.state.peakDownBps) this.state.peakDownBps = down;
        this.state.upHistory = [...this.state.upHistory.slice(1), up];
        this.state.downHistory = [...this.state.downHistory.slice(1), down];
        this.emitFast();
      },
      onMemory: (inuse) => {
        this.state.coreMemBytes = inuse;
        this.emitFast();
      },
      onConnections: ({ uploadTotal, downloadTotal, connections }) => {
        this.state.uploadTotal = uploadTotal;
        this.state.downloadTotal = downloadTotal;
        this.state.connections = connections;
        for (const c of connections) {
          if (!this.seenConnIds.has(c.id)) {
            this.seenConnIds.add(c.id);
            this.state.recentRequests.unshift(c);
            if (this.state.recentRequests.length > 120) {
              this.state.recentRequests.length = 120;
            }
          }
        }
        this.emitFast();
      },
      onLog: (entry) => {
        this.state.logs.unshift(entry);
        if (this.state.logs.length > 150) this.state.logs.length = 150;
        if (/dns|fake-ip|resolve|query/i.test(entry.payload)) {
          const hostMatch = entry.payload.match(/([a-zA-Z0-9-]+\.[a-zA-Z0-9.-]+)/);
          this.state.dnsQueries.unshift({
            time: entry.time,
            host: hostMatch ? hostMatch[1] : 'DNS',
            detail: entry.payload,
          });
          if (this.state.dnsQueries.length > 100) this.state.dnsQueries.length = 100;
        }
        if (this.state.page === 'requests' || this.state.activityTab === 'dns') {
          this.emitFast();
        }
      },
    });
  }

  async refreshClashStatic(): Promise<void> {
    try {
      const [ver, cfg, proxies, rules] = await Promise.all([
        this.clash.getVersion().catch(() => ({ version: '' })),
        this.clash.getConfigs().catch(() => ({} as { mode?: string; 'allow-lan'?: boolean })),
        this.clash.getProxies().catch(() => ({})),
        this.clash.getRules().catch(() => []),
      ]);
      if (ver.version) {
        this.state.coreVersion = ver.version;
        this.state.apiConnected = true;
      }
      if (cfg.mode) {
        const m = cfg.mode.toLowerCase();
        if (m === 'rule' || m === 'global' || m === 'direct') this.state.mode = m;
      }
      if (typeof cfg['allow-lan'] === 'boolean') this.state.allowLan = cfg['allow-lan'];
      this.state.proxies = proxies;
      this.state.rules = rules;
      this.emit();
    } catch {
      this.emit();
    }
  }

  async refreshRouterStatus(): Promise<void> {
    if (!this.openwrt.available) return;
    try {
      const st = await this.openwrt.getStatus();
      this.state.routerStatus = st;
      this.emitFast();
      this.emit();
    } catch { /* ignore transient ubus errors */ }
  }

  async refreshExitInfo(): Promise<void> {
    if (!this.openwrt.available) return;
    try {
      const info = await this.openwrt.getExitInfo();
      if (info.ip) {
        this.state.exitInfo = info;
        this.emit();
      }
    } catch { /* noop */ }
  }

  async probeServices(): Promise<void> {
    this.state.probingServices = true;
    this.emit();
    try {
      if (this.openwrt.available) {
        const res = await this.openwrt.probeServices();
        if (res.results?.length) this.state.services = res.results;
      } else {
        // Standalone fallback: test active proxy delay via Clash API
        const groups = this.getSelectableGroups();
        const active = groups[0]?.now || 'PROXY';
        const urls: Array<[string, string, string]> = [
          ['google', 'Google', 'https://www.google.com/generate_204'],
          ['github', 'GitHub', 'https://github.com/favicon.ico'],
          ['youtube', 'YouTube', 'https://www.youtube.com/generate_204'],
          ['chatgpt', 'ChatGPT', 'https://api.openai.com'],
        ];
        const results = await Promise.all(
          urls.map(async ([id, name, url]) => {
            try {
              const ms = await this.clash.testProxyDelay(active, url, 4500);
              return { id, name, ok: ms > 0, code: ms > 0 ? 200 : 0, ms };
            } catch {
              return { id, name, ok: false, code: 0, ms: 0 };
            }
          }),
        );
        this.state.services = results;
      }
    } finally {
      this.state.probingServices = false;
      this.emit();
    }
  }

  async fetchRouterLogs(): Promise<void> {
    if (!this.openwrt.available) return;
    this.state.loadingLogs = true;
    this.emit();
    try {
      this.state.routerLogs = await this.openwrt.getLogs();
    } catch { /* noop */ } finally {
      this.state.loadingLogs = false;
      this.emit();
    }
  }

  getSelectableGroups(): ClashProxyItem[] {
    const groupTypes = new Set(['Selector', 'URLTest', 'Fallback', 'LoadBalance', 'Smart']);
    return Object.values(this.state.proxies).filter(
      (p) => groupTypes.has(p.type) && p.name !== 'GLOBAL' && Array.isArray(p.all),
    );
  }

  getLeafNodes(): ClashProxyItem[] {
    const skip = new Set(['Selector', 'URLTest', 'Fallback', 'LoadBalance', 'Smart', 'Direct', 'Reject', 'RejectDrop', 'Pass', 'Compatible']);
    return Object.values(this.state.proxies).filter((p) => !skip.has(p.type));
  }
}
