import { MARKETS } from './markets.js';
import { icon } from './icons.js';
import { directionWord, rulesParagraphs, TF_AR } from './analysis.js';
import { SETUP_LABEL } from './scanner.js';
import { formatAdaptive, formatCompact, formatPct, formatPrice, formatRr, formatTime, n, esc } from './format.js';

export const HELP = {
  bias: {
    title: 'الاتفاق المرجح',
    body: 'رقم من -100 إلى +100 يلخص اتفاق العوامل. 72 بالمئة منه فني من الشموع، و28 بالمئة سياق مثل التمويل والجلسة. ليس احتمال ربح ولا نسبة نجاح.',
  },
  plan: {
    title: 'خطة الصفقة',
    body: 'تظهر شراء أو بيع فقط إذا اتفقت الأطر الزمنية بشروط محافظة. وإلا ترى «لا صفقة الآن» وما الذي تنتظره. الدخول والمنطقة والوقف والأهداف محسوبة من الشموع الحية، والدرجة A أو B أو C قوة الاتفاق لا ضماناً.',
  },
  rsi: {
    title: 'RSI',
    body: 'قوة الزخم لآخر 14 شمعة. فوق 70 شراء ممتد، وتحت 30 بيع ممتد. بين 55 و68 يُحسب صعوداً صحياً، وبين 32 و45 هبوطاً صحياً.',
  },
  atr: {
    title: 'ATR',
    body: 'متوسط المدى الحقيقي لآخر 14 شمعة. يقيس التذبذب، ويُستخدم لتبعيد الوقف حتى لا يضربه الضجيج العادي.',
  },
  session: {
    title: 'الجلسة',
    body: 'اليوم مقسوم بتوقيت UTC: آسيا، لندن، تداخل لندن مع نيويورك، ثم نيويورك. التداخل عادة الأعلى سيولة للذهب. متوسط هذه الساعة محسوب من الشموع نفسها، ويُذكر حجم العينة.',
  },
  vwap: {
    title: 'متوسط الجلسة وملف الحجم',
    body: 'VWAP هو متوسط السعر مرجحاً بالحجم منذ بداية الجلسة أو اليوم. نقطة التحكم هي السعر الأكثر تداولاً، ونطاق القيمة يضم نحو 70 بالمئة من الحجم. فوق النقطة يميل المشترون، وتحتها البائعون.',
  },
  funding: {
    title: 'التمويل والفائدة المفتوحة',
    body: 'التمويل الموجب يعني أن المشترين في العقود يدفعون للبائعين، وغالباً علامة ازدحام. الفائدة المفتوحة هي حجم العقود القائمة. نعرض المصدر، وإذا تعذر بينانس نذكر OKX أو نترك الخانة فارغة بلا رقم مخترع.',
  },
  fng: {
    title: 'الخوف والطمع',
    body: 'مؤشر عام لسوق الكريبتو من 0 إلى 100. الخوف الشديد يُحسب مساندة عكسية خفيفة فقط، ولا يصنع صفقة وحده. لا يدخل في درجة الذهب.',
  },
  ema: {
    title: 'المتوسطات',
    body: 'EMA20 سريع، وEMA50 وسط، وEMA200 بطيء. الاصطفاف الصاعد هو السعر فوق 20 وفوق 50 وفوق 200. تُبذر بمتوسط بسيط ثم تُكمَّل أسياً.',
  },
};

function helpBtn(id) {
  return `<button type="button" class="info" data-help="${id}" aria-label="شرح">ⓘ</button>`;
}

export function openHelp(id) {
  const item = HELP[id];
  if (!item) return;
  document.getElementById('help-title').textContent = item.title;
  document.getElementById('help-body').textContent = item.body;
  document.getElementById('help').hidden = false;
}

export function paintOhlc(bar, tick) {
  const el = document.getElementById('ohlc');
  if (!el) return;
  if (!bar || ![bar.open, bar.high, bar.low, bar.close].every(Number.isFinite)) {
    el.textContent = '';
    return;
  }
  const p = (v) => formatPrice(v, tick);
  el.innerHTML = `O ${n(p(bar.open))}  H ${n(p(bar.high))}  L ${n(p(bar.low))}  C ${n(p(bar.close))}`;
}

const NAV = [
  ['analysis', 'تحليل', 'candles'],
  ['scan', 'ماسح', 'scan'],
  ['entry', 'دخول', 'timer'],
  ['exit', 'خروج', 'target'],
  ['time', 'زمن', 'clock'],
  ['risk', 'مخاطرة', 'shield'],
  ['alerts', 'تنبيه', 'bell'],
  ['news', 'أخبار', 'news'],
  ['about', 'حول', 'info'],
];
const TABS = NAV.slice(0, 4).concat([['more', 'المزيد', 'more']]);
const MORE = NAV.slice(4);

export function fillChrome() {
  const mark = icon('candles', 28);
  document.getElementById('boot-mark').innerHTML = mark;
  document.getElementById('side-mark').innerHTML = mark;
  document.getElementById('sidenav').innerHTML = NAV.map(([id, label, ic]) =>
    `<button type="button" data-go="${id}">${icon(ic, 18)}<span>${label}</span></button>`).join('');
  document.getElementById('tabbar').innerHTML = TABS.map(([id, label, ic]) =>
    `<button type="button" data-go="${id}">${icon(ic, 20)}<span>${label}</span></button>`).join('');
  document.getElementById('sheet').innerHTML = `<div class="grab"></div>` + MORE.map(([id, label, ic]) =>
    `<button type="button" data-go="${id}">${icon(ic, 18)}<span>${label}</span></button>`).join('');
  document.getElementById('switcher').innerHTML = MARKETS.map((m) =>
    `<button type="button" class="mkt" data-market="${m.id}"><b class="num">${m.short}</b><small>${m.label}</small></button>`).join('');
}

