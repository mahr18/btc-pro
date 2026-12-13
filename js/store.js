const RISK = 'rasd.risk.v1';
const ALERTS = 'rasd.alerts.v1';
const LOSS = 'rasd.loss.v1';

function read(key, fallback) {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

export function loadRisk() {
  const v = read(RISK, {});
  return {
    account: v.account ?? '',
    riskPct: v.riskPct ?? '',
    dailyLimit: v.dailyLimit ?? '',
    maxTrades: v.maxTrades ?? '',
    bufferPct: v.bufferPct ?? '10',
    maxPositionPct: v.maxPositionPct ?? '75',
    minRr: v.minRr ?? '1',
  };
}

export function saveRisk(v) {
  localStorage.setItem(RISK, JSON.stringify(v));
}

export function loadAlerts() {
  const v = read(ALERTS, []);
  return Array.isArray(v) ? v : [];
}

export function saveAlerts(v) {
  localStorage.setItem(ALERTS, JSON.stringify(v));
}

export function loadLosses() {
  const v = read(LOSS, []);
  return Array.isArray(v) ? v : [];
}

export function saveLosses(v) {
  localStorage.setItem(LOSS, JSON.stringify(v));
}

export function todayKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
