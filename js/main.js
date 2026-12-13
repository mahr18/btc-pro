import { MARKETS, marketById, marketFromSymbol } from './markets.js';
import { hostLabel, loadBook, loadFilters, loadKlines, loadTicker, openStream } from './api.js';
import { loadDerivatives, loadFearGreed, loadGoldSpot } from './context.js';
import { analyzeMarket, analyzeTimeframe } from './analysis.js';
import { vwapSince } from './profile.js';
import { utcDayStart } from './format.js';
import { scanMarket } from './scanner.js';
import { evaluateEntry } from './entry.js';
import { buildExit } from './exitmath.js';
import { runTimeMachine } from './timemachine.js';
import { judgeRisk, sizePosition } from './risk.js';
import { loadNews } from './news.js';
import { loadAlerts, loadLosses, loadRisk, saveAlerts, saveLosses, saveRisk, todayKey } from './store.js';
import { mountChart } from './chart.js';
import {
  chartLines, fillChrome, markNav, openHelp, paintAbout, paintAlerts, paintAnalysis, paintBanner, paintEntry,
  paintExit, paintLegend, paintNews, paintOhlc, paintQuote, paintRisk, paintScan, paintTime, showView,
} from './render.js';

const state = {
  marketId: 'BTC',
  extra: null,
  market: marketById('BTC'),
  tf: '1h',
  view: 'analysis',
  ticker: null,
  candles: null,
  filters: null,
  hosts: [],
  hostLabel: '',
  analysis: null,
  derivatives: null,
  fng: null,
  gold: null,
  goldStatus: 'idle',
  ws: 'connecting',
  updatedAt: 0,
  error: null,
  warning: null,
  scan: { status: 'idle' },
  entry: { mode: 'utc', level: '', minVol: '', running: false, result: null, prevStatus: null },
  exitMethod: 'atr',
  adopted: null,
  exitCalc: null,
  tm: { status: 'idle' },
  risk: loadRisk(),
  alerts: loadAlerts(),
  losses: loadLosses(),
  alertOp: 'above',
  news: { status: 'idle', items: [] },
  klines5: null,
  pendingArm: null,
};

let chart = null;
let stream = null;
let gen = 0;
const bookCache = new Map();
const bootT = performance.now();
let audioCtx = null;

function rememberBook(symbol) {
  if (!state.ticker || !state.candles?.['1h']) return;
  bookCache.set(symbol, {
    ticker: state.ticker,
    candles: state.candles,
    filters: state.filters,
    hostLabel: state.hostLabel,
    at: state.updatedAt || Date.now(),
  });
}

function recallBook(symbol) {
  return bookCache.get(symbol) || null;
}

function market() {
  return state.extra || marketById(state.marketId);
}