export function markNav(view) {
  document.querySelectorAll('[data-go]').forEach((btn) => {
    const on = btn.dataset.go === view || (btn.dataset.go === 'more' && MORE.some(([id]) => id === view));
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  document.querySelectorAll('#tfbar button').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.tf === window.__tf ? 'true' : 'false');
  });
}

export function showView(view) {
  for (const id of ['analysis', 'scan', 'entry', 'exit', 'time', 'risk', 'alerts', 'news', 'about']) {
    const el = document.getElementById('view-' + id);
    if (!el) continue;
    el.hidden = id !== view;
  }
  document.getElementById('mini').hidden = view === 'analysis';
  markNav(view);
}

function tickClass(el, dir) {
  el.classList.remove('tick-up', 'tick-down', 'skel-text');
  if (!dir) return;
  void el.offsetWidth;
  el.classList.add(dir > 0 ? 'tick-up' : 'tick-down');
}

export function paintQuote(state) {
  const m = state.market;
  document.getElementById('market-label').textContent = m.label;
  document.getElementById('pair-label').textContent = m.kind === 'gold' ? 'PAXG/USDT' : m.pair;
  document.querySelectorAll('.mkt').forEach((btn) => {
    btn.setAttribute('aria-pressed', !state.market.extra && btn.dataset.market === m.id ? 'true' : 'false');
  });
  const t = state.ticker;
  const tick = state.filters?.tick;
  const px = document.getElementById('px');
  const chg = document.getElementById('chg');
  const dot = document.getElementById('dot');
  dot.className = 'dot ' + (state.ws === 'live' ? 'live' : state.ws === 'bad' ? 'bad' : state.ticker ? 'poll' : '');
  document.getElementById('conn-label').textContent = state.ws === 'live' ? 'مباشر' : state.ws === 'bad' ? 'غير متصل' : state.ws === 'connecting' ? 'يتصل' : 'تحديث دوري';
  const goldEl = document.getElementById('gold-strip');
  if (m.kind !== 'gold') goldEl.hidden = true;
  if (!t) {
    px.textContent = '';
    px.classList.add('skel-text');
    chg.textContent = '';
    return;
  }
  const text = formatPrice(t.last, tick);
  const prev = Number(px.dataset.v);
  if (px.textContent !== text) {
    px.textContent = text;
    px.dataset.v = String(t.last);
    if (Number.isFinite(prev)) tickClass(px, t.last - prev);
    else px.classList.remove('skel-text');
  }
  chg.textContent = formatPct(t.changePct);
  chg.className = 'chg num ' + (t.changePct >= 0 ? 'up' : 'down');
  setNum('hi', formatPrice(t.high, tick));
  setNum('lo', formatPrice(t.low, tick));
  setNum('vol', formatCompact(t.quoteVolume));
  document.getElementById('updated').textContent = state.updatedAt ? `آخر تحديث ${formatTime(state.updatedAt)} بتوقيت جهازك` : '';
  document.getElementById('source').textContent = state.hostLabel || '';
  if (m.kind === 'gold') {
    goldEl.hidden = false;
    if (state.gold?.price) {
      const spread = t.last - state.gold.price;
      goldEl.innerHTML = `الرسم والسعر الحي هنا لـ <bdi>PAXG</bdi>، رمز ذهب على بينانس، وليس سبوت وسيطك. سبوت <bdi>XAUUSD</bdi> ${n(formatPrice(state.gold.price, 0.01))}، والفرق ${n(formatPrice(spread, 0.01))} (سعر <bdi>PAXG</bdi> ناقص السبوت).`;
    } else if (state.goldStatus === 'down') {
      goldEl.textContent = 'سبوت XAUUSD غير متاح الآن. المعروض هو PAXG فقط، دون فرق مخترع.';
    } else {
      goldEl.textContent = 'نجلب سبوت XAUUSD للمقارنة مع PAXG…';
    }
  } else goldEl.hidden = true;
  const miniName = document.getElementById('mini-name');
  const miniPx = document.getElementById('mini-px');
  const miniChg = document.getElementById('mini-chg');
  miniName.textContent = m.label;
  miniPx.textContent = text;
  miniChg.textContent = formatPct(t.changePct);
  miniChg.className = 'num chg ' + (t.changePct >= 0 ? 'up' : 'down');
}

function setNum(id, text) {
  const el = document.getElementById(id);
  el.textContent = text;
  el.classList.remove('skel-text');
}

export function paintBanner(state) {
  const el = document.getElementById('banner');
  if (state.error) el.innerHTML = `<div class="banner">${esc(state.error)} <button class="btn-ghost" type="button" data-action="reload">إعادة المحاولة</button></div>`;
  else if (state.warning) el.innerHTML = `<div class="warn">${esc(state.warning)}</div>`;
  else el.innerHTML = '';
}

function gauge(score) {
  const shown = score == null ? null : Math.round(score * 100);
  const t = shown == null ? 0.5 : Math.min(1, Math.max(0, (shown + 100) / 200));
  const r = 54;
  const C = 2 * Math.PI * r;
  const arc = C * 0.75;
  const ang = (Math.PI * 0.75) + (Math.PI * 1.5) * t;
  const x = 70 + r * Math.cos(ang);
  const y = 70 + r * Math.sin(ang);
  const color = shown == null ? '#857f74' : shown >= 20 ? '#1fbf7a' : shown <= -20 ? '#f0455a' : '#e4c27a';
  const label = shown == null ? '…' : `${shown > 0 ? '+' : ''}${shown}`;
  return `<div class="gauge" aria-hidden="true">
    <svg viewBox="0 0 140 140">
      <g transform="rotate(135 70 70)">
        <circle cx="70" cy="70" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${arc} ${C}"/>
      </g>
      <circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="6" fill="${color}"/>
    </svg>
    <div class="gauge-center"><b class="num">${label}</b><span>${esc(directionWord(score))}</span></div>
  </div>`;
}

