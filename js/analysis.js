import { atr, bollinger, ema, lastDefined, macd, rsi, sma, swings } from './indicators.js';
import { hourReturns, sessionInfo, volumeProfile, vwapSince } from './profile.js';
import { utcDayStart } from './format.js';

export const RULES = {
  rsiPeriod: 14,
  emaFast: 20,
  emaMid: 50,
  emaSlow: 200,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  bbPeriod: 20,
  bbMult: 2,
  atrPeriod: 14,
  pivotWing: 5,
  weights: { '15m': 1, '1h': 1.5, '4h': 2, '1d': 3 },
  agree: 0.25,
  strong: 0.35,
  biasMin: 0.45,
  gradeABias: 0.6,
  gradeBBias: 0.5,
  rsiChaseLong: 70,
  rsiChaseShort: 30,
  minRiskPct: 0.05,
  minRr: [1, 1.8, 2.5],
  techBlend: 0.72,
  contextBlend: 0.28,
  tfOrder: ['15m', '1h', '4h', '1d'],
};

export const TF_AR = { '15m': '15 دقيقة', '1h': 'ساعة', '4h': '4 ساعات', '1d': 'يومي' };

function clamp(x, a, b) {
  return Math.min(b, Math.max(a, x));
}

function structureOf(sw) {
  if (sw.highs.length < 2 || sw.lows.length < 2) {
    return { kind: 'unknown', text: 'لا توجد قمتان وقاعان مؤكدان بعد' };
  }
  const h1 = sw.highs[sw.highs.length - 2];
  const h2 = sw.highs[sw.highs.length - 1];
  const l1 = sw.lows[sw.lows.length - 2];
  const l2 = sw.lows[sw.lows.length - 1];
  const hh = h2.price > h1.price;
  const hl = l2.price > l1.price;
  const lh = h2.price < h1.price;
  const ll = l2.price < l1.price;
  let kind = 'mixed';
  let text = 'القمم والقيعان غير متفقتين';
  if (hh && hl) {
    kind = 'bull';
    text = 'قمم وقيعان صاعدة';
  } else if (lh && ll) {
    kind = 'bear';
    text = 'قمم وقيعان هابطة';
  }
  return { kind, text, highs: [h1, h2], lows: [l1, l2] };
}

function clusterLevels(points, atrValue) {
  if (!points.length) return [];
  const tol = Math.max((atrValue || 0) * 0.15, points[0].price * 0.0004);
  const sorted = [...points].sort((a, b) => a.price - b.price);
  const groups = [];
  for (const p of sorted) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(p.price - g.price) <= tol) {
      g.price = (g.price * g.n + p.price) / (g.n + 1);
      g.n += 1;
      g.time = Math.max(g.time, p.time);
    } else {
      groups.push({ price: p.price, n: 1, time: p.time });
    }
  }
  return groups;
}