function uid() {
  return crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function hideBoot() {
  const boot = document.getElementById('boot');
  if (!boot) return;
  boot.classList.add('hide');
  boot.setAttribute('aria-hidden', 'true');
}

function activePlan() {
  if (state.adopted?.entry && state.adopted.stop && state.adopted.targets?.length) return state.adopted;
  const plan = state.analysis?.plan;
  if (plan?.ok) return { ...plan, origin: 'analysis' };
  return null;
}

function publish() {
  const m = market();
  const indicators = {};
  const closes = {};
  for (const tf of ['15m', '1h', '4h', '1d']) {
    const view = state.analysis?.tfs?.[tf];
    closes[tf] = (state.candles?.[tf] || []).map((c) => c.close);
    if (!view) continue;
    indicators[tf] = {
      rsi: view.rsi, ema20: view.ema20, ema50: view.ema50, ema200: view.ema200,
      close: view.close, atr: view.atr,
    };
  }
  window.__btc = {
    symbol: m.binance,
    market: m.id,
    kind: m.kind,
    price: state.ticker?.last ?? null,
    changePct: state.ticker?.changePct ?? null,
    high: state.ticker?.high ?? null,
    low: state.ticker?.low ?? null,
    quoteVolume: state.ticker?.quoteVolume ?? null,
    gold: state.gold,
    fng: state.fng,
    derivatives: state.derivatives ? {
      source: state.derivatives.source || null,
      funding: state.derivatives.funding ?? null,
      oiUsd: state.derivatives.oiUsd ?? null,
      unavailable: !!state.derivatives.unavailable,
    } : null,
    host: state.hostLabel,
    tf: state.tf,
    indicators,
    closes,
    plan: state.analysis?.plan?.ok ? {
      side: state.analysis.plan.side,
      entry: state.analysis.plan.entry,
      stop: state.analysis.plan.stop,
      grade: state.analysis.plan.grade,
      targets: state.analysis.plan.targets.map((t) => t.price),
    } : null,
  };
  window.__tf = state.tf;
}

function recompute() {
  state.market = market();
  if (!state.candles || !state.ticker) {
    paintQuote(state);
    return;
  }
  state.analysis = analyzeMarket(state.candles, state.ticker.last, state.market, {
    changePct: state.ticker.changePct,
    derivatives: state.derivatives,
    fng: state.fng,
    gold: state.gold,
  });
  paintQuote(state);
  paintAnalysis(state);
  paintBanner(state);
  if (state.view === 'exit') {
    state.exitCalc = computeExit();
    paintExit(state, state.exitCalc);
  }
  if (state.view === 'entry') paintEntry(state);
  if (state.view === 'risk') paintRisk(state, riskResult());
  publish();
}

function syncChart() {
  const view = state.analysis?.tfs?.[state.tf];
  const candles = state.candles?.[state.tf];
  if (!view || !candles?.length) return;
  if (!chart) {
    try {
      chart = mountChart(document.getElementById('chart'), {
        onCrosshair(bar) {
          paintOhlc(bar || lastBar(), state.filters?.tick);
        },
      });
    } catch {
      state.error = 'تعذر تشغيل الرسم.';
      paintBanner(state);
      return;
    }
  }
  const sessionStart = state.analysis?.contextInput?.session?.start;
  const vwap = (sessionStart && vwapSince(candles, sessionStart)) || vwapSince(candles, utcDayStart(Date.now()));
  chart.setData(candles, `${market().binance}:${state.tf}`, {
    ...view,
    vwapSeries: vwap?.series || [],
    lines: chartLines(state),
  }, state.filters?.tick);
  requestAnimationFrame(() => chart.resize());
  paintOhlc(lastBar(), state.filters?.tick);
}

function lastBar() {
  const rows = state.candles?.[state.tf];
  return rows?.[rows.length - 1] || null;
}

function showPartialChart(candles, tickSize) {
  const view = analyzeTimeframe(candles);
  if (!view) return;
  if (!chart) {
    try {
      chart = mountChart(document.getElementById('chart'), {
        onCrosshair(bar) { paintOhlc(bar || lastBar(), state.filters?.tick); },
      });
    } catch { return; }
  }
  chart.setData(candles, `${market().binance}:partial:${state.tf}`, { ...view, vwapSeries: [], lines: [] }, tickSize);
  paintOhlc(candles[candles.length - 1], tickSize);
  if (!window.__firstPaintMs) window.__firstPaintMs = Math.round(performance.now() - bootT);
}

async function extras(token) {
  const m = market();
  const jobs = [
    loadDerivatives(m).catch(() => ({ unavailable: true, note: 'بيانات العقود الآجلة غير متاحة من هذا الاتصال.' })),
    loadFearGreed().catch(() => null),
  ];
  if (m.kind === 'gold') jobs.push(loadGoldSpot().catch(() => null));
  const [der, fng, gold] = await Promise.all(jobs);
  if (token !== gen) return;
  state.derivatives = der;
  state.fng = fng;
  if (m.kind === 'gold') {
    if (gold) {
      state.gold = gold;
      state.goldStatus = 'ok';
    } else state.goldStatus = state.gold ? 'ok' : 'down';
  }
  recompute();
  syncChart();
}

function applyCached(hit) {
  state.ticker = hit.ticker;
  state.candles = hit.candles;
  state.filters = hit.filters;
  state.hostLabel = hit.hostLabel;
  state.updatedAt = hit.at;
  state.error = null;
  recompute();
  syncChart();
  hideBoot();
}

async function load(quiet) {
  const m = market();
  const token = ++gen;
  state.market = m;
  if (m.kind === 'gold' && !state.gold) state.goldStatus = 'loading';
  const cached = recallBook(m.binance);
  if (!quiet && cached) {
    applyCached(cached);
    openWs();
  } else if (!quiet) {
    state.error = null;
    state.warning = null;
    if (!state.ticker || state.ticker.symbol !== m.binance) {
      state.ticker = null;
      state.analysis = null;
      paintQuote(state);
      paintAnalysis(state);
    }
    paintBanner(state);
  }
  try {
    const sym = m.binance;
    const tickP = loadTicker(sym);
    const filtersP = loadFilters(sym);
    const klineP = Object.fromEntries(['15m', '1h', '4h', '1d'].map((tf) => [tf, loadKlines(sym, tf, 500)]));
    const tick = await tickP;
    const hour = await klineP['1h'];
    if (token !== gen) return;
    state.ticker = tick.ticker;
    const sameBook = state.candles?.['1d'] && recallBook(sym);
    state.candles = sameBook ? { ...state.candles, '1h': hour.candles } : { '1h': hour.candles };
    state.hosts = [tick.host, hour.host];
    state.hostLabel = hostLabel(state.hosts);
    state.updatedAt = Date.now();
    state.error = null;
    paintQuote(state);
    hideBoot();
    if (!sameBook && state.tf === '1h') showPartialChart(hour.candles, state.filters?.tick);
    if (!quiet || !stream) openWs();
    const [m15, h4, d1, filters] = await Promise.all([klineP['15m'], klineP['4h'], klineP['1d'], filtersP]);
    if (token !== gen) return;
    state.filters = filters || state.filters;
    state.candles = {
      '15m': m15.candles,
      '1h': hour.candles,
      '4h': h4.candles,
      '1d': d1.candles,
    };
    state.hosts = [...new Set([tick.host, hour.host, m15.host, h4.host, d1.host])];
    state.hostLabel = hostLabel(state.hosts);
    state.updatedAt = Date.now();
    rememberBook(sym);
    recompute();
    syncChart();
    extras(token);
    prefetch(sym);
    if (state.pendingArm) {
      const pending = state.pendingArm;
      state.pendingArm = null;
      state.entry.mode = pending.level ? 'level' : (m.kind === 'gold' ? 'london' : 'utc');
      state.entry.level = pending.level || '';
      showView('entry');
      state.view = 'entry';
      const input = document.getElementById('entry-level');
      if (input && pending.level) input.value = pending.level;
      if (pending.auto) await arm();
    }
  } catch {
    if (token !== gen) return;
    if (!quiet || !state.candles) {
      state.error = 'تعذر تحميل البيانات من بينانس. لا تُعرض أرقام بديلة.';
      paintBanner(state);
      hideBoot();
    } else {
      state.warning = 'تعذر التحديث. تُعرض آخر بيانات نجحت، مع وقتها أعلاه.';
      paintBanner(state);
    }
  }
}

function streamList() {
  const symbols = new Set([market().binance]);
  for (const alert of state.alerts) {
    if (!alert.triggeredAt && alert.basis !== 'spot') symbols.add(alert.symbol);
  }
  const parts = [...symbols].map((s) => `${s.toLowerCase()}@ticker`);
  parts.push(`${market().binance.toLowerCase()}@kline_${state.tf}`);
  if (state.entry.running && state.tf !== '5m') parts.push(`${market().binance.toLowerCase()}@kline_5m`);
  return parts.join('/');
}

async function prefetch(current) {
  if (state.prefetching) return;
  state.prefetching = true;
  await Promise.all(MARKETS.filter((item) => item.binance !== current && !recallBook(item.binance)).map(async (item) => {
    try {
      const [tick, book, filters] = await Promise.all([
        loadTicker(item.binance),
        loadBook(item.binance),
        loadFilters(item.binance),
      ]);
      bookCache.set(item.binance, {
        ticker: tick.ticker,
        candles: book.candles,
        filters,
        hostLabel: hostLabel([...book.hosts, tick.host]),
        at: Date.now(),
      });
    } catch {
      /* يُعاد المحاولة عند فتح الرمز */
    }
  }));
  state.prefetching = false;
}

function openWs() {
  stream?.close();
  if (state.ws !== 'live') state.ws = 'connecting';
  stream = openStream(streamList, {
    onStatus(status) {
      state.ws = status === 'poll' ? 'poll' : 'live';
      paintQuote(state);
    },
    onTicker(tick) {
      checkAlerts(tick);
      if (tick.symbol !== market().binance) return;
      state.ticker = { ...(state.ticker || {}), ...tick, symbol: tick.symbol };
      paintQuote(state);
      chart?.follow(tick.last, tick.eventTime);
      if (state.view === 'entry') paintEntry(state);
      publish();
    },
    onKline(msg) {
      const k = msg.k;
      if (!k || k.s !== market().binance) return;
      const candle = {
        time: k.t, open: Number(k.o), high: Number(k.h), low: Number(k.l), close: Number(k.c),
        volume: Number(k.v), closeTime: k.T, quoteVolume: Number(k.q), takerBuyBase: Number(k.V),
      };
      if (![candle.open, candle.high, candle.low, candle.close].every(Number.isFinite)) return;
      if (k.i === state.tf) {
        const rows = state.candles?.[state.tf];
        if (rows) {
          const idx = rows.findIndex((c) => c.time === candle.time);
          if (idx >= 0) rows[idx] = candle;
          else rows.push(candle);
        }
        chart?.upsert(candle);
        paintOhlc(candle, state.filters?.tick);
        if (k.x) recompute();
      }
      if (state.entry.running && k.i === '5m' && k.x) {
        const list = state.klines5 || [];
        const idx = list.findIndex((c) => c.time === candle.time);
        if (idx >= 0) list[idx] = candle;
        else list.push(candle);
        list.sort((a, b) => a.time - b.time);
        state.klines5 = list;
        evalEntry(true);
      }
    },
  });
}

function checkAlerts(tick) {
  let changed = false;
  for (const alert of state.alerts) {
    if (alert.triggeredAt || alert.basis === 'spot' || alert.symbol !== tick.symbol) continue;
    const hit = alert.op === 'above' ? tick.last >= alert.price : tick.last <= alert.price;
    if (!hit) continue;
    alert.triggeredAt = Date.now();
    changed = true;
    notify('تنبيه سعر', `${alert.symbol} ${alert.op === 'above' ? 'عند أو فوق' : 'عند أو تحت'} ${alert.price}. لم يُنفَّذ أمر.`, { sound: true });
  }
  if (!changed) return;
  saveAlerts(state.alerts);
  if (state.view === 'alerts') paintAlerts(state);
}

function beep() {
  try {
    audioCtx = audioCtx || new AudioContext();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = 880;
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.28);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
  } catch { /* الصوت اختياري */ }
}