function chip(value, text) {
  const cls = value > 0.05 ? 'up' : value < -0.05 ? 'down' : 'flat';
  return `<span class="chip ${cls}">${esc(text)}</span>`;
}

export function paintAnalysis(state) {
  const a = state.analysis;
  const rail = document.getElementById('rail');
  const tfs = document.getElementById('tfs');
  const ctx = document.getElementById('context');
  if (!a) {
    rail.innerHTML = '<div class="card skel-block"></div><div class="card skel-block"></div>';
    tfs.innerHTML = '';
    ctx.innerHTML = '';
    return;
  }
  const tick = state.filters?.tick;
  const tech = a.tech == null ? 'غير متاح' : n(`${Math.round(a.tech * 100)}`);
  const cscore = a.context.score == null ? 'غير متاح' : n(`${Math.round(a.context.score * 100)}`);
  const chips = a.context.parts.map((p) => chip(p.value, p.label)).join('');
  rail.innerHTML = `
    <article class="card">
      <p class="eyebrow">الاتفاق المرجح ${helpBtn('bias')}</p>
      <div class="gauge-wrap">
        ${gauge(a.overall)}
        <div>
          <p class="reason">${n('72%')} فني و${n('28%')} سياق. هذا اتفاق عوامل، وليس احتمال ربح.</p>
          <p class="score-split">الفني ${tech} · السياق ${cscore}</p>
          <div class="chips">${chips}</div>
        </div>
      </div>
    </article>
    ${planCard(a.plan, state)}`;
  tfs.innerHTML = ['15m', '1h', '4h', '1d'].map((tf) => tfCard(tf, a.tfs[tf], tick)).join('');
  ctx.innerHTML = contextCards(state);
  paintLegend(state);
}

function planCard(plan, state) {
  const tick = state.filters?.tick;
  const map = (price) => spotLine(price, state);
  if (!plan) return '';
  const checks = (plan.checks || []).map((c) => `
    <div class="check ${c.pass ? 'pass' : 'fail'}">
      <div class="mark-sm">${icon(c.pass ? 'check' : 'x', 14)}</div>
      <p>${esc(c.label)}<small>${esc(c.detail || '')}</small></p>
    </div>`).join('');
  if (!plan.ok) {
    return `<article class="card ticket flat">
      <p class="eyebrow">خطة الصفقة ${helpBtn('plan')}</p>
      <h2 class="status-hero wait">لا صفقة الآن</h2>
      <p class="reason">${esc(plan.reason || '')}</p>
      <p class="reason">${esc(plan.wait || '')}</p>
      ${checks}
      <p class="disclaimer">تحليل تعليمي مبني على أسعار عامة. ليس نصيحة مالية ولا ضماناً لأي نتيجة.</p>
    </article>`;
  }
  const targets = plan.targets.map((t) => `
    <div class="target">
      <b>${esc(t.name)}</b>
      <span class="num">${n(formatPrice(t.price, tick))}${map(t.price)}</span>
      <span class="num">${n(formatRr(t.rr))}<small class="kind">${t.kind === 'atr' ? 'ATR' : 'مستوى'}</small></span>
    </div>`).join('');
  return `<article class="card ticket ${plan.side}">
    <div class="row">
      <div>
        <p class="eyebrow">خطة الصفقة ${helpBtn('plan')}</p>
        <h2 class="status-hero ${plan.side === 'long' ? 'go' : 'stop'}">${esc(plan.sideLabel)}</h2>
      </div>
      <div class="grade ${esc(plan.grade)}">${esc(plan.grade)}</div>
    </div>
    <div class="kv"><span>منطقة الدخول</span><b class="num">${n(formatPrice(plan.zoneLow, tick))} – ${n(formatPrice(plan.zoneHigh, tick))}</b></div>
    <div class="kv"><span>مرجع الدخول</span><b class="num">${n(formatPrice(plan.entry, tick))}${map(plan.entry)}</b></div>
    <div class="kv"><span>وقف الخسارة</span><b class="num">${n(formatPrice(plan.stop, tick))}</b></div>
    <p class="kind">${esc(plan.stopLabel)} · المخاطرة ${n(plan.riskPct.toFixed(2) + '%')}</p>
    <div class="targets">${targets}</div>
    <p class="reason">${esc(plan.reason)}</p>
    ${plan.gradeNote ? `<p class="reason">${esc(plan.gradeNote)}</p>` : ''}
    ${checks}
    <p class="disclaimer">تحليل تعليمي. الوقف خطة وليس ضمان تنفيذ. لا توجد هنا نسبة فوز إلا إذا حُسبت لاحقاً في آلة الزمن من الشموع نفسها.</p>
  </article>`;
}

function spotLine(price, state) {
  if (state.market.kind !== 'gold' || !state.gold || !state.ticker) return '';
  if (Date.now() - state.gold.at > 120000) return '';
  const mapped = price - (state.ticker.last - state.gold.price);
  return `<small class="kind"> ≈ سبوت ${esc(formatPrice(mapped, 0.01))} إذا بقي الفرق</small>`;
}

function tfCard(tf, view, tick) {
  if (!view) return `<article class="card tf"><h3>${TF_AR[tf]}</h3><p>غير متاح</p></article>`;
  const word = view.score == null ? 'غير جاهز' : view.score >= 0.25 ? 'صاعد' : view.score <= -0.25 ? 'هابط' : 'محايد';
  const cls = view.score == null ? 'flat' : view.score >= 0.25 ? 'up' : view.score <= -0.25 ? 'down' : 'flat';
  const f = view.factors;
  return `<article class="card tf">
    <h3>${TF_AR[tf]} <span class="biasword ${cls}">${word}</span></h3>
    <p class="meta">RSI ${helpBtn('rsi')} ${n(view.rsi == null ? 'غير متاح' : view.rsi.toFixed(1))} · ATR ${helpBtn('atr')} ${n(Number.isFinite(view.atr) ? formatPrice(view.atr, tick) : 'غير متاح')}</p>
    <p class="meta">${esc(view.bbText)} · ${esc(view.structure.text)}</p>
    <details>
      <summary>تفاصيل العوامل</summary>
      <p class="meta">المتوسطات: ${esc(f.ema.text)}</p>
      <p class="meta">RSI: ${esc(f.rsi.text)}</p>
      <p class="meta">MACD: ${esc(f.macd.text)}</p>
      <p class="meta">EMA20 ${n(formatPrice(view.ema20, tick))} · EMA50 ${n(formatPrice(view.ema50, tick))} · EMA200 ${n(formatPrice(view.ema200, tick))}</p>
      ${view.forming ? '<p class="kind">تشمل الشمعة غير المغلقة.</p>' : ''}
    </details>
  </article>`;
}