export function analyzeTimeframe(candles) {
  if (!candles || candles.length < 30) return null;
  const closes = candles.map((c) => c.close);
  const e20 = ema(closes, RULES.emaFast);
  const e50 = ema(closes, RULES.emaMid);
  const e200 = ema(closes, RULES.emaSlow);
  const rsiSeries = rsi(closes, RULES.rsiPeriod);
  const macdSeries = macd(closes, RULES.macdFast, RULES.macdSlow, RULES.macdSignal);
  const atrSeries = atr(candles, RULES.atrPeriod);
  const bb = bollinger(closes, RULES.bbPeriod, RULES.bbMult);
  const sw = swings(candles, RULES.pivotWing);
  const last = candles.length - 1;
  const close = closes[last];
  const forming = candles[last].closeTime > Date.now();
  const ema20 = e20[last];
  const ema50 = e50[last];
  const ema200 = e200[last];
  const rsiNow = rsiSeries[last];
  const macdNow = macdSeries.line[last];
  const sigNow = macdSeries.signal[last];
  const histNow = macdSeries.hist[last];
  const histPrev = lastDefined(macdSeries.hist, 2)[1]?.value ?? null;
  const atrNow = atrSeries[last];
  const bbU = bb.upper[last];
  const bbM = bb.mid[last];
  const bbL = bb.lower[last];

  let emaValue = 0;
  let emaText = 'المتوسطات متداخلة';
  if (ema20 == null || ema50 == null || ema200 == null) {
    emaValue = null;
    emaText = 'المتوسط 200 غير جاهز';
  } else if (close > ema20 && ema20 > ema50 && ema50 > ema200) {
    emaValue = 1;
    emaText = 'اصطفاف صاعد كامل';
  } else if (close < ema20 && ema20 < ema50 && ema50 < ema200) {
    emaValue = -1;
    emaText = 'اصطفاف هابط كامل';
  } else if (close > ema20 && ema20 > ema50) {
    emaValue = 0.5;
    emaText = 'اصطفاف صاعد جزئي فوق المتوسط 50';
  } else if (close < ema20 && ema20 < ema50) {
    emaValue = -0.5;
    emaText = 'اصطفاف هابط جزئي تحت المتوسط 50';
  } else if (close > ema200 && ema50 > ema200) {
    emaValue = 0.25;
    emaText = 'السعر والمتوسط 50 فوق المتوسط 200 فقط';
  } else if (close < ema200 && ema50 < ema200) {
    emaValue = -0.25;
    emaText = 'السعر والمتوسط 50 تحت المتوسط 200 فقط';
  }

  let rsiValue = 0;
  let rsiText = 'محايد';
  if (rsiNow == null) {
    rsiValue = null;
    rsiText = 'غير جاهز';
  } else if (rsiNow >= 55 && rsiNow <= 68) {
    rsiValue = 1;
    rsiText = 'زخم صاعد داخل منطقة صحية';
  } else if (rsiNow >= 32 && rsiNow <= 45) {
    rsiValue = -1;
    rsiText = 'زخم هابط داخل منطقة صحية';
  } else if (rsiNow > 68 && rsiNow < 75) {
    rsiValue = 0.25;
    rsiText = 'صاعد لكنه يقترب من الامتداد';
  } else if (rsiNow > 25 && rsiNow < 32) {
    rsiValue = -0.25;
    rsiText = 'هابط لكنه يقترب من الامتداد';
  } else if (rsiNow >= 75) {
    rsiValue = 0;
    rsiText = 'ممتد صعوداً ولا يُصوّت';
  } else if (rsiNow <= 25) {
    rsiValue = 0;
    rsiText = 'ممتد هبوطاً ولا يُصوّت';
  }

  let macdValue = 0;
  let macdText = 'بلا اتجاه واضح';
  if (macdNow == null || sigNow == null || histNow == null) {
    macdValue = null;
    macdText = 'غير جاهز';
  } else if (macdNow > sigNow && histNow > 0 && histPrev != null && histNow > histPrev) {
    macdValue = 1;
    macdText = 'إيجابي والزخم يزيد';
  } else if (macdNow < sigNow && histNow < 0 && histPrev != null && histNow < histPrev) {
    macdValue = -1;
    macdText = 'سلبي والزخم يزيد هبوطاً';
  } else if (macdNow > sigNow && histNow > 0) {
    macdValue = 0.5;
    macdText = 'إيجابي';
  } else if (macdNow < sigNow && histNow < 0) {
    macdValue = -0.5;
    macdText = 'سلبي';
  }

  const structure = structureOf(sw);
  const structureValue = structure.kind === 'bull' ? 1 : structure.kind === 'bear' ? -1 : structure.kind === 'unknown' ? null : 0;

  const parts = [emaValue, rsiValue, macdValue, structureValue];
  const ready = parts.every((v) => v != null);
  const score = ready ? parts.reduce((s, v) => s + v, 0) / 4 : null;

  const atrSafe = atrNow > 0 ? atrNow : null;
  const supports = atrSafe ? clusterLevels(sw.lows.filter((p) => p.price < close), atrSafe) : [];
  const resistances = atrSafe ? clusterLevels(sw.highs.filter((p) => p.price > close), atrSafe) : [];
  supports.sort((a, b) => b.price - a.price);
  resistances.sort((a, b) => a.price - b.price);

  let bbText = 'داخل النطاق';
  if (bbU != null && close > bbU) bbText = 'فوق الحد العلوي';
  else if (bbL != null && close < bbL) bbText = 'تحت الحد السفلي';
  else if (bbM != null && close >= bbM) bbText = 'فوق منتصف النطاق';
  else if (bbM != null) bbText = 'تحت منتصف النطاق';

  return {
    close,
    forming,
    score,
    ema20, ema50, ema200,
    ema20Series: e20,
    ema50Series: e50,
    ema200Series: e200,
    rsi: rsiNow,
    macd: macdNow,
    macdSignal: sigNow,
    macdHist: histNow,
    atr: atrNow,
    bbUpper: bbU,
    bbMid: bbM,
    bbLower: bbL,
    bbText,
    structure,
    supports: supports.slice(0, 3),
    resistances: resistances.slice(0, 3),
    swingLows: sw.lows,
    swingHighs: sw.highs,
    factors: {
      ema: { value: emaValue, text: emaText },
      rsi: { value: rsiValue, text: rsiText },
      macd: { value: macdValue, text: macdText },
      structure: { value: structureValue, text: structure.text },
    },
  };
}