function notify(title, body, opts = {}) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = `${title} — ${body}`;
  box.appendChild(el);
  document.getElementById('quote')?.classList.add(opts.sound ? 'tick-down' : 'tick-up');
  setTimeout(() => el.remove(), 7000);
  if (opts.sound) beep();
  if (window.Notification?.permission === 'granted') {
    try { new Notification(title, { body, lang: 'ar' }); } catch { /* ignore */ }
  }
  navigator.vibrate?.(140);
}

function evalEntry(fromLive) {
  const res = evaluateEntry(state.klines5 || [], Date.now(), {
    mode: state.entry.mode,
    level: state.entry.level,
    minVolumeX: state.entry.minVol,
  });
  const prev = state.entry.prevStatus;
  state.entry.result = res;
  if (fromLive && prev && prev !== 'triggered' && res.status === 'triggered' && !res.late) {
    notify('تحقق شرط الدخول', res.reason);
  }
  state.entry.prevStatus = res.status;
  if (state.view === 'entry') paintEntry(state);
}

async function arm() {
  state.entry.level = document.getElementById('entry-level')?.value || state.entry.level || '';
  state.entry.minVol = document.getElementById('entry-vol')?.value || '';
  const modeBtn = document.querySelector('#entry-mode button[aria-pressed="true"]');
  if (modeBtn) state.entry.mode = modeBtn.dataset.entryMode;
  if (state.entry.mode === 'level' && !(Number(state.entry.level) > 0)) {
    state.entry.running = false;
    state.entry.result = { status: 'no-data', reason: 'اكتب مستوى سعراً أكبر من صفر قبل المراقبة.' };
    paintEntry(state);
    return;
  }
  if (state.entry.minVol.trim() && !(Number(state.entry.minVol) > 0)) {
    state.entry.result = { status: 'no-data', reason: 'مضاعف الحجم يجب أن يكون رقماً أكبر من صفر، أو اتركه فارغاً.' };
    paintEntry(state);
    return;
  }
  state.entry.running = true;
  const pack = await loadKlines(market().binance, '5m', 300);
  state.klines5 = pack.candles;
  state.entry.prevStatus = null;
  evalEntry(false);
  openWs();
  state.view = 'entry';
  showView('entry');
}

