const OI_KEY = 'rasd.oi.v1';

function readOi() {
  try { return JSON.parse(localStorage.getItem(OI_KEY) || '{}'); } catch { return {}; }
}

function rememberOi(symbol, oi) {
  if (!(oi > 0)) return null;
  const all = readOi();
  const now = Date.now();
  const arr = Array.isArray(all[symbol]) ? all[symbol] : [];
  const last = arr[arr.length - 1];
  if (!last || now - last.ts > 10 * 60 * 1000) arr.push({ ts: now, oi });
  const kept = arr.filter((x) => now - x.ts < 72 * 3600 * 1000).slice(-60);
  all[symbol] = kept;
  try { localStorage.setItem(OI_KEY, JSON.stringify(all)); } catch { /* ignore */ }
  const day = kept.find((x) => now - x.ts >= 20 * 3600 * 1000 && now - x.ts <= 30 * 3600 * 1000);
  const older = [...kept].reverse().find((x) => now - x.ts >= 30 * 60 * 1000 && x !== kept[kept.length - 1]);
  const pick = day || older;
  if (!pick || !(pick.oi > 0)) return null;
  return { pct: (oi - pick.oi) / pick.oi, ageMs: now - pick.ts, at: pick.ts };
}

function num(v) {
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
}

async function binanceFutures(symbol) {
  const { getFapi } = await import('./api.js');
  const prem = await getFapi(`/fapi/v1/premiumIndex?symbol=${symbol}`);
  const [oi, hist, gls, top, taker] = await Promise.all([
    getFapi(`/fapi/v1/openInterest?symbol=${symbol}`),
    getFapi(`/futures/data/openInterestHist?symbol=${symbol}&period=1h&limit=24`).catch(() => null),
    getFapi(`/futures/data/globalLongShortAccountRatio?symbol=${symbol}&period=1h&limit=1`).catch(() => null),
    getFapi(`/futures/data/topLongShortAccountRatio?symbol=${symbol}&period=1h&limit=1`).catch(() => null),
    getFapi(`/futures/data/takerlongshortRatio?symbol=${symbol}&period=1h&limit=1`).catch(() => null),
  ]);
  const rate = num(prem.data.lastFundingRate);
  if (rate == null || Math.abs(rate) > 0.05) throw new Error('funding');
  const oiContracts = num(oi.data.openInterest);
  let oiUsd = null;
  let change = null;
  const rows = hist?.data;
  if (Array.isArray(rows) && rows.length >= 2) {
    const last = rows[rows.length - 1];
    const prev = rows[0];
    const nowUsd = num(last.sumOpenInterestValue);
    const thenUsd = num(prev.sumOpenInterestValue);
    oiUsd = nowUsd;
    if (nowUsd > 0 && thenUsd > 0) {
      change = { pct: (nowUsd - thenUsd) / thenUsd, ageMs: Number(last.timestamp) - Number(prev.timestamp), at: Number(prev.timestamp), label: 'حوالي 24 ساعة على بينانس' };
    }
  }
  const g = Array.isArray(gls?.data) ? gls.data[0] : null;
  const t = Array.isArray(top?.data) ? top.data[0] : null;
  const tk = Array.isArray(taker?.data) ? taker.data[0] : null;
  return {
    source: 'binance',
    sourceLabel: 'عقود بينانس الآجلة',
    funding: rate,
    oiUsd,
    oiCoin: oiContracts,
    oiChange: change,
    globalRatio: num(g?.longShortRatio),
    topRatio: num(t?.longShortRatio),
    takerRatio: num(tk?.buySellRatio),
  };
}

async function okxDerivatives(instId, memoryKey) {
  const origin = 'https://www.okx.com';
  const grab = async (path) => {
    const res = await fetch(origin + path, { cache: 'no-store' });
    if (!res.ok) throw new Error('okx');
    const body = await res.json();
    if (body.code !== '0' || !body.data?.length) throw new Error('okx');
    return body.data[0];
  };
  const [fund, oi] = await Promise.all([
    grab(`/api/v5/public/funding-rate?instId=${instId}`),
    grab(`/api/v5/public/open-interest?instId=${instId}`),
  ]);
  const rate = num(fund.fundingRate);
  const oiUsd = num(oi.oiUsd);
  if (rate == null || Math.abs(rate) > 0.05 || !(oiUsd > 0)) throw new Error('okx shape');
  const mem = rememberOi(memoryKey, oiUsd);
  return {
    source: 'okx',
    sourceLabel: 'OKX للعقود الدائمة',
    note: 'واجهة عقود بينانس لم تستجب من هذا الاتصال، فعُرض تمويل OKX والفائدة المفتوحة فقط. نسب الحسابات وحجم الآخذ في العقود غير متاحين هنا.',
    funding: rate,
    oiUsd,
    oiCoin: num(oi.oiCcy),
    oiChange: mem ? { ...mem, label: 'منذ آخر قراءة محفوظة على هذا الجهاز' } : null,
    globalRatio: null,
    topRatio: null,
    takerRatio: null,
  };
}

export async function loadDerivatives(market) {
  if (!market || market.kind === 'gold') return null;
  try {
    return await binanceFutures(market.binance);
  } catch {
    if (!market.okx) return { unavailable: true, note: 'بيانات العقود الآجلة غير متاحة من هذا الاتصال.' };
    try {
      return await okxDerivatives(market.okx, market.binance);
    } catch {
      return { unavailable: true, note: 'بيانات العقود الآجلة غير متاحة من هذا الاتصال.' };
    }
  }
}

export async function loadFearGreed() {
  const res = await fetch('https://api.alternative.me/fng/?limit=1', { cache: 'no-store' });
  if (!res.ok) throw new Error('fng');
  const body = await res.json();
  const row = body?.data?.[0];
  const value = Number(row?.value);
  if (!Number.isFinite(value) || value < 0 || value > 100) throw new Error('fng');
  const known = {
    'Extreme Fear': 'خوف شديد',
    Fear: 'خوف',
    Neutral: 'محايد',
    Greed: 'طمع',
    'Extreme Greed': 'طمع شديد',
  };
  return {
    value,
    label: known[row.value_classification] || null,
    sourceClass: row.value_classification || '',
    at: Number(row.timestamp) * 1000 || Date.now(),
  };
}

export async function loadGoldSpot() {
  const res = await fetch('https://api.gold-api.com/price/XAU', { cache: 'no-store' });
  if (!res.ok) throw new Error('gold');
  const body = await res.json();
  const price = Number(body?.price);
  if (body?.symbol !== 'XAU' || !(price > 100) || !(price < 20000)) throw new Error('gold');
  const at = body.updatedAt ? Date.parse(body.updatedAt) : Date.now();
  return { price, at: Number.isFinite(at) ? at : Date.now() };
}
