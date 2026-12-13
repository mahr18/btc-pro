const SPOT_HOSTS = ['https://api.binance.com', 'https://data-api.binance.vision'];
const FAPI_HOSTS = ['https://fapi.binance.com', 'https://fapi1.binance.com', 'https://fapi2.binance.com'];

export function parseKline(k) {
  return {
    time: Number(k[0]),
    open: Number(k[1]),
    high: Number(k[2]),
    low: Number(k[3]),
    close: Number(k[4]),
    volume: Number(k[5]),
    closeTime: Number(k[6]),
    quoteVolume: Number(k[7]),
    takerBuyBase: Number(k[9]),
  };
}

function isBinanceError(data) {
  return data && !Array.isArray(data) && data.msg && (data.code !== undefined);
}

export async function getJSON(path, hosts = SPOT_HOSTS, timeout = 12000) {
  let last = new Error('تعذر الاتصال');
  for (const host of hosts) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(host + path, { signal: ctrl.signal, cache: 'no-store' });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = null; }
      if (!res.ok || !data || isBinanceError(data)) {
        last = new Error(data?.msg || `HTTP ${res.status}`);
        continue;
      }
      return { data, host };
    } catch (err) {
      last = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw last;
}

export function parseTicker(data) {
  const last = Number(data.lastPrice);
  const high = Number(data.highPrice);
  const low = Number(data.lowPrice);
  const changePct = Number(data.priceChangePercent);
  const quoteVolume = Number(data.quoteVolume);
  if (![last, high, low, changePct, quoteVolume].every(Number.isFinite)) return null;
  return {
    symbol: data.symbol,
    last,
    high,
    low,
    open: Number(data.openPrice),
    change: Number(data.priceChange),
    changePct,
    quoteVolume,
    eventTime: Number(data.closeTime) || Date.now(),
  };
}

export function parseFilters(info) {
  const symbol = info?.symbols?.[0];
  if (!symbol) return null;
  const map = {};
  for (const f of symbol.filters || []) map[f.filterType] = f;
  const tick = Number(map.PRICE_FILTER?.tickSize);
  const step = Number(map.LOT_SIZE?.stepSize);
  const minNotional = Number(map.NOTIONAL?.minNotional ?? map.MIN_NOTIONAL?.minNotional);
  return {
    tick: Number.isFinite(tick) ? tick : null,
    step: Number.isFinite(step) ? step : null,
    minNotional: Number.isFinite(minNotional) ? minNotional : null,
  };
}

export async function loadTicker(symbol) {
  const { data, host } = await getJSON(`/api/v3/ticker/24hr?symbol=${symbol}`);
  const ticker = parseTicker(data);
  if (!ticker) throw new Error('بيانات السعر غير مكتملة');
  return { ticker, host };
}

export async function loadKlines(symbol, interval, limit = 500) {
  const { data, host } = await getJSON(`/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`);
  if (!Array.isArray(data) || data.length < 30) throw new Error('شموع غير كافية');
  const candles = data.map(parseKline).filter((c) => [c.open, c.high, c.low, c.close].every(Number.isFinite));
  candles.sort((a, b) => a.time - b.time);
  return { candles, host };
}

export async function loadKlinesPaged(symbol, interval, total) {
  const all = [];
  const seen = new Set();
  let endTime;
  while (all.length < total) {
    let path = `/api/v3/klines?symbol=${symbol}&interval=${interval}&limit=1000`;
    if (endTime) path += `&endTime=${endTime}`;
    const { data } = await getJSON(path);
    if (!Array.isArray(data) || !data.length) break;
    const batch = data.map(parseKline).filter((c) => Number.isFinite(c.close));
    for (const c of batch) {
      if (!seen.has(c.time)) {
        seen.add(c.time);
        all.push(c);
      }
    }
    if (data.length < 1000) break;
    const oldest = batch[0]?.time;
    if (!oldest || endTime === oldest - 1) break;
    endTime = oldest - 1;
    await new Promise((r) => setTimeout(r, 80));
  }
  all.sort((a, b) => a.time - b.time);
  return all.slice(-total);
}

export async function loadFilters(symbol) {
  try {
    const { data } = await getJSON(`/api/v3/exchangeInfo?symbol=${symbol}`);
    return parseFilters(data);
  } catch {
    return null;
  }
}

export async function loadBook(symbol) {
  const intervals = ['15m', '1h', '4h', '1d'];
  const results = await Promise.all(intervals.map((tf) => loadKlines(symbol, tf, 500)));
  const candles = {};
  const hosts = new Set();
  intervals.forEach((tf, i) => {
    candles[tf] = results[i].candles;
    hosts.add(results[i].host);
  });
  return { candles, hosts: [...hosts] };
}

export function hostLabel(hosts) {
  const list = hosts || [];
  const main = list.some((h) => h.includes('api.binance.com') && !h.includes('vision') && !h.includes('fapi'));
  const vision = list.some((h) => h.includes('vision'));
  if (main && vision) return 'بينانس + الاحتياطي';
  if (vision && !main) return 'بينانس Vision';
  if (main) return 'بينانس';
  return 'بينانس';
}

const WS_HOSTS = [
  (streams) => `wss://stream.binance.com:9443/stream?streams=${streams}`,
  (streams) => `wss://data-stream.binance.vision/stream?streams=${streams}`,
];

export function openStream(streams, handlers) {
  let socket = null;
  let closed = false;
  let attempt = 0;
  let hostIndex = 0;
  let reconnectTimer = null;

  const connect = () => {
    if (closed) return;
    const url = WS_HOSTS[hostIndex](streams());
    let opened = false;
    const ws = new WebSocket(url);
    socket = ws;
    const fail = setTimeout(() => {
      if (!opened && socket === ws) {
        try { ws.close(); } catch { /* ignore */ }
      }
    }, 1200);
    ws.onopen = () => {
      opened = true;
      clearTimeout(fail);
      attempt = 0;
      handlers.onStatus?.(hostIndex === 0 ? 'live' : 'live');
    };
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(ev.data); } catch { return; }
      const data = msg.data || msg;
      if (!data || !data.e) return;
      if (data.e === '24hrTicker') {
        const last = Number(data.c);
        const high = Number(data.h);
        const low = Number(data.l);
        const changePct = Number(data.P);
        const quoteVolume = Number(data.q);
        if (![last, high, low, changePct, quoteVolume].every(Number.isFinite)) return;
        handlers.onTicker?.({
          symbol: data.s,
          last,
          high,
          low,
          open: Number(data.o),
          change: Number(data.p),
          changePct,
          quoteVolume,
          eventTime: Number(data.E) || Date.now(),
        });
      } else if (data.e === 'kline') {
        handlers.onKline?.(data);
      }
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      clearTimeout(fail);
      if (closed) return;
      if (!opened && hostIndex < WS_HOSTS.length - 1) {
        hostIndex += 1;
        connect();
        return;
      }
      handlers.onStatus?.('poll');
      const wait = Math.min(15000, 1000 * 2 ** Math.min(attempt, 4));
      attempt += 1;
      reconnectTimer = setTimeout(connect, wait);
    };
  };

  connect();
  return {
    close() {
      closed = true;
      clearTimeout(reconnectTimer);
      try { socket?.close(); } catch { /* ignore */ }
    },
    resubscribe() {
      try { socket?.close(); } catch { /* ignore */ }
    },
  };
}

export async function getFapi(path) {
  return getJSON(path, FAPI_HOSTS, 8000);
}