function computeExit() {
  const plan = state.analysis?.plan;
  const entry = plan?.ok ? plan.entry : state.ticker?.last;
  return buildExit({
    side: plan?.ok ? plan.side : 'long',
    entry,
    method: state.exitMethod,
    atr: state.analysis?.tfs?.['1h']?.atr,
    atrK: document.getElementById('exit-atr')?.value || '1.5',
    pct: document.getElementById('exit-pct')?.value || '1',
    orHigh: state.entry.result?.range?.high,
    orLow: state.entry.result?.range?.low,
    structureStop: plan?.ok ? plan.stop : null,
    tick: state.filters?.tick,
  });
}

function toolPlan() {
  const plan = activePlan();
  if (plan) return plan;
  const calc = computeExit();
  return calc.ok ? calc : null;
}

function riskResult() {
  const plan = toolPlan();
  const sizing = sizePosition({
    account: state.risk.account,
    riskPct: state.risk.riskPct,
    entry: plan?.entry,
    stop: plan?.stop,
    bufferPct: state.risk.bufferPct,
    maxPositionPct: state.risk.maxPositionPct,
    step: state.filters?.step,
    minNotional: state.filters?.minNotional,
  });
  return {
    ...judgeRisk({
      sizing,
      entry: plan?.entry,
      stop: plan?.stop,
      target: plan?.targets?.[0]?.price,
      minRr: state.risk.minRr,
      dailyLimit: state.risk.dailyLimit,
      losses: state.losses,
      tradesToday: state.losses.filter((x) => x.date === todayKey() && x.kind === 'trade').length,
      maxTrades: state.risk.maxTrades,
      side: plan?.side,
    }),
    sizing,
  };
}

