export type NavPage = 'dashboard' | 'proxies' | 'profiles' | 'requests' | 'traffic' | 'tools';
export type ProxyMode = 'rule' | 'global' | 'direct';

export interface CustomRule {
  id?: string;
  enabled: boolean;
  type: string;
  matcher: string;
  node: string;
  no_resolve: boolean;
}

export interface RouterStatus {
  enabled: boolean;
  running: boolean;
  pid: number;
  core_bin: string;
  core_name: string;
  core_version: string;
  uptime_sec: number;
  router_ip: string;
  api_port: number;
  api_secret: string;
  mode: ProxyMode;
  start_delay?: number;
  tcp_mode: string;
  udp_mode: string;
  dns_mode: string;
  ipv6: boolean;
  lan_proxy: boolean;
  allow_lan: boolean;
  redir_port: number;
  mixed_port: number;
  rule_mixin_enabled: boolean;
  subscription: {
    section: string;
    name: string;
    url: string;
    update: string;
    upload: string;
    download: string;
    used: string;
    total: string;
    expire: string;
  };
  memory: {
    core_rss_kb: number;
    sys_total_kb: number;
    sys_used_kb: number;
    sys_avail_kb: number;
  };
  reserved_ips: string[];
  custom_rules: CustomRule[];
}

export interface ExitInfo {
  ok: boolean;
  ip: string;
  country: string;
  countryCode: string;
  city: string;
  org: string;
  isp: string;
}

export interface ServiceProbe {
  id: string;
  name: string;
  ok: boolean;
  code: number;
  ms: number;
}

export interface ClashProxyItem {
  name: string;
  type: string;
  now?: string;
  all?: string[];
  udp?: boolean;
  history?: Array<{ time: string; delay: number }>;
}

export interface ClashRuleItem {
  type: string;
  payload: string;
  proxy: string;
  size?: number;
  extra?: {
    disabled?: boolean;
    hitCount?: number;
    missCount?: number;
  };
}

export interface ClashConnection {
  id: string;
  metadata: {
    network: string;
    type: string;
    sourceIP: string;
    sourcePort: string;
    destinationIP: string;
    destinationPort: string;
    host: string;
    dnsMode?: string;
    process?: string;
    sniffHost?: string;
  };
  upload: number;
  download: number;
  start: string;
  chains: string[];
  rule: string;
  rulePayload: string;
}

export interface ClashLogEntry {
  type: string;
  payload: string;
  time: number;
}

export interface HostInitPayload {
  embedded: boolean;
  apiBase: string;
  apiSecret: string;
  ubusUrl: string;
  ubusSession: string;
  initialStatus?: RouterStatus;
}
