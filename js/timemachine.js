import { loadKlinesPaged } from './api.js';
import { analyzeTimeframe, buildPlan, RULES } from './analysis.js';
import { utcDayStart } from './format.js';

const BAR = 5 * 60 * 1000;
const SESSION = 288;
export const SEED = 19;
const MIN_SESSIONS = 20;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function splitSessions(candles) {
  const days = new Map();
  const now = Date.now();
  for (const c of candles) {
    if (c.closeTime > now || c.time % BAR !== 0) continue;
    const day = utcDayStart(c.time);
    const slot = Math.round((c.time - day) / BAR);
    if (slot < 0 || slot >= SESSION) continue;
    if (!days.has(day)) days.set(day, new Map());
    days.get(day).set(slot, c);
  }
  const today = utcDayStart(now);
  const full = [];
  const short = [];
  for (const day of [...days.keys()].sort((a, b) => a - b)) {
    if (day >= today) continue;
    const map = days.get(day);
    if (map.size === SESSION) {
      const bars = [];
      for (let i = 0; i < SESSION; i++) bars.push(map.get(i));
      full.push({ day, bars });
    } else short.push({ day, bars: map.size });
  }
  return { full, short };
}

function buildPool(sessions) {
  const pool = Array.from({ length: SESSION }, () => []);
  for (let s = 0; s < sessions.length; s++) {
    const bars = sessions[s].bars;
    const prevDayClose = s > 0 ? sessions[s - 1].bars[SESSION - 1].close : null;
    for (let i = 0; i < SESSION; i++) {
      const pc = i === 0 ? prevDayClose : bars[i - 1].close;
      const b = bars[i];
      if (!(pc > 0) || !b) continue;
      pool[i].push([b.open / pc, b.high / pc, b.low / pc, b.close / pc]);
    }
  }
  return pool;
}

function wrapSlot(i) {
  return ((i % SESSION) + SESSION) % SESSION;
}

export function verdictAr(pt, ps, r) {
  if (pt + ps <= 0) return 'لم يبلغ أي مسار الهدف أو الوقف داخل الأفق.';
  const share = pt / (pt + ps);
  const even = 1 / (1 + r);
  const d = share - even;
  const oneR = Math.abs(r - 1) < 0.05;
  let head;
  if (Math.abs(d) < 0.05) head = oneR ? 'قريب من رمية عملة' : 'قريب من نقطة التعادل';
  else if (Math.abs(d) < 0.15) head = d > 0 ? 'يميل إلى الهدف' : 'يميل إلى الوقف';
  else head = d > 0 ? 'يميل بقوة إلى الهدف' : 'يميل بقوة إلى الوقف';
  const odds = `الهدف أولاً ${(100 * pt).toFixed(1)}% والوقف أولاً ${(100 * ps).toFixed(1)}%`;
  if (oneR) return `${head}: ${odds}.`;
  return `${head}: عند ${r.toFixed(2)}R يلزم أن يأتي الهدف أولاً في ${(100 * even).toFixed(0)}% من المسارات التي لمست طرفاً، وقد حدث في ${(100 * share).toFixed(0)}% (${odds}).`;
}

