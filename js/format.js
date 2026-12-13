export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

export function n(text) {
  if (text == null || text === '') return '';
  return `<span class="num" lang="en" dir="ltr">${esc(text)}</span>`;
}

export function tickDecimals(tick) {
  const t = Number(tick);
  if (!Number.isFinite(t) || t <= 0) return 2;
  const exp = Math.round(-Math.log10(t));
  if (t >= 1) return 0;
  return Math.max(0, Math.min(12, exp));
}

export function formatPrice(value, tick) {
  const x = Number(value);
  if (!Number.isFinite(x)) return '';
  const d = tick ? tickDecimals(tick) : (Math.abs(x) >= 100 ? 2 : Math.abs(x) >= 1 ? 2 : Math.abs(x) >= 0.01 ? 4 : 6);
  return x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function formatAdaptive(value) {
  const x = Number(value);
  if (!Number.isFinite(x)) return '';
  const abs = Math.abs(x);
  const d = abs >= 1000 ? 2 : abs >= 1 ? 2 : abs >= 0.01 ? 4 : 6;
  return x.toLocaleString('en-US', {
    minimumFractionDigits: abs >= 1 ? 2 : 0,
    maximumFractionDigits: d,
  });
}

export function formatPct(value, digits = 2) {
  const x = Number(value);
  if (!Number.isFinite(x)) return '';
  const sign = x > 0 ? '+' : '';
  return sign + x.toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }) + '%';
}

export function formatCompact(value) {
  const x = Number(value);
  if (!Number.isFinite(x)) return '';
  const abs = Math.abs(x);
  const sign = x < 0 ? '-' : '';
  if (abs >= 1e9) return sign + (abs / 1e9).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' مليار';
  if (abs >= 1e6) return sign + (abs / 1e6).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' مليون';
  if (abs >= 1e3) return sign + (abs / 1e3).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' ألف';
  return x.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatRr(value) {
  const x = Number(value);
  if (!Number.isFinite(x)) return '';
  return '1 : ' + x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatTime(ts) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(new Date(ts));
}

export function formatDateTime(ts) {
  if (!ts) return '';
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date(ts));
}

export function floorToStep(qty, step) {
  const s = Number(step);
  const q = Number(qty);
  if (!Number.isFinite(q) || q <= 0) return 0;
  if (!Number.isFinite(s) || s <= 0) return q;
  const d = tickDecimals(s);
  const units = Math.floor(q / s + 1e-8);
  return Number((units * s).toFixed(d));
}

export function roundTick(price, tick, mode) {
  const t = Number(tick);
  const p = Number(price);
  if (!Number.isFinite(p)) return p;
  if (!Number.isFinite(t) || t <= 0) return p;
  const n = p / t;
  let q;
  if (mode === 'floor') q = Math.floor(n + 1e-8);
  else if (mode === 'ceil') q = Math.ceil(n - 1e-8);
  else q = Math.round(n);
  return Number((q * t).toFixed(tickDecimals(t)));
}

export function utcDayStart(ms) {
  const d = new Date(ms);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

export function clamp(x, a, b) {
  return Math.min(b, Math.max(a, x));
}
