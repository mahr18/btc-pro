import { ema, rsi } from './indicators.js';
import { isScannerSymbol } from './markets.js';
import { getJSON, parseKline, parseTicker } from './api.js';
import { utcDayStart } from './format.js';

const SETUPS = [
  ['breakout_20d', 'اختراق قمة إغلاق 20 يوماً'],
  ['bull_flag', 'علم صاعد'],
  ['reclaim_ma20', 'استعادة متوسط 20 يوماً'],
  ['oversold', 'تشبع بيعي'],
  ['oversold_bounce', 'ارتداد من تشبع بيعي'],
  ['ema_pullback', 'تراجع إلى EMA20'],
  ['orb', 'اختراق نطاق افتتاح UTC'],
];

export const SETUP_LABEL = Object.fromEntries(SETUPS);

function closedDaily(candles, now) {
  return candles.filter((c) => c.closeTime <= now);
}

export function dailySetups(candles, now = Date.now()) {
  const bars = closedDaily(candles, now);
  if (bars.length < 30) return null;
  const c = bars.map((b) => b.close);
  const last = c[c.length - 1];
  const hi20 = Math.max(...c.slice(-21, -1));
  const ma20 = c.slice(-20).reduce((s, x) => s + x, 0) / 20;
  const maPrev = c.slice(-21, -1).reduce((s, x) => s + x, 0) / 20;
  const run = c[c.length - 6] / c[c.length - 16] - 1;
  const last5 = c.slice(-5);
  const rng5 = (Math.max(...last5) - Math.min(...last5)) / last;
  const closes = c;
  const r = rsi(closes, 14);
  const rPrevSeries = rsi(closes.slice(0, -1), 14);
  const rv = r[r.length - 1];
  const rPrev = rPrevSeries[rPrevSeries.length - 1];
  const tags = [];
  if (last > hi20) tags.push('breakout_20d');
  if (run > 0.10 && rng5 < 0.05) tags.push('bull_flag');
  if (c[c.length - 2] < maPrev && last > ma20) tags.push('reclaim_ma20');
  if (rv != null && rv < 30) tags.push('oversold');
  if (rPrev != null && rPrev < 30 && last > c[c.length - 2]) tags.push('oversold_bounce');
  const e20 = ema(closes, 20);
  const e50 = ema(closes, 50);
  const ema20 = e20[e20.length - 1];
  const ema50 = e50[e50.length - 1];
  const low = bars[bars.length - 1].low;
  if (ema20 != null && ema50 != null && ema20 > ema50 && last > ema50 && low <= ema20 && last >= ema20) {
    tags.push('ema_pullback');
  }
  return {
    tags,
    price: last,
    rsi: rv,
    level: tags.includes('breakout_20d') ? hi20 : tags.includes('ema_pullback') ? ema20 : null,
  };
}

export function orbSetup(candles, now = Date.now()) {
  const day = utcDayStart(now);
  const bar = 5 * 60 * 1000;
  const closed = candles.filter((c) => c.time >= day && c.closeTime <= now && c.time % bar === 0);
  const byTime = new Map(closed.map((c) => [c.time, c]));
  const slots = [0, 1, 2].map((i) => byTime.get(day + i * bar));
  if (slots.some((s) => !s)) return { usable: false };
  if (now < day + 3 * bar) return { usable: true, forming: true };
  const high = Math.max(...slots.map((s) => s.high));
  const low = Math.min(...slots.map((s) => s.low));
  const after = closed.filter((c) => c.time >= day + 3 * bar).sort((a, b) => a.time - b.time);
  const hit = after.find((c) => c.close > high);
  if (!hit) return { usable: true, forming: false, hit: null, high, low };
  return {
    usable: true,
    forming: false,
    high,
    low,
    hit: {
      price: hit.close,
      at: hit.closeTime,
      pct: (hit.close / high - 1) * 100,
    },
  };
}

async function mapPool(items, limit, fn) {
  const out = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor;
      cursor += 1;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: limit }, worker));
  return out;
}

export async function scanMarket(onProgress, prioritySymbols) {
  const { data } = await getJSON('/api/v3/ticker/24hr');
  if (!Array.isArray(data)) throw new Error('قائمة الأسعار غير متاحة');
  const rows = data.map(parseTicker).filter((t) => t && isScannerSymbol(t.symbol) && t.quoteVolume > 0 && t.last > 0);
  rows.sort((a, b) => b.quoteVolume - a.quoteVolume);
  const top = rows.slice(0, 70);
  const have = new Set(top.map((t) => t.symbol));
  const pinned = [];
  for (const sym of prioritySymbols) {
    const found = rows.find((t) => t.symbol === sym);
    if (found && !have.has(sym)) {
      pinned.push(found);
      have.add(sym);
    } else if (found) {
      pinned.push(found);
    }
  }
  const universe = [];
  const seen = new Set();
  for (const row of [...pinned, ...top]) {
    if (seen.has(row.symbol)) continue;
    seen.add(row.symbol);
    universe.push(row);
  }
  const priority = new Set(prioritySymbols);
  let done = 0;
  const hits = [];
  let failed = 0;
  let scanned = 0;
  await mapPool(universe, 4, async (row) => {
    try {
      const [daily, m5] = await Promise.all([
        getJSON(`/api/v3/klines?symbol=${row.symbol}&interval=1d&limit=80`),
        getJSON(`/api/v3/klines?symbol=${row.symbol}&interval=5m&limit=300`),
      ]);
      const dCandles = daily.data.map(parseKline);
      const mCandles = m5.data.map(parseKline);
      const dailyHit = dailySetups(dCandles);
      const orb = orbSetup(mCandles);
      scanned += 1;
      const tags = dailyHit ? [...dailyHit.tags] : [];
      if (orb.hit) tags.push('orb');
      if (tags.length) {
        hits.push({
          symbol: row.symbol,
          price: row.last,
          changePct: row.changePct,
          quoteVolume: row.quoteVolume,
          rsi: dailyHit?.rsi ?? null,
          tags,
          level: orb.hit ? orb.high : dailyHit?.level ?? null,
          orb: orb.hit ? { high: orb.high, low: orb.low, pct: orb.hit.pct } : null,
          priority: priority.has(row.symbol),
        });
      } else if (priority.has(row.symbol)) {
        hits.push({
          symbol: row.symbol,
          price: row.last,
          changePct: row.changePct,
          quoteVolume: row.quoteVolume,
          rsi: dailyHit?.rsi ?? null,
          tags: [],
          level: null,
          orb: null,
          priority: true,
          empty: true,
        });
      }
    } catch {
      failed += 1;
    } finally {
      done += 1;
      onProgress?.({ done, total: universe.length, failed });
    }
  });
  hits.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority ? -1 : 1;
    return b.quoteVolume - a.quoteVolume;
  });
  return {
    scanned,
    failed,
    universe: universe.length,
    hits,
    at: Date.now(),
    note: 'المسح قائمة رسوم طابقت قاعدة، وليست قائمة للشراء.',
  };
}