function readRisk() {
  const g = (id) => document.getElementById(id)?.value ?? '';
  state.risk = {
    account: g('risk-account'),
    riskPct: g('risk-pct'),
    dailyLimit: g('risk-daily'),
    maxTrades: g('risk-trades'),
    bufferPct: g('risk-buffer') || '10',
    maxPositionPct: g('risk-pos') || '75',
    minRr: g('risk-minrr') || '1',
  };
  saveRisk(state.risk);
}

function go(view) {
  if (view === 'more') {
    const sheet = document.getElementById('sheet');
    sheet.hidden = !sheet.hidden;
    return;
  }
  document.getElementById('sheet').hidden = true;
  state.view = view;
  showView(view);
  if (view === 'analysis') requestAnimationFrame(() => chart?.resize());
  if (view === 'scan') paintScan(state.scan.status ? state.scan : { status: 'idle' });
  if (view === 'entry') paintEntry(state);
  if (view === 'exit') {
    state.exitCalc = computeExit();
    paintExit(state, state.exitCalc);
  }
  if (view === 'time') paintTime(state.tm);
  if (view === 'risk') paintRisk(state, riskResult());
  if (view === 'alerts') paintAlerts(state);
  if (view === 'news') {
    if (state.news.status === 'idle') fetchNews();
    else paintNews(state.news);
  }
  if (view === 'about') paintAbout();
}

async function runScan() {
  state.scan = { status: 'run', done: 0, total: 1 };
  go('scan');
  try {
    const res = await scanMarket((p) => {
      state.scan = { status: 'run', ...p };
      paintScan(state.scan);
    }, MARKETS.map((m) => m.binance));
    state.scan = { status: 'done', ...res };
  } catch {
    state.scan = { status: 'error', error: 'تعذر الفحص. لا تُعرض نتائج بديلة.' };
  }
  paintScan(state.scan);
}

async function runTm() {
  let plan = activePlan();
  if (!plan) {
    const calc = computeExit();
    if (!calc.ok) {
      state.tm = { status: 'error', error: calc.reason || 'لا توجد خطة بأرقام دخول ووقف وهدف.' };
      paintTime(state.tm);
      return;
    }
    plan = { ...calc, origin: 'exit', rangeMode: state.entry.mode };
  }
  state.tm = { status: 'run', stage: 'تنزيل البيانات', done: 0, total: 1 };
  paintTime(state.tm);
  try {
    const result = await runTimeMachine(market().binance, plan, (p) => {
      state.tm = { status: 'run', stage: p.stage || '', done: p.done || 0, total: p.total || 0 };
      paintTime(state.tm);
    });
    state.tm = { status: 'done', ...result };
  } catch (err) {
    state.tm = { status: 'error', error: err?.message || 'تعذر الحساب' };
  }
  paintTime(state.tm);
}

