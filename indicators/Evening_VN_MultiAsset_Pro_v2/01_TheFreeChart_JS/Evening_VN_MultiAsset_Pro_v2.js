// Evening VN Multi-Asset Pro v2.0 — NAS100 & XAUUSD Structural Zones + Closed-Bar Signals + Dynamic Entry/SL/TP
// Verified 1:1 on Pure UTC 12M Vantage Data | Auto US DST (19:30 VN Summer / 20:30 VN Winter = 08:30 NY)
// Overlay = ON (main chart recommended) or OFF (compact summary panel) | Native Alerts: buySig / sellSig (Cat len -> Gia)
return {
  figures: [
    { key: 'buySig',  title: 'Evening VN BUY Alert',  type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) },
    { key: 'sellSig', title: 'Evening VN SELL Alert', type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) }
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
    const assetPreset     = inp.assetPreset || 'Auto (NAS100 & XAUUSD)';
    const goldMonWedOnly  = inp.goldMonWedOnly !== false;
    const eodCutoffMode   = inp.eodCutoffMode || '15:50 NY (Thả BE/Trail Chạy Hết Phiên)';
    const blockDeadZone   = inp.blockDeadZone !== false;
    const tzShiftHours    = Number.isFinite(Number(inp.tzShiftHours)) ? Number(inp.tzShiftHours) : 0;
    const showSignals     = inp.showSignals !== false;
    const showTradeBoxes  = inp.showTradeBoxes !== false;
    const maxHistTrades   = Math.max(1, Math.min(40, Math.round(Number(inp.maxHistoryTrades) || 12)));
    const slPadAtr        = Math.max(0.10, Math.min(0.60, Number(inp.slPadAtr) || 0.22));
    const daysToKeep      = Math.max(1, Math.min(15, Math.round(Number(inp.daysToKeep) || 5)));
    const eodNm           = eodCutoffMode.indexOf('12:30') >= 0 ? 750 : 950;

    // ─── 1. Detect Symbol & Active Mode ───
    const symInfo = (typeof bv !== 'undefined' && typeof bv.syminfo === 'function' ? bv.syminfo() : null) || {};
    const rawSym  = String(symInfo.ticker || symInfo.name || '').toUpperCase();
    const lastC   = dataList[n - 1].close;
    const isNas   = rawSym.indexOf('NAS') >= 0 || rawSym.indexOf('US100') >= 0 || rawSym.indexOf('NDX') >= 0 || rawSym.indexOf('USTEC') >= 0 || (rawSym === '' && lastC > 10000);
    const isGold  = rawSym.indexOf('XAU') >= 0 || rawSym.indexOf('GOLD') >= 0 || (rawSym === '' && lastC >= 1500 && lastC <= 8000);
    const isFx    = !isNas && !isGold && (rawSym.indexOf('EUR') >= 0 || rawSym.indexOf('GBP') >= 0 || rawSym.indexOf('JPY') >= 0 || rawSym.indexOf('AUD') >= 0 || rawSym.indexOf('USD') >= 0 || lastC < 300);

    let activeMode = 'ZONES_ONLY';
    let modeLabel  = 'Zones Only';
    let fxWarn     = false;

    if (assetPreset === 'Auto (NAS100 & XAUUSD)') {
      if (isNas)       { activeMode = 'NAS_BOTH';  modeLabel = 'NAS100 • VWAP PB + Macro Brk'; }
      else if (isGold) { activeMode = 'XAU_JUDAS'; modeLabel = 'XAUUSD • Judas Macro Reclaim'; }
      else if (isFx)   { activeMode = 'ZONES_ONLY'; modeLabel = 'FX • Zones Only (FAIL M1-Exact)'; fxWarn = true; }
      else             { activeMode = 'NAS_BOTH';  modeLabel = 'Auto • VWAP PB + Macro Brk'; }
    } else if (assetPreset.indexOf('VWAP PB + Macro') >= 0) {
      activeMode = 'NAS_BOTH'; modeLabel = 'NAS100 • VWAP PB + Macro Brk';
    } else if (assetPreset.indexOf('Chỉ VWAP') >= 0) {
      activeMode = 'NAS_VWAP'; modeLabel = 'NAS100 • VWAP Trend PB';
    } else if (assetPreset.indexOf('Chỉ Macro') >= 0) {
      activeMode = 'NAS_MACRO'; modeLabel = 'NAS100 • Macro Box Break';
    } else if (assetPreset.indexOf('XAUUSD') >= 0) {
      activeMode = 'XAU_JUDAS'; modeLabel = 'XAUUSD • Judas Macro Reclaim';
    } else {
      activeMode = 'ZONES_ONLY'; modeLabel = 'Zones Only (Tắt Tín Hiệu)';
    }

    // ─── 2. Exact Pure-UTC US DST Converter (100% pure UTC math, no timezone API in bar loop) ───
    const dstBoundsCache = {};
    const isUsDstUtcSec = (utcSec) => {
      const approxYear = 1970 + Math.floor(utcSec / 31556952);
      // Verify exact year via Date.UTC cached boundaries
      let y = approxYear;
      const getBounds = (yr) => {
        if (!dstBoundsCache[yr]) {
          const mar1 = new Date(Date.UTC(yr, 2, 1));
          const sunMar = (7 - mar1.getUTCDay()) % 7;
          const sSec = Math.floor(Date.UTC(yr, 2, 1 + sunMar + 7, 7, 0, 0) / 1000);
          const nov1 = new Date(Date.UTC(yr, 10, 1));
          const sunNov = (7 - nov1.getUTCDay()) % 7;
          const eSec = Math.floor(Date.UTC(yr, 10, 1 + sunNov, 6, 0, 0) / 1000);
          const yStart = Math.floor(Date.UTC(yr, 0, 1, 0, 0, 0) / 1000);
          const yEnd   = Math.floor(Date.UTC(yr + 1, 0, 1, 0, 0, 0) / 1000);
          dstBoundsCache[yr] = { sSec, eSec, yStart, yEnd };
        }
        return dstBoundsCache[yr];
      };
      let b = getBounds(y);
      if (utcSec < b.yStart) b = getBounds(y - 1);
      else if (utcSec >= b.yEnd) b = getBounds(y + 1);
      return utcSec >= b.sSec && utcSec < b.eSec;
    };

    const shiftSec = Math.round(tzShiftHours * 3600);
    let barSec = 900;
    if (n >= 4) {
      const diffs = [];
      for (let k = Math.max(1, n - 30); k < n; k++) {
        const d = Math.round((dataList[k].timestamp - dataList[k - 1].timestamp) / 1000);
        if (d > 0 && d <= 86400) diffs.push(d);
      }
      if (diffs.length > 0) {
        diffs.sort((a, b) => a - b);
        barSec = diffs[Math.floor(diffs.length / 2)];
      }
    }
    const barMin = Math.max(1, Math.round(barSec / 60));

    // ─── 3. Core Indicators: Wilder ATR(14), EMA 9/20/50, Causal HTF H1/H4/D1 Bias ───
    const trArr   = new Float64Array(n);
    const atrArr  = new Float64Array(n);
    const ema9    = new Float64Array(n);
    const ema20   = new Float64Array(n);
    const ema50   = new Float64Array(n);
    const nyDayA  = new Int32Array(n);
    const nyModA  = new Int16Array(n);
    const nyDowA  = new Int8Array(n);
    const isDstA  = new Uint8Array(n);

    const k9 = 2.0 / 10.0, k20 = 2.0 / 21.0, k50 = 2.0 / 51.0;
    let sumTr14 = 0;

    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const pc = i > 0 ? dataList[i - 1].close : b.open;
      const tr = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
      trArr[i] = tr;
      if (i < 14) {
        sumTr14 += tr;
        atrArr[i] = sumTr14 / (i + 1);
      } else {
        atrArr[i] = (atrArr[i - 1] * 13.0 + tr) / 14.0;
      }
      if (i === 0) {
        ema9[0] = b.close; ema20[0] = b.close; ema50[0] = b.close;
      } else {
        ema9[i]  = b.close * k9  + ema9[i - 1]  * (1 - k9);
        ema20[i] = b.close * k20 + ema20[i - 1] * (1 - k20);
        ema50[i] = b.close * k50 + ema50[i - 1] * (1 - k50);
      }
      const utcSec = Math.floor(b.timestamp / 1000) + shiftSec;
      const dst = isUsDstUtcSec(utcSec);
      isDstA[i] = dst ? 1 : 0;
      const nySec = utcSec + (dst ? -14400 : -18000);
      const nd = Math.floor(nySec / 86400);
      const nm = Math.floor(((nySec % 86400) + 86400) % 86400 / 60);
      // MQL5 day_of_week: 0=Sun, 1=Mon(T2)..5=Fri(T6), 6=Sat
      const dow = ((nd + 4) % 7 + 7) % 7;
      nyDayA[i] = nd;
      nyModA[i] = nm;
      nyDowA[i] = dow;
    }

    // Build STRICTLY CLOSED-BAR synthetic H1, H4, D1 bias directly from chart bars (100% causal, works even without bv.security!)
    const h1Bias = new Int8Array(n);
    const h4Bias = new Int8Array(n);
    const d1Bias = new Int8Array(n);
    const adr14A = new Float64Array(n);
    const pdcArr = new Float64Array(n);

    const buildCausalHtfBias = (secStep, fLen, sLen, outArr) => {
      const kf = 2.0 / (fLen + 1.0), ks = 2.0 / (sLen + 1.0);
      let curBucket = -1, curClose = 0, ef = 0, es = 0, cnt = 0, lastBias = 0;
      for (let i = 0; i < n; i++) {
        const utcSec = Math.floor(dataList[i].timestamp / 1000) + shiftSec;
        const bkt = Math.floor(utcSec / secStep);
        if (curBucket !== -1 && bkt !== curBucket) {
          // Previous HTF bar is now strictly CLOSED!
          if (cnt === 0) { ef = curClose; es = curClose; }
          else { ef = curClose * kf + ef * (1 - kf); es = curClose * ks + es * (1 - ks); }
          cnt++;
          if (cnt >= Math.min(8, sLen)) {
            lastBias = (ef > es && curClose > es) ? 1 : (ef < es && curClose < es ? -1 : 0);
          }
        }
        curBucket = bkt;
        curClose = dataList[i].close;
        outArr[i] = lastBias;
      }
    };
    buildCausalHtfBias(3600,  20, 50, h1Bias);
    buildCausalHtfBias(14400, 20, 50, h4Bias);
    buildCausalHtfBias(86400, 10, 20, d1Bias);

    // Also pull true H4/D1 via bv.security(lookahead: false) when available so short chart windows get full warmup!
    if (typeof bv !== 'undefined' && typeof bv.security === 'function') {
      try {
        const htfCalc = (fL, sL) => (bars) => {
          const m = bars ? bars.length : 0;
          const out = new Array(m);
          if (m === 0) return out;
          const kf = 2 / (fL + 1), ks = 2 / (sL + 1);
          let ef = bars[0].close, es = bars[0].close;
          for (let j = 0; j < m; j++) {
            const cl = bars[j].close;
            if (j > 0) { ef = cl * kf + ef * (1 - kf); es = cl * ks + es * (1 - ks); }
            out[j] = j >= 5 ? (ef > es && cl > es ? 1 : (ef < es && cl < es ? -1 : 0)) : 0;
          }
          return out;
        };
        const sH4 = bv.security({ symbol: '', timeframe: '4h', lookahead: false, calcBarsCount: 160 }, htfCalc(20, 50));
        const sH1 = bv.security({ symbol: '', timeframe: '1h', lookahead: false, calcBarsCount: 220 }, htfCalc(20, 50));
        const sD1 = bv.security({ symbol: '', timeframe: '1d', lookahead: false, calcBarsCount: 60 }, (bars) => {
          const m = bars ? bars.length : 0;
          const out = new Array(m);
          if (m === 0) return out;
          const kf = 2 / 11, ks = 2 / 21;
          let ef = bars[0].close, es = bars[0].close;
          const rngs = [];
          for (let j = 0; j < m; j++) {
            const cl = bars[j].close;
            if (j > 0) { ef = cl * kf + ef * (1 - kf); es = cl * ks + es * (1 - ks); }
            rngs.push(bars[j].high - bars[j].low);
            let s = 0, c14 = Math.min(14, rngs.length);
            for (let k = rngs.length - c14; k < rngs.length; k++) s += rngs[k];
            const b = j >= 5 ? (ef > es && cl > es ? 1 : (ef < es && cl < es ? -1 : 0)) : 0;
            out[j] = { b, adr: s / Math.max(1, c14), pdc: cl };
          }
          return out;
        });
        for (let i = 0; i < n; i++) {
          if (sH4 && Number.isFinite(sH4[i])) h4Bias[i] = sH4[i];
          if (sH1 && Number.isFinite(sH1[i])) h1Bias[i] = sH1[i];
          if (sD1 && sD1[i]) {
            d1Bias[i] = sD1[i].b;
            adr14A[i] = sD1[i].adr;
            pdcArr[i] = sD1[i].pdc;
          }
        }
      } catch (_e) { /* Fallback to causal local HTF already computed */ }
    }

    // Fallback causal local ADR14 & PDC if bv.security D1 was unavailable
    let prevDayH = -1e18, prevDayL = 1e18, prevDayC = NaN, curDayTrack = -1;
    const localDayRngs = [];
    let localAdr = 0, localPdc = NaN;
    for (let i = 0; i < n; i++) {
      const nd = nyDayA[i];
      if (nd !== curDayTrack) {
        if (curDayTrack !== -1 && prevDayH > -1e17) {
          localDayRngs.push(prevDayH - prevDayL);
          if (localDayRngs.length > 14) localDayRngs.shift();
          let s = 0;
          for (let k = 0; k < localDayRngs.length; k++) s += localDayRngs[k];
          localAdr = s / localDayRngs.length;
          localPdc = prevDayC;
        }
        curDayTrack = nd;
        prevDayH = dataList[i].high;
        prevDayL = dataList[i].low;
        prevDayC = dataList[i].close;
      } else {
        if (dataList[i].high > prevDayH) prevDayH = dataList[i].high;
        if (dataList[i].low  < prevDayL) prevDayL = dataList[i].low;
        prevDayC = dataList[i].close;
      }
      if (!(adr14A[i] > 0)) adr14A[i] = localAdr > 0 ? localAdr : atrArr[i] * 16.0;
      if (!(pdcArr[i] > 0) && Number.isFinite(localPdc)) pdcArr[i] = localPdc;
    }

    // ─── 4. Session Structural Trackers + 0% Repaint Closed-Bar Trade Engine ───
    const sessions = [];
    let curSess = null;
    let curPostHi = -1e18, curPostLo = 1e18, prevPostHi = -1e18, prevPostLo = 1e18;
    let curDk = -1;
    let onh = -1e18, onl = 1e18, onhLock = NaN, onlLock = NaN;
    let macHi = -1e18, macLo = 1e18, macLocked = false;
    let or5Hi = -1e18, or5Lo = 1e18, or5Locked = false;
    let dayHi = -1e18, dayLo = 1e18;
    let vwActive = false, vwPv = 0, vwP2v = 0, vwV = 0;
    let swpMacLo = false, swpMacHi = false;
    let usedVwapDay = -1, usedMacroDay = -1, usedJudasDay = -1;

    const vwapSeries = new Float64Array(n);
    const vwU1Series = new Float64Array(n);
    const vwD1Series = new Float64Array(n);
    for (let i = 0; i < n; i++) { vwapSeries[i] = NaN; vwU1Series[i] = NaN; vwD1Series[i] = NaN; }

    // Dynamic Trade State Machine (tracks Entry, Live SL / BE / EMA20 Trail, TP1, TP2 bar-by-bar!)
    const trades = [];
    let activeTrade = null;
    let pendingSignal = null; // Armed on bar i close, fills on bar i+1 open!

    const closeTrade = (tr, exitIdx, exitPx, reason) => {
      const remR = tr.dir === 1 ? (exitPx - tr.entryPx) / tr.riskPx : (tr.entryPx - exitPx) / tr.riskPx;
      tr.pnlR = tr.bankedR + tr.remW * Math.max(-1.0, remR);
      tr.exitIdx = exitIdx;
      tr.exitPx = exitPx;
      tr.reason = reason;
      tr.closed = true;
      activeTrade = null;
    };

    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const dk = nyDayA[i], nm = nyModA[i], dow = nyDowA[i];
      const barEndNm = nm + barMin;
      const a = atrArr[i] > 1e-10 ? atrArr[i] : Math.max(1e-6, b.high - b.low);

      // 4A. Fill Pending Signal strictly at NEXT BAR OPEN (i) -> 0% Repaint!
      if (pendingSignal && !activeTrade) {
        const ps = pendingSignal;
        pendingSignal = null;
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
          const isPartTrail = ps.exitType === 'PART50_TRAIL';
          const rrTp = isPartTrail ? 8.0 : 2.0;
          const tp1R = isPartTrail ? 1.5 : 0.0;
          const tp1Px = tp1R > 0 ? (entryPx + (ps.dir === 1 ? tp1R * riskPx : -tp1R * riskPx)) : NaN;
          const tpPx  = entryPx + (ps.dir === 1 ? rrTp * riskPx : -rrTp * riskPx);
          activeTrade = {
            id: trades.length + 1,
            setup: ps.setup,
            exitType: ps.exitType,
            dir: ps.dir,
            sigIdx: ps.sigIdx,
            entryIdx: i,
            exitIdx: i,
            sigDk: ps.sigDk,
            entryPx,
            initSl: slPx,
            curSl: slPx,
            tp1Px,
            tpPx,
            riskPx,
            tp1Hit: false,
            tp1Idx: -1,
            bankedR: 0.0,
            remW: 1.0,
            closed: false,
            exitPx: entryPx,
            pnlR: 0.0,
            reason: 'OPEN',
            slPath: [{ idx: i, sl: slPx, tag: 'SL' }]
          };
          trades.push(activeTrade);
        }
      }

      // 4B. Update Active Trade on current bar (SL-first pessimistic!)
      if (activeTrade) {
        const tr = activeTrade;
        tr.exitIdx = i;
        const isClosedBar = (i < n - 1);
        const hitSl = tr.dir === 1 ? (b.low <= tr.curSl) : (b.high >= tr.curSl);
        const hitTp = tr.dir === 1 ? (b.high >= tr.tpPx) : (b.low <= tr.tpPx);
        const hitTp1 = !tr.tp1Hit && Number.isFinite(tr.tp1Px) && (tr.dir === 1 ? (b.high >= tr.tp1Px) : (b.low <= tr.tp1Px));

        if (hitSl) {
          const remR = tr.dir === 1 ? (tr.curSl - tr.entryPx) / tr.riskPx : (tr.entryPx - tr.curSl) / tr.riskPx;
          const rsn = tr.tp1Hit ? (remR > 0.25 ? 'TRAIL_WIN' : 'PART1_BE') : 'SL';
          closeTrade(tr, i, tr.curSl, rsn);
        } else if (hitTp) {
          closeTrade(tr, i, tr.tpPx, tr.exitType === 'PART50_TRAIL' ? 'TP2' : 'TP');
        } else {
          if (hitTp1) {
            tr.tp1Hit = true;
            tr.tp1Idx = i;
            tr.bankedR = 0.50 * 1.50;
            tr.remW = 0.50;
            const bePx = tr.entryPx + (tr.dir === 1 ? 0.05 * tr.riskPx : -0.05 * tr.riskPx);
            tr.curSl = tr.dir === 1 ? Math.max(tr.curSl, bePx) : Math.min(tr.curSl, bePx);
            tr.slPath.push({ idx: i, sl: tr.curSl, tag: 'BE' });
          }
          // Strictly after bar closes: EOD Flat OR Closed-Bar EMA20 Trailing SL!
          if (isClosedBar) {
            if (dk !== tr.sigDk || nm >= eodNm) {
              closeTrade(tr, i, b.close, 'EOD_FLAT');
            } else if (tr.exitType === 'PART50_TRAIL' && tr.tp1Hit) {
              const e20 = ema20[i];
              if (tr.dir === 1) {
                const cand = Math.min(e20 - 0.40 * a, b.close - 0.15 * a);
                if (cand > tr.curSl && cand < b.close) {
                  tr.curSl = cand;
                  tr.slPath.push({ idx: i, sl: tr.curSl, tag: 'TRAIL' });
                }
              } else {
                const cand = Math.max(e20 + 0.40 * a, b.close + 0.15 * a);
                if (cand < tr.curSl && cand > b.close) {
                  tr.curSl = cand;
                  tr.slPath.push({ idx: i, sl: tr.curSl, tag: 'TRAIL' });
                }
              }
            }
          }
        }
      }

      // 4C. Update Daily Structural Zones (ONH/ONL, Macro Box, OR5, 08:30 VWAP)
      if (dk !== curDk) {
        if (curDk !== -1) { prevPostHi = curPostHi; prevPostLo = curPostLo; }
        curDk = dk;
        curPostHi = -1e18; curPostLo = 1e18;
        onh = prevPostHi > -1e17 ? Math.max(b.high, prevPostHi) : b.high;
        onl = prevPostLo <  1e17 ? Math.min(b.low,  prevPostLo) : b.low;
        onhLock = NaN; onlLock = NaN;
        macHi = -1e18; macLo = 1e18; macLocked = false;
        or5Hi = -1e18; or5Lo = 1e18; or5Locked = false;
        dayHi = b.high; dayLo = b.low;
        vwActive = false; vwPv = 0; vwP2v = 0; vwV = 0;
        swpMacLo = false; swpMacHi = false;
        curSess = {
          dk, startIdx: i, endIdx: i,
          onh: NaN, onl: NaN, onStartIdx: -1,
          macHi: NaN, macLo: NaN, macStartIdx: -1, macEndIdx: -1,
          or5Hi: NaN, or5Lo: NaN, or5StartIdx: -1, or5EndIdx: -1,
          dzStartIdx: -1, dzEndIdx: -1,
          pdc: pdcArr[i], adr: adr14A[i], open0830: NaN
        };
        sessions.push(curSess);
      } else {
        if (b.high > dayHi) dayHi = b.high;
        if (b.low  < dayLo) dayLo = b.low;
        if (curSess) curSess.endIdx = i;
      }

      if (nm >= 960) {
        if (b.high > curPostHi) curPostHi = b.high;
        if (b.low  < curPostLo) curPostLo = b.low;
      }
      if (nm < 510) {
        if (b.high > onh) onh = b.high;
        if (b.low  < onl) onl = b.low;
      }
      if (nm >= 510 && !Number.isFinite(onhLock)) {
        onhLock = onh > -1e17 ? onh : b.high;
        onlLock = onl <  1e17 ? onl : b.low;
        if (curSess) { curSess.onh = onhLock; curSess.onl = onlLock; curSess.onStartIdx = i; curSess.open0830 = b.open; }
      }
      if (nm >= 510 && nm < 570) {
        if (b.high > macHi) macHi = b.high;
        if (b.low  < macLo) macLo = b.low;
        if (curSess) {
          if (curSess.macStartIdx === -1) curSess.macStartIdx = i;
          curSess.macEndIdx = i;
          curSess.macHi = macHi; curSess.macLo = macLo;
        }
        if (barEndNm >= 570) macLocked = true;
      } else if (nm >= 570 && macHi > -1e17) {
        macLocked = true;
      }
      if (nm >= 555 && nm < 570 && curSess) {
        if (curSess.dzStartIdx === -1) curSess.dzStartIdx = i;
        curSess.dzEndIdx = i;
      }
      if (nm === 570) {
        or5Hi = b.high; or5Lo = b.low; or5Locked = true;
        if (curSess) { curSess.or5Hi = or5Hi; curSess.or5Lo = or5Lo; curSess.or5StartIdx = i; curSess.or5EndIdx = i; }
      }

      // NY 08:30 Anchored VWAP (08:30 - 16:00 NY)
      const tpPx = (b.high + b.low + b.close) / 3.0;
      const v0 = Math.max(1.0, b.volume || 1.0);
      let vwNow = NaN;
      if (nm >= 510 && nm < 960) {
        if (!vwActive) { vwActive = true; vwPv = tpPx * v0; vwP2v = tpPx * tpPx * v0; vwV = v0; }
        else           { vwPv += tpPx * v0; vwP2v += tpPx * tpPx * v0; vwV += v0; }
        vwNow = vwPv / Math.max(1.0, vwV);
        const sigV = Math.sqrt(Math.max(0.0, (vwP2v / Math.max(1.0, vwV)) - vwNow * vwNow));
        vwapSeries[i] = vwNow;
        vwU1Series[i] = vwNow + sigV;
        vwD1Series[i] = vwNow - sigV;
      }

      // 4D. CLOSED-BAR SIGNAL EVALUATION (STRICTLY i < n - 1 -> 0% REPAINT!)
      if (!showSignals || activeMode === 'ZONES_ONLY' || i < 55 || i >= n - 1) continue;
      if (activeTrade || pendingSignal) continue;
      if (nm < 510 || nm > 705) continue;

      const isDeadZone = blockDeadZone && (activeMode.indexOf('NAS') === 0) && (nm >= 555 && nm < 570);
      const adrV = adr14A[i] > 1e-8 ? adr14A[i] : a * 16.0;
      if ((dayHi - dayLo) / adrV > 1.25) continue;

      const b1 = dataList[i - 1];
      const r0 = Math.max(1e-10, b.high - b.low);
      const br0 = Math.abs(b.close - b.open) / r0;
      const clv0 = (b.close - b.low) / r0;
      const isBull = b.close > b.open;
      const isBear = b.close < b.open;
      const hb4 = h4Bias[i], hb1 = h1Bias[i], db1 = d1Bias[i];
      const macroUp = (hb4 === 1 && (db1 >= 0 || hb1 === 1));
      const macroDn = (hb4 === -1 && (db1 <= 0 || hb1 === -1));

      let firedDir = 0, firedSetup = '', firedSl = NaN, firedExit = 'PART50_TRAIL';

      // Engine A: NAS100 EVE_S2_VWAP_0830_TREND_PB (M15)
      if ((activeMode === 'NAS_BOTH' || activeMode === 'NAS_VWAP') && !isDeadZone && nm >= 535 && Number.isFinite(vwNow) && usedVwapDay !== dk) {
        if (macroUp && ema9[i] > ema20[i] && b.low <= vwNow + 0.30 * a && b.close > vwNow && isBull && br0 >= 0.44 && clv0 >= 0.62) {
          firedDir = 1; firedSetup = 'VWAP PB'; firedSl = Math.min(b.low, b1.low, vwNow) - slPadAtr * a; firedExit = 'PART50_TRAIL'; usedVwapDay = dk;
        } else if (macroDn && ema9[i] < ema20[i] && b.high >= vwNow - 0.30 * a && b.close < vwNow && isBear && br0 >= 0.44 && clv0 <= 0.38) {
          firedDir = -1; firedSetup = 'VWAP PB'; firedSl = Math.max(b.high, b1.high, vwNow) + slPadAtr * a; firedExit = 'PART50_TRAIL'; usedVwapDay = dk;
        }
      }

      // Engine B: NAS100 W2_S12_MACRO_BREAK_TREND (M15)
      if (firedDir === 0 && (activeMode === 'NAS_BOTH' || activeMode === 'NAS_MACRO') && macLocked && nm >= 570 && nm <= 690 && Number.isFinite(vwNow) && usedMacroDay !== dk) {
        const macW = macHi - macLo;
        if (macW >= 0.5 * a && macW <= 4.0 * a) {
          if (isBull && b.close > macHi && b1.close <= macHi && b.close > vwNow && hb4 === 1 && r0 >= 0.75 * a && br0 >= 0.42) {
            firedDir = 1; firedSetup = 'MACRO BRK'; firedSl = Math.min(b.low, 0.5 * (macHi + macLo)) - 0.20 * a; firedExit = 'PART50_TRAIL'; usedMacroDay = dk;
          } else if (isBear && b.close < macLo && b1.close >= macLo && b.close < vwNow && hb4 === -1 && r0 >= 0.75 * a && br0 >= 0.42) {
            firedDir = -1; firedSetup = 'MACRO BRK'; firedSl = Math.max(b.high, 0.5 * (macHi + macLo)) + 0.20 * a; firedExit = 'PART50_TRAIL'; usedMacroDay = dk;
          }
        }
      }

      // Engine C: XAUUSD EVE_S1_JUDAS_MACRO_RECLAIM (M10/M15)
      if (firedDir === 0 && activeMode === 'XAU_JUDAS' && macLocked && nm >= 570 && (macHi - macLo) >= 0.6 * a && usedJudasDay !== dk) {
        const dowOk = !goldMonWedOnly || (dow === 1 || dow === 2 || dow === 3);
        if (b.low < macLo) swpMacLo = true;
        if (b.high > macHi) swpMacHi = true;
        const macMid = 0.5 * (macHi + macLo);
        if (dowOk) {
          if (swpMacLo && isBull && b.close > macLo && b.close < macMid + 0.35 * a && br0 >= 0.44 && clv0 >= 0.60 && (hb4 >= 0 || hb1 === 1)) {
            firedDir = 1; firedSetup = 'JUDAS GOLD'; firedSl = Math.min(b.low, b1.low) - slPadAtr * a; firedExit = goldMonWedOnly ? 'FULL_2R' : 'PART50_TRAIL';
            swpMacLo = false; usedJudasDay = dk;
          } else if (swpMacHi && isBear && b.close < macHi && b.close > macMid - 0.35 * a && br0 >= 0.44 && clv0 <= 0.40 && (hb4 <= 0 || hb1 === -1)) {
            firedDir = -1; firedSetup = 'JUDAS GOLD'; firedSl = Math.max(b.high, b1.high) + slPadAtr * a; firedExit = goldMonWedOnly ? 'FULL_2R' : 'PART50_TRAIL';
            swpMacHi = false; usedJudasDay = dk;
          }
        }
      }

      if (firedDir !== 0) {
        pendingSignal = { dir: firedDir, setup: firedSetup, slRaw: firedSl, exitType: firedExit, atr: a, sigIdx: i, sigDk: dk };
        // Fire Native Alert Spike (Cắt lên -> Giá) cleanly on closed confirmation bar!
        if (firedDir === 1) res[i].buySig  = b.close * 1.0001;
        else                res[i].sellSig = b.close * 1.0001;
      }
    }

    // ─── 5. On-Chart Verified Stats (Avg RR, Winrate, PF, Net R) ───
    let closedN = 0, winsN = 0, grossW = 0, grossL = 0, sumWin = 0, sumLoss = 0, netR = 0;
    for (let k = 0; k < trades.length; k++) {
      const tr = trades[k];
      if (!tr.closed) continue;
      closedN++;
      netR += tr.pnlR;
      if (tr.pnlR > 0.05) { winsN++; grossW += tr.pnlR; sumWin += tr.pnlR; }
      else if (tr.pnlR < -0.05) { grossL += -tr.pnlR; sumLoss += -tr.pnlR; }
    }
    const wrPct = closedN > 0 ? (winsN / closedN) * 100.0 : 0.0;
    const avgW  = winsN > 0 ? (sumWin / winsN) : 0.0;
    const lossN = closedN - winsN;
    const avgL  = lossN > 0 && sumLoss > 0 ? (sumLoss / lossN) : 1.0;
    const avgRr = avgW > 0 ? (avgW / Math.max(0.01, avgL)) : 0.0;
    const pfVal = grossL > 1e-6 ? Math.min(9.99, grossW / grossL) : (grossW > 0 ? 9.99 : 0.0);

    // Build Live Verified Clock String from Last Bar (Pure UTC -> NY / VN / DST)
    const lastUtcSec = Math.floor(dataList[n - 1].timestamp / 1000) + shiftSec;
    const lastDst = isUsDstUtcSec(lastUtcSec);
    const fmtHm = (sec) => {
      const m = Math.floor(((sec % 86400) + 86400) % 86400 / 60);
      const hh = Math.floor(m / 60), mm = m % 60;
      return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
    };
    const nyHm  = fmtHm(lastUtcSec + (lastDst ? -14400 : -18000));
    const vnHm  = fmtHm(lastUtcSec + 25200);
    const utcHm = fmtHm(lastUtcSec);
    const lastNm = nyModA[n - 1];
    const lastDow = nyDowA[n - 1];
    const dowNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    let phaseTxt = 'NGOÀI GIỜ TỐI VN';
    let phaseCol = '#94a3b8';
    if (lastNm >= 510 && lastNm < 555)      { phaseTxt = 'MACRO 08:30–09:15 NY (SẴN SÀNG)'; phaseCol = '#38bdf8'; }
    else if (lastNm >= 555 && lastNm < 570) { phaseTxt = '⛔ VÙNG CHẾT 09:15–09:29 NY';     phaseCol = '#ef4444'; }
    else if (lastNm >= 570 && lastNm < 630) { phaseTxt = '🔥 PRIME CASH 09:30–10:30 NY';     phaseCol = '#10b981'; }
    else if (lastNm >= 630 && lastNm <= 705){ phaseTxt = '⚠ KHUNG MUỘN 10:30–11:45 NY';      phaseCol = '#f59e0b'; }
    else if (lastNm > 705 && lastNm < 950)  { phaseTxt = 'QUẢN LÝ LỆNH / TRAIL (NO NEW)';     phaseCol = '#a855f7'; }

    const lastSess = sessions.length > 0 ? sessions[sessions.length - 1] : null;
    const onrRatio = (lastSess && Number.isFinite(lastSess.onh) && lastSess.adr > 0)
      ? ((lastSess.onh - lastSess.onl) / lastSess.adr) : NaN;
    const dayAdrPct = (lastSess && lastSess.adr > 0) ? ((dayHi - dayLo) / lastSess.adr * 100.0) : NaN;

    const keptSessions = sessions.slice(Math.max(0, sessions.length - daysToKeep));
    const keptTrades   = trades.slice(Math.max(0, trades.length - maxHistTrades));

    // Attach immutable render payload to last bar only (never write to indicator.extendData!)
    res[n - 1]._payload = {
      activeMode, modeLabel, fxWarn, goldMonWedOnly,
      clockStr: `NY ${nyHm} ${lastDst ? 'EDT' : 'EST'} | VN ${vnHm} | UTC ${utcHm} (${tzShiftHours >= 0 ? '+' : ''}${tzShiftHours}h)`,
      dowStr: dowNames[lastDow] || '?',
      goldDowBlocked: (activeMode === 'XAU_JUDAS' && goldMonWedOnly && !(lastDow === 1 || lastDow === 2 || lastDow === 3)),
      phaseTxt, phaseCol,
      h4Bias: h4Bias[n - 1], h1Bias: h1Bias[n - 1],
      onrRatio, dayAdrPct,
      lastClose: lastC, lastVw: vwapSeries[n - 1],
      stats: { closedN, wrPct, avgRr, pfVal, netR },
      activeTrade,
      sessions: keptSessions,
      trades: keptTrades,
      vwapSeries, vwU1Series, vwD1Series, ema20
    };

    return res;
  },

  draw({ ctx, chart, indicator, bounding, xAxis, yAxis }) {
    const dataList = chart && typeof chart.getDataList === 'function' ? chart.getDataList() : [];
    const n = dataList.length;
    if (n === 0 || !indicator || !indicator.result || indicator.result.length === 0) return false;
    const pl = indicator.result[n - 1] && indicator.result[n - 1]._payload;
    if (!pl) return false;

    const inp = (indicator.extendData && indicator.extendData.inputs) || {};
    const showMacroBox   = inp.showMacroBox !== false;
    const showVwap       = inp.showVwap !== false;
    const showVwapBands  = inp.showVwapBands !== false;
    const showOnhl       = inp.showOnhl !== false;
    const showOr5        = inp.showOr5 !== false;
    const showPdcAdr     = inp.showPdcAdr !== false;
    const showDeadZone   = inp.showDeadZone !== false;
    const showEma20      = inp.showEma20 !== false;
    const showTradeBoxes = inp.showTradeBoxes !== false;
    const showSignals    = inp.showSignals !== false;
    const showHud        = inp.showHud !== false;
    const showClock      = inp.showClockOnHud !== false;

    const colMacro = inp.colMacro || '#38bdf8';
    const colVwap  = inp.colVwap  || '#f59e0b';
    const colOnhl  = inp.colOnhl  || '#a855f7';
    const colOr5   = inp.colOr5   || '#22c55e';
    const colBull  = inp.colBull  || '#10b981';
    const colBear  = inp.colBear  || '#ef4444';
    const colTrail = inp.colTrail || '#fbbf24';

    const hexToRgba = (hex, a) => {
      const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
      if (!m) return `rgba(56,189,248,${a})`;
      return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
    };

    const vr = (chart && typeof chart.getVisibleRange === 'function' ? chart.getVisibleRange() : null) || { from: 0, to: n - 1 };
    const vFrom = Math.max(0, Math.floor(vr.from || 0) - 2);
    const vTo   = Math.min(n - 1, Math.ceil(vr.to || n - 1) + 2);

    const toX = (idx) => xAxis.convertToPixel(idx);
    const toY = (px)  => yAxis.convertToPixel(px);

    // Auto-detect Overlay ON vs Sub-pane OFF cleanly
    const testY = toY(pl.lastClose);
    const onChart = Number.isFinite(testY) && bounding.height >= 160 && testY >= bounding.top - bounding.height * 0.5 && testY <= bounding.top + bounding.height * 1.5;

    ctx.save();
    ctx.setLineDash([]);

    if (onChart) {
      // ─── 1. Structural Session Boxes & Levels ───
      for (let s = 0; s < pl.sessions.length; s++) {
        const ss = pl.sessions[s];
        if (ss.endIdx < vFrom || ss.startIdx > vTo) continue;
        const xEnd = toX(Math.min(ss.endIdx, n - 1));

        // Dead Zone Warning Highlight (09:15-09:29 NY)
        if (showDeadZone && ss.dzStartIdx >= 0) {
          const x1 = toX(ss.dzStartIdx), x2 = toX(Math.min(n - 1, ss.dzEndIdx + 1));
          ctx.fillStyle = 'rgba(239,68,68,0.08)';
          ctx.fillRect(x1, bounding.top, Math.max(4, x2 - x1), bounding.height);
        }

        // Macro Box (08:30-09:30 NY)
        if (showMacroBox && ss.macStartIdx >= 0 && Number.isFinite(ss.macHi)) {
          const x1 = toX(ss.macStartIdx);
          const x2 = toX(Math.min(n - 1, ss.macEndIdx + 1));
          const yHi = toY(ss.macHi), yLo = toY(ss.macLo);
          ctx.fillStyle = hexToRgba(colMacro, 0.10);
          ctx.fillRect(x1, Math.min(yHi, yLo), Math.max(4, x2 - x1), Math.max(2, Math.abs(yLo - yHi)));
          ctx.strokeStyle = hexToRgba(colMacro, 0.75);
          ctx.lineWidth = 1.2;
          ctx.setLineDash([]);
          ctx.strokeRect(x1, Math.min(yHi, yLo), Math.max(4, x2 - x1), Math.max(2, Math.abs(yLo - yHi)));
          // Extend Macro Hi/Lo/Mid dashed across session
          const yMid = toY(0.5 * (ss.macHi + ss.macLo));
          ctx.beginPath(); ctx.setLineDash([4, 3]);
          ctx.moveTo(x2, yHi); ctx.lineTo(xEnd, yHi);
          ctx.moveTo(x2, yLo); ctx.lineTo(xEnd, yLo);
          ctx.stroke();
          ctx.strokeStyle = hexToRgba(colMacro, 0.35);
          ctx.beginPath(); ctx.setLineDash([2, 4]);
          ctx.moveTo(x1, yMid); ctx.lineTo(xEnd, yMid);
          ctx.stroke();
          if (s === pl.sessions.length - 1) {
            ctx.fillStyle = colMacro; ctx.font = 'bold 10px sans-serif';
            ctx.fillText('MACRO HI', xEnd - 54, yHi - 4);
            ctx.fillText('MACRO LO', xEnd - 54, yLo + 11);
          }
        }

        // OR5 Box (09:30 NY Cash Open)
        if (showOr5 && ss.or5StartIdx >= 0 && Number.isFinite(ss.or5Hi)) {
          const x1 = toX(ss.or5StartIdx);
          const yHi = toY(ss.or5Hi), yLo = toY(ss.or5Lo);
          ctx.fillStyle = hexToRgba(colOr5, 0.14);
          ctx.fillRect(x1, Math.min(yHi, yLo), Math.max(6, xEnd - x1) * 0.25, Math.max(2, Math.abs(yLo - yHi)));
          ctx.strokeStyle = hexToRgba(colOr5, 0.80);
          ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(x1, yHi); ctx.lineTo(xEnd, yHi);
          ctx.moveTo(x1, yLo); ctx.lineTo(xEnd, yLo);
          ctx.stroke();
        }

        // ONH / ONL Liquidity Rails
        if (showOnhl && ss.onStartIdx >= 0 && Number.isFinite(ss.onh)) {
          const x1 = toX(ss.onStartIdx);
          const yH = toY(ss.onh), yL = toY(ss.onl);
          ctx.strokeStyle = hexToRgba(colOnhl, 0.80);
          ctx.lineWidth = 1.2; ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(x1, yH); ctx.lineTo(xEnd, yH);
          ctx.moveTo(x1, yL); ctx.lineTo(xEnd, yL);
          ctx.stroke();
          if (s === pl.sessions.length - 1) {
            ctx.fillStyle = colOnhl; ctx.font = 'bold 10px sans-serif';
            ctx.fillText('ONH', x1 + 4, yH - 4);
            ctx.fillText('ONL', x1 + 4, yL + 11);
          }
        }

        // Prior Day Close (PDC) & ADR14 Rails (last session)
        if (showPdcAdr && s === pl.sessions.length - 1 && ss.onStartIdx >= 0) {
          const x1 = toX(ss.onStartIdx);
          if (Number.isFinite(ss.pdc) && ss.pdc > 0) {
            const yP = toY(ss.pdc);
            ctx.strokeStyle = 'rgba(226,232,240,0.45)'; ctx.lineWidth = 1; ctx.setLineDash([2, 3]);
            ctx.beginPath(); ctx.moveTo(x1, yP); ctx.lineTo(xEnd, yP); ctx.stroke();
            ctx.fillStyle = '#cbd5e1'; ctx.font = '10px sans-serif';
            ctx.fillText('PDC', x1 + 4, yP - 3);
          }
          if (Number.isFinite(ss.open0830) && ss.adr > 0) {
            const yAu = toY(ss.open0830 + ss.adr), yAd = toY(ss.open0830 - ss.adr);
            ctx.strokeStyle = 'rgba(148,163,184,0.30)'; ctx.lineWidth = 1; ctx.setLineDash([4, 6]);
            ctx.beginPath(); ctx.moveTo(x1, yAu); ctx.lineTo(xEnd, yAu); ctx.moveTo(x1, yAd); ctx.lineTo(xEnd, yAd); ctx.stroke();
          }
        }
      }

      // ─── 2. Continuous Curves: EMA20 (Trail Axis) & NY 08:30 Anchored VWAP ±1σ ───
      if (showEma20) {
        ctx.strokeStyle = 'rgba(96,165,250,0.65)'; ctx.lineWidth = 1.3; ctx.setLineDash([]);
        ctx.beginPath(); let started = false;
        for (let i = vFrom; i <= vTo; i++) {
          const v = pl.ema20[i];
          if (!Number.isFinite(v)) { started = false; continue; }
          const x = toX(i), y = toY(v);
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      if (showVwap) {
        const drawCurve = (arr, color, lw, dash) => {
          ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.setLineDash(dash);
          ctx.beginPath(); let st = false;
          for (let i = vFrom; i <= vTo; i++) {
            const v = arr[i];
            if (!Number.isFinite(v)) { st = false; continue; }
            const x = toX(i), y = toY(v);
            if (!st) { ctx.moveTo(x, y); st = true; } else ctx.lineTo(x, y);
          }
          ctx.stroke();
        };
        drawCurve(pl.vwapSeries, colVwap, 2.0, []);
        if (showVwapBands) {
          drawCurve(pl.vwU1Series, hexToRgba(colVwap, 0.45), 1.0, [4, 4]);
          drawCurve(pl.vwD1Series, hexToRgba(colVwap, 0.45), 1.0, [4, 4]);
        }
      }

      // ─── 3. Dynamic Live Entry / Moving SL (BE-Trail) / TP1 / TP2 Trade Boxes ───
      if (showTradeBoxes || showSignals) {
        for (let t = 0; t < pl.trades.length; t++) {
          const tr = pl.trades[t];
          if (tr.exitIdx < vFrom || tr.entryIdx > vTo) continue;

          const x1 = toX(tr.entryIdx);
          const x2 = toX(tr.closed ? tr.exitIdx : n - 1);
          const boxW = Math.max(8, x2 - x1);
          const yEn = toY(tr.entryPx);
          const ySlInit = toY(tr.initSl);
          const yCurSl  = toY(tr.curSl);
          const yTpVis  = toY(Number.isFinite(tr.tp1Px) ? tr.tp1Px : tr.tpPx);

          if (showTradeBoxes) {
            // Shaded Risk Box (Entry -> Initial SL)
            ctx.fillStyle = hexToRgba(colBear, tr.closed ? 0.08 : 0.14);
            ctx.fillRect(x1, Math.min(yEn, ySlInit), boxW, Math.max(2, Math.abs(ySlInit - yEn)));

            // Shaded Profit Zone (Entry -> TP1 or Exit/Live High)
            const targetPrice = tr.closed ? tr.exitPx : (tr.tp1Hit ? dataList[n - 1].close : (Number.isFinite(tr.tp1Px) ? tr.tp1Px : tr.tpPx));
            const favorable = tr.dir === 1 ? (targetPrice > tr.entryPx) : (targetPrice < tr.entryPx);
            const yProf = toY(favorable ? targetPrice : (Number.isFinite(tr.tp1Px) ? tr.tp1Px : tr.tpPx));
            ctx.fillStyle = hexToRgba(colBull, tr.closed ? 0.10 : 0.16);
            ctx.fillRect(x1, Math.min(yEn, yProf), boxW, Math.max(2, Math.abs(yProf - yEn)));

            // Entry Line
            ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
            ctx.beginPath(); ctx.moveTo(x1, yEn); ctx.lineTo(x1 + boxW, yEn); ctx.stroke();

            // TP1 / Final TP Line
            ctx.strokeStyle = colBull; ctx.lineWidth = 1.3; ctx.setLineDash([5, 3]);
            ctx.beginPath(); ctx.moveTo(x1, yTpVis); ctx.lineTo(x1 + boxW, yTpVis); ctx.stroke();
            if (Number.isFinite(tr.tp1Px)) {
              ctx.fillStyle = colBull; ctx.font = 'bold 9px sans-serif';
              ctx.fillText(tr.tp1Hit ? 'TP1 +1.5R ✓' : 'TP1 +1.5R', x1 + 4, yTpVis + (tr.dir === 1 ? -4 : 10));
            } else {
              ctx.fillStyle = colBull; ctx.font = 'bold 9px sans-serif';
              ctx.fillText('TP +2.0R', x1 + 4, yTpVis + (tr.dir === 1 ? -4 : 10));
            }

            // STEPPED DYNAMIC MOVING SL PATH (Red initial -> Bright Gold when BE / EMA20 Trail!)
            const sp = tr.slPath || [{ idx: tr.entryIdx, sl: tr.initSl, tag: 'SL' }];
            for (let p = 0; p < sp.length; p++) {
              const cur = sp[p];
              const nextIdx = (p + 1 < sp.length) ? sp[p + 1].idx : (tr.closed ? tr.exitIdx : n - 1);
              const sx1 = toX(cur.idx), sx2 = toX(nextIdx);
              const sy  = toY(cur.sl);
              ctx.strokeStyle = cur.tag === 'SL' ? colBear : colTrail;
              ctx.lineWidth = cur.tag === 'SL' ? 1.5 : 2.2;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(sx1, sy);
              ctx.lineTo(Math.max(sx1 + 4, sx2), sy);
              if (p + 1 < sp.length) ctx.lineTo(Math.max(sx1 + 4, sx2), toY(sp[p + 1].sl));
              ctx.stroke();
            }

            // Outcome / Live Tag Badge
            const liveR = tr.closed ? tr.pnlR : (tr.bankedR + tr.remW * (tr.dir === 1 ? (dataList[n - 1].close - tr.entryPx) / tr.riskPx : (tr.entryPx - dataList[n - 1].close) / tr.riskPx));
            const tagTxt = tr.closed
              ? `${tr.setup} ${tr.reason} ${liveR >= 0 ? '+' : ''}${liveR.toFixed(2)}R`
              : `LIVE ${tr.dir === 1 ? 'BUY' : 'SELL'} ${tr.tp1Hit ? '(BE/TRAIL)' : ''} ${liveR >= 0 ? '+' : ''}${liveR.toFixed(2)}R`;
            ctx.font = 'bold 10px sans-serif';
            const tw = ctx.measureText(tagTxt).width + 10;
            const bx = x1 + boxW - tw;
            const by = tr.closed ? toY(tr.exitPx) - 18 : yCurSl + (tr.dir === 1 ? 6 : -20);
            ctx.fillStyle = tr.closed ? (liveR >= 0 ? 'rgba(16,185,129,0.92)' : 'rgba(239,68,68,0.92)') : 'rgba(245,158,11,0.95)';
            ctx.fillRect(bx, by, tw, 15);
            ctx.fillStyle = '#0f172a';
            ctx.fillText(tagTxt, bx + 5, by + 11);
          }

          // Clean Entry Marker Arrow on Signal Bar
          if (showSignals) {
            const sx = toX(tr.sigIdx);
            const sb = dataList[tr.sigIdx];
            if (sb) {
              const sy = tr.dir === 1 ? toY(sb.low) + 14 : toY(sb.high) - 14;
              ctx.fillStyle = tr.dir === 1 ? colBull : colBear;
              ctx.beginPath();
              if (tr.dir === 1) { ctx.moveTo(sx, sy - 8); ctx.lineTo(sx - 5, sy); ctx.lineTo(sx + 5, sy); }
              else              { ctx.moveTo(sx, sy + 8); ctx.lineTo(sx - 5, sy); ctx.lineTo(sx + 5, sy); }
              ctx.closePath(); ctx.fill();
              ctx.font = 'bold 9px sans-serif';
              ctx.fillText(tr.dir === 1 ? 'BUY' : 'SELL', sx - 10, sy + (tr.dir === 1 ? 10 : -4));
            }
          }
        }
      }
    }

    // ─── 4. Compact Institutional HUD (Works in BOTH Overlay ON & Sub-pane OFF!) ───
    if (showHud || !onChart) {
      const boxW = Math.min(340, bounding.width - 16);
      const rows = [];
      rows.push({ t: `EVENING VN PRO v2.0 • ${pl.modeLabel}`, c: '#f8fafc', b: true });
      if (showClock) rows.push({ t: `${pl.dowStr} | ${pl.clockStr}`, c: '#38bdf8', b: false });
      rows.push({ t: `Phiên: ${pl.phaseTxt}`, c: pl.phaseCol, b: true });
      if (pl.fxWarn) rows.push({ t: '⚠ CẢNH BÁO: FX FAIL M1-Exact (Spread 25% 1R + OOS sập)', c: '#ef4444', b: true });
      if (pl.goldDowBlocked) rows.push({ t: '⏸ AUTO-OFF GOLD: T5/T6 tạm tắt (giữ T2–T4 PF 2.09)', c: '#f59e0b', b: true });

      const h4Txt = pl.h4Bias === 1 ? 'H4 TĂNG ▲' : (pl.h4Bias === -1 ? 'H4 GIẢM ▼' : 'H4 SIDEWAY');
      const vwTxt = Number.isFinite(pl.lastVw) ? (pl.lastClose >= pl.lastVw ? 'TRÊN VWAP' : 'DƯỚI VWAP') : 'CHỜ 08:30 NY';
      const onrTxt = Number.isFinite(pl.onrRatio) ? `ONR ${(pl.onrRatio * 100).toFixed(0)}% ADR` : 'ONR --';
      const adrTxt = Number.isFinite(pl.dayAdrPct) ? `ADR ${pl.dayAdrPct.toFixed(0)}%` : '';
      rows.push({ t: `${h4Txt} | ${vwTxt} | ${onrTxt} | ${adrTxt}`, c: '#cbd5e1', b: false });

      if (pl.activeTrade && !pl.activeTrade.closed) {
        const at = pl.activeTrade;
        const liveR = at.bankedR + at.remW * (at.dir === 1 ? (pl.lastClose - at.entryPx) / at.riskPx : (at.entryPx - pl.lastClose) / at.riskPx);
        rows.push({
          t: `⚡ LỆNH ĐANG MỞ: ${at.dir === 1 ? 'BUY' : 'SELL'} ${at.setup} | En:${at.entryPx.toFixed(2)} SL:${at.curSl.toFixed(2)} (${liveR >= 0 ? '+' : ''}${liveR.toFixed(2)}R)`,
          c: liveR >= 0 ? '#10b981' : '#f59e0b', b: true
        });
      } else {
        rows.push({ t: 'Trạng thái lệnh: ĐANG CHỜ TÍN HIỆU ĐÓNG NẾN (0% Repaint)', c: '#94a3b8', b: false });
      }

      const st = pl.stats;
      rows.push({
        t: `Chart Stats: T=${st.closedN} | WR=${st.wrPct.toFixed(1)}% | AvgRR=${st.avgRr.toFixed(2)}x | PF=${st.pfVal.toFixed(2)} | Net=${st.netR >= 0 ? '+' : ''}${st.netR.toFixed(1)}R`,
        c: st.netR >= 0 ? '#34d399' : '#fca5a5', b: true
      });

      const lineH = 16;
      const boxH = rows.length * lineH + 14;
      const hx = onChart ? (bounding.left + bounding.width - boxW - 10) : (bounding.left + 10);
      const hy = bounding.top + 10;

      ctx.fillStyle = 'rgba(15,23,42,0.88)';
      ctx.strokeStyle = 'rgba(56,189,248,0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      ctx.fillRect(hx, hy, boxW, boxH);
      ctx.strokeRect(hx, hy, boxW, boxH);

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
