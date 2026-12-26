import type { CustomRule, ExitInfo, RouterStatus, ServiceProbe } from './types';

export class OpenWrtClient {
  ubusUrl = '';
  session = '';

  configure(ubusUrl: string, session: string): void {
    this.ubusUrl = ubusUrl;
    this.session = session;
  }

  get available(): boolean {
    return Boolean(this.ubusUrl && this.session);
  }

  private async call<T>(object: string, method: string, params: Record<string, unknown> = {}): Promise<T> {
    if (!this.available) {
      throw new Error('Not connected to OpenWrt LuCI ubus');
    }
    const res = await fetch(this.ubusUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'call',
        params: [this.session, object, method, params],
      }),
    });
    if (!res.ok) throw new Error(`ubus HTTP ${res.status}`);
    const payload = (await res.json()) as { result?: [number, T]; error?: { message?: string } };
    if (payload.error) throw new Error(payload.error.message ?? 'ubus error');
    if (!payload.result || payload.result[0] !== 0) {
      throw new Error(`ubus code ${payload.result?.[0] ?? -1}`);
    }
    return payload.result[1];
  }

  getStatus(): Promise<RouterStatus> {
    return this.call('luci.flclash', 'status');
  }

  toggle(enabled: boolean): Promise<{ ok: boolean; enabled: boolean }> {
    return this.call('luci.flclash', 'toggle', { enabled });
  }

  restart(): Promise<{ ok: boolean }> {
    return this.call('luci.flclash', 'restart');
  }

  setSwitch(key: string, value: string): Promise<{ ok: boolean; reloaded?: boolean }> {
    return this.call('luci.flclash', 'set_switch', { key, value });
  }

  updateSubscription(section = 'subscription'): Promise<{ ok: boolean }> {
    return this.call('luci.flclash', 'update_subscription', { section });
  }

  saveSubscription(section: string, name: string, url: string): Promise<{ ok: boolean }> {
    return this.call('luci.flclash', 'save_subscription', { section, name, url });
  }

  saveRules(enabled: boolean, rules: CustomRule[]): Promise<{ ok: boolean; count: number }> {
    return this.call('luci.flclash', 'save_rules', { enabled, rules });
  }

  saveReservedIps(ips: string[]): Promise<{ ok: boolean; count: number }> {
    return this.call('luci.flclash', 'save_reserved_ips', { ips });
  }

  getExitInfo(): Promise<ExitInfo> {
    return this.call('luci.flclash', 'exit_info');
  }

  probeServices(): Promise<{ results: ServiceProbe[] }> {
    return this.call('luci.flclash', 'probe_services');
  }

  getLogs(): Promise<{ app: string; core: string }> {
    return this.call('luci.flclash', 'logs');
  }
}