async function simulate(pool, plan, replays, seed, onProgress) {
  const long = plan.side !== 'short';
  const entry = plan.entry;
  const stop = plan.stop;
  const tPrices = plan.targets.map((t) => t.price);
  const risk = Math.abs(entry - stop);
  const rTarget = risk > 0 ? Math.abs(tPrices[0] - entry) / risk : 1;
  const now = Date.now();
  const day = utcDayStart(now);
  const slotNow = Math.floor((now - day) / BAR);
  const k = slotNow - 1;
  const remain = SESSION - 1 - Math.max(k, 0);
  const barsLeft = Math.max(remain, 36);
  const rng = mulberry32(seed);
  const counts = { target: 0, stop: 0, close: 0 };
  const perTarget = [0, 1, 2].map(() => ({ hit: 0, stop: 0, open: 0 }));
  const closes = [];
  let rSum = 0;
  for (let n = 0; n < replays; n++) {
    let p = entry;
    let t1 = null;
    let best = 0;
    let stopped = false;
    for (let step = 1; step <= barsLeft; step++) {
      const base = wrapSlot(Math.max(k, 0) + step);
      let slot = wrapSlot(base + (Math.floor(rng() * 5) - 2));
      let bag = pool[slot];
      if (!bag.length) bag = pool[base];
      if (!bag.length) continue;
      const ratio = bag[Math.floor(rng() * bag.length)];
      const hi = p * ratio[1];
      const lo = p * ratio[2];
      const cl = p * ratio[3];
      const hitStop = long ? lo <= stop : hi >= stop;
      if (hitStop) {
        if (!t1) t1 = 'stop';
        stopped = true;
      } else if (!t1 && (long ? hi >= tPrices[0] : lo <= tPrices[0])) {
        t1 = 'target';
      }
      if (!hitStop) {
        if (long ? hi >= tPrices[2] : lo <= tPrices[2]) best = 3;
        else if (long ? hi >= tPrices[1] : lo <= tPrices[1]) best = Math.max(best, 2);
        else if (long ? hi >= tPrices[0] : lo <= tPrices[0]) best = Math.max(best, 1);
      }
      p = cl;
      if (stopped) break;
    }
    const outcome = t1 || 'close';
    counts[outcome] += 1;
    for (let i = 0; i < 3; i++) {
      if (best >= i + 1) perTarget[i].hit += 1;
      else if (stopped) perTarget[i].stop += 1;
      else perTarget[i].open += 1;
    }
    const r = outcome === 'target' ? rTarget : outcome === 'stop' ? -1 : ((long ? p - entry : entry - p) / risk);
    rSum += r;
    closes.push(p);
    if (n % 500 === 0) {
      onProgress?.({ stage: 'مسارات', done: n, total: replays });
      await new Promise((res) => setTimeout(res, 0));
    }
  }
  closes.sort((a, b) => a - b);
  const q = (p) => closes[Math.min(closes.length - 1, Math.floor(p * closes.length))];
  const pt = counts.target / replays;
  const ps = counts.stop / replays;
  const pn = counts.close / replays;
  const notes = [];
  if (pn > 0.4) notes.push(`${(pn * 100).toFixed(1)}% من المسارات لم تلمس الهدف الأول ولا الوقف حتى نهاية الأفق.`);
  return {
    replays,
    seed,
    barsLeft,
    extended: remain < 36,
    pTarget: pt,
    pStop: ps,
    pNeither: pn,
    avgR: rSum / replays,
    rTarget,
    median: q(0.5),
    p5: q(0.05),
    p95: q(0.95),
    perTarget,
    verdict: verdictAr(pt, ps, rTarget),
    notes,
  };
}

function sliceUntil(candles, closeTime, max = 500) {
  let lo = 0;
  let hi = candles.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (candles[mid].closeTime <= closeTime) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (ans < 0) return [];
  return candles.slice(Math.max(0, ans + 1 - max), ans + 1);
}

function resolveTrade(plan, future) {
  const long = plan.side !== 'short';
  let filledAt = null;
  let start = 0;
  if (plan.entryMode === 'in-zone') {
    filledAt = plan.entry;
    start = 0;
  } else {
    for (let j = 0; j < Math.min(24, future.length); j++) {
      const c = future[j];
      if (long ? c.low <= plan.stop : c.high >= plan.stop) return { status: 'cancel' };
      const touched = long ? c.low <= plan.entry : c.high >= plan.entry;
      if (!touched) continue;
      const gapped = long ? c.open < plan.zoneLow : c.open > plan.zoneHigh;
      if (gapped) return { status: 'cancel' };
      filledAt = plan.entry;
      if (long && c.low <= plan.stop) return { status: 'filled', best: 0, outcome: 'stop' };
      if (!long && c.high >= plan.stop) return { status: 'filled', best: 0, outcome: 'stop' };
      start = j + 1;
      break;
    }
  }
  if (filledAt == null) return { status: 'cancel' };
  let best = 0;
  for (let j = start; j < future.length; j++) {
    const c = future[j];
    const hitStop = long ? c.low <= plan.stop : c.high >= plan.stop;
    let hit = 0;
    if (long ? c.high >= plan.targets[2].price : c.low <= plan.targets[2].price) hit = 3;
    else if (long ? c.high >= plan.targets[1].price : c.low <= plan.targets[1].price) hit = 2;
    else if (long ? c.high >= plan.targets[0].price : c.low <= plan.targets[0].price) hit = 1;
    if (hitStop) return { status: 'filled', best, outcome: 'stop' };
    if (hit > best) best = hit;
    if (best === 3) return { status: 'filled', best, outcome: 'target' };
  }
  return { status: 'filled', best, outcome: 'open' };
}