function contextCards(state) {
  const c = state.analysis?.contextInput;
  if (!c) return '';
  const tick = state.filters?.tick;
  const session = c.session;
  const pin = (session.minuteOfDay / 1440) * 100;
  const hour = c.hour ? `متوسط هذه الساعة UTC ${n((c.hour.mean * 100).toFixed(3) + '%')} على ${n(String(c.hour.n))} عينة${c.hour.n < 15 ? '، لا تدخل في الدرجة' : ''}.` : 'لا توجد عينة كافية لهذه الساعة.';
  const vwap = c.vwap ? `${c.vwap.kind === 'session' ? 'متوسط الجلسة' : 'متوسط يوم UTC'} ${n(formatPrice(c.vwap.value, tick))} من ${n(String(c.vwap.bars))} شموع.` : 'المتوسط غير جاهز.';
  const profile = c.profile
    ? `نقطة التحكم ${n(formatPrice(c.profile.poc, tick))}.<br>نطاق القيمة ${n(formatPrice(c.profile.val, tick) + ' – ' + formatPrice(c.profile.vah, tick))}.`
    : 'ملف الحجم غير جاهز.';
  const d = c.derivatives;
  let deriv = 'بيانات العقود غير مطلوبة للذهب.';
  if (state.market.kind !== 'gold') {
    if (!d || d.unavailable) deriv = d?.note || 'بيانات العقود الآجلة غير متاحة، ولم تُدخل أرقام بديلة.';
    else {
      const bits = [`المصدر: ${d.sourceLabel}.`];
      if (d.funding != null) bits.push(`التمويل ${n((d.funding * 100).toFixed(4) + '%')}.`);
      if (d.oiUsd) bits.push(`فائدة مفتوحة ${n(formatCompact(d.oiUsd))} دولار.`);
      if (d.oiChange) bits.push(`تغيرها ${n(formatPct(d.oiChange.pct * 100))} ${esc(d.oiChange.label || '')}.`);
      else bits.push('لا قراءة سابقة موثوقة لتغير الفائدة المفتوحة.');
      if (d.globalRatio != null) bits.push(`نسبة الحسابات ${n(d.globalRatio.toFixed(2))}.`);
      if (d.topRatio != null) bits.push(`كبار المتداولين ${n(d.topRatio.toFixed(2))}.`);
      if (d.takerRatio != null) bits.push(`آخذ العقود ${n(d.takerRatio.toFixed(2))}.`);
      if (d.note) bits.push(d.note);
      deriv = bits.join(' ');
    }
  }
  const fng = state.fng
    ? `المؤشر ${n(String(state.fng.value))}${state.fng.label ? ' — ' + esc(state.fng.label) : ''}. ${state.market.kind === 'gold' ? 'لا يدخل في درجة الذهب.' : 'أثره عكسي وخفيف داخل السياق.'}`
    : 'مؤشر الخوف والطمع غير متاح الآن.';
  const taker = c.spotTaker != null ? `شراء الآخذ على آخر شمعة ساعية مغلقة: ${n((c.spotTaker * 100).toFixed(1) + '%')} من الحجم الفوري.` : '';
  return `
    <article class="card"><p class="eyebrow">الجلسة ${helpBtn('session')}</p><strong>${esc(session.name)}</strong>
      <div class="sess" aria-hidden="true"><i class="asia"></i><i class="lon"></i><i class="ov"></i><i class="ny"></i><i class="late"></i><b class="now-pin" style="inset-inline-start:${pin}%"></b></div>
      <p class="meta">سيولة ${esc(session.liquidity)}. ${hour}</p>
      <p class="sess-key"><span>آسيا</span><span>لندن</span><span>التداخل</span><span>نيويورك</span></p>
    </article>
    <article class="card"><p class="eyebrow">VWAP وملف الحجم ${helpBtn('vwap')}</p><p class="meta">${vwap}</p><p class="meta">${profile}</p><p class="kind">من شموع 15 دقيقة الحقيقية، لا من نموذج جاهز.</p></article>
    <article class="card"><p class="eyebrow">العقود والتدفق ${helpBtn('funding')}</p><p class="meta">${deriv}</p><p class="meta">${taker}</p></article>
    <article class="card"><p class="eyebrow">الخوف والطمع ${helpBtn('fng')}</p><p class="meta">${fng}</p><p class="kind">alternative.me</p></article>`;
}

export function paintLegend(state) {
  const tf = state.tf;
  const view = state.analysis?.tfs?.[tf];
  const tick = state.filters?.tick;
  const el = document.getElementById('legend');
  if (!view) { el.innerHTML = ''; return; }
  const bit = (cls, name, val) => `<span><i class="${cls}"></i>${name} ${n(val == null ? 'غير متاح' : formatPrice(val, tick))}</span>`;
  el.innerHTML = bit('swatch-20', 'EMA20', view.ema20) + bit('swatch-50', 'EMA50', view.ema50) + bit('swatch-200', 'EMA200', view.ema200);
}