function addAlert(price, op, basis = 'chart') {
  const error = document.getElementById('alert-error');
  const raw = String(price ?? '').trim().replace(/,/g, '');
  const value = Number(raw);
  if (!raw) {
    if (error) error.textContent = 'اكتب السعر الذي تريد التنبيه عنده.';
    return;
  }
  if (!(value > 0)) {
    if (error) error.textContent = 'السعر يجب أن يكون رقماً أكبر من صفر.';
    return;
  }
  if (error) error.textContent = '';
  const alert = {
    id: uid(),
    symbol: basis === 'spot' ? 'XAUUSD' : market().binance,
    basis,
    op,
    price: value,
    triggeredAt: null,
  };
  const live = basis === 'spot' ? state.gold?.price : state.ticker?.last;
  if (Number.isFinite(live) && (op === 'above' ? live >= value : live <= value)) {
    alert.triggeredAt = Date.now();
    notify('التنبيه متحقق الآن', 'السعر عند الشرط بالفعل. لم يُنفَّذ أمر.');
  }
  state.alerts.push(alert);
  saveAlerts(state.alerts);
  paintAlerts(state);
  openWs();
}

function alertsFromPlan() {
  const plan = activePlan();
  if (!plan) {
    notify('تنبيه', 'لا توجد خطة لنسخ وقفها وأهدافها.');
    return;
  }
  const long = plan.side !== 'short';
  addAlert(plan.stop, long ? 'below' : 'above');
  for (const target of plan.targets || []) addAlert(target.price, long ? 'above' : 'below');
}

async function fetchNews() {
  state.news = { status: 'run', items: [] };
  paintNews(state.news);
  try {
    const items = await loadNews();
    state.news = { status: 'done', items };
  } catch {
    state.news = { status: 'error', items: [] };
  }
  paintNews(state.news);
}

async function refreshGold() {
  const watching = market().kind === 'gold' || state.alerts.some((alert) => alert.basis === 'spot' && !alert.triggeredAt);
  if (!watching) return;
  try {
    const gold = await loadGoldSpot();
    state.gold = gold;
    state.goldStatus = 'ok';
    let hitOne = false;
    for (const alert of state.alerts) {
      if (alert.basis !== 'spot' || alert.triggeredAt) continue;
      const hit = alert.op === 'above' ? gold.price >= alert.price : gold.price <= alert.price;
      if (!hit) continue;
      alert.triggeredAt = Date.now();
      hitOne = true;
      notify('تنبيه السبوت', `XAUUSD ${alert.op === 'above' ? 'عند أو فوق' : 'عند أو تحت'} ${alert.price}`, { sound: true });
    }
    if (hitOne) saveAlerts(state.alerts);
    if (market().kind === 'gold') recompute();
    else if (hitOne) paintAlerts(state);
  } catch {
    if (!state.gold) state.goldStatus = 'down';
    if (market().kind === 'gold') recompute();
  }
}