async function replayTechnical(symbol, onProgress) {
  onProgress?.({ stage: 'تاريخ القواعد' });
  const [m15, h1, h4, d1] = await Promise.all([
    loadKlinesPaged(symbol, '15m', 21 * 96 + 240),
    loadKlinesPaged(symbol, '1h', 21 * 24 + 240),
    loadKlinesPaged(symbol, '4h', 500),
    loadKlinesPaged(symbol, '1d', 420),
  ]);
  const testStart = Date.now() - 21 * 24 * 60 * 60 * 1000;
  const closedH1 = h1.filter((c) => c.closeTime <= Date.now() && c.time >= testStart);
  const stats = { signals: 0, filled: 0, cancelled: 0, targets: [0, 1, 2].map(() => ({ hit: 0, stop: 0, open: 0 })) };
  let cursor = 0;
  while (cursor < closedH1.length) {
    const bar = closedH1[cursor];
    const book = {
      '15m': sliceUntil(m15, bar.closeTime),
      '1h': sliceUntil(h1, bar.closeTime),
      '4h': sliceUntil(h4, bar.closeTime),
      '1d': sliceUntil(d1, bar.closeTime),
    };
    if (RULES.tfOrder.some((tf) => book[tf].length < 210)) {
      cursor += 1;
      continue;
    }
    const tfs = {};
    for (const tf of RULES.tfOrder) tfs[tf] = analyzeTimeframe(book[tf]);
    const plan = buildPlan(tfs, bar.close, null);
    if (!plan.ok) {
      cursor += 1;
      if (cursor % 20 === 0) {
        onProgress?.({ stage: 'تاريخ القواعد', done: cursor, total: closedH1.length });
        await new Promise((r) => setTimeout(r, 0));
      }
      continue;
    }
    stats.signals += 1;
    const future = h1.filter((c) => c.time > bar.time && c.closeTime <= Date.now());
    const trade = resolveTrade(plan, future);
    if (trade.status !== 'filled') {
      stats.cancelled += 1;
      cursor += 1;
      continue;
    }
    stats.filled += 1;
    for (let i = 0; i < 3; i++) {
      if (trade.best >= i + 1) stats.targets[i].hit += 1;
      else if (trade.outcome === 'stop') stats.targets[i].stop += 1;
      else stats.targets[i].open += 1;
    }
    const exitIndex = future.findIndex((c) => {
      const long = plan.side !== 'short';
      const hitStop = long ? c.low <= plan.stop : c.high >= plan.stop;
      const hitT = long ? c.high >= plan.targets[0].price : c.low <= plan.targets[0].price;
      return hitStop || hitT || c.time === future[future.length - 1]?.time;
    });
    const consumed = exitIndex >= 0 ? exitIndex + 1 : 1;
    const nextTime = future[Math.min(consumed, future.length - 1)]?.time || bar.time;
    while (cursor < closedH1.length && closedH1[cursor].time <= nextTime) cursor += 1;
  }
  stats.note = 'إعادة القواعد الفنية نفسها على شموع مغلقة لآخر 21 يوماً تقريباً. لا تشمل التمويل ولا الفائدة المفتوحة. إذا لم تُحسم الصفقة حتى نهاية البيانات تُحسب مفتوحة ولا تدخل في النسبة.';
  return stats;
}