export function chartLines(state) {
  const view = state.analysis?.tfs?.[state.tf];
  if (!view) return [];
  const lines = [];
  const sup = view.supports?.[0];
  const res = view.resistances?.[0];
  if (sup) lines.push({ price: sup.price, color: '#8eb6ff', title: 'دعم', dashed: true });
  if (res) lines.push({ price: res.price, color: '#e4c27a', title: 'مقاومة', dashed: true });
  const p = state.analysis?.contextInput?.profile;
  if (p) lines.push({ price: p.poc, color: '#f6e3b8', title: 'POC', dashed: true });
  const plan = state.analysis?.plan;
  if (plan?.ok) {
    lines.push({ price: plan.stop, color: '#f0455a', title: 'وقف' });
    plan.targets.forEach((t) => lines.push({ price: t.price, color: '#1fbf7a', title: t.name, dashed: true }));
  }
  return lines;
}

export function paintScan(scan) {
  const root = document.getElementById('view-scan');
  if (!scan || scan.status === 'idle') {
    root.innerHTML = `<h1 class="page-title">الماسح</h1>
      <p class="lede">يفحص أكثر الأزواج تداولاً مقابل USDT، ويُبقي الذهب وبتكوين وإيثيريوم وسولانا في أول القائمة. مطابقة قاعدة ليست دعوة شراء.</p>
      <button class="btn-primary" type="button" data-action="scan">ابدأ الفحص</button>
      <div class="card" style="margin-top:12px"><p class="meta">الاختراق، العلم الصاعد، استعادة متوسط 20 يوماً، التشبع البيعي وارتداده، التراجع إلى EMA20، واختراق نطاق أول 15 دقيقة من يوم UTC.</p></div>`;
    return;
  }
  if (scan.status === 'run') {
    const pct = scan.total ? Math.round(100 * scan.done / scan.total) : 0;
    root.innerHTML = `<h1 class="page-title">الماسح</h1><p class="lede">يقرأ شموعاً حقيقية… ${n(String(scan.done || 0))} / ${n(String(scan.total || 0))}</p><div class="progress"><i style="width:${pct}%"></i></div>`;
    return;
  }
  if (scan.status === 'error') {
    root.innerHTML = `<h1 class="page-title">الماسح</h1><div class="banner">${esc(scan.error)}</div><button class="btn-primary" type="button" data-action="scan">حاول ثانية</button>`;
    return;
  }
  const cards = scan.hits.map((h) => {
    const tags = h.tags.length ? h.tags.map((t) => `<span class="chip flat">${esc(SETUP_LABEL[t] || t)}</span>`).join('') : '<span class="chip">لا قاعدة الآن</span>';
    const pax = h.symbol === 'PAXGUSDT' ? '<p class="kind">PAXG وليس سبوت الذهب.</p>' : '';
    return `<article class="hit">
      <div class="hit-top"><b class="num">${esc(h.symbol.replace('USDT', '/USDT'))}</b><span class="num ${h.changePct >= 0 ? 'chg up' : 'chg down'}">${esc(formatPct(h.changePct))}</span></div>
      <div class="num" style="font-size:20px;font-weight:650">${esc(formatAdaptive(h.price))}</div>
      <div class="tags">${tags}</div>
      <p class="meta">RSI ${n(h.rsi == null ? 'غير متاح' : h.rsi.toFixed(1))} · حجم ${n(formatCompact(h.quoteVolume))}</p>
      ${pax}
      <div class="btn-row" style="margin-top:8px">
        <button class="btn-primary" type="button" data-action="open-symbol" data-symbol="${esc(h.symbol)}">الرسم</button>
        <button class="btn-ghost" type="button" data-action="arm-hit" data-symbol="${esc(h.symbol)}" data-level="${h.level ?? ''}" data-setup="${esc(h.tags[0] || '')}">راقب الدخول</button>
      </div>
    </article>`;
  }).join('');
  root.innerHTML = `<h1 class="page-title">الماسح</h1>
    <p class="lede">فُحص ${n(String(scan.universe))} رمزاً، نجح ${n(String(scan.scanned))}، تعذر ${n(String(scan.failed))}. ${esc(scan.note)}</p>
    <button class="btn-ghost" type="button" data-action="scan">إعادة الفحص</button>
    ${cards}`;
}

export function ensureEntry() {
  const root = document.getElementById('view-entry');
  if (root.dataset.ready) return;
  root.dataset.ready = '1';
  root.innerHTML = `<h1 class="page-title">توقيت الدخول</h1>
    <p class="lede">يراقب شمعة 5 دقائق مغلقة فقط. اللمس لا يكفي، ولا يُرسل أمر.</p>
    <div class="seg" id="entry-mode">
      <button type="button" data-entry-mode="utc">UTC</button>
      <button type="button" data-entry-mode="london">لندن</button>
      <button type="button" data-entry-mode="ny">نيويورك</button>
      <button type="button" data-entry-mode="level">مستوى</button>
    </div>
    <label class="field"><span>المستوى (عند اختيار مستوى)</span><input id="entry-level" inputmode="decimal" lang="en" dir="ltr"></label>
    <label class="field"><span>مضاعف الحجم، اتركه فارغاً لإيقافه</span><input id="entry-vol" inputmode="decimal" lang="en" dir="ltr"></label>
    <div class="btn-row">
      <button class="btn-primary" type="button" data-action="arm">ابدأ المراقبة</button>
      <button class="btn-ghost" type="button" data-action="disarm">إيقاف</button>
    </div>
    <article class="card" id="entry-status" style="margin-top:12px"></article>`;
}

