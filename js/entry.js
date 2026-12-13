import { utcDayStart } from './format.js';

const BAR = 5 * 60 * 1000;

export function rangeSpec(mode, now) {
  const day = utcDayStart(now);
  if (mode === 'london') return { start: day + 8 * 60 * 60 * 1000, label: 'أول 15 دقيقة من جلسة لندن (08:00 UTC)' };
  if (mode === 'ny') return { start: day + 13 * 60 * 60 * 1000, label: 'أول 15 دقيقة من جلسة نيويورك (13:00 UTC)' };
  return { start: day, label: 'أول 15 دقيقة من يوم UTC' };
}

export function evaluateEntry(candles, now, opts) {
  const mode = opts.mode || 'utc';
  const out = {
    status: 'waiting',
    mode,
    reason: '',
    level: null,
    range: null,
    trigger: null,
    last: null,
    forming: null,
    late: false,
  };
  if (!candles?.length) {
    out.status = 'no-data';
    out.reason = 'لا توجد شموع 5 دقائق.';
    return out;
  }
  const today = utcDayStart(now);
  const todays = candles.filter((c) => c.time >= today && c.time < today + 86400000 && c.time % BAR === 0);
  const closed = todays.filter((c) => c.closeTime <= now);
  const forming = todays.find((c) => c.time <= now && c.closeTime > now);
  if (forming) out.forming = { price: forming.close, closesAt: forming.closeTime, time: forming.time };
  const last = closed[closed.length - 1];
  if (last) out.last = { price: last.close, time: last.closeTime };

  if (mode === 'level') {
    const level = Number(opts.level);
    if (!(level > 0)) {
      out.status = 'no-data';
      out.reason = 'اكتب مستوى سعراً حقيقياً أولاً.';
      return out;
    }
    out.level = level;
    const trig = closed.find((c) => c.close > level && passesVolume(c, closed, opts));
    if (trig) return triggered(out, trig, level, now, 'إغلاق شمعة 5 دقائق فوق المستوى');
    if (!last) {
      out.status = 'waiting';
      out.reason = 'بانتظار أول شمعة خمس دقائق مغلقة اليوم.';
      return out;
    }
    const gap = level - last.price;
    out.reason = `آخر إغلاق ${gap >= 0 ? 'تحت' : 'فوق'} المستوى بمقدار ${Math.abs(gap).toFixed(4)}، والإغلاق لم يتجاوزه بعد.`;
    return out;
  }

  const spec = rangeSpec(mode, now);
  out.rangeLabel = spec.label;
  if (now < spec.start) {
    out.status = 'forming';
    out.reason = `النطاق لم يبدأ. ${spec.label}.`;
    return out;
  }
  const slots = [0, 1, 2].map((i) => closed.find((c) => c.time === spec.start + i * BAR));
  if (now < spec.start + 3 * BAR || slots.some((s) => !s)) {
    out.status = 'forming';
    out.reason = slots.filter(Boolean).length
      ? `تكوّن ${slots.filter(Boolean).length} من 3 شموع للنطاق.`
      : 'شموع النطاق لم تكتمل بعد.';
    if (slots.every(Boolean)) {
      out.range = { high: Math.max(...slots.map((s) => s.high)), low: Math.min(...slots.map((s) => s.low)) };
    }
    return out;
  }
  const high = Math.max(...slots.map((s) => s.high));
  const low = Math.min(...slots.map((s) => s.low));
  out.range = { high, low };
  out.level = high;
  const avgVol = slots.reduce((s, c) => s + c.volume, 0) / slots.length;
  const after = closed.filter((c) => c.time >= spec.start + 3 * BAR);
  const trig = after.find((c) => c.close > high && volumeOk(c, avgVol, opts));
  if (trig) return triggered(out, trig, high, now, 'أول إغلاق فوق قمة النطاق');
  if (!last) {
    out.reason = 'النطاق جاهز، ولا توجد شمعة بعده بعد.';
    return out;
  }
  const gap = high - last.price;
  out.reason = `النطاق ${low.toFixed(2)} – ${high.toFixed(2)}. آخر إغلاق ${gap >= 0 ? 'تحته' : 'فوقه'} بمقدار ${Math.abs(gap).toFixed(2)}. اللمس لا يكفي؛ المطلوب إغلاق الشمعة.`;
  return out;
}

function volumeOk(bar, avg, opts) {
  const mult = Number(opts.minVolumeX);
  if (!(mult > 0) || !(avg > 0)) return true;
  return bar.volume >= avg * mult;
}

function passesVolume(bar, closed, opts) {
  const mult = Number(opts.minVolumeX);
  if (!(mult > 0)) return true;
  const prev = closed.filter((c) => c.time < bar.time).slice(-3);
  if (prev.length < 3) return false;
  const avg = prev.reduce((s, c) => s + c.volume, 0) / prev.length;
  return avg > 0 && bar.volume >= avg * mult;
}

function triggered(out, bar, level, now, why) {
  out.status = 'triggered';
  out.level = level;
  out.trigger = { price: bar.close, time: bar.time, closeTime: bar.closeTime };
  out.late = now - bar.closeTime > BAR;
  out.reason = out.late
    ? `${why} عند ${bar.close.toFixed(4)}، لكن الشمعة أقدم من شمعة واحدة. الدخول المتأخر صفقة مختلفة.`
    : `${why}. السعر ${bar.close.toFixed(4)}. لم يُنفَّذ أي أمر.`;
  return out;
}