function dirOf(score) {
  if (score == null) return 'unknown';
  if (score >= RULES.agree) return 'long';
  if (score <= -RULES.agree) return 'short';
  return 'flat';
}

function technicalBias(tfs) {
  let acc = 0;
  let w = 0;
  for (const tf of RULES.tfOrder) {
    const s = tfs[tf]?.score;
    if (s == null) return null;
    acc += s * RULES.weights[tf];
    w += RULES.weights[tf];
  }
  return acc / w;
}

function spotTaker(candles) {
  const now = Date.now();
  const closed = [...candles].reverse().find((c) => c.closeTime <= now && c.volume > 0);
  if (!closed || !(closed.takerBuyBase >= 0)) return null;
  const ratio = closed.takerBuyBase / closed.volume;
  if (!Number.isFinite(ratio) || ratio < 0 || ratio > 1) return null;
  return ratio;
}

function fundingScore(rate) {
  if (rate >= 0.0005) return { value: -1, text: 'تمويل مرتفع جداً، الشراء مزدحم' };
  if (rate >= 0.00015) return { value: -0.5, text: 'تمويل موجب، الشراء أثقل' };
  if (rate <= -0.0005) return { value: 1, text: 'تمويل سالب جداً، البيع مزدحم' };
  if (rate <= -0.00015) return { value: 0.5, text: 'تمويل سالب، البيع أثقل' };
  return { value: 0, text: 'التمويل قريب من الصفر' };
}

