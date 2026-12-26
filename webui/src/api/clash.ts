import type { ClashConnection, ClashLogEntry, ClashProxyItem, ClashRuleItem, ProxyMode } from './types';

export class ClashClient {
  baseUrl: string;
  secret: string;

  private trafficWs: WebSocket | null = null;
  private memoryWs: WebSocket | null = null;
  private connectionsWs: WebSocket | null = null;
  private logsWs: WebSocket | null = null;

  constructor(baseUrl: string, secret: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.secret = secret;
  }

  configure(baseUrl: string, secret: string): void {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.secret = secret;
  }

  private headers(): HeadersInit {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.secret) h['Authorization'] = `Bearer ${this.secret}`;
    return h;
  }

  private wsUrl(path: string, extra?: Record<string, string>): string {
    const u = new URL(this.baseUrl + path, window.location.href);
    u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
    if (this.secret) u.searchParams.set('token', this.secret);
    if (extra) {
      for (const [k, v] of Object.entries(extra)) u.searchParams.set(k, v);
    }
    return u.toString();
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(this.baseUrl + path, {
      ...init,
      headers: { ...this.headers(), ...(init?.headers ?? {}) },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    if (res.status === 204) return undefined as T;
    const text = await res.text();
    return text ? (JSON.parse(text) as T) : (undefined as T);
  }

  async getVersion(): Promise<{ version: string; meta?: boolean }> {
    return this.request('/version');
  }

  async getConfigs(): Promise<{ mode?: string; 'allow-lan'?: boolean; 'mixed-port'?: number; 'redir-port'?: number }> {
    return this.request('/configs');
  }

  async setMode(mode: ProxyMode): Promise<void> {
    await this.request('/configs', { method: 'PATCH', body: JSON.stringify({ mode }) });
  }

  async setAllowLan(allow: boolean): Promise<void> {
    await this.request('/configs', { method: 'PATCH', body: JSON.stringify({ 'allow-lan': allow }) });
  }

  async getProxies(): Promise<Record<string, ClashProxyItem>> {
    const data = await this.request<{ proxies: Record<string, ClashProxyItem> }>('/proxies');
    return data.proxies ?? {};
  }

  async selectProxy(group: string, name: string): Promise<void> {
    await this.request(`/proxies/${encodeURIComponent(group)}`, {
      method: 'PUT',
      body: JSON.stringify({ name }),
    });
  }

  async testProxyDelay(name: string, url = 'https://www.gstatic.com/generate_204', timeout = 5000): Promise<number> {
    const q = new URLSearchParams({ url, timeout: String(timeout) });
    const data = await this.request<{ delay?: number }>(`/proxies/${encodeURIComponent(name)}/delay?${q}`);
    return data.delay ?? 0;
  }

  async getRules(): Promise<ClashRuleItem[]> {
    const data = await this.request<{ rules: ClashRuleItem[] }>('/rules');
    return data.rules ?? [];
  }

  async closeConnection(id: string): Promise<void> {
    await this.request(`/connections/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async closeAllConnections(): Promise<void> {
    await this.request('/connections', { method: 'DELETE' });
  }

  closeStreams(): void {
    for (const ws of [this.trafficWs, this.memoryWs, this.connectionsWs, this.logsWs]) {
      try { ws?.close(); } catch { /* noop */ }
    }
    this.trafficWs = this.memoryWs = this.connectionsWs = this.logsWs = null;
  }

  connectStreams(handlers: {
    onTraffic: (up: number, down: number) => void;
    onMemory: (inuse: number) => void;
    onConnections: (data: { uploadTotal: number; downloadTotal: number; connections: ClashConnection[] }) => void;
    onLog: (entry: ClashLogEntry) => void;
    onState?: (connected: boolean) => void;
  }): void {
    this.closeStreams();

    const openLoop = (
      path: string,
      extra: Record<string, string> | undefined,
      setter: (ws: WebSocket | null) => void,
      onMsg: (raw: unknown) => void,
      trackState = false,
    ) => {
      let stopped = false;
      const start = () => {
        if (stopped) return;
        let ws: WebSocket;
        try {
          ws = new WebSocket(this.wsUrl(path, extra));
        } catch {
          if (trackState) handlers.onState?.(false);
          return;
        }
        setter(ws);
        ws.onopen = () => {
          if (trackState) handlers.onState?.(true);
        };
        ws.onmessage = (ev) => {
          try {
            onMsg(JSON.parse(ev.data as string));
          } catch { /* ignore malformed frame */ }
        };
        ws.onclose = () => {
          if (trackState) handlers.onState?.(false);
          if (!stopped && this.trafficWs === ws) {
            window.setTimeout(start, 3000);
          }
        };
        ws.onerror = () => {
          try { ws.close(); } catch { /* noop */ }
        };
      };
      start();
      return () => { stopped = true; };
    };

    openLoop('/traffic', undefined, (w) => { this.trafficWs = w; }, (d) => {
      const m = d as { up?: number; down?: number };
      handlers.onTraffic(m.up ?? 0, m.down ?? 0);
    }, true);

    openLoop('/memory', undefined, (w) => { this.memoryWs = w; }, (d) => {
      const m = d as { inuse?: number };
      handlers.onMemory(m.inuse ?? 0);
    });

    openLoop('/connections', { interval: '1000' }, (w) => { this.connectionsWs = w; }, (d) => {
      const m = d as { uploadTotal?: number; downloadTotal?: number; connections?: ClashConnection[] };
      handlers.onConnections({
        uploadTotal: m.uploadTotal ?? 0,
        downloadTotal: m.downloadTotal ?? 0,
        connections: m.connections ?? [],
      });
    });

    openLoop('/logs', { level: 'info' }, (w) => { this.logsWs = w; }, (d) => {
      const m = d as { type?: string; payload?: string };
      if (m.payload) {
        handlers.onLog({ type: m.type ?? 'info', payload: m.payload, time: Date.now() });
      }
    });
  }
}
