// SMC x Fabio Order-Flow — Companion Session CVD Sub-Pane (Overlay = OFF)
// Body-Weighted Delta Proxy (70% Body + 30% CLV, empirically r=0.77-0.83 vs M1-Intrabar Session CVD)
// Plots: Session CVD Line + Zero-Line + Bar Delta Histogram + CVD Absorption Divergence Alerts
return {
  figures: [
    { key: 'buySig',  title: 'CVD Bullish Absorption Alert', type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) },
    { key: 'sellSig', title: 'CVD Bearish Absorption Alert', type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) }
  ],

  calc(dataList, indicator) {
    const n = dataList ? dataList.length : 0;
    const res = new Array(n);
    if (n === 0) return res;
    for (let i = 0; i < n; i++) {
      const c0 = dataList[i].close;
      res[i] = { buySig: c0 * 0.9999, sellSig: c0 * 0.9999 };
    }

    const inp = (indicator && indicator.extendData && indicator.extendData.inputs) || {};
    const tzShiftHours = Number.isFinite(Number(inp.tzShiftHours)) ? Number(inp.tzShiftHours) : 0;
    const resetMode    = inp.resetMode || 'Phiên Ngày NY (18:00 NY)';
    const emaLen       = Math.max(2, Math.min(50, Math.round(Number(inp.emaLen) || 9)));
    const divLookback  = Math.max(4, Math.min(30, Math.round(Number(inp.divLookback) || 10)));

    const dstBoundsCache = {};
    const isUsDstUtcSec = (utcSec) => {
      const y = 1970 + Math.floor(utcSec / 31556952);
      const getB = (yr) => {
        if (!dstBoundsCache[yr]) {
          const mar1 = new Date(Date.UTC(yr, 2, 1));
          const sSec = Math.floor(Date.UTC(yr, 2, 1 + ((7 - mar1.getUTCDay()) % 7) + 7, 7, 0, 0) / 1000);
          const nov1 = new Date(Date.UTC(yr, 10, 1));
          const eSec = Math.floor(Date.UTC(yr, 10, 1 + ((7 - nov1.getUTCDay()) % 7), 6, 0, 0) / 1000);
          dstBoundsCache[yr] = { sSec, eSec, y0: Math.floor(Date.UTC(yr, 0, 1) / 1000), y1: Math.floor(Date.UTC(yr + 1, 0, 1) / 1000) };
        }
        return dstBoundsCache[yr];
      };
      let b = getB(y);
      if (utcSec < b.y0) b = getB(y - 1);
      else if (utcSec >= b.y1) b = getB(y + 1);
      return utcSec >= b.sSec && utcSec < b.eSec;
    };

    const shiftSec = Math.round(tzShiftHours * 3600);
    const cvd = new Float64Array(n);
    const cvdEma = new Float64Array(n);
    const delta = new Float64Array(n);
    const divs = [];
    const kE = 2 / (emaLen + 1);
    let prevKey = -999999, curCvd = 0, divCount = 0, volSum = 0, lastDivBar = -999;

    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const utcSec = Math.floor(b.timestamp / 1000) + shiftSec;
      const nySec = utcSec - (isUsDstUtcSec(utcSec) ? 14400 : 18000);
      const nyDay = Math.floor(nySec / 86400);
      const nyMod = Math.floor(((nySec % 86400) + 86400) % 86400 / 60);

      let sKey = 0;
      if (resetMode.indexOf('18:00') >= 0) sKey = nyMod >= 1080 ? nyDay + 1 : nyDay;
      else if (resetMode.indexOf('08:00') >= 0) sKey = nyMod >= 480 ? nyDay + 1 : nyDay;

      const isReset = i > 0 && sKey !== prevKey && resetMode.indexOf('Không Reset') < 0;
      if (isReset) curCvd = 0;
      prevKey = sKey;

      const vol = Number.isFinite(b.volume) && b.volume > 0 ? b.volume : 1;
      volSum += vol;
      if (i >= 20) volSum -= (Number.isFinite(dataList[i - 20].volume) && dataList[i - 20].volume > 0 ? dataList[i - 20].volume : 1);
      const avgVol = volSum / Math.min(i + 1, 20);
      const rng = Math.max(1e-9, b.high - b.low);
      const dVal = vol * (0.70 * ((b.close - b.open) / rng) + 0.30 * (2.0 * (b.close - b.low) / rng - 1.0));
      delta[i] = dVal;
      curCvd += dVal;
      cvd[i] = curCvd;
      cvdEma[i] = (i === 0 || isReset) ? curCvd : (curCvd * kE + cvdEma[i - 1] * (1 - kE));

      // Causal CVD Absorption Divergence (High-volume sweep + CVD divergence + 6-bar cooldown!)
      if (i >= Math.max(20, divLookback + 2) && i < n - 1 && !isReset && (i - lastDivBar >= 6) && vol >= avgVol * 1.35) {
        let minP = 1e18, minC = 1e18, maxP = -1e18, maxC = -1e18;
        for (let k = i - divLookback; k < i; k++) {
          if (dataList[k].low < minP)  { minP = dataList[k].low;  minC = cvd[k]; }
          if (dataList[k].high > maxP) { maxP = dataList[k].high; maxC = cvd[k]; }
        }
        if (b.low < minP && b.close > minP && cvd[i] > minC && b.close > b.open) {
          res[i].buySig = b.close * 1.0001;
          divs.push({ idx: i, val: cvd[i], dir: 1 });
          divCount++;
          lastDivBar = i;
        } else if (b.high > maxP && b.close < maxP && cvd[i] < maxC && b.close < b.open) {
          res[i].sellSig = b.close * 1.0001;
          divs.push({ idx: i, val: cvd[i], dir: -1 });
          divCount++;
          lastDivBar = i;
        }
      }
    }

    res[n - 1]._payload = {
      activeLabel: `Session CVD Sub-Pane (${resetMode})`,
      cvd, cvdEma, delta,
      divs: divs.slice(-80),
      stats: { closedN: divCount, wrPct: 0, avgRr: 0 }
    };
    return res;
  },

  draw(args) {
    const { ctx, chart, indicator, bounding, xAxis } = args;
    const dataList = chart && typeof chart.getDataList === 'function' ? chart.getDataList() : [];
    const n = dataList.length;
    if (n === 0) return false;
    const res = indicator && indicator.result;
    const pl = res && res[n - 1] && res[n - 1]._payload;
    if (!pl) return false;

    const inp = (indicator && indicator.extendData && indicator.extendData.inputs) || {};
    const showDeltaHist  = inp.showDeltaHist !== false;
    const showCvdEma     = inp.showCvdEma !== false;
    const showDivergence = inp.showDivergence !== false;
    const colBull        = inp.colBull || '#14b8a6';
    const colBear        = inp.colBear || '#ef5350';
    const colEma         = inp.colEma  || '#f59e0b';
    const colZero        = inp.colZero || '#94a3b8';

    const vis = chart && typeof chart.getVisibleRange === 'function' ? chart.getVisibleRange() : { from: Math.max(0, n - 180), to: n - 1 };
    const vFrom = Math.max(0, vis.from || 0);
    const vTo   = Math.min(n - 1, vis.to || n - 1);

    let minV = 0, maxV = 0, maxD = 1;
    for (let i = vFrom; i <= vTo; i++) {
      if (pl.cvd[i] < minV) minV = pl.cvd[i];
      if (pl.cvd[i] > maxV) maxV = pl.cvd[i];
      const ad = Math.abs(pl.delta[i]);
      if (ad > maxD) maxD = ad;
    }
    const pad = Math.max(10, (maxV - minV) * 0.12);
    minV -= pad; maxV += pad;
    const span = Math.max(1e-6, maxV - minV);
    const topY = bounding.top + 20, botY = bounding.top + bounding.height - 10, hPx = Math.max(20, botY - topY);
    const valY = (v) => botY - ((v - minV) / span) * hPx;
    const toX  = (idx) => xAxis.convertToPixel(idx);

    const rgba = (hex, a) => {
      const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || ''));
      if (!m) return `rgba(20,184,166,${a})`;
      return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
    };

    ctx.save();
    ctx.setLineDash([]);

    // Zero Dashed Line (Video 1 CVD Baseline)
    const y0 = valY(0);
    ctx.strokeStyle = rgba(colZero, 0.55);
    ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(bounding.left, y0); ctx.lineTo(bounding.left + bounding.width, y0); ctx.stroke();
    ctx.setLineDash([]);

    // Bar Delta Histogram (normalized cleanly to 32% of pane height)
    if (showDeltaHist) {
      const barW = Math.max(1.5, Math.min(6, (bounding.width / Math.max(20, vTo - vFrom + 1)) * 0.55));
      for (let i = vFrom; i <= vTo; i++) {
        const d = pl.delta[i];
        const dh = (Math.abs(d) / maxD) * (hPx * 0.30);
        const x = toX(i) - barW * 0.5;
        ctx.fillStyle = d >= 0 ? rgba(colBull, 0.35) : rgba(colBear, 0.35);
        ctx.fillRect(x, d >= 0 ? (y0 - dh) : y0, barW, Math.max(1, dh));
      }
    }

    // Session CVD Line (colored dynamically above/below zero)
    for (let i = vFrom + 1; i <= vTo; i++) {
      const x1 = toX(i - 1), y1 = valY(pl.cvd[i - 1]);
      const x2 = toX(i),     y2 = valY(pl.cvd[i]);
      ctx.strokeStyle = pl.cvd[i] >= 0 ? colBull : colBear;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    }

    // CVD Signal EMA
    if (showCvdEma) {
      ctx.strokeStyle = rgba(colEma, 0.85);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let i = vFrom; i <= vTo; i++) {
        const x = toX(i), y = valY(pl.cvdEma[i]);
        if (i === vFrom) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // CVD Absorption Divergence Dots
    if (showDivergence) {
      for (let k = 0; k < pl.divs.length; k++) {
        const dv = pl.divs[k];
        if (dv.idx < vFrom || dv.idx > vTo) continue;
        const cx = toX(dv.idx), cy = valY(dv.val);
        ctx.fillStyle = dv.dir === 1 ? colBull : colBear;
        ctx.fillRect(cx - 3, cy - 3, 6, 6);
      }
    }

    // Compact Top-Left Label
    const curC = pl.cvd[n - 1], curE = pl.cvdEma[n - 1];
    ctx.font = 'bold 10.5px monospace';
    ctx.fillStyle = curC >= 0 ? colBull : colBear;
    ctx.fillText(`FABIO SESSION CVD (Proxy 70/30): ${curC >= 0 ? '+' : ''}${Math.round(curC)} | EMA: ${Math.round(curE)} | ${curC >= curE ? 'BUY CONTROL' : 'SELL CONTROL'}`, bounding.left + 8, bounding.top + 13);

    ctx.restore();
    return false;
  }
};