export function scoreContext(ctx, changePct) {
  if (!ctx) return { score: null, parts: [] };
  const parts = [];
  const push = (key, label, value, text, weight) => {
    if (value == null || !Number.isFinite(value)) return;
    parts.push({ key, label, value: clamp(value, -1, 1), text, weight });
  };

  if (ctx.vwap?.value) {
    const rising = ctx.vwap.value > ctx.vwap.prev;
    const above = ctx.price > ctx.vwap.value;
    let value = 0;
    let text = 'السعر قرب متوسط الجلسة';
    if (above && rising) { value = 1; text = 'السعر فوق متوسط الجلسة والمتوسط يصعد'; }
    else if (above) { value = 0.5; text = 'السعر فوق متوسط الجلسة'; }
    else if (!above && !rising) { value = -1; text = 'السعر تحت متوسط الجلسة والمتوسط يهبط'; }
    else { value = -0.5; text = 'السعر تحت متوسط الجلسة'; }
    push('vwap', 'VWAP', value, text, 1);
  }

  if (ctx.profile?.poc) {
    const above = ctx.price > ctx.profile.poc;
    push('poc', 'نقطة التحكم', above ? 0.5 : -0.5, above ? 'السعر فوق نقطة التحكم' : 'السعر تحت نقطة التحكم', 0.7);
  }

  if (ctx.hour && ctx.hour.n >= 15 && Math.abs(ctx.hour.mean) >= 0.0008) {
    const value = Math.sign(ctx.hour.mean) * 0.35;
    push('hour', 'هذه الساعة', value, `متوسط عائد هذه الساعة ${(ctx.hour.mean * 100).toFixed(3)}% على ${ctx.hour.n} عينة`, 0.4);
  }

  if (ctx.derivatives && !ctx.derivatives.unavailable && ctx.derivatives.funding != null) {
    const f = fundingScore(ctx.derivatives.funding);
    push('funding', 'التمويل', f.value, f.text, 1);
  }

  if (ctx.derivatives?.oiChange && Number.isFinite(ctx.changePct)) {
    const oiUp = ctx.derivatives.oiChange.pct > 0.02;
    const oiDown = ctx.derivatives.oiChange.pct < -0.02;
    const pxUp = ctx.changePct > 0;
    let value = 0;
    let text = 'تغير الفائدة المفتوحة داخل ±2%';
    if (oiUp && pxUp) { value = 0.5; text = 'الفائدة المفتوحة تزيد مع صعود السعر'; }
    else if (oiUp && !pxUp) { value = -0.5; text = 'الفائدة المفتوحة تزيد مع هبوط السعر'; }
    else if (oiDown && pxUp) { value = 0.25; text = 'السعر صاعد بينما الفائدة المفتوحة تنقص'; }
    else if (oiDown && !pxUp) { value = -0.25; text = 'السعر هابط بينما الفائدة المفتوحة تنقص'; }
    if (value !== 0) push('oi', 'الفائدة المفتوحة', value, text, 0.8);
  }

  const g = ctx.derivatives?.globalRatio;
  if (g != null) {
    if (g >= 2.2) push('ls', 'نسبة الحسابات', -0.5, 'الحسابات الطويلة مزدحمة', 0.6);
    else if (g <= 0.55) push('ls', 'نسبة الحسابات', 0.5, 'الحسابات القصيرة مزدحمة', 0.6);
    else push('ls', 'نسبة الحسابات', 0, 'نسبة الحسابات غير متطرفة', 0.6);
  }

  const top = ctx.derivatives?.topRatio;
  if (top != null && g != null) {
    if (top >= 1.15 && g <= 0.9) push('top', 'كبار المتداولين', 0.5, 'كبار المتداولين أطول من عموم الحسابات', 0.6);
    else if (top <= 0.87 && g >= 1.1) push('top', 'كبار المتداولين', -0.5, 'كبار المتداولين أقصر من عموم الحسابات', 0.6);
  }

  const taker = ctx.derivatives?.takerRatio;
  if (taker != null) {
    if (taker >= 1.2) push('ftaker', 'آخذ العقود', 0.5, 'شراء آخذ أثقل في العقود', 0.7);
    else if (taker <= 0.83) push('ftaker', 'آخذ العقود', -0.5, 'بيع آخذ أثقل في العقود', 0.7);
    else push('ftaker', 'آخذ العقود', 0, 'توازن نسبي في حجم الآخذ', 0.7);
  }

  if (ctx.spotTaker != null) {
    if (ctx.spotTaker >= 0.55) push('staker', 'آخذ فوري', 0.5, 'شراء الآخذ أعلى من 55% من حجم الشمعة الساعية', 0.5);
    else if (ctx.spotTaker <= 0.45) push('staker', 'آخذ فوري', -0.5, 'شراء الآخذ أقل من 45% من حجم الشمعة الساعية', 0.5);
    else push('staker', 'آخذ فوري', 0, 'حجم الآخذ على الشمعة الساعية متوازن', 0.5);
  }

  if (ctx.fng && ctx.allowFng) {
    const v = ctx.fng.value;
    let value = 0;
    let text = 'المؤشر محايد';
    if (v <= 20) { value = 0.35; text = 'خوف شديد، يُحسب مساندة عكسية خفيفة فقط'; }
    else if (v <= 40) { value = 0.15; text = 'خوف، أثر عكسي خفيف'; }
    else if (v >= 80) { value = -0.35; text = 'طمع شديد، يُحسب عبئاً عكسياً خفيفاً'; }
    else if (v >= 60) { value = -0.15; text = 'طمع، أثر عكسي خفيف'; }
    push('fng', 'الخوف والطمع', value, text, 0.4);
  }

  if (!parts.length) return { score: null, parts };
  const w = parts.reduce((s, p) => s + p.weight, 0);
  const score = parts.reduce((s, p) => s + p.value * p.weight, 0) / w;
  return { score, parts };
}

function pickTargets(entry, risk, levels, atrValue, long) {
  const dir = long ? 1 : -1;
  const mins = RULES.minRr;
  const atrMults = [1.5, 2.5, 4];
  const riskMults = [1.2, 2, 3];
  const ordered = levels
    .filter((lv) => dir * (lv.price - entry) > Math.max(0.3 * (atrValue || 0), entry * 0.0005))
    .sort((a, b) => dir * (a.price - b.price));
  const targets = [];
  let cursor = entry;
  for (let i = 0; i < 3; i++) {
    const minDist = mins[i] * risk;
    const structural = ordered.find((lv) => dir * (lv.price - entry) >= minDist - 1e-9 && dir * (lv.price - cursor) > 0);
    let price;
    let kind;
    if (structural) {
      price = structural.price;
      kind = 'level';
    } else {
      const dist = Math.max(minDist, riskMults[i] * risk, atrMults[i] * (atrValue || 0));
      price = entry + dir * dist;
      if (dir * (price - cursor) <= 0) price = cursor + dir * Math.max(dist, risk * 0.25);
      kind = 'atr';
    }
    const rr = Math.abs(price - entry) / risk;
    targets.push({ name: `هـ${i + 1}`, price, rr, kind });
    cursor = price;
  }
  return targets;
}

