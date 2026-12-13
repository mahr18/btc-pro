import { utcDayStart } from './format.js';

export function sessionInfo(now = Date.now()) {
  const d = new Date(now);
  const mins = d.getUTCHours() * 60 + d.getUTCMinutes();
  const day = utcDayStart(now);
  let key;
  let name;
  let startMin;
  if (mins >= 13 * 60 && mins < 16 * 60) {
    key = 'overlap';
    name = 'تداخل لندن ونيويورك';
    startMin = 13 * 60;
  } else if (mins >= 8 * 60 && mins < 16 * 60) {
    key = 'london';
    name = 'لندن';
    startMin = 8 * 60;
  } else if (mins >= 16 * 60 && mins < 22 * 60) {
    key = 'ny';
    name = 'نيويورك';
    startMin = 13 * 60;
  } else if (mins < 8 * 60) {
    key = 'asia';
    name = 'آسيا';
    startMin = 0;
  } else {
    key = 'late';
    name = 'ما بعد نيويورك';
    startMin = 22 * 60;
  }
  const liquidity = key === 'overlap' ? 'الأعلى' : (key === 'london' || key === 'ny') ? 'مرتفعة' : 'أهدأ';
  return {
    key,
    name,
    liquidity,
    start: day + startMin * 60 * 1000,
    hour: d.getUTCHours(),
    minuteOfDay: mins,
  };
}

export function vwapSince(candles, startMs) {
  let pv = 0;
  let v = 0;
  const series = [];
  for (const c of candles) {
    if (c.time < startMs) continue;
    if (!(c.volume > 0)) continue;
    const tp = (c.high + c.low + c.close) / 3;
    pv += tp * c.volume;
    v += c.volume;
    series.push({ time: c.time, value: pv / v });
  }
  if (series.length < 2 || !(v > 0)) return null;
  return {
    value: series[series.length - 1].value,
    prev: series[Math.max(0, series.length - 5)].value,
    bars: series.length,
    series,
  };
}

/** Volume profile over the supplied candles. Volume is spread across the bins a candle touches. */
export function volumeProfile(candles, bins = 40) {
  if (!candles || candles.length < 24) return null;
  let lo = Infinity;
  let hi = -Infinity;
  for (const c of candles) {
    if (c.low < lo) lo = c.low;
    if (c.high > hi) hi = c.high;
  }
  if (!(hi > lo)) return null;
  const step = (hi - lo) / bins;
  const vol = new Array(bins).fill(0);
  for (const c of candles) {
    const volC = c.volume > 0 ? c.volume : 0;
    if (!(volC > 0)) continue;
    let a = Math.floor((c.low - lo) / step);
    let b = Math.floor((Math.min(c.high, hi - step * 1e-6) - lo) / step);
    a = Math.max(0, Math.min(bins - 1, a));
    b = Math.max(0, Math.min(bins - 1, b));
    const span = b - a + 1;
    for (let i = a; i <= b; i++) vol[i] += volC / span;
  }
  const total = vol.reduce((s, x) => s + x, 0);
  if (!(total > 0)) return null;
  let poc = 0;
  for (let i = 1; i < bins; i++) if (vol[i] > vol[poc]) poc = i;
  let acc = vol[poc];
  let L = poc;
  let R = poc;
  while (acc < total * 0.7 && (L > 0 || R < bins - 1)) {
    const left = L > 0 ? vol[L - 1] : -1;
    const right = R < bins - 1 ? vol[R + 1] : -1;
    if (right >= left) {
      R += 1;
      acc += vol[R];
    } else {
      L -= 1;
      acc += vol[L];
    }
  }
  return {
    poc: lo + (poc + 0.5) * step,
    vah: lo + (R + 1) * step,
    val: lo + L * step,
    bars: candles.length,
  };
}

/** Mean open-to-close return of a UTC hour on closed candles. */
export function hourReturns(candles, hour) {
  const now = Date.now();
  const rets = [];
  for (const c of candles) {
    if (c.closeTime > now) continue;
    if (new Date(c.time).getUTCHours() !== hour) continue;
    if (!(c.open > 0)) continue;
    rets.push((c.close - c.open) / c.open);
  }
  if (!rets.length) return null;
  const mean = rets.reduce((s, x) => s + x, 0) / rets.length;
  return { mean, n: rets.length };
}
