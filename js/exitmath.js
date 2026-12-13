import { roundTick } from './format.js';

const MIN_RISK_PCT = 0.05;

export function buildExit({
  side = 'long', entry, method, atr, atrK = 1.5, pct = 1, orHigh, orLow,
  structureStop, tick,
}) {
  const e = Number(entry);
  const long = side !== 'short';
  if (!(e > 0)) return { ok: false, reason: 'سعر الدخول غير صالح.' };
  let raw = null;
  let label = '';
  if (method === 'structure') {
    if (!(structureStop > 0)) return { ok: false, reason: 'لا يوجد وقف هيكلي محسوب الآن.' };
    raw = structureStop;
    label = 'الوقف الهيكلي من خطة التحليل';
  } else if (method === 'or-mid') {
    if (!(orHigh > orLow)) return { ok: false, reason: 'نطاق الافتتاح غير مكتمل، فلا منتصف له.' };
    raw = (Number(orHigh) + Number(orLow)) / 2;
    label = 'منتصف نطاق الافتتاح';
  } else if (method === 'or-low') {
    if (!(orHigh > orLow)) return { ok: false, reason: 'نطاق الافتتاح غير مكتمل.' };
    raw = long ? Number(orLow) : Number(orHigh);
    label = long ? 'قاع نطاق الافتتاح' : 'قمة نطاق الافتتاح';
  } else if (method === 'atr') {
    if (String(atrK).trim() && !Number.isFinite(Number(atrK))) return { ok: false, reason: 'مضاعف ATR يجب أن يكون رقماً أكبر من صفر.' };
    const k = Number(atrK);
    if (!(atr > 0) || !(k > 0)) return { ok: false, reason: 'ATR غير جاهز أو المضاعف غير صالح.' };
    raw = long ? e - k * atr : e + k * atr;
    label = `${k} × ATR`;
  } else if (method === 'pct') {
    const p = Number(pct);
    if (!(p > 0) || p >= 100) return { ok: false, reason: 'النسبة يجب أن تكون أكبر من صفر وأقل من 100.' };
    raw = long ? e * (1 - p / 100) : e * (1 + p / 100);
    label = `${p}% ${long ? 'تحت' : 'فوق'} الدخول`;
  } else {
    return { ok: false, reason: 'طريقة الوقف غير معروفة.' };
  }
  const stop = roundTick(raw, tick, long ? 'floor' : 'ceil');
  if (long && !(stop < e)) return { ok: false, reason: 'وقف الشراء يجب أن يكون تحت الدخول.' };
  if (!long && !(stop > e)) return { ok: false, reason: 'وقف البيع يجب أن يكون فوق الدخول.' };
  if (!(stop > 0)) return { ok: false, reason: 'الوقف خرج صفراً أو أقل.' };
  const risk = Math.abs(e - stop);
  const riskPct = (risk / e) * 100;
  if (riskPct < MIN_RISK_PCT) {
    return { ok: false, reason: `المخاطرة ${riskPct.toFixed(3)}% أضيق من 0.05%. وسّع الوقف.` };
  }
  const targets = [1, 2, 3].map((r) => {
    const px = roundTick(long ? e + r * risk : e - r * risk, tick, 'round');
    return { name: `${r}R`, r, price: px };
  });
  if (targets.some((t) => (long ? t.price <= e : t.price >= e))) {
    return { ok: false, reason: 'أحد الأهداف ليس في جهة الربح.' };
  }
  return {
    ok: true,
    side: long ? 'long' : 'short',
    sideLabel: long ? 'شراء' : 'بيع',
    entry: e,
    stop,
    stopLabel: label,
    risk,
    riskPct,
    targets: targets.map((t) => ({ ...t, rr: t.r, kind: 'r' })),
    note: 'الوقف خطة وليس ضماناً. فجوة السعر قد تتجاوزه.',
  };
}