function stopFor(long, zoneEdge, entry, atrValue, swingsSide) {
  const dir = long ? 1 : -1;
  const beyond = swingsSide
    .filter((s) => (long ? s.price < zoneEdge : s.price > zoneEdge))
    .sort((a, b) => b.time - a.time);
  const swing = beyond[0] || null;
  let price = null;
  let label = '';
  if (swing && atrValue > 0) {
    const raw = long ? swing.price - 0.25 * atrValue : swing.price + 0.25 * atrValue;
    const dist = Math.abs(entry - raw);
    const tight = Math.abs(zoneEdge - raw) < 0.6 * atrValue;
    if (dist > 3 * atrValue) {
      price = long ? zoneEdge - 1.25 * atrValue : zoneEdge + 1.25 * atrValue;
      label = 'وقف ATR لأن آخر قاع أو قمة بعيدة بأكثر من 3 ATR';
    } else if (tight) {
      price = long ? zoneEdge - 0.6 * atrValue : zoneEdge + 0.6 * atrValue;
      label = 'وقف أُبعد قليلاً لأن الهيكل ألصق من 0.6 ATR';
    } else {
      price = raw;
      label = long ? 'تحت آخر قاع مؤكد بهامش 0.25 ATR' : 'فوق آخر قمة مؤكدة بهامش 0.25 ATR';
    }
  } else if (atrValue > 0) {
    price = long ? zoneEdge - 1.25 * atrValue : zoneEdge + 1.25 * atrValue;
    label = 'وقف ATR لعدم وجود قمة أو قاع مؤكد صالح';
  }
  if (price == null) return null;
  if (long && !(price < zoneEdge)) return null;
  if (!long && !(price > zoneEdge)) return null;
  if (dir * (entry - price) <= 0) return null;
  return { price, label };
}