export function paintEntry(state) {
  ensureEntry();
  document.querySelectorAll('#entry-mode button').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.entryMode === state.entry.mode ? 'true' : 'false');
  });
  const res = state.entry.result;
  const box = document.getElementById('entry-status');
  if (!res) {
    box.innerHTML = '<p class="reason">لم تبدأ المراقبة. الإشعار يعمل والتطبيق مفتوح؛ إغلاق الشاشة يوقف البث.</p>';
    return;
  }
  const cls = res.status === 'triggered' ? 'go' : res.status === 'no-data' ? 'stop' : 'wait';
  const title = { triggered: 'تحقق الإغلاق', waiting: 'ينتظر', forming: 'النطاق يتكوّن', 'no-data': 'لا بيانات' }[res.status] || res.status;
  const live = state.ticker && res.level ? `السعر اللحظي يبعد ${n(formatPrice(Math.abs(state.ticker.last - res.level), state.filters?.tick))} ولا يُحتسب قبل إغلاق الشمعة.` : '';
  box.innerHTML = `<h2 class="status-hero ${cls}">${title}</h2><p class="reason">${esc(res.reason)}</p><p class="meta">${live}</p><p class="kind">${state.market.kind === 'gold' ? 'المستوى على مقياس PAXG.' : 'شراء فقط: إغلاق فوق المستوى.'}</p>`;
}

export function ensureExit() {
  const root = document.getElementById('view-exit');
  if (root.dataset.ready) return;
  root.dataset.ready = '1';
  root.innerHTML = `<h1 class="page-title">خطة الخروج</h1>
    <p class="lede">الوقف والهدف قبل الدخول. لا يُنفَّذ شيء.</p>
    <div id="exit-live"></div>
    <article class="card" style="margin-top:12px">
      <p class="eyebrow">حساب بديل بمضاعفات R</p>
      <div class="seg" id="exit-method">
        <button type="button" data-stop="structure">هيكل</button>
        <button type="button" data-stop="atr">ATR</button>
        <button type="button" data-stop="pct">نسبة</button>
        <button type="button" data-stop="or-mid">منتصف</button>
        <button type="button" data-stop="or-low">طرف النطاق</button>
      </div>
      <label class="field"><span>مضاعف ATR</span><input id="exit-atr" value="1.5" inputmode="decimal" lang="en" dir="ltr"></label>
      <label class="field"><span>نسبة الوقف %</span><input id="exit-pct" value="1" inputmode="decimal" lang="en" dir="ltr"></label>
      <button class="btn-primary" type="button" data-action="adopt">اعتمد هذا الحساب للخروج</button>
      <div id="exit-calc"></div>
    </article>`;
}

export function paintExit(state, calc) {
  ensureExit();
  document.querySelectorAll('#exit-method button').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.stop === state.exitMethod ? 'true' : 'false');
  });
  const live = document.getElementById('exit-live');
  const plan = state.analysis?.plan;
  if (plan?.ok) {
    live.innerHTML = planCard(plan, state);
  } else {
    live.innerHTML = `<article class="card ticket flat"><h2 class="status-hero wait">لا خطة تحليل حالياً</h2><p class="reason">${esc(plan?.wait || plan?.reason || 'يمكن حساب وقف وأهداف من السعر الحالي يدوياً.')}</p></article>`;
  }
  const box = document.getElementById('exit-calc');
  if (!calc) { box.innerHTML = ''; return; }
  if (!calc.ok) { box.innerHTML = `<p class="reason">${esc(calc.reason)}</p>`; return; }
  const tick = state.filters?.tick;
  box.innerHTML = `<div class="kv"><span>الوقف</span><b class="num">${n(formatPrice(calc.stop, tick))}</b></div>
    <p class="kind">${esc(calc.stopLabel)} · ${n(calc.riskPct.toFixed(2) + '%')}</p>
    ${calc.targets.map((t) => `<div class="kv"><span>${esc(t.name)}</span><b class="num">${n(formatPrice(t.price, tick))}</b></div>`).join('')}
    <p class="disclaimer">${esc(calc.note)}</p>`;
}

export function ensureTime() {
  const root = document.getElementById('view-time');
  if (root.dataset.ready) return;
  root.dataset.ready = '1';
  root.innerHTML = `<h1 class="page-title">آلة الزمن</h1>
    <p class="lede">عشرة آلاف مسار من عوائد شموع 5 دقائق الحقيقية، بذرة 19، ثم إعادة القاعدة على التاريخ. ليست توقعاً.</p>
    <button class="btn-primary" type="button" id="tm-run" data-action="timemachine">شغّل على الخطة الحالية</button>
    <div id="tm-out"></div>`;
}

export function paintTime(tm) {
  ensureTime();
  const out = document.getElementById('tm-out');
  const btn = document.getElementById('tm-run');
  if (btn) btn.disabled = tm?.status === 'run';
  if (!tm || tm.status === 'idle') {
    out.innerHTML = '<p class="reason">لن تُعرض نسبة قبل انتهاء الحساب على بيانات بينانس.</p>';
    return;
  }
  if (tm.status === 'run') {
    out.innerHTML = `<p class="lede">${esc(tm.stage || 'يعمل…')} ${tm.done != null ? n(`${tm.done} / ${tm.total || ''}`) : ''}</p><div class="progress"><i style="width:${tm.total ? Math.round(100 * tm.done / tm.total) : 20}%"></i></div>`;
    return;
  }
  if (tm.status === 'error') {
    out.innerHTML = `<div class="banner">${esc(tm.error)}</div>`;
    return;
  }
  const mc = tm.mc;
  const tile = (k, v) => `<article class="card"><p class="eyebrow">${k}</p><h2 class="status-hero">${n(v)}</h2></article>`;
  const pct = (x) => (x * 100).toFixed(1) + '%';
  const hist = historyBlock(tm.history);
  out.innerHTML = `<div class="tf-grid">
      ${tile('الهدف أولاً', pct(mc.pTarget))}
      ${tile('الوقف أولاً', pct(mc.pStop))}
      ${tile('لم يُحسم', pct(mc.pNeither))}
    </div>
    <article class="card"><p class="reason">${esc(mc.verdict)}</p>
      ${(mc.notes || []).map((x) => `<p class="meta">${esc(x)}</p>`).join('')}
      <p class="meta">متوسط R ${n(mc.avgR.toFixed(3))} · الوسيط عند الأفق ${n(formatAdaptive(mc.median))} · 90% بين ${n(formatAdaptive(mc.p5))} و ${n(formatAdaptive(mc.p95))}.</p>
      <p class="kind">بذرة ${n(String(mc.seed))} · ${n(String(mc.replays))} مسار · ${n(String(mc.sessions))} يوماً كاملاً · ${n(String(mc.barsLeft))} شمعة في الأفق${mc.extended ? ' (مُدّد إلى 3 ساعات لأن المتبقي من اليوم أقصر)' : ''}.</p>
      <p class="disclaimer">محاكاة من عوائد الأصل نفسه مؤخراً. ليست توقعاً. فجوة أو خبر قد يفعل ما لم تفعله هذه العينة. الرسوم والانزلاق غير داخلين. إذا مُس الوقف والهدف في شمعة واحدة يُحتسب الوقف.</p>
    </article>
    ${hist}`;
}