document.addEventListener('click', (event) => {
  const goBtn = event.target.closest('[data-go]');
  if (goBtn) {
    go(goBtn.dataset.go);
    return;
  }
  const mkt = event.target.closest('[data-market]');
  if (mkt) {
    state.marketId = mkt.dataset.market;
    state.extra = null;
    state.adopted = null;
    state.entry.mode = state.marketId === 'XAU' ? 'london' : 'utc';
    state.entry.running = false;
    state.entry.result = null;
    load(false);
    return;
  }
  const tf = event.target.closest('[data-tf]');
  if (tf) {
    state.tf = tf.dataset.tf;
    window.__tf = state.tf;
    markNav(state.view);
    syncChart();
    paintLegend(state);
    openWs();
    if (Date.now() - state.updatedAt > 20000) load(true);
    return;
  }
  const entryMode = event.target.closest('[data-entry-mode]');
  if (entryMode) {
    state.entry.mode = entryMode.dataset.entryMode;
    paintEntry(state);
    return;
  }
  const stop = event.target.closest('[data-stop]');
  if (stop) {
    state.exitMethod = stop.dataset.stop;
    state.exitCalc = computeExit();
    paintExit(state, state.exitCalc);
    return;
  }
  const op = event.target.closest('[data-op]');
  if (op) {
    state.alertOp = op.dataset.op;
    document.querySelectorAll('#alert-op button').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn === op ? 'true' : 'false');
    });
    return;
  }
  const help = event.target.closest('[data-help]');
  if (help) {
    openHelp(help.dataset.help);
    return;
  }
  const action = event.target.closest('[data-action]')?.dataset?.action;
  if (!action) return;
  if (action === 'close-help') document.getElementById('help').hidden = true;
  if (action === 'reload') load(false);
  if (action === 'scan') runScan();
  if (action === 'open-symbol') {
    const symbol = event.target.closest('[data-symbol]').dataset.symbol;
    const known = MARKETS.find((m) => m.binance === symbol);
    if (known) {
      state.marketId = known.id;
      state.extra = null;
    } else state.extra = marketFromSymbol(symbol);
    state.entry.running = false;
    go('analysis');
    load(false);
  }
  if (action === 'arm-hit') {
    const btn = event.target.closest('[data-action]');
    if (window.Notification?.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    const symbol = btn.dataset.symbol;
    const known = MARKETS.find((m) => m.binance === symbol);
    if (known) {
      state.marketId = known.id;
      state.extra = null;
    } else state.extra = marketFromSymbol(symbol);
    state.pendingArm = { level: btn.dataset.level, auto: true };
    state.entry.running = false;
    load(false);
  }
  if (action === 'arm') {
    if (window.Notification?.permission === 'default') Notification.requestPermission().catch(() => {});
    arm().catch(() => notify('الدخول', 'تعذر تحميل شموع 5 دقائق.'));
  }
  if (action === 'disarm') {
    state.entry.running = false;
    openWs();
    paintEntry(state);
  }
  if (action === 'adopt') {
    const calc = computeExit();
    state.exitCalc = calc;
    paintExit(state, calc);
    if (!calc.ok) return;
    state.adopted = {
      ...calc,
      origin: state.entry.mode === 'level' ? 'level' : 'orb',
      rangeMode: state.entry.mode,
    };
    notify('الخروج', 'اعتُمدت الأرقام للحجم وآلة الزمن. لم يُرسل أمر.');
  }
  if (action === 'timemachine') runTm();
  if (action === 'log-loss') {
    const amount = Number(document.getElementById('risk-loss-amt')?.value);
    if (!(amount > 0)) {
      notify('المخاطرة', 'اكتب مبلغ خسارة أكبر من صفر ثم سجّله.');
      return;
    }
    state.losses.push({ id: uid(), date: todayKey(), kind: 'loss', amount, ts: Date.now() });
    saveLosses(state.losses);
    paintRisk(state, riskResult());
  }
  if (action === 'log-trade') {
    state.losses.push({ id: uid(), date: todayKey(), kind: 'trade', amount: 0, ts: Date.now() });
    saveLosses(state.losses);
    paintRisk(state, riskResult());
  }
  if (action === 'add-alert') addAlert(document.getElementById('alert-price')?.value, state.alertOp);
  if (action === 'alert-plan') alertsFromPlan();
  if (action === 'drop-alert') {
    const id = event.target.closest('[data-id]')?.dataset.id;
    state.alerts = state.alerts.filter((a) => a.id !== id);
    saveAlerts(state.alerts);
    paintAlerts(state);
  }
  if (action === 'news') fetchNews();
});

document.addEventListener('input', (event) => {
  if (event.target.id?.startsWith('risk-') && event.target.id !== 'risk-loss-amt') {
    readRisk();
    paintRisk(state, riskResult());
  }
  if (event.target.id === 'exit-atr' || event.target.id === 'exit-pct') {
    state.exitCalc = computeExit();
    paintExit(state, state.exitCalc);
  }
});

const scroller = document.getElementById('main');
let pullStart = 0;
scroller.addEventListener('touchstart', (event) => {
  if (scroller.scrollTop <= 0) pullStart = event.touches[0].clientY;
}, { passive: true });
scroller.addEventListener('touchend', (event) => {
  if (pullStart && scroller.scrollTop <= 0 && event.changedTouches[0].clientY - pullStart > 72) load(true);
  pullStart = 0;
}, { passive: true });

fillChrome();
window.__tf = state.tf;
showView('analysis');
paintScan({ status: 'idle' });
load(false);
setInterval(() => load(true), 60000);
setInterval(refreshGold, 30000);
setTimeout(() => {
  const boot = document.getElementById('boot');
  const text = document.getElementById('boot-text');
  if (boot && text && !boot.classList.contains('hide')) text.textContent = 'الاتصال أبطأ من المعتاد';
}, 8000);

if (location.hostname.endsWith('github.io') && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
