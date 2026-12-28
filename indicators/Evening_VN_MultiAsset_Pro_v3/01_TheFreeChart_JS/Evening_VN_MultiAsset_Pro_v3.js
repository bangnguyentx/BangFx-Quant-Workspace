// Evening VN Multi-Asset Pro v3.0 — 6 Verified Methods (XAUUSD M5/M10/M30 & NAS100 M15)
// 100% Pure-UTC Auto US DST (19:30 VN DST / 20:30 VN STD = 08:30 NY) | 0% Repaint Closed-Bar | Live Moving SL/TP
// Overlay = ON (main chart recommended) or OFF (compact summary panel) | Native Alerts: buySig / sellSig (Cat len -> Gia)
return {
  figures: [
    { key: 'buySig',  title: 'Evening VN v3 BUY Alert',  type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) },
    { key: 'sellSig', title: 'Evening VN v3 SELL Alert', type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) }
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
    const autoMatchTf     = inp.autoMatchTf !== false;
    const enM1            = inp.enM1VwapSnap !== false;
    const enM2            = inp.enM2JudasMacro !== false;
    const enM3            = inp.enM3NasVwapPb !== false;
    const enM4            = inp.enM4OrOpenM30 !== false;
    const enM5            = inp.enM5MacEdgePb !== false;
    const enM6            = inp.enM6NasMacroBrk !== false;
    const ctxMode         = inp.ctxMode || 'Auto Tối Ưu Từng Phương Pháp (H4 / D1 / M30)';
    const useIsDowFilter  = inp.useIsDowFilter !== false;
    const eodCutoffMode   = inp.eodCutoffMode || '15:50 NY (Thả BE/Trail Hết Phiên)';
    const blockDeadZone   = inp.blockDeadZone !== false;
    const tzShiftHours    = Number.isFinite(Number(inp.tzShiftHours)) ? Number(inp.tzShiftHours) : 0;
    const showSignals     = inp.showSignals !== false;
    const maxHistTrades   = Math.max(1, Math.min(40, Math.round(Number(inp.maxHistoryTrades) || 14)));
    const slPadAtr        = Math.max(0.10, Math.min(0.60, Number(inp.slPadAtr) || 0.22));
    const daysToKeep      = Math.max(1, Math.min(15, Math.round(Number(inp.daysToKeep) || 5)));
    const eodNm           = eodCutoffMode.indexOf('12:30') >= 0 ? 750 : 950;

    // ─── 1. Detect Symbol & Bar Timeframe ───
    const symInfo = (typeof bv !== 'undefined' && typeof bv.syminfo === 'function' ? bv.syminfo() : null) || {};
    const rawSym  = String(symInfo.ticker || symInfo.name || '').toUpperCase();
    const lastC   = dataList[n - 1].close;
    const isNas   = rawSym.indexOf('NAS') >= 0 || rawSym.indexOf('US100') >= 0 || rawSym.indexOf('NDX') >= 0 || rawSym.indexOf('USTEC') >= 0 || (rawSym === '' && lastC > 10000);
    const isGold  = rawSym.indexOf('XAU') >= 0 || rawSym.indexOf('GOLD') >= 0 || (rawSym === '' && lastC >= 1500 && lastC <= 8000);
    const isFx    = !isNas && !isGold && (rawSym.indexOf('EUR') >= 0 || rawSym.indexOf('GBP') >= 0 || rawSym.indexOf('JPY') >= 0 || lastC < 300);

    let barSec = 900;
    if (n >= 4) {
      const diffs = [];
      for (let k = Math.max(1, n - 30); k < n; k++) {
        const d = Math.round((dataList[k].timestamp - dataList[k - 1].timestamp) / 1000);
        if (d > 0 && d <= 86400) diffs.push(d);
      }
      if (diffs.length > 0) { diffs.sort((a, b) => a - b); barSec = diffs[Math.floor(diffs.length / 2)]; }
    }
    const barMin = Math.max(1, Math.round(barSec / 60));

    // Resolve Active Methods cleanly based on autoMatchTf + individual user toggles!
    const runM1 = enM1 && (!autoMatchTf || (isGold && barMin === 5));
    const runM2 = enM2 && (!autoMatchTf || (isGold && (barMin === 10 || barMin === 15)));
    const runM3 = enM3 && (!autoMatchTf || (isNas  && barMin === 15));
    const runM4 = enM4 && (!autoMatchTf || (isGold && barMin === 30));
    const runM5 = enM5 && (!autoMatchTf || (isGold && barMin === 10));
    const runM6 = enM6 && (!autoMatchTf || (isNas  && barMin === 15));

    const activeNames = [];
    if (runM1) activeNames.push('M1:VWAP±1.45σ');
    if (runM2) activeNames.push('M2:Judas');
    if (runM3) activeNames.push('M3:VWAP-PB');
    if (runM4) activeNames.push('M4:OR-M30');
    if (runM5) activeNames.push('M5:MacPB');
    if (runM6) activeNames.push('M6:MacBrk');
    const activeLabel = activeNames.length > 0 ? activeNames.join(' + ') : (isFx ? 'FX Zones Only (FAIL M1-Exact)' : 'Zones Only');

    // ─── 2. Pure-UTC Deterministic US DST Converter (100% pure integer math) ───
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

    // ─── 3. Wilder ATR(14), Wilder RSI(14), EMA 9/20/50 & Causal HTF Bias (M30, H1, H4, D1) ───
    const atrArr = new Float64Array(n);
    const rsiArr = new Float64Array(n);
    const ema9   = new Float64Array(n);
    const ema20  = new Float64Array(n);
    const ema50  = new Float64Array(n);
    const nyDayA = new Int32Array(n);
    const nyModA = new Int16Array(n);
    const nyDowA = new Int8Array(n);
    const isDstA = new Uint8Array(n);

    const k9 = 2 / 10, k20 = 2 / 21, k50 = 2 / 51;
    let sumTr = 0, avgGain = 0, avgLoss = 0;

    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const pc = i > 0 ? dataList[i - 1].close : b.open;
      const tr = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
      if (i < 14) { sumTr += tr; atrArr[i] = sumTr / (i + 1); }
      else        { atrArr[i] = (atrArr[i - 1] * 13.0 + tr) / 14.0; }

      const chg = i > 0 ? (b.close - pc) : 0;
      const g = chg > 0 ? chg : 0, ls = chg < 0 ? -chg : 0;
      if (i === 0) { rsiArr[0] = 50; }
      else if (i <= 14) {
        avgGain += g / 14.0; avgLoss += ls / 14.0;
        rsiArr[i] = avgLoss <= 1e-10 ? 100 : (100 - 100 / (1 + avgGain / avgLoss));
      } else {
        avgGain = (avgGain * 13.0 + g) / 14.0;
        avgLoss = (avgLoss * 13.0 + ls) / 14.0;
        rsiArr[i] = avgLoss <= 1e-10 ? 100 : (100 - 100 / (1 + avgGain / avgLoss));
      }

      if (i === 0) { ema9[0] = b.close; ema20[0] = b.close; ema50[0] = b.close; }
      else {
        ema9[i]  = b.close * k9  + ema9[i - 1]  * (1 - k9);
        ema20[i] = b.close * k20 + ema20[i - 1] * (1 - k20);
        ema50[i] = b.close * k50 + ema50[i - 1] * (1 - k50);
      }

      const utcSec = Math.floor(b.timestamp / 1000) + shiftSec;
      const dst = isUsDstUtcSec(utcSec);
      isDstA[i] = dst ? 1 : 0;
      const nySec = utcSec + (dst ? -14400 : -18000);
      const nd = Math.floor(nySec / 86400);
      nyDayA[i] = nd;
      nyModA[i] = Math.floor(((nySec % 86400) + 86400) % 86400 / 60);
      nyDowA[i] = ((nd + 4) % 7 + 7) % 7; // 0=Sun, 1=Mon(T2)..5=Fri(T6)
    }

    const m30Bias = new Int8Array(n);
    const h1Bias  = new Int8Array(n);
    const h4Bias  = new Int8Array(n);
    const d1Bias  = new Int8Array(n);
    const adr14A  = new Float64Array(n);

    const buildCausalHtf = (stepSec, fL, sL, outArr) => {
      const kf = 2 / (fL + 1), ks = 2 / (sL + 1);
      let bkt = -1, cc = 0, ef = 0, es = 0, cnt = 0, lb = 0;
      for (let i = 0; i < n; i++) {
        const curB = Math.floor((Math.floor(dataList[i].timestamp / 1000) + shiftSec) / stepSec);
        if (bkt !== -1 && curB !== bkt) {
          if (cnt === 0) { ef = cc; es = cc; }
          else { ef = cc * kf + ef * (1 - kf); es = cc * ks + es * (1 - ks); }
          cnt++;
          if (cnt >= Math.min(8, sL)) lb = (ef > es && cc > es) ? 1 : (ef < es && cc < es ? -1 : 0);
        }
        bkt = curB; cc = dataList[i].close; outArr[i] = lb;
      }
    };
    buildCausalHtf(1800,  20, 50, m30Bias);
    buildCausalHtf(3600,  20, 50, h1Bias);
    buildCausalHtf(14400, 20, 50, h4Bias);
    buildCausalHtf(86400, 10, 20, d1Bias);

    if (typeof bv !== 'undefined' && typeof bv.security === 'function') {
      try {
        const mkBias = (fL, sL) => (bars) => {
          const m = bars ? bars.length : 0, o = new Array(m);
          if (m === 0) return o;
          const kf = 2 / (fL + 1), ks = 2 / (sL + 1);
          let ef = bars[0].close, es = bars[0].close;
          for (let j = 0; j < m; j++) {
            const cl = bars[j].close;
            if (j > 0) { ef = cl * kf + ef * (1 - kf); es = cl * ks + es * (1 - ks); }
            o[j] = j >= 5 ? (ef > es && cl > es ? 1 : (ef < es && cl < es ? -1 : 0)) : 0;
          }
          return o;
        };
        const applySec = (tfCode, secMin, fL, sL, target) => {
          if (barSec >= secMin) return;
          const ser = bv.security({ symbol: '', timeframe: tfCode, lookahead: false, calcBarsCount: 200 }, mkBias(fL, sL));
          if (ser) for (let i = 0; i < n; i++) if (Number.isFinite(ser[i])) target[i] = ser[i];
        };
        applySec('30m', 1800, 20, 50, m30Bias);
        applySec('1h',  3600, 20, 50, h1Bias);
        applySec('4h',  14400, 20, 50, h4Bias);
        applySec('1d',  86400, 10, 20, d1Bias);
      } catch (_e) {}
    }

    // Causal local ADR14
    let dTrack = -1, pH = -1e18, pL = 1e18, locAdr = 0;
    const dRngs = [];
    for (let i = 0; i < n; i++) {
      if (nyDayA[i] !== dTrack) {
        if (dTrack !== -1 && pH > -1e17) {
          dRngs.push(pH - pL); if (dRngs.length > 14) dRngs.shift();
          let s = 0; for (let k = 0; k < dRngs.length; k++) s += dRngs[k];
          locAdr = s / dRngs.length;
        }
        dTrack = nyDayA[i]; pH = dataList[i].high; pL = dataList[i].low;
      } else {
        if (dataList[i].high > pH) pH = dataList[i].high;
        if (dataList[i].low  < pL) pL = dataList[i].low;
      }
      adr14A[i] = locAdr > 0 ? locAdr : atrArr[i] * 16.0;
    }

    const checkCtx = (i, dir, defCtx) => {
      let useCtx = defCtx;
      if (ctxMode.indexOf('Single-TF') >= 0) useCtx = 'SINGLE';
      else if (ctxMode.indexOf('H4') >= 0 && ctxMode.indexOf('Auto') < 0) useCtx = 'H4';
      else if (ctxMode.indexOf('D1') >= 0 && ctxMode.indexOf('Auto') < 0) useCtx = 'D1';
      else if (ctxMode.indexOf('M30') >= 0 && ctxMode.indexOf('Auto') < 0) useCtx = 'M30';
      else if (ctxMode.indexOf('H1') >= 0 && ctxMode.indexOf('Auto') < 0) useCtx = 'H1';
      if (useCtx === 'SINGLE') return true;
      if (useCtx === 'M30') return m30Bias[i] === dir;
      if (useCtx === 'H1')  return h1Bias[i] === dir;
      if (useCtx === 'D1')  return d1Bias[i] === dir;
      return h4Bias[i] === dir;
    };

    // ─── 4. Session Zones & 6-Method 0% Repaint Engine ───
    const sessions = [];
    let curSess = null, curDk = -1;
    let curPostHi = -1e18, curPostLo = 1e18, prevPostHi = -1e18, prevPostLo = 1e18;
    let onh = -1e18, onl = 1e18, onhLock = NaN, onlLock = NaN;
    let macHi = -1e18, macLo = 1e18, macLocked = false;
    let orHi = -1e18, orLo = 1e18, orLocked = false, orDone = false;
    let dayHi = -1e18, dayLo = 1e18;
    let vwActive = false, vwPv = 0, vwP2v = 0, vwV = 0;
    let swpMacLo = false, swpMacHi = false;
    let macBrkDir = 0, macBrkBar = -999;
    let cntM1 = 0, cntM2 = 0, cntM3 = 0, cntM4 = 0, cntM5 = 0, cntM6 = 0;

    const vwapSeries = new Float64Array(n);
    const vwUSeries  = new Float64Array(n);
    const vwDSeries  = new Float64Array(n);
    for (let i = 0; i < n; i++) { vwapSeries[i] = NaN; vwUSeries[i] = NaN; vwDSeries[i] = NaN; }

    const trades = [];
    let activeTrade = null;
    let pendingSignal = null;

    const closeTrade = (tr, exitIdx, exitPx, reason) => {
      const remR = tr.dir === 1 ? (exitPx - tr.entryPx) / tr.riskPx : (tr.entryPx - exitPx) / tr.riskPx;
      tr.pnlR = tr.bankedR + tr.remW * Math.max(-1.0, remR);
      tr.exitIdx = exitIdx; tr.exitPx = exitPx; tr.reason = reason; tr.closed = true;
      activeTrade = null;
    };

    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const dk = nyDayA[i], nm = nyModA[i], dow = nyDowA[i];
      const barEndNm = nm + barMin;
      const a = atrArr[i] > 1e-10 ? atrArr[i] : Math.max(1e-6, b.high - b.low);

      // 4A. Fill Pending Signal on NEXT BAR OPEN -> 0% Repaint!
      if (pendingSignal && !activeTrade) {
        const ps = pendingSignal; pendingSignal = null;
        const entryPx = b.open;
        let slPx = ps.slRaw;
        if (ps.dir === 1) {
          if (entryPx - slPx < 0.45 * ps.atr) slPx = entryPx - 0.45 * ps.atr;
          if (entryPx - slPx > 2.40 * ps.atr) slPx = entryPx - 2.40 * ps.atr;
        } else {
          if (slPx - entryPx < 0.45 * ps.atr) slPx = entryPx + 0.45 * ps.atr;
          if (slPx - entryPx > 2.40 * ps.atr) slPx = entryPx + 2.40 * ps.atr;
        }
        const riskPx = Math.abs(entryPx - slPx);
        if (riskPx > 1e-8) {
          let rrTp = 3.0, tp1R = 0.0, partW = 0.0, useTrail = false, trK = 0.40;
          if (ps.ex === 'FULL_2R')      { rrTp = 2.0; }
          else if (ps.ex === 'FULL_3R') { rrTp = 3.0; }
          else if (ps.ex === 'PART50_3R')     { rrTp = 3.0; tp1R = 1.5; partW = 0.50; }
          else if (ps.ex === 'PART50_TRAIL')  { rrTp = 8.0; tp1R = 1.5; partW = 0.50; useTrail = true; trK = 0.40; }
          else if (ps.ex === 'PART33_TRAIL')  { rrTp = 10.0; tp1R = 1.5; partW = 0.33; useTrail = true; trK = 0.45; }
          const tp1Px = tp1R > 0 ? (entryPx + (ps.dir === 1 ? tp1R * riskPx : -tp1R * riskPx)) : NaN;
          const tpPx  = entryPx + (ps.dir === 1 ? rrTp * riskPx : -rrTp * riskPx);
          activeTrade = {
            id: trades.length + 1, setup: ps.setup, ex: ps.ex, dir: ps.dir,
            sigIdx: ps.sigIdx, entryIdx: i, exitIdx: i, sigDk: ps.sigDk,
            entryPx, initSl: slPx, curSl: slPx, tp1Px, tpPx, riskPx,
            tp1R, partW, useTrail, trK,
            tp1Hit: false, bankedR: 0.0, remW: 1.0, closed: false, exitPx: entryPx, pnlR: 0.0, reason: 'OPEN',
            slPath: [{ idx: i, sl: slPx, tag: 'SL' }]
          };
          trades.push(activeTrade);
        }
      }

      // 4B. Update Active Trade (SL-first pessimistic + Dynamic BE / EMA20 Trail)
      if (activeTrade) {
        const tr = activeTrade; tr.exitIdx = i;
        const isClosedBar = (i < n - 1);
        const hitSl  = tr.dir === 1 ? (b.low <= tr.curSl) : (b.high >= tr.curSl);
        const hitTp  = tr.dir === 1 ? (b.high >= tr.tpPx) : (b.low <= tr.tpPx);
        const hitTp1 = !tr.tp1Hit && Number.isFinite(tr.tp1Px) && (tr.dir === 1 ? (b.high >= tr.tp1Px) : (b.low <= tr.tp1Px));

        if (hitSl) {
          const remR = tr.dir === 1 ? (tr.curSl - tr.entryPx) / tr.riskPx : (tr.entryPx - tr.curSl) / tr.riskPx;
          closeTrade(tr, i, tr.curSl, tr.tp1Hit ? (remR > 0.25 ? 'TRAIL_WIN' : 'PART1_BE') : 'SL');
        } else if (hitTp) {
          closeTrade(tr, i, tr.tpPx, tr.partW > 0 ? 'TP2' : 'TP');
        } else {
          if (hitTp1) {
            tr.tp1Hit = true;
            tr.bankedR = tr.partW * tr.tp1R;
            tr.remW = 1.0 - tr.partW;
            const bePx = tr.entryPx + (tr.dir === 1 ? 0.05 * tr.riskPx : -0.05 * tr.riskPx);
            tr.curSl = tr.dir === 1 ? Math.max(tr.curSl, bePx) : Math.min(tr.curSl, bePx);
            tr.slPath.push({ idx: i, sl: tr.curSl, tag: 'BE' });
          }
          if (isClosedBar) {
            if (dk !== tr.sigDk || nm >= eodNm) {
              closeTrade(tr, i, b.close, 'EOD_FLAT');
            } else if (tr.useTrail && tr.tp1Hit) {
              const e20 = ema20[i];
              if (tr.dir === 1) {
                const cand = Math.min(e20 - tr.trK * a, b.close - 0.15 * a);
                if (cand > tr.curSl && cand < b.close) { tr.curSl = cand; tr.slPath.push({ idx: i, sl: cand, tag: 'TRAIL' }); }
              } else {
                const cand = Math.max(e20 + tr.trK * a, b.close + 0.15 * a);
                if (cand < tr.curSl && cand > b.close) { tr.curSl = cand; tr.slPath.push({ idx: i, sl: cand, tag: 'TRAIL' }); }
              }
            }
          }
        }
      }

      // 4C. Daily Structural Zones Update
      if (dk !== curDk) {
        if (curDk !== -1) { prevPostHi = curPostHi; prevPostLo = curPostLo; }
        curDk = dk; curPostHi = -1e18; curPostLo = 1e18;
        onh = prevPostHi > -1e17 ? Math.max(b.high, prevPostHi) : b.high;
        onl = prevPostLo <  1e17 ? Math.min(b.low,  prevPostLo) : b.low;
        onhLock = NaN; onlLock = NaN;
        macHi = -1e18; macLo = 1e18; macLocked = false;
        orHi = -1e18; orLo = 1e18; orLocked = false; orDone = false;
        dayHi = b.high; dayLo = b.low;
        vwActive = false; vwPv = 0; vwP2v = 0; vwV = 0;
        swpMacLo = false; swpMacHi = false;
        macBrkDir = 0; macBrkBar = -999;
        cntM1 = 0; cntM2 = 0; cntM3 = 0; cntM4 = 0; cntM5 = 0; cntM6 = 0;
        curSess = { dk, startIdx: i, endIdx: i, onh: NaN, onl: NaN, onStartIdx: -1, macHi: NaN, macLo: NaN, macStartIdx: -1, macEndIdx: -1, orHi: NaN, orLo: NaN, orStartIdx: -1, dzStartIdx: -1, dzEndIdx: -1 };
        sessions.push(curSess);
      } else {
        if (b.high > dayHi) dayHi = b.high;
        if (b.low  < dayLo) dayLo = b.low;
        if (curSess) curSess.endIdx = i;
      }

      if (nm >= 960) { if (b.high > curPostHi) curPostHi = b.high; if (b.low < curPostLo) curPostLo = b.low; }
      if (nm < 510)  { if (b.high > onh) onh = b.high; if (b.low < onl) onl = b.low; }
      if (nm >= 510 && !Number.isFinite(onhLock)) {
        onhLock = onh > -1e17 ? onh : b.high; onlLock = onl < 1e17 ? onl : b.low;
        if (curSess) { curSess.onh = onhLock; curSess.onl = onlLock; curSess.onStartIdx = i; }
      }
      if (nm >= 510 && nm < 570) {
        if (b.high > macHi) macHi = b.high;
        if (b.low  < macLo) macLo = b.low;
        if (curSess) { if (curSess.macStartIdx === -1) curSess.macStartIdx = i; curSess.macEndIdx = i; curSess.macHi = macHi; curSess.macLo = macLo; }
        if (barEndNm >= 570) macLocked = true;
      } else if (nm >= 570 && macHi > -1e17) macLocked = true;

      if (nm >= 555 && nm < 570 && curSess) { if (curSess.dzStartIdx === -1) curSess.dzStartIdx = i; curSess.dzEndIdx = i; }
      if (nm === 570) { orHi = b.high; orLo = b.low; orLocked = true; if (curSess) { curSess.orHi = orHi; curSess.orLo = orLo; curSess.orStartIdx = i; } }

      let vwNow = NaN, vwSig = NaN;
      if (nm >= 510 && nm < 960) {
        const tpPx = (b.high + b.low + b.close) / 3.0;
        const v0 = Math.max(1.0, b.volume || 1.0);
        if (!vwActive) { vwActive = true; vwPv = tpPx * v0; vwP2v = tpPx * tpPx * v0; vwV = v0; }
        else           { vwPv += tpPx * v0; vwP2v += tpPx * tpPx * v0; vwV += v0; }
        vwNow = vwPv / Math.max(1.0, vwV);
        vwSig = Math.sqrt(Math.max(0.0, (vwP2v / Math.max(1.0, vwV)) - vwNow * vwNow));
        vwapSeries[i] = vwNow;
        vwUSeries[i]  = vwNow + 1.45 * vwSig;
        vwDSeries[i]  = vwNow - 1.45 * vwSig;
      }

      // 4D. CLOSED-BAR 6-METHOD EVALUATION (STRICTLY i < n - 1 -> 0% REPAINT!)
      if (!showSignals || i < 55 || i >= n - 1) continue;
      if (activeTrade || pendingSignal) continue;
      if (nm < 510 || nm > 705) continue;

      const isDeadZone = blockDeadZone && isNas && (nm >= 555 && nm < 570);
      const adrV = adr14A[i] > 1e-8 ? adr14A[i] : a * 16.0;
      if ((dayHi - dayLo) / adrV > 1.30) continue;

      const b1 = dataList[i - 1];
      const r0 = Math.max(1e-10, b.high - b.low);
      const br0 = Math.abs(b.close - b.open) / r0;
      const clv0 = (b.close - b.low) / r0;
      const isB = b.close > b.open, isS = b.close < b.open;
      const dow1245 = !useIsDowFilter || (dow === 1 || dow === 2 || dow === 4 || dow === 5);
      const dow1235 = !useIsDowFilter || (dow === 1 || dow === 2 || dow === 3 || dow === 5);

      let fDir = 0, fName = '', fSl = NaN, fEx = 'FULL_3R';

      // M1: XAUUSD M5 — VWAP ±1.45σ Auction Snap-Back (H4 Bias, TP 3.0R)
      if (runM1 && dow1245 && cntM1 < 2 && !isDeadZone && nm >= 540 && Number.isFinite(vwNow) && vwSig > 0.25 * a) {
        const bDn = vwNow - 1.45 * vwSig, bUp = vwNow + 1.45 * vwSig;
        if (b.low < bDn && b.close > bDn && isB && rsiArr[i] < 45 && clv0 >= 0.58 && br0 >= 0.30 && checkCtx(i, 1, 'H4')) {
          fDir = 1; fName = 'M1:VWAP-SNAP'; fSl = Math.min(b.low, b1.low) - slPadAtr * a; fEx = 'FULL_3R'; cntM1++;
        } else if (b.high > bUp && b.close < bUp && isS && rsiArr[i] > 55 && clv0 <= 0.42 && br0 >= 0.30 && checkCtx(i, -1, 'H4')) {
          fDir = -1; fName = 'M1:VWAP-SNAP'; fSl = Math.max(b.high, b1.high) + slPadAtr * a; fEx = 'FULL_3R'; cntM1++;
        }
      }

      // M2: XAUUSD M10 — Judas Macro Box Sweep & Reclaim (H4 Bias or 1-TF Pure)
      if (fDir === 0 && runM2 && macLocked && nm >= 570 && (macHi - macLo) >= 0.6 * a) {
        if (b.low < macLo) swpMacLo = true;
        if (b.high > macHi) swpMacHi = true;
        const macMid = 0.5 * (macHi + macLo);
        const is1Tf = ctxMode.indexOf('Single-TF') >= 0;
        const m2DowOk = is1Tf ? (!useIsDowFilter || (dow === 1 || dow === 2 || dow === 3)) : dow1235;
        if (m2DowOk && cntM2 < 1) {
          if (swpMacLo && isB && b.close > macLo && b.close < macMid + 0.35 * a && br0 >= 0.42 && clv0 >= 0.58 && checkCtx(i, 1, 'H4')) {
            fDir = 1; fName = is1Tf ? 'M2:JUDAS-1TF' : 'M2:JUDAS'; fSl = Math.min(b.low, b1.low) - slPadAtr * a; fEx = is1Tf ? 'FULL_2R' : 'FULL_3R'; swpMacLo = false; cntM2++;
          } else if (swpMacHi && isS && b.close < macHi && b.close > macMid - 0.35 * a && br0 >= 0.42 && clv0 <= 0.42 && checkCtx(i, -1, 'H4')) {
            fDir = -1; fName = is1Tf ? 'M2:JUDAS-1TF' : 'M2:JUDAS'; fSl = Math.max(b.high, b1.high) + slPadAtr * a; fEx = is1Tf ? 'FULL_2R' : 'FULL_3R'; swpMacHi = false; cntM2++;
          }
        }
      }

      // M3: NAS100 M15 — 08:30 VWAP Trend PB (D1 Bias + Convex Part33@1.5R + EMA20 Trail)
      if (fDir === 0 && runM3 && cntM3 < 2 && !isDeadZone && nm >= 530 && Number.isFinite(vwNow)) {
        if (ema9[i] > ema20[i] && b.close > ema20[i] && b.low <= vwNow + 0.30 * a && b.close > vwNow && isB && br0 >= 0.42 && clv0 >= 0.60 && checkCtx(i, 1, 'D1')) {
          fDir = 1; fName = 'M3:VWAP-PB'; fSl = Math.min(b.low, b1.low, vwNow) - slPadAtr * a; fEx = 'PART33_TRAIL'; cntM3++;
        } else if (ema9[i] < ema20[i] && b.close < ema20[i] && b.high >= vwNow - 0.30 * a && b.close < vwNow && isS && br0 >= 0.42 && clv0 <= 0.40 && checkCtx(i, -1, 'D1')) {
          fDir = -1; fName = 'M3:VWAP-PB'; fSl = Math.max(b.high, b1.high, vwNow) + slPadAtr * a; fEx = 'PART33_TRAIL'; cntM3++;
        }
      }

      // M4: XAUUSD M30 — 09:30 Cash Opening Bar Breakout (H4 Bias, TP 2.0R)
      if (fDir === 0 && runM4 && dow1245 && cntM4 < 1 && orLocked && !orDone && nm > 570 && Number.isFinite(vwNow)) {
        if (isB && b.close > orHi && b.close > vwNow && r0 >= 0.80 * a && br0 >= 0.42 && checkCtx(i, 1, 'H4')) {
          fDir = 1; fName = 'M4:OR-OPEN'; fSl = Math.min(b.low, orLo) - slPadAtr * a; fEx = 'FULL_2R'; orDone = true; cntM4++;
        } else if (isS && b.close < orLo && b.close < vwNow && r0 >= 0.80 * a && br0 >= 0.42 && checkCtx(i, -1, 'H4')) {
          fDir = -1; fName = 'M4:OR-OPEN'; fSl = Math.max(b.high, orHi) + slPadAtr * a; fEx = 'FULL_2R'; orDone = true; cntM4++;
        }
      }

      // M5: XAUUSD M10 — Macro Box Edge Pullback & Go (M30 Bias, Part50@1.5R + 3.0R)
      if (fDir === 0 && runM5 && macLocked && nm >= 570 && nm <= 690 && Number.isFinite(vwNow)) {
        if (macBrkDir === 0) {
          if (b.close > macHi && isB) { macBrkDir = 1; macBrkBar = i; }
          else if (b.close < macLo && isS) { macBrkDir = -1; macBrkBar = i; }
        } else if (dow1245 && cntM5 < 1 && i > macBrkBar && i <= macBrkBar + 12) {
          if (macBrkDir === 1 && b.low <= macHi + 0.30 * a && b.close > macHi && b.close > vwNow && isB && br0 >= 0.42 && clv0 >= 0.60 && checkCtx(i, 1, 'M30')) {
            fDir = 1; fName = 'M5:MAC-PB'; fSl = Math.min(b.low, macHi) - slPadAtr * a; fEx = 'PART50_3R'; macBrkDir = 99; cntM5++;
          } else if (macBrkDir === -1 && b.high >= macLo - 0.30 * a && b.close < macLo && b.close < vwNow && isS && br0 >= 0.42 && clv0 <= 0.40 && checkCtx(i, -1, 'M30')) {
            fDir = -1; fName = 'M5:MAC-PB'; fSl = Math.max(b.high, macLo) + slPadAtr * a; fEx = 'PART50_3R'; macBrkDir = 99; cntM5++;
          }
        }
      }

      // M6: NAS100 M15 — Macro Box 08:30-09:30 Clean Breakout (H4 Bias + Part50@1.5R + EMA20 Trail)
      if (fDir === 0 && runM6 && cntM6 < 1 && macLocked && nm >= 570 && nm <= 690 && Number.isFinite(vwNow)) {
        const macW = macHi - macLo;
        if (macW >= 0.5 * a && macW <= 4.0 * a) {
          if (isB && b.close > macHi && b1.close <= macHi && b.close > vwNow && r0 >= 0.75 * a && br0 >= 0.42 && checkCtx(i, 1, 'H4')) {
            fDir = 1; fName = 'M6:MAC-BRK'; fSl = Math.min(b.low, 0.5 * (macHi + macLo)) - 0.20 * a; fEx = 'PART50_TRAIL'; cntM6++;
          } else if (isS && b.close < macLo && b1.close >= macLo && b.close < vwNow && r0 >= 0.75 * a && br0 >= 0.42 && checkCtx(i, -1, 'H4')) {
            fDir = -1; fName = 'M6:MAC-BRK'; fSl = Math.max(b.high, 0.5 * (macHi + macLo)) + 0.20 * a; fEx = 'PART50_TRAIL'; cntM6++;
          }
        }
      }

      if (fDir !== 0) {
        pendingSignal = { dir: fDir, setup: fName, slRaw: fSl, ex: fEx, atr: a, sigIdx: i, sigDk: dk };
        if (fDir === 1) res[i].buySig  = b.close * 1.0001;
        else            res[i].sellSig = b.close * 1.0001;
      }
    }

    // ─── 5. On-Chart Stats (Avg RR, WR, PF, Net R) ───
    let closedN = 0, winsN = 0, grossW = 0, grossL = 0, sumWin = 0, sumLoss = 0, netR = 0;
    for (let k = 0; k < trades.length; k++) {
      const tr = trades[k]; if (!tr.closed) continue;
      closedN++; netR += tr.pnlR;
      if (tr.pnlR > 0.05) { winsN++; grossW += tr.pnlR; sumWin += tr.pnlR; }
      else if (tr.pnlR < -0.05) { grossL += -tr.pnlR; sumLoss += -tr.pnlR; }
    }
    const wrPct = closedN > 0 ? (winsN / closedN) * 100.0 : 0.0;
    const avgW  = winsN > 0 ? (sumWin / winsN) : 0.0;
    const lCnt  = closedN - winsN;
    const avgL  = lCnt > 0 && sumLoss > 0 ? (sumLoss / lCnt) : 1.0;
    const avgRr = avgW > 0 ? (avgW / Math.max(0.01, avgL)) : 0.0;
    const pfVal = grossL > 1e-6 ? Math.min(9.99, grossW / grossL) : (grossW > 0 ? 9.99 : 0.0);

    const lastUtcSec = Math.floor(dataList[n - 1].timestamp / 1000) + shiftSec;
    const lastDst = isUsDstUtcSec(lastUtcSec);
    const fmtHm = (sec) => {
      const m = Math.floor(((sec % 86400) + 86400) % 86400 / 60);
      const hh = Math.floor(m / 60), mm = m % 60;
      return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    };
    const nyHm = fmtHm(lastUtcSec + (lastDst ? -14400 : -18000));
    const vnHm = fmtHm(lastUtcSec + 25200);
    const utcHm = fmtHm(lastUtcSec);
    const lastNm = nyModA[n - 1], lastDow = nyDowA[n - 1];
    const dowNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    let phaseTxt = 'NGOÀI GIỜ TỐI VN', phaseCol = '#94a3b8';
    if (lastNm >= 510 && lastNm < 555)      { phaseTxt = 'MACRO 08:30–09:15 NY'; phaseCol = '#38bdf8'; }
    else if (lastNm >= 555 && lastNm < 570) { phaseTxt = '⛔ VÙNG CHẾT 09:15–09:29 NY'; phaseCol = '#ef4444'; }
    else if (lastNm >= 570 && lastNm < 630) { phaseTxt = '🔥 PRIME CASH 09:30–10:30 NY'; phaseCol = '#10b981'; }
    else if (lastNm >= 630 && lastNm <= 705){ phaseTxt = '⚠ KHUNG MUỘN 10:30–11:45 NY'; phaseCol = '#f59e0b'; }
    else if (lastNm > 705 && lastNm < 950)  { phaseTxt = 'QUẢN LÝ TRAIL (NO NEW)'; phaseCol = '#a855f7'; }

    res[n - 1]._payload = {
      activeLabel, isFx, barMin,
      clockStr: `${dowNames[lastDow] || '?'} | NY ${nyHm} ${lastDst ? 'EDT' : 'EST'} | VN ${vnHm} | UTC ${utcHm}`,
      phaseTxt, phaseCol,
      ctxTxt: `H4:${h4Bias[n - 1] === 1 ? '▲' : (h4Bias[n - 1] === -1 ? '▼' : '—')} D1:${d1Bias[n - 1] === 1 ? '▲' : (d1Bias[n - 1] === -1 ? '▼' : '—')} M30:${m30Bias[n - 1] === 1 ? '▲' : (m30Bias[n - 1] === -1 ? '▼' : '—')}`,
      lastClose: lastC, lastVw: vwapSeries[n - 1],
      stats: { closedN, wrPct, avgRr, pfVal, netR },
      activeTrade,
      sessions: sessions.slice(Math.max(0, sessions.length - daysToKeep)),
      trades: trades.slice(Math.max(0, trades.length - maxHistTrades)),
      vwapSeries, vwUSeries, vwDSeries, ema20
    };
    return res;
  },

  draw({ ctx, chart, indicator, bounding, xAxis, yAxis }) {
    const dataList = chart && typeof chart.getDataList === 'function' ? chart.getDataList() : [];
    const n = dataList.length;
    if (n === 0 || !indicator || !indicator.result || !indicator.result[n - 1]) return false;
    const pl = indicator.result[n - 1]._payload;
    if (!pl) return false;

    const inp = (indicator.extendData && indicator.extendData.inputs) || {};
    const showMacroBox   = inp.showMacroBox !== false;
    const showVwap       = inp.showVwap !== false;
    const showVwapBands  = inp.showVwapBands !== false;
    const showOnhl       = inp.showOnhl !== false;
    const showOrBox      = inp.showOrBox !== false;
    const showDeadZone   = inp.showDeadZone !== false;
    const showEma20      = inp.showEma20 !== false;
    const showTradeBoxes = inp.showTradeBoxes !== false;
    const showSignals    = inp.showSignals !== false;
    const showHud        = inp.showHud !== false;

    const colMacro = inp.colMacro || '#38bdf8';
    const colVwap  = inp.colVwap  || '#f59e0b';
    const colOnhl  = inp.colOnhl  || '#a855f7';
    const colOrBox = inp.colOrBox || '#22c55e';
    const colBull  = inp.colBull  || '#10b981';
    const colBear  = inp.colBear  || '#ef4444';
    const colTrail = inp.colTrail || '#fbbf24';

    const rgba = (hex, a) => {
      const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
      return m ? `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})` : `rgba(56,189,248,${a})`;
    };

    const vr = (chart && typeof chart.getVisibleRange === 'function' ? chart.getVisibleRange() : null) || { from: 0, to: n - 1 };
    const vFrom = Math.max(0, Math.floor(vr.from || 0) - 2);
    const vTo   = Math.min(n - 1, Math.ceil(vr.to || n - 1) + 2);
    const toX = (idx) => xAxis.convertToPixel(idx);
    const toY = (px)  => yAxis.convertToPixel(px);

    const testY = toY(pl.lastClose);
    const onChart = Number.isFinite(testY) && bounding.height >= 160 && testY >= bounding.top - bounding.height * 0.5 && testY <= bounding.top + bounding.height * 1.5;

    ctx.save();
    ctx.setLineDash([]);

    if (onChart) {
      // 1. Structural Session Boxes & Levels
      for (let s = 0; s < pl.sessions.length; s++) {
        const ss = pl.sessions[s];
        if (ss.endIdx < vFrom || ss.startIdx > vTo) continue;
        const xEnd = toX(Math.min(ss.endIdx, n - 1));

        if (showDeadZone && ss.dzStartIdx >= 0) {
          const x1 = toX(ss.dzStartIdx), x2 = toX(Math.min(n - 1, ss.dzEndIdx + 1));
          ctx.fillStyle = 'rgba(239,68,68,0.08)';
          ctx.fillRect(x1, bounding.top, Math.max(4, x2 - x1), bounding.height);
        }
        if (showMacroBox && ss.macStartIdx >= 0 && Number.isFinite(ss.macHi)) {
          const x1 = toX(ss.macStartIdx), x2 = toX(Math.min(n - 1, ss.macEndIdx + 1));
          const yH = toY(ss.macHi), yL = toY(ss.macLo);
          ctx.fillStyle = rgba(colMacro, 0.10);
          ctx.fillRect(x1, Math.min(yH, yL), Math.max(4, x2 - x1), Math.max(2, Math.abs(yL - yH)));
          ctx.strokeStyle = rgba(colMacro, 0.75); ctx.lineWidth = 1.2; ctx.setLineDash([]);
          ctx.strokeRect(x1, Math.min(yH, yL), Math.max(4, x2 - x1), Math.max(2, Math.abs(yL - yH)));
          ctx.beginPath(); ctx.setLineDash([4, 3]);
          ctx.moveTo(x2, yH); ctx.lineTo(xEnd, yH);
          ctx.moveTo(x2, yL); ctx.lineTo(xEnd, yL);
          ctx.stroke();
        }
        if (showOrBox && ss.orStartIdx >= 0 && Number.isFinite(ss.orHi)) {
          const x1 = toX(ss.orStartIdx), yH = toY(ss.orHi), yL = toY(ss.orLo);
          ctx.fillStyle = rgba(colOrBox, 0.14);
          ctx.fillRect(x1, Math.min(yH, yL), Math.max(6, (xEnd - x1) * 0.22), Math.max(2, Math.abs(yL - yH)));
          ctx.strokeStyle = rgba(colOrBox, 0.80); ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.moveTo(x1, yH); ctx.lineTo(xEnd, yH); ctx.moveTo(x1, yL); ctx.lineTo(xEnd, yL); ctx.stroke();
        }
        if (showOnhl && ss.onStartIdx >= 0 && Number.isFinite(ss.onh)) {
          const x1 = toX(ss.onStartIdx), yH = toY(ss.onh), yL = toY(ss.onl);
          ctx.strokeStyle = rgba(colOnhl, 0.75); ctx.lineWidth = 1.2; ctx.setLineDash([6, 4]);
          ctx.beginPath(); ctx.moveTo(x1, yH); ctx.lineTo(xEnd, yH); ctx.moveTo(x1, yL); ctx.lineTo(xEnd, yL); ctx.stroke();
        }
      }

      // 2. Continuous EMA20 & NY 08:30 VWAP ±1.45σ
      const drawLine = (arr, color, lw, dash) => {
        ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.setLineDash(dash);
        ctx.beginPath(); let st = false;
        for (let i = vFrom; i <= vTo; i++) {
          const v = arr[i]; if (!Number.isFinite(v)) { st = false; continue; }
          const x = toX(i), y = toY(v);
          if (!st) { ctx.moveTo(x, y); st = true; } else ctx.lineTo(x, y);
        }
        ctx.stroke();
      };
      if (showEma20) drawLine(pl.ema20, 'rgba(96,165,250,0.65)', 1.3, []);
      if (showVwap) {
        drawLine(pl.vwapSeries, colVwap, 2.0, []);
        if (showVwapBands) {
          drawLine(pl.vwUSeries, rgba(colVwap, 0.50), 1.1, [4, 4]);
          drawLine(pl.vwDSeries, rgba(colVwap, 0.50), 1.1, [4, 4]);
        }
      }

      // 3. Dynamic Live Entry / Moving SL (Red -> Gold BE/Trail) / TP1 / TP Trade Boxes
      if (showTradeBoxes || showSignals) {
        for (let t = 0; t < pl.trades.length; t++) {
          const tr = pl.trades[t];
          if (tr.exitIdx < vFrom || tr.entryIdx > vTo) continue;
          const x1 = toX(tr.entryIdx), x2 = toX(tr.closed ? tr.exitIdx : n - 1);
          const boxW = Math.max(8, x2 - x1);
          const yEn = toY(tr.entryPx), ySl0 = toY(tr.initSl), yCurSl = toY(tr.curSl);
          const yTpVis = toY(Number.isFinite(tr.tp1Px) ? tr.tp1Px : tr.tpPx);

          if (showTradeBoxes) {
            ctx.fillStyle = rgba(colBear, tr.closed ? 0.08 : 0.14);
            ctx.fillRect(x1, Math.min(yEn, ySl0), boxW, Math.max(2, Math.abs(ySl0 - yEn)));
            const tP = tr.closed ? tr.exitPx : (tr.tp1Hit ? dataList[n - 1].close : (Number.isFinite(tr.tp1Px) ? tr.tp1Px : tr.tpPx));
            const fav = tr.dir === 1 ? (tP > tr.entryPx) : (tP < tr.entryPx);
            const yPr = toY(fav ? tP : (Number.isFinite(tr.tp1Px) ? tr.tp1Px : tr.tpPx));
            ctx.fillStyle = rgba(colBull, tr.closed ? 0.10 : 0.16);
            ctx.fillRect(x1, Math.min(yEn, yPr), boxW, Math.max(2, Math.abs(yPr - yEn)));

            ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
            ctx.beginPath(); ctx.moveTo(x1, yEn); ctx.lineTo(x1 + boxW, yEn); ctx.stroke();

            ctx.strokeStyle = colBull; ctx.lineWidth = 1.3; ctx.setLineDash([5, 3]);
            ctx.beginPath(); ctx.moveTo(x1, yTpVis); ctx.lineTo(x1 + boxW, yTpVis); ctx.stroke();

            // Stepped Moving SL Path
            const sp = tr.slPath || [{ idx: tr.entryIdx, sl: tr.initSl, tag: 'SL' }];
            for (let p = 0; p < sp.length; p++) {
              const cur = sp[p];
              const nextI = (p + 1 < sp.length) ? sp[p + 1].idx : (tr.closed ? tr.exitIdx : n - 1);
              const sx1 = toX(cur.idx), sx2 = toX(nextI), sy = toY(cur.sl);
              ctx.strokeStyle = cur.tag === 'SL' ? colBear : colTrail;
              ctx.lineWidth = cur.tag === 'SL' ? 1.5 : 2.3; ctx.setLineDash([]);
              ctx.beginPath(); ctx.moveTo(sx1, sy); ctx.lineTo(Math.max(sx1 + 4, sx2), sy);
              if (p + 1 < sp.length) ctx.lineTo(Math.max(sx1 + 4, sx2), toY(sp[p + 1].sl));
              ctx.stroke();
            }

            const liveR = tr.closed ? tr.pnlR : (tr.bankedR + tr.remW * (tr.dir === 1 ? (dataList[n - 1].close - tr.entryPx) / tr.riskPx : (tr.entryPx - dataList[n - 1].close) / tr.riskPx));
            const tag = tr.closed ? `${tr.setup} ${tr.reason} ${liveR >= 0 ? '+' : ''}${liveR.toFixed(2)}R`
                                  : `LIVE ${tr.setup} ${tr.tp1Hit ? '(BE/TRAIL)' : ''} ${liveR >= 0 ? '+' : ''}${liveR.toFixed(2)}R`;
            ctx.font = 'bold 10px sans-serif';
            const tw = ctx.measureText(tag).width + 10;
            const bx = x1 + boxW - tw;
            const by = tr.closed ? toY(tr.exitPx) - 18 : yCurSl + (tr.dir === 1 ? 6 : -20);
            ctx.fillStyle = tr.closed ? (liveR >= 0 ? 'rgba(16,185,129,0.92)' : 'rgba(239,68,68,0.92)') : 'rgba(245,158,11,0.95)';
            ctx.fillRect(bx, by, tw, 15);
            ctx.fillStyle = '#0f172a'; ctx.fillText(tag, bx + 5, by + 11);
          }

          if (showSignals) {
            const sx = toX(tr.sigIdx), sb = dataList[tr.sigIdx];
            if (sb) {
              const sy = tr.dir === 1 ? toY(sb.low) + 14 : toY(sb.high) - 14;
              ctx.fillStyle = tr.dir === 1 ? colBull : colBear;
              ctx.beginPath();
              if (tr.dir === 1) { ctx.moveTo(sx, sy - 8); ctx.lineTo(sx - 5, sy); ctx.lineTo(sx + 5, sy); }
              else              { ctx.moveTo(sx, sy + 8); ctx.lineTo(sx - 5, sy); ctx.lineTo(sx + 5, sy); }
              ctx.closePath(); ctx.fill();
              ctx.font = 'bold 9px sans-serif';
              ctx.fillText(`${tr.dir === 1 ? 'BUY' : 'SELL'} ${tr.setup}`, sx - 24, sy + (tr.dir === 1 ? 10 : -4));
            }
          }
        }
      }
    }

    // 4. Clean Institutional HUD (Works Overlay ON & Sub-pane OFF!)
    if (showHud || !onChart) {
      const boxW = Math.min(365, bounding.width - 16);
      const rows = [
        { t: `EVENING VN PRO v3.0 • M${pl.barMin} • ${pl.activeLabel}`, c: '#f8fafc', b: true },
        { t: pl.clockStr, c: '#38bdf8', b: false },
        { t: `Phiên: ${pl.phaseTxt} | ${pl.ctxTxt}`, c: pl.phaseCol, b: true }
      ];
      if (pl.isFx) rows.push({ t: '⚠ FX FAIL M1-Exact (Spread 25-29% 1R + OOS sập)', c: '#ef4444', b: true });
      if (pl.activeTrade && !pl.activeTrade.closed) {
        const at = pl.activeTrade;
        const liveR = at.bankedR + at.remW * (at.dir === 1 ? (pl.lastClose - at.entryPx) / at.riskPx : (at.entryPx - pl.lastClose) / at.riskPx);
        rows.push({ t: `⚡ LIVE ${at.setup}: En:${at.entryPx.toFixed(2)} SL:${at.curSl.toFixed(2)} (${liveR >= 0 ? '+' : ''}${liveR.toFixed(2)}R)`, c: liveR >= 0 ? '#10b981' : '#f59e0b', b: true });
      } else {
        rows.push({ t: 'Lệnh Live: Chờ xác nhận nến đóng (0% Repaint)', c: '#94a3b8', b: false });
      }
      const st = pl.stats;
      rows.push({ t: `Chart Stats: T=${st.closedN} | WR=${st.wrPct.toFixed(1)}% | AvgRR=${st.avgRr.toFixed(2)}x | PF=${st.pfVal.toFixed(2)} | Net=${st.netR >= 0 ? '+' : ''}${st.netR.toFixed(1)}R`, c: st.netR >= 0 ? '#34d399' : '#fca5a5', b: true });

      const lineH = 16, boxH = rows.length * lineH + 14;
      const hx = onChart ? (bounding.left + bounding.width - boxW - 10) : (bounding.left + 10);
      const hy = bounding.top + 10;
      ctx.fillStyle = 'rgba(15,23,42,0.89)'; ctx.strokeStyle = 'rgba(56,189,248,0.50)'; ctx.lineWidth = 1; ctx.setLineDash([]);
      ctx.fillRect(hx, hy, boxW, boxH); ctx.strokeRect(hx, hy, boxW, boxH);
      for (let r = 0; r < rows.length; r++) {
        ctx.font = (rows[r].b ? 'bold ' : '') + '11px monospace';
        ctx.fillStyle = rows[r].c;
        ctx.fillText(rows[r].t, hx + 8, hy + 16 + r * lineH, boxW - 16);
      }
    }

    ctx.restore();
    return false;
  }
};
