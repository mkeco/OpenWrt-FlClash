export function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatBytes(bytes: number): { num: string; unit: string; full: string } {
  if (!Number.isFinite(bytes) || bytes <= 0) return { num: '0', unit: 'B', full: '0 B' };
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  const num = idx === 0 ? `${Math.round(val)}` : val >= 100 ? val.toFixed(0) : val.toFixed(1);
  return { num, unit: units[idx], full: `${num} ${units[idx]}` };
}

export function formatSpeed(bps: number): { num: string; unit: string; full: string } {
  const b = formatBytes(bps);
  return { num: b.num, unit: `${b.unit}/s`, full: `${b.num} ${b.unit}/s` };
}

export function formatDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '—';
  const s = Math.floor(sec);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return d > 0 ? `${d}天 ${pad(h)}:${pad(m)}:${pad(r)}` : `${pad(h)}:${pad(m)}:${pad(r)}`;
}

export function formatTimeAgo(dateStr: string): string {
  if (!dateStr) return '未知';
  const ts = Date.parse(dateStr.replace(' ', 'T'));
  if (Number.isNaN(ts)) return dateStr;
  const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diff < 60) return '刚刚';
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`;
  return `${Math.floor(diff / 86400)} 天前`;
}

export function countryFlagEmoji(code: string): string {
  if (!code || code.length !== 2) return '🌐';
  const upper = code.toUpperCase();
  return String.fromCodePoint(...[...upper].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

export function buildSparklinePath(values: number[], width = 200, height = 54): { line: string; fill: string } {
  const n = values.length;
  if (n < 2) {
    return {
      line: `M0 ${height - 4} L${width} ${height - 4}`,
      fill: `M0 ${height - 4} L${width} ${height - 4} L${width} ${height} L0 ${height} Z`,
    };
  }
  const max = Math.max(1024, ...values);
  const step = width / (n - 1);
  const pts = values.map((v, i) => ({
    x: i * step,
    y: height - 5 - (Math.min(v, max) / max) * (height - 14),
  }));
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` C${cx} ${prev.y.toFixed(1)}, ${cx} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }
  return {
    line: d,
    fill: `${d} L${width} ${height} L0 ${height} Z`,
  };
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

let toastTimer: number | undefined;
export function showToast(msg: string, isError = false): void {
  let el = document.getElementById('fl-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fl-toast';
    el.className = 'fl-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.toggle('err', isError);
  el.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el?.classList.remove('show'), 2600);
}