function historyOrb(sessions, plan) {
  const long = plan.side !== 'short';
  const riskPct = Math.abs(plan.entry - plan.stop) / plan.entry;
  const targetR = plan.targets?.[0]?.rr || (Math.abs(plan.targets[0].price - plan.entry) / Math.abs(plan.entry - plan.stop));
  const startSlot = plan.rangeMode === 'london' ? 96 : plan.rangeMode === 'ny' ? 156 : 0;
  const stats = { sessions: sessions.length, triggered: 0, filled: 0, targets: [0, 1, 2].map(() => ({ hit: 0, stop: 0, open: 0 })), cancelled: 0 };
  for (const session of sessions) {
    const range = session.bars.slice(startSlot, startSlot + 3);
    if (range.length < 3) continue;
    const high = Math.max(...range.map((b) => b.high));
    const low = Math.min(...range.map((b) => b.low));
    let trig = null;
    for (let i = startSlot + 3; i < SESSION; i++) {
      const b = session.bars[i];
      if (long ? b.close > high : b.close < low) { trig = i; break; }
    }
    if (trig == null) continue;
    stats.triggered += 1;
    const entry = session.bars[trig].close;
    const stop = long ? entry * (1 - riskPct) : entry * (1 + riskPct);
    const risk = Math.abs(entry - stop);
    if (!(risk > 0) || !(targetR > 0)) continue;
    const levels = [1, 2, 3].map((mult) => (long ? entry + mult * targetR * risk : entry - mult * targetR * risk));
    let best = 0;
    let outcome = 'open';
    for (let i = trig + 1; i < SESSION; i++) {
      const b = session.bars[i];
      const hitStop = long ? b.low <= stop : b.high >= stop;
      let hit = 0;
      if (long ? b.high >= levels[2] : b.low <= levels[2]) hit = 3;
      else if (long ? b.high >= levels[1] : b.low <= levels[1]) hit = 2;
      else if (long ? b.high >= levels[0] : b.low <= levels[0]) hit = 1;
      if (hitStop) { outcome = 'stop'; break; }
      if (hit > best) best = hit;
      if (best === 3) { outcome = 'target'; break; }
    }
    stats.filled += 1;
    for (let i = 0; i < 3; i++) {
      if (best >= i + 1) stats.targets[i].hit += 1;
      else if (outcome === 'stop') stats.targets[i].stop += 1;
      else stats.targets[i].open += 1;
    }
  }
  stats.note = 'اختراق نطاق 15 دقيقة على كل يوم UTC مكتمل. الوقف بنفس نسبة مخاطرة الخطة. الأهداف عند R الخطة ثم ضعفه ثم ثلاثة أمثاله. إذا مُس الوقف والهدف في شمعة واحدة يُحتسب الوقف.';
  stats.targetR = targetR;
  return stats;
}

export async function runTimeMachine(symbol, plan, onProgress) {
  if (!plan?.entry || !plan?.stop || !plan?.targets?.length) {
    throw new Error('لا توجد خطة بأرقام دخول ووقف وهدف.');
  }
  onProgress?.({ stage: 'تنزيل شموع 5 دقائق' });
  const raw = await loadKlinesPaged(symbol, '5m', 62 * SESSION);
  const { full, short } = splitSessions(raw);
  if (full.length < MIN_SESSIONS) {
    throw new Error(`الأيام الكاملة ${full.length} فقط، والمطلوب ${MIN_SESSIONS} على الأقل. لم تُعرض نسب.`);
  }
  const pool = buildPool(full);
  if (pool.some((bag, i) => i > 0 && bag.length === 0)) {
    throw new Error('تجمع العوائد ناقص، أُلغي الحساب حتى لا نملأ الفراغ.');
  }
  const mc = await simulate(pool, plan, 10000, SEED, onProgress);
  mc.sessions = full.length;
  mc.shortSessions = short.length;
  mc.from = full[0].day;
  mc.to = full[full.length - 1].day;
  let history = null;
  if (plan.origin === 'analysis') {
    history = await replayTechnical(symbol, onProgress);
    history.kind = 'analysis';
  } else {
    history = historyOrb(full, plan);
    history.kind = 'orb';
  }
  return { mc, history };
}