export function buildPlan(tfs, price, contextScore) {
  const checks = [];
  const add = (id, label, pass, detail) => checks.push({ id, label, pass, detail });
  const h1 = tfs['1h'];
  const h4 = tfs['4h'];
  const d1 = tfs['1d'];
  const m15 = tfs['15m'];
  const dataOk = RULES.tfOrder.every((tf) => tfs[tf]?.score != null && tfs[tf].atr > 0);
  add('data', 'بيانات كافية لكل إطار', dataOk, dataOk ? 'المتوسط 200 وRSI وMACD جاهزة' : 'أحد الأطر بلا متوسط 200 أو ATR');
  const tech = dataOk ? technicalBias(tfs) : null;
  const sideVote = tech == null ? null : tech >= RULES.biasMin ? 'long' : tech <= -RULES.biasMin ? 'short' : null;

  const dDir = dirOf(d1?.score);
  const h4Dir = dirOf(h4?.score);
  const ht = dDir !== 'flat' && dDir !== 'unknown' && dDir === h4Dir && d1.score != null && Math.abs(d1.score) >= RULES.strong && Math.abs(h4.score) >= RULES.strong;
  add('ht', 'اليومي و4 ساعات متفقان بقوة', !!ht, ht ? `كلاهما ${dDir === 'long' ? 'صاعد' : 'هابط'}` : 'لا اتفاق قوي بين اليومي و4 ساعات');

  const agreeDir = sideVote || (ht ? dDir : null);
  const agreed = agreeDir ? RULES.tfOrder.filter((tf) => dirOf(tfs[tf].score) === agreeDir && Math.abs(tfs[tf].score) >= RULES.agree).length : 0;
  add('count', 'ثلاثة أطر على الأقل', agreed >= 3, `${agreed} من 4`);
  add('bias', 'الاتفاق الفني يبلغ الحد', tech != null && Math.abs(tech) >= RULES.biasMin, tech == null ? 'غير محسوب' : `${Math.round(tech * 100)} من الحد ${Math.round(RULES.biasMin * 100)}`);

  const long = agreeDir === 'long';
  const profile = contextScore?.profile;
  const extended = !h1 ? true : long
    ? (h1.rsi >= RULES.rsiChaseLong || (h1.bbUpper != null && price > h1.bbUpper) || (profile && price > profile.vah))
    : agreeDir === 'short'
      ? (h1.rsi <= RULES.rsiChaseShort || (h1.bbLower != null && price < h1.bbLower) || (profile && price < profile.val))
      : false;
  add('extend', 'السعر غير ممتد على الساعة', !extended, extended ? 'RSI أو بولينجر أو نطاق القيمة يمنع مطاردة الحركة' : 'داخل الحدود');

  let zone = null;
  if (h1?.ema20 != null && h1?.ema50 != null && agreeDir) {
    if (long && h1.ema20 > h1.ema50 && price >= h1.ema50) {
      zone = { low: h1.ema50, high: h1.ema20 };
    } else if (!long && agreeDir === 'short' && h1.ema20 < h1.ema50 && price <= h1.ema50) {
      zone = { low: h1.ema20, high: h1.ema50 };
    }
  }
  const zoneOk = !!zone;
  add('zone', 'منطقة المتوسطين سليمة', zoneOk, zoneOk ? 'بين EMA20 وEMA50 على الساعة' : (agreeDir ? 'السعر كسر المنطقة أو المتوسطان غير مرتبين' : 'لا اتجاه مؤكد بعد، فلا منطقة دخول'));

  const fail = (reason, wait) => ({
    ok: false, side: null, grade: null, checks, reason, wait, tech,
  });

  if (!dataOk) return fail('البيانات لا تكفي لحساب المتوسط 200 على كل إطار.', 'انتظر اكتمال الشموع ثم أعد التحميل.');
  if (!ht) return fail('اليومي و4 ساعات غير متفقين بقوة.', 'انتظر أن يتفق الاتجاه اليومي مع إطار 4 ساعات.');
  if (agreed < 3) return fail('أقل من ثلاثة أطر متفقة.', 'انتظر تأكيد إطار ثالث في الاتجاه نفسه.');
  if (tech == null || Math.abs(tech) < RULES.biasMin) return fail('العوامل الفنية متضاربة.', 'انتظر وضوح الاتجاه فوق حد الاتفاق.');
  if (extended) return fail('الزخم ممتد على الساعة.', long ? 'انتظر تهدئة RSI تحت 70 مع بقاء السعر فوق EMA50.' : 'انتظر تهدئة RSI فوق 30 مع بقاء السعر تحت EMA50.');
  if (!zone) return fail('منطقة الدخول انكسرت أو المتوسطان غير مرتبين.', 'انتظر إعادة بناء الهيكل فوق المتوسطات في اتجاه الصفقة.');

  const entry = long
    ? (price > zone.high ? zone.high : price)
    : (price < zone.low ? zone.low : price);
  const entryMode = long ? (price > zone.high ? 'limit' : 'in-zone') : (price < zone.low ? 'limit' : 'in-zone');
  const stop = stopFor(
    long,
    long ? zone.low : zone.high,
    entry,
    h1.atr,
    long ? (h1.swingLows || []) : (h1.swingHighs || []),
  );
  if (!stop) {
    add('stop', 'وقف صالح', false, 'لا يوجد وقف تحت المنطقة أو فوقها');
    return fail('لا يوجد وقف منطقي.', 'انتظر تكوّن قاع أو قمة واضحة على الساعة.');
  }
  const risk = Math.abs(entry - stop.price);
  const riskPct = (risk / entry) * 100;
  const stopOk = risk > 0 && riskPct >= RULES.minRiskPct && (long ? stop.price < zone.low : stop.price > zone.high);
  add('stop', 'وقف ومخاطرة مقبولان', stopOk, stopOk ? `${riskPct.toFixed(2)}% من سعر الدخول` : 'المخاطرة أضيق من 0.05% أو الوقف في الجهة الخطأ');
  if (!stopOk) return fail('الوقف أضيق من أن يعيش التذبذب، أو في الجهة الخطأ.', 'انتظر اتساع الهيكل حتى تصير المخاطرة معقولة.');

  const levels = long
    ? [...h1.resistances, ...(h4.resistances || [])]
    : [...h1.supports, ...(h4.supports || [])];
  const targets = pickTargets(entry, risk, levels, h1.atr, long);
  const rrOk = targets.length === 3 && targets[0].rr >= RULES.minRr[0] - 1e-9;
  add('rr', 'الهدف الأول لا يقل عن 1R', rrOk, rrOk ? `1 : ${targets[0].rr.toFixed(2)}` : 'العائد المتوقع أضعف من المخاطرة');
  if (!rrOk) return fail('لا توجد صفقة بمعادلة مخاطرة مقبولة.', 'انتظر اقتراباً من دعم أو مقاومة يجعل الهدف أبعد من الوقف.');

  let grade = 'C';
  const strongCount = RULES.tfOrder.filter((tf) => Math.abs(tfs[tf].score) >= RULES.strong && dirOf(tfs[tf].score) === agreeDir).length;
  const structOk = long ? h4.structure.kind === 'bull' : h4.structure.kind === 'bear';
  const rsiHealthy = long ? h1.rsi >= 45 && h1.rsi <= 68 : h1.rsi >= 32 && h1.rsi <= 55;
  if (strongCount === 4 && Math.abs(tech) >= RULES.gradeABias && structOk && targets[1].rr >= 2 && rsiHealthy) grade = 'A';
  else if (strongCount >= 3 && Math.abs(tech) >= RULES.gradeBBias && targets[1].rr >= 1.8) grade = 'B';

  let gradeNote = '';
  const ctx = contextScore?.score;
  if (ctx != null && ((long && ctx <= -0.45) || (!long && ctx >= 0.45))) {
    grade = grade === 'A' ? 'B' : grade === 'B' ? 'C' : 'C';
    gradeNote = 'نُزلت الدرجة لأن سياق التمويل أو التدفق يعارض الاتجاه.';
    add('context', 'السياق لا يعارض بقوة', false, gradeNote);
  } else if (ctx != null) {
    add('context', 'السياق لا يعارض بقوة', true, 'لم يبلغ حد المعارضة');
  } else {
    add('context', 'سياق إضافي', true, 'لا توجد قراءة سياق كافية لتعديل الدرجة');
  }

  const names = { long: 'شراء', short: 'بيع' };
  const reason = [
    `الاتجاه الفني ${long ? 'صاعد' : 'هابط'} على ${RULES.tfOrder.filter((tf) => dirOf(tfs[tf].score) === agreeDir).map((tf) => TF_AR[tf]).join(' و')}.`,
    `الاتفاق الفني ${Math.round(tech * 100)} من 100، والدرجة ${grade}.`,
    entryMode === 'in-zone' ? 'السعر داخل منطقة الدخول الآن.' : 'السعر خارج المنطقة، والمرجع هو أسوأ سعر تعبئة داخلها.',
    gradeNote,
  ].filter(Boolean).join(' ');

  return {
    ok: true,
    side: agreeDir,
    sideLabel: names[agreeDir],
    grade,
    gradeNote,
    checks,
    reason,
    wait: null,
    tech,
    zoneLow: zone.low,
    zoneHigh: zone.high,
    entry,
    entryMode,
    stop: stop.price,
    stopLabel: stop.label,
    risk,
    riskPct,
    atr: h1.atr,
    targets,
  };
}

