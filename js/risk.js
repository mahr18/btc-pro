import { floorToStep } from './format.js';
import { todayKey } from './store.js';

export function sizePosition({ account, riskPct, entry, stop, bufferPct, maxPositionPct, step, minNotional }) {
  if (String(account).trim() && !Number.isFinite(Number(account))) return { ok: false, reason: 'حجم الحساب يجب أن يكون رقماً.' };
  if (String(riskPct).trim() && !Number.isFinite(Number(riskPct))) return { ok: false, reason: 'نسبة المخاطرة يجب أن تكون رقماً.' };
  const acct = Number(account);
  const rp = Number(riskPct);
  const e = Number(entry);
  const s = Number(stop);
  if (!(acct > 0)) return { ok: false, reason: 'أدخل حجم الحساب الذي تستطيع خسارته.' };
  if (!(rp > 0) || rp >= 100) return { ok: false, reason: 'نسبة المخاطرة يجب أن تكون أكبر من صفر وأقل من 100.' };
  if (!(e > 0) || !(s > 0) || e === s) return { ok: false, reason: 'الدخول والوقف غير صالحين.' };
  const riskPer = Math.abs(e - s);
  const maxLoss = acct * (rp / 100);
  const buffer = Number(bufferPct);
  const posCap = Number(maxPositionPct);
  const buf = Number.isFinite(buffer) ? buffer : 10;
  const cap = Number.isFinite(posCap) ? posCap : 75;
  const limits = [
    { name: 'حد الخسارة', qty: maxLoss / riskPer, how: 'أقصى خسارة ÷ مسافة الوقف' },
    { name: 'سقف الصفقة', qty: (acct * (cap / 100)) / e, how: 'نسبة من الحساب ÷ سعر الدخول' },
    { name: 'النقد بعد الاحتياطي', qty: (acct * (1 - buf / 100)) / e, how: 'المتبقي بعد الاحتياطي ÷ السعر' },
  ];
  if (limits.some((l) => !(l.qty > 0))) return { ok: false, reason: 'أحد الحدود خرج صفراً. راجع الاحتياطي وسعر الدخول.' };
  let qty = Math.min(...limits.map((l) => l.qty));
  const bound = limits.reduce((a, b) => (a.qty < b.qty ? a : b));
  if (step > 0) qty = floorToStep(qty, step);
  const notional = qty * e;
  const minN = minNotional > 0 ? minNotional : 5;
  if (!(qty > 0) || notional < minN) {
    return { ok: false, reason: `الكمية صفر أو القيمة أقل من الحد الأدنى (${minN} USDT). الوقف بعيد بالنسبة لحجم الحساب.` };
  }
  const loss = qty * riskPer;
  return {
    ok: true,
    qty,
    notional,
    maxLoss: loss,
    riskPer,
    bound: bound.name,
    limits: limits.map((l) => ({ ...l, qty: step > 0 ? floorToStep(l.qty, step) : l.qty })),
  };
}

export function judgeRisk({ sizing, entry, stop, target, minRr, dailyLimit, losses, tradesToday, maxTrades, side }) {
  const blocks = [];
  const notes = [];
  if (!sizing?.ok) blocks.push(sizing?.reason || 'لا يوجد حجم.');
  const e = Number(entry);
  const s = Number(stop);
  const t = Number(target);
  const long = side !== 'short';
  if (long && !(s < e)) blocks.push('الوقف ليس تحت الدخول.');
  if (!long && !(s > e)) blocks.push('الوقف ليس فوق الدخول.');
  if (Number.isFinite(t)) {
    const rr = Math.abs(t - e) / Math.abs(e - s);
    const need = Number(minRr);
    if (Number.isFinite(need) && need > 0 && rr + 1e-9 < need) blocks.push(`العائد إلى المخاطرة ${rr.toFixed(2)} أقل من حدك ${need}.`);
    notes.push(`العائد إلى المخاطرة على الهدف الأول ${rr.toFixed(2)}.`);
  }
  const limit = Number(dailyLimit);
  const logged = (losses || []).filter((x) => x.date === todayKey()).reduce((sum, x) => sum + Number(x.amount || 0), 0);
  if (Number.isFinite(limit) && limit > 0 && sizing?.ok) {
    const used = logged + sizing.maxLoss;
    notes.push(`خسائر مسجّلة اليوم ${logged.toFixed(2)} بالإضافة إلى أقصى خسارة لهذه الخطة ${sizing.maxLoss.toFixed(2)}.`);
    if (used > limit) blocks.push(`المجموع ${used.toFixed(2)} يتجاوز حد اليوم ${limit.toFixed(2)}.`);
  } else {
    notes.push('حد الخسارة اليومي غير مضبوط، فلم يُحكم عليه.');
  }
  const maxT = Number(maxTrades);
  const nTrades = Number(tradesToday) || 0;
  if (Number.isFinite(maxT) && maxT > 0) {
    notes.push(`صفقات مسجّلة اليوم ${nTrades} من ${maxT}.`);
    if (nTrades >= maxT) blocks.push('بلغت حد عدد الصفقات الذي ضبطته اليوم.');
  }
  return { pass: blocks.length === 0, blocks, notes, logged };
}