function historyBlock(h) {
  if (!h) return '';
  const rows = (h.targets || []).map((t, i) => {
    const resolved = t.hit + t.stop;
    const pct = resolved ? `${((100 * t.hit) / resolved).toFixed(1)}% من المحسوم` : 'لا محسوم';
    const warn = (h.filled || 0) < 20 ? ' العينة أصغر من 20.' : '';
    return `<div class="kv"><span>هدف ${i + 1}</span><b class="num">${n(`${t.hit} قبل الوقف · ${t.stop} وقف · ${t.open} مفتوح`)} · ${n(pct)}${esc(warn)}</b></div>`;
  }).join('');
  const head = h.kind === 'analysis'
    ? `إشارات ${n(String(h.signals))} · دخلت ${n(String(h.filled))} · أُلغيت ${n(String(h.cancelled))}`
    : `أيام ${n(String(h.sessions))} · تحقق الشرط ${n(String(h.triggered))} · دُرست ${n(String(h.filled))}`;
  return `<article class="card"><p class="eyebrow">إعادة التاريخ</p><p class="meta">${head}</p>${rows}<p class="kind">${esc(h.note || '')}</p></article>`;
}

export function ensureRisk() {
  const root = document.getElementById('view-risk');
  if (root.dataset.ready) return;
  root.dataset.ready = '1';
  root.innerHTML = `<h1 class="page-title">المخاطرة والحجم</h1>
    <p class="lede">الحجم من حسابك أنت ومن مسافة الوقف. لا نخترع رصيداً، ولا نرسل أمراً.</p>
    <label class="field"><span>حجم الحساب (USDT)</span><input id="risk-account" inputmode="decimal" lang="en" dir="ltr"></label>
    <label class="field"><span>مخاطرة الصفقة %</span><input id="risk-pct" inputmode="decimal" lang="en" dir="ltr"></label>
    <label class="field"><span>حد خسارة اليوم (USDT)</span><input id="risk-daily" inputmode="decimal" lang="en" dir="ltr"></label>
    <label class="field"><span>أقصى عدد صفقات اليوم</span><input id="risk-trades" inputmode="numeric" lang="en" dir="ltr"></label>
    <label class="field"><span>احتياطي نقدي %</span><input id="risk-buffer" inputmode="decimal" lang="en" dir="ltr"></label>
    <label class="field"><span>سقف الصفقة % من الحساب</span><input id="risk-pos" inputmode="decimal" lang="en" dir="ltr"></label>
    <label class="field"><span>أدنى عائد/مخاطرة</span><input id="risk-minrr" inputmode="decimal" lang="en" dir="ltr"></label>
    <label class="field"><span>مبلغ خسارة لتسجيله (USDT)</span><input id="risk-loss-amt" inputmode="decimal" lang="en" dir="ltr"></label>
    <div class="btn-row">
      <button class="btn-ghost" type="button" data-action="log-loss">سجّل خسارة اليوم</button>
      <button class="btn-ghost" type="button" data-action="log-trade">سجّل أنني دخلت صفقة</button>
    </div>
    <article class="card" id="risk-out" style="margin-top:12px"></article>`;
}

export function paintRisk(state, result) {
  ensureRisk();
  const fields = {
    'risk-account': state.risk.account,
    'risk-pct': state.risk.riskPct,
    'risk-daily': state.risk.dailyLimit,
    'risk-trades': state.risk.maxTrades,
    'risk-buffer': state.risk.bufferPct,
    'risk-pos': state.risk.maxPositionPct,
    'risk-minrr': state.risk.minRr,
  };
  for (const [id, val] of Object.entries(fields)) {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) el.value = val ?? '';
  }
  const box = document.getElementById('risk-out');
  if (!result) { box.innerHTML = '<p class="reason">أدخل حجم الحساب ونسبة المخاطرة. الخطة تُؤخذ من التحليل أو من خروج اعتمدته.</p>'; return; }
  if (!result.sizing?.ok && result.blocks?.length) {
    box.innerHTML = `<p class="block">موقوف</p>` + result.blocks.map((b) => `<p class="reason">${esc(b)}</p>`).join('') + result.notes.map((b) => `<p class="meta">${esc(b)}</p>`).join('');
    return;
  }
  const s = result.sizing;
  const tick = state.filters?.step;
  box.innerHTML = `<p class="${result.pass ? 'pass' : 'block'}">${result.pass ? 'يجتاز حدودك' : 'موقوف'}</p>
    ${s?.ok ? `<div class="kv"><span>الكمية</span><b class="num">${n(formatAdaptive(s.qty))}</b></div>
    <div class="kv"><span>القيمة</span><b class="num">${n(formatAdaptive(s.notional))} USDT</b></div>
    <div class="kv"><span>أقصى خسارة عند الوقف</span><b class="num">${n(formatAdaptive(s.maxLoss))}</b></div>
    <p class="kind">الذي حسم الحجم: ${esc(s.bound)}. التقريب إلى خطوة الكمية ${n(String(tick || 'غير معروفة'))}.</p>` : ''}
    ${result.blocks.map((b) => `<p class="reason">${esc(b)}</p>`).join('')}
    ${result.notes.map((b) => `<p class="meta">${esc(b)}</p>`).join('')}
    <p class="disclaimer">${state.market.kind === 'gold' ? 'الكمية بعملة PAXG على بينانس، وليست أونصة سبوت عند الوسيط.' : 'اقتراح حجم فقط. لا يُرسل أمر.'}</p>`;
}