export function buildContext(market, candles, price, extras) {
  const m15 = candles['15m'] || [];
  const h1 = candles['1h'] || [];
  const session = sessionInfo();
  const dayStart = utcDayStart(Date.now());
  const sessionVwap = vwapSince(m15, session.start);
  const dayVwap = vwapSince(m15, dayStart);
  const vwap = sessionVwap && sessionVwap.bars >= 2 ? { ...sessionVwap, kind: 'session' } : dayVwap ? { ...dayVwap, kind: 'day' } : null;
  const profile = volumeProfile(m15.slice(-480));
  const hour = hourReturns(h1, session.hour);
  const taker = spotTaker(h1);
  return {
    price,
    changePct: extras.changePct,
    session,
    vwap,
    profile,
    hour,
    spotTaker: taker,
    derivatives: extras.derivatives,
    fng: extras.fng,
    allowFng: market.kind !== 'gold',
    gold: extras.gold,
  };
}

export function analyzeMarket(candles, price, market, extras) {
  const tfs = {};
  for (const tf of RULES.tfOrder) tfs[tf] = analyzeTimeframe(candles[tf]);
  const tech = RULES.tfOrder.every((tf) => tfs[tf]) ? technicalBias(tfs) : null;
  const ctxInput = buildContext(market, candles, price, extras || {});
  const context = scoreContext(ctxInput, extras?.changePct);
  const overall = tech == null ? null
    : context.score == null ? tech
      : tech * RULES.techBlend + context.score * RULES.contextBlend;
  const plan = price > 0 ? buildPlan(tfs, price, { ...context, profile: ctxInput.profile }) : { ok: false, checks: [], reason: 'لا يوجد سعر', wait: '' };
  // buildPlan stored tech separately; attach blend for the gauge
  return { tfs, tech, context, contextInput: ctxInput, overall, plan };
}

