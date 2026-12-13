import { formatPrice } from './format.js';

export function mountChart(el, hooks = {}) {
  const LW = window.LightweightCharts;
  if (!LW) throw new Error('chart library missing');
  const chart = LW.createChart(el, {
    layout: {
      background: { type: 'solid', color: 'transparent' },
      textColor: '#b1ab9f',
      fontFamily: '"IBM Plex Sans Arabic", Tahoma, sans-serif',
      attributionLogo: false,
    },
    grid: {
      vertLines: { color: 'rgba(255,255,255,0.04)' },
      horzLines: { color: 'rgba(255,255,255,0.04)' },
    },
    rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)', scaleMargins: { top: 0.08, bottom: 0.22 } },
    timeScale: { borderColor: 'rgba(255,255,255,0.08)', timeVisible: true, secondsVisible: false, rightOffset: 8 },
    crosshair: { mode: LW.CrosshairMode.Normal },
    handleScroll: { vertTouchDrag: false, horzTouchDrag: true, mouseWheel: true, pressedMouseMove: true },
    handleScale: { pinch: true, mouseWheel: true, axisPressedMouseMove: true },
    localization: { locale: 'en-US' },
  });
  const series = chart.addCandlestickSeries({
    upColor: '#1fbf7a',
    downColor: '#f0455a',
    borderUpColor: '#1fbf7a',
    borderDownColor: '#f0455a',
    wickUpColor: '#1fbf7a',
    wickDownColor: '#f0455a',
    priceLineVisible: false,
    lastValueVisible: false,
  });
  const volume = chart.addHistogramSeries({
    priceFormat: {
      type: 'custom',
      minMove: 1,
      formatter: (v) => Number(v).toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 }),
    },
    priceScaleId: 'volume',
    priceLineVisible: false,
    lastValueVisible: false,
  });
  chart.priceScale('volume').applyOptions({
    scaleMargins: { top: 0.82, bottom: 0 },
    borderVisible: false,
    ticksVisible: false,
    visible: false,
  });
  const ema20 = chart.addLineSeries({ color: '#e4c27a', lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  const ema50 = chart.addLineSeries({ color: '#8eb6ff', lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  const ema200 = chart.addLineSeries({ color: '#d7a1ff', lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  const vwap = chart.addLineSeries({ color: 'rgba(246,227,184,0.85)', lineWidth: 1, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  let lines = [];
  let cache = [];
  let sig = '';
  const ro = new ResizeObserver(() => {
    chart.applyOptions({ width: el.clientWidth, height: el.clientHeight });
  });
  ro.observe(el);
  chart.subscribeCrosshairMove((param) => {
    const bar = param?.seriesData?.get(series);
    hooks.onCrosshair?.(bar && Number.isFinite(bar.open) ? bar : null);
  });

  function lineData(candles, seriesValues) {
    const out = [];
    for (let i = 0; i < candles.length; i++) {
      const v = seriesValues[i];
      if (v == null || !Number.isFinite(v)) continue;
      out.push({ time: Math.floor(candles[i].time / 1000), value: v });
    }
    return out;
  }

  return {
    setData(candles, key, view, tick) {
      const range = sig === key ? chart.timeScale().getVisibleLogicalRange() : null;
      series.applyOptions({
        priceFormat: tick ? { type: 'price', precision: decimals(tick), minMove: Number(tick) } : { type: 'price', precision: 2, minMove: 0.01 },
      });
      const data = candles.map((c) => ({
        time: Math.floor(c.time / 1000),
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }));
      series.setData(data);
      volume.setData(candles.map((c) => ({
        time: Math.floor(c.time / 1000),
        value: c.volume,
        color: c.close >= c.open ? 'rgba(31,191,122,0.45)' : 'rgba(240,69,90,0.4)',
      })));
      ema20.setData(lineData(candles, view.ema20Series));
      ema50.setData(lineData(candles, view.ema50Series));
      ema200.setData(lineData(candles, view.ema200Series));
      vwap.setData((view.vwapSeries || []).map((p) => ({ time: Math.floor(p.time / 1000), value: p.value })));
      lines.forEach((l) => series.removePriceLine(l));
      lines = (view.lines || []).map((spec) => series.createPriceLine({
        price: spec.price,
        color: spec.color,
        lineWidth: 1,
        lineStyle: spec.dashed ? LW.LineStyle.Dashed : LW.LineStyle.Solid,
        axisLabelVisible: true,
        title: spec.title,
      }));
      cache = candles;
      if (range) chart.timeScale().setVisibleLogicalRange(range);
      else {
        const bars = Math.min(140, data.length);
        chart.timeScale().setVisibleLogicalRange({ from: data.length - bars, to: data.length + 2 });
      }
      sig = key;
      chart.applyOptions({
        localization: {
          locale: 'en-US',
          priceFormatter: (p) => formatPrice(p, tick),
        },
      });
    },
    upsert(candle) {
      if (!candle || !Number.isFinite(candle.open) || !Number.isFinite(candle.close)) return;
      const time = Math.floor(candle.time / 1000);
      const bar = {
        time,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
      };
      const last = cache[cache.length - 1];
      const lastTime = last ? Math.floor(last.time / 1000) : 0;
      if (last && lastTime === time) {
        Object.assign(last, candle);
        series.update(bar);
        if (Number.isFinite(candle.volume)) {
          volume.update({
            time,
            value: candle.volume,
            color: candle.close >= candle.open ? 'rgba(31,191,122,0.45)' : 'rgba(240,69,90,0.4)',
          });
        }
      } else if (!last || time > lastTime) {
        cache.push({ ...candle, time: candle.time });
        series.update(bar);
        if (Number.isFinite(candle.volume)) {
          volume.update({
            time,
            value: candle.volume,
            color: candle.close >= candle.open ? 'rgba(31,191,122,0.45)' : 'rgba(240,69,90,0.4)',
          });
        }
      }
    },
    follow(price, eventTime) {
      if (!cache.length || !Number.isFinite(price)) return;
      const last = cache[cache.length - 1];
      if (eventTime < last.time || eventTime > last.closeTime) return;
      last.close = price;
      if (price > last.high) last.high = price;
      if (price < last.low) last.low = price;
      series.update({
        time: Math.floor(last.time / 1000),
        open: last.open,
        high: last.high,
        low: last.low,
        close: last.close,
      });
    },
    resize() {
      chart.applyOptions({ width: el.clientWidth, height: el.clientHeight });
    },
    destroy() {
      ro.disconnect();
      chart.remove();
    },
  };
}

function decimals(tick) {
  const t = Number(tick);
  if (!(t > 0) || t >= 1) return t >= 1 ? 0 : 2;
  return Math.min(12, Math.max(0, Math.round(-Math.log10(t))));
}