export function ensureAlerts() {
  const root = document.getElementById('view-alerts');
  if (root.dataset.ready) return;
  root.dataset.ready = '1';
  root.innerHTML = `<h1 class="page-title">التنبيهات</h1>
    <p class="lede">تُطلق والتطبيق مفتوح. كل تنبيه مرة واحدة حتى تعيد ضبطه.</p>
    <label class="field"><span>السعر</span><input id="alert-price" inputmode="decimal" lang="en" dir="ltr"></label>
    <div class="seg" id="alert-op">
      <button type="button" data-op="above" aria-pressed="true">عند أو فوق</button>
      <button type="button" data-op="below">عند أو تحت</button>
    </div>
    <div class="btn-row" style="margin-top:10px">
      <button class="btn-primary" type="button" data-action="add-alert">أضف</button>
      <button class="btn-ghost" type="button" data-action="alert-plan">من الخطة</button>
    </div>
    <p id="alert-error" class="form-error"></p>
    <div id="alert-list"></div>`;
}

export function paintAlerts(state) {
  ensureAlerts();
  const list = document.getElementById('alert-list');
  if (!state.alerts.length) {
    list.innerHTML = '<p class="reason">لا تنبيهات محفوظة.</p>';
    return;
  }
  list.innerHTML = state.alerts.map((a) => `<div class="alert-row">
    <div><b class="num">${esc(a.symbol)}</b> ${a.op === 'above' ? 'فوق' : 'تحت'} ${n(formatAdaptive(a.price))}
      <small class="kind">${a.triggeredAt ? 'أُطلق' : 'ينتظر'} · ${esc(a.basis === 'spot' ? 'سبوت' : 'الرسم')}</small></div>
    <button class="btn-ghost" type="button" data-action="drop-alert" data-id="${esc(a.id)}">حذف</button>
  </div>`).join('');
}

export function paintNews(news) {
  const root = document.getElementById('view-news');
  if (!news || news.status === 'idle' || news.status === 'run') {
    root.innerHTML = `<h1 class="page-title">الأخبار</h1><p class="lede">عناوين CoinDesk كما نُشرت، بالإنجليزية، دون تلخيص نخترعه.</p><div class="card skel-block"></div>`;
    return;
  }
  if (news.status === 'error') {
    root.innerHTML = `<h1 class="page-title">الأخبار</h1><div class="banner">تعذر جلب العناوين. لن نعرض أخباراً بديلة.</div><button class="btn-primary" type="button" data-action="news">إعادة المحاولة</button>`;
    return;
  }
  root.innerHTML = `<h1 class="page-title">الأخبار</h1><p class="lede">المصدر CoinDesk عبر rss2json. العنوان دليل، وليس تأكيداً لما في المقال.</p>
    <div class="news">${news.items.map((item) => `<article>
      <a href="${esc(item.link)}" target="_blank" rel="noopener">${esc(item.title)}</a>
      <p class="kind">${esc(item.at)} · ${esc(item.source)} ${item.tags.length ? '· ' + item.tags.map(esc).join(' · ') : ''}</p>
    </article>`).join('')}</div>`;
}

export function paintAbout() {
  const root = document.getElementById('view-about');
  const rules = rulesParagraphs().map((p) => `<li>${esc(p)}</li>`).join('');
  root.innerHTML = `<h1 class="page-title">حول رصد</h1>
    <article class="card about">
      <p>هذا التحليل تعليمي ومبني على حسابات من بيانات عامة. ليس نصيحة مالية ولا دعوة للبيع أو الشراء، ولا يضمن أي نتيجة. التداول قد يخسر رأس المال كله.</p>
      <h2>القواعد</h2><ol>${rules}</ol>
      <h2>ما أُخذ من day-trader-skill</h2>
      <p>أفكار الماسح، ومؤقت الدخول على إغلاق الشمعة، وخطة الخروج بمضاعفات R، وآلة الزمن (عشرة آلاف مسار وإعادة التاريخ)، وحجم الصفقة من حد الخسارة، والتنبيهات، وعناوين الأخبار، مأخوذة من مستودع Jake Schincariol day-trader-skill برخصة MIT لعام 2026، ومُكيَّفة من أسهم نيويورك إلى الذهب والعملات. لم ننقل متتبع التداولات البرلمانية ولا محلل الأرباح ولا إرسال الأوامر.</p>
      <p class="kind">Copyright (c) 2026 Jake Schincariol. MIT License. الرسم TradingView Lightweight Charts برخصة Apache 2.0.</p>
      <h2>المصادر</h2>
      <ul>
        <li>شموع وأسعار بينانس العامة، مع احتياطي data-api.binance.vision، وبث مباشر من stream أو data-stream.</li>
        <li>سبوت الذهب من api.gold-api.com. الشموع ذهبية عبر PAXGUSDT وتُوسَم بذلك.</li>
        <li>عقود بينانس الآجلة إن استجابت، وإلا تمويل وفائدة OKX المفتوحة مع ذكر المصدر. نسب الحسابات وآخذ العقود تُعرض فقط إذا وصلت من بينانس.</li>
        <li>الخوف والطمع من alternative.me. الأخبار من CoinDesk.</li>
      </ul>
      <h2>حدود</h2>
      <ul>
        <li>لا رسوم ولا انزلاق في المحاكاة. شمعة تلمس الوقف والهدف تُحتسب وقفاً.</li>
        <li>الإشعارات تعمل والتطبيق مفتوح فقط.</li>
        <li>جلسة لندن ونيويورك بتوقيت UTC، لا بتوقيت الوسيط المحلي.</li>
      </ul>
    </article>`;
}