export function rulesParagraphs() {
  return [
    'المتوسط الأسي يُبذر بمتوسط بسيط لأول N إغلاقات، ثم يُكمَّل بالمعامل 2/(N+1). هذا قد يختلف قليلاً عن رسم TradingView لأنهم يبدؤون من أول شمعة محمّلة.',
    'RSI وايلدر لـ 14 شمعة. من 55 إلى 68 يُحسب صعوداً، ومن 32 إلى 45 هبوطاً. فوق 75 أو تحت 25 لا يصوّت لأنه ممتد.',
    'MACD هو 12 و26 و9. الإشارة تُبذر بمتوسط بسيط لأول 9 قيم للخط. الإيجابي المتزايد +1، والإيجابي فقط +0.5، والعكس للهبوط.',
    'الهيكل من آخر قمتين وقاعين مؤكدين: القمة أو القاع أعلى أو أدنى من 5 شموع على كل جانب. القمم والقيعان الصاعدة +1، والهابطة -1.',
    'بولينجر 20 بضعف الانحراف المعياري السكاني (القسمة على 20 لا على 19). ATR وايلدر 14.',
    'أوزان الأطر: 15 دقيقة 1، الساعة 1.5، 4 ساعات 2، اليومي 3. الاتفاق الفني متوسط مرجّح لهذه الأوزان بين -100 و+100.',
    'لا تُعرض صفقة إلا إذا كان اليومي و4 ساعات في الاتجاه نفسه بقوة 35 على الأقل، واتفق 3 أطر على الأقل، وبلغ الاتفاق الفني 45، ولم يكن السعر ممتداً على الساعة، وبقيت منطقة EMA20 وEMA50 سليمة، والوقف يعطي مخاطرة لا تقل عن 0.05% من السعر، والهدف الأول 1R على الأقل.',
    'الدخول تراجع بين EMA20 وEMA50 على الساعة. مرجع العائد هو أسوأ سعر داخل المنطقة. الوقف تحت آخر قاع مؤكد (أو فوق آخر قمة) بهامش 0.25 ATR، ويُستبدل بوقف ATR إذا كان الهيكل أبعد من 3 ATR أو ألصق من 0.6 ATR.',
    'الأهداف مستويات حقيقية أولاً. إذا لم يبلغ المستوى الحد، يُستخدم إسقاط ATR ويُوسَم بذلك. الحدود الدنيا: 1R ثم 1.8R ثم 2.5R.',
    'الدرجة A تحتاج الأطر الأربعة قوية، واتفاقاً فنياً 60، وهيكلاً موافقاً على 4 ساعات، وRSI ساعة في المنطقة الصحية، وهدفًا ثانياً لا يقل عن 2R. B أخف من ذلك. ما دونها C إذا تحققت الشروط الدنيا.',
    'سياق VWAP وملف الحجم والجلسة والتمويل والفائدة المفتوحة ونسبة الآخذ والخوف والطمع يوزن 28% من المؤشر الظاهر، والفني 72%. هذا السياق قد يُنزل الدرجة درجة واحدة إذا عارض بقوة، ولا يصنع صفقة وحده.',
    'شمعة الساعة الأخيرة غير المغلقة داخلة في الأرقام الحية، مثل منصات الرسم. الاختبار التاريخي وآلة الزمن يستخدمان شموعاً مغلقة فقط.',
  ];
}

export function directionWord(score) {
  if (score == null) return 'غير محسوبة';
  if (score >= 0.2) return 'صاعد';
  if (score <= -0.2) return 'هابط';
  return 'محايد';
}

export function smaAt(values, end, period) {
  return sma(values, end, period);
}
