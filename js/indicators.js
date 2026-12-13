/** SMA-seeded EMA. First value sits at index period-1. */
export function ema(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period || period < 1) return out;
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let prev = sum / period;
  out[period - 1] = prev;
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** Wilder RSI. First value at index `period`. */
export function rsi(closes, period = 14) {
  const out = new Array(closes.length).fill(null);
  if (closes.length < period + 1) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let ag = gain / period;
  let al = loss / period;
  out[period] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const g = d > 0 ? d : 0;
    const l = d < 0 ? -d : 0;
    ag = (ag * (period - 1) + g) / period;
    al = (al * (period - 1) + l) / period;
    out[i] = al === 0 ? 100 : 100 - 100 / (1 + ag / al);
  }
  return out;
}

export function macd(closes, fast = 12, slow = 26, signal = 9) {
  const ef = ema(closes, fast);
  const es = ema(closes, slow);
  const line = closes.map((_, i) => (ef[i] == null || es[i] == null ? null : ef[i] - es[i]));
  const compact = [];
  const idx = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] != null) {
      compact.push(line[i]);
      idx.push(i);
    }
  }
  const sigC = ema(compact, signal);
  const sig = new Array(closes.length).fill(null);
  const hist = new Array(closes.length).fill(null);
  for (let j = 0; j < idx.length; j++) {
    if (sigC[j] == null) continue;
    sig[idx[j]] = sigC[j];
    hist[idx[j]] = line[idx[j]] - sigC[j];
  }
  return { line, signal: sig, hist };
}

export function atr(candles, period = 14) {
  const out = new Array(candles.length).fill(null);
  if (candles.length < period) return out;
  const tr = candles.map((c, i) => {
    if (i === 0) return c.high - c.low;
    const prev = candles[i - 1].close;
    return Math.max(c.high - c.low, Math.abs(c.high - prev), Math.abs(c.low - prev));
  });
  let sum = 0;
  for (let i = 0; i < period; i++) sum += tr[i];
  let prev = sum / period;
  out[period - 1] = prev;
  for (let i = period; i < tr.length; i++) {
    prev = (prev * (period - 1) + tr[i]) / period;
    out[i] = prev;
  }
  return out;
}

/** Bollinger with population standard deviation (divide by N). */
export function bollinger(closes, period = 20, mult = 2) {
  const mid = new Array(closes.length).fill(null);
  const upper = new Array(closes.length).fill(null);
  const lower = new Array(closes.length).fill(null);
  for (let i = period - 1; i < closes.length; i++) {
    let s = 0;
    for (let j = i - period + 1; j <= i; j++) s += closes[j];
    const m = s / period;
    let v = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = closes[j] - m;
      v += d * d;
    }
    const sd = Math.sqrt(v / period);
    mid[i] = m;
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { mid, upper, lower };
}

export function swings(candles, wing = 5) {
  const highs = [];
  const lows = [];
  for (let i = wing; i < candles.length - wing; i++) {
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= wing; k++) {
      if (candles[i].high <= candles[i - k].high || candles[i].high <= candles[i + k].high) isHigh = false;
      if (candles[i].low >= candles[i - k].low || candles[i].low >= candles[i + k].low) isLow = false;
    }
    if (isHigh) highs.push({ index: i, price: candles[i].high, time: candles[i].time });
    if (isLow) lows.push({ index: i, price: candles[i].low, time: candles[i].time });
  }
  return { highs, lows };
}

export function lastDefined(arr, n = 1) {
  const found = [];
  for (let i = arr.length - 1; i >= 0 && found.length < n; i--) {
    if (arr[i] != null && Number.isFinite(arr[i])) found.push({ index: i, value: arr[i] });
  }
  return found;
}

export function sma(values, end, period) {
  if (end - period + 1 < 0) return null;
  let s = 0;
  for (let i = end - period + 1; i <= end; i++) s += values[i];
  return s / period;
}
