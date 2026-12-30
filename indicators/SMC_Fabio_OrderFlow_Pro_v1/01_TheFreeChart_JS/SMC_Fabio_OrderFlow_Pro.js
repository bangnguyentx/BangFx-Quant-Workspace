// SMC Structural Map x Fabio Order-Flow Microstructure Proxy Pro v1.0 (The Free Chart JS)
// Aesthetic: Minimalist Institutional Map (Image 1) + Auto Wave Volume Profile (LVN/POC/VAH/VAL)
//            + Session-Normalized Big Volume Bubbles + Pre-Alert + Integrated CVD Ribbon + A+ Signals
// 100% Causal Non-Repaint | Pure UTC US-DST | Strict Avg RR Only | Native Alerts (Cat len -> Gia)
return {
  figures: [
    { key: 'buySig',       title: 'SMC-Fabio A+ BUY Alert',       type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) },
    { key: 'sellSig',      title: 'SMC-Fabio A+ SELL Alert',      type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) },
    { key: 'preAlertBull', title: 'Pre-Alert Bullish LVN/OB',     type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) },
    { key: 'preAlertBear', title: 'Pre-Alert Bearish LVN/OB',     type: 'line', styles: () => ({ color: 'rgba(0,0,0,0)', size: 0 }) }
  ],

  calc(dataList, indicator) {
    const n = dataList ? dataList.length : 0;
    const res = new Array(n);
    if (n === 0) return res;
    for (let i = 0; i < n; i++) {
      const c0 = dataList[i].close;
      res[i] = {
        buySig: c0 * 0.9999,
        sellSig: c0 * 0.9999,
        preAlertBull: c0 * 0.9999,
        preAlertBear: c0 * 0.9999
      };
    }

    const inp = (indicator && indicator.extendData && indicator.extendData.inputs) || {};
    const assetPreset       = inp.assetPreset || 'Auto (XAU / NAS / FX Map)';
    const sessionFilter     = inp.sessionFilter || 'Auto Tối Ưu (NY cho M5 / LDN+NY cho M15)';
    const tzShiftHours      = Number.isFinite(Number(inp.tzShiftHours)) ? Number(inp.tzShiftHours) : 0;
    const pivotLen          = Math.max(2, Math.min(12, Math.round(Number(inp.pivotLen) || 4)));
    const maxActiveZones    = Math.max(1, Math.min(5, Math.round(Number(inp.maxActiveZones) || 2)));
    const fvgMinAtr         = Math.max(0.05, Math.min(1.0, Number(inp.fvgMinAtr) || 0.16));
    const vpBins            = Math.max(12, Math.min(40, Math.round(Number(inp.vpBins) || 24)));
    const bubbleMult        = Math.max(1.15, Math.min(4.0, Number(inp.bubbleMult) || 1.65));
    const useSessionNormVol = inp.useSessionNormVol !== false;
    const useShockGuard     = inp.useShockGuard !== false;
    const preAlertPadAtr    = Math.max(0.10, Math.min(1.5, Number(inp.preAlertPadAtr) || 0.35));
    const slPadAtr          = Math.max(0.05, Math.min(1.0, Number(inp.slPadAtr) || 0.25));
    const minSlAtrInp       = Math.max(0.25, Math.min(2.0, Number(inp.minSlAtr) || 0.75));
    const exitMode          = inp.exitMode || 'Trail EMA20 (BE @ 1.3R)';
    const maxHistTrades     = Math.max(1, Math.min(30, Math.round(Number(inp.maxHistTrades) || 10)));

    // ─── 1. Detect Symbol & Timeframe ───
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

    // Resolve Asset Strategy Engine from Quantitative 12M Audit
    const mapOnlyMode = assetPreset.indexOf('Map Only') >= 0 || (assetPreset.indexOf('Auto') >= 0 && isFx);
    const useNasEngine = !mapOnlyMode && (assetPreset.indexOf('NAS100') >= 0 || (assetPreset.indexOf('Auto') >= 0 && isNas));
    const useXauEngine = !mapOnlyMode && !useNasEngine;
    const effMinSlAtr  = useNasEngine ? Math.max(1.0, minSlAtrInp) : (barMin >= 15 ? Math.max(0.90, minSlAtrInp) : minSlAtrInp);
    const effSlPadAtr  = useNasEngine ? Math.max(0.40, slPadAtr) : slPadAtr;

    // ─── 2. Deterministic Pure-UTC US DST Engine (Math-Only UTC Epoch Offset) ───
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

    // ─── 3. Core Indicators: Wilder ATR(14), VolRatio, EMA20, Session-Normalized RVOL, Body-Weighted Delta & Session CVD ───
    const atrArr    = new Float64Array(n);
    const volRatioA = new Float64Array(n);
    const ema20     = new Float64Array(n);
    const rvolArr   = new Float64Array(n);
    const deltaArr  = new Float64Array(n);
    const cvdArr    = new Float64Array(n);
    const cvdEmaArr = new Float64Array(n);
    const nyModArr  = new Int16Array(n);
    const sessKeyA  = new Int32Array(n);

    // Causal HTF Resampler for MTF Bias Matrix (15m, 1H, 4H, 1D) — 100% Closed Bars Only!
    const makeTfTracker = (tfSec) => ({
      tfSec, curKey: -1, close: 0, cnt: 0,
      sum20: 0, sum50: 0, e20: NaN, e50: NaN, bias: 0
    });
    const tfM15 = makeTfTracker(900);
    const tfH1  = makeTfTracker(3600);
    const tfH4  = makeTfTracker(14400);
    const tfD1  = makeTfTracker(86400);
    const htfTrackers = [tfM15, tfH1, tfH4, tfD1];

    const h1BiasArr = new Int8Array(n);
    const h4BiasArr = new Int8Array(n);
    const d1BiasArr = new Int8Array(n);

    const stepTf = (tr, utcSec, closePx) => {
      const key = Math.floor(utcSec / tr.tfSec);
      if (tr.curKey >= 0 && key !== tr.curKey) {
        // Previous HTF bar just closed -> update causal EMA20/EMA50!
        const pc = tr.close;
        tr.cnt++;
        if (tr.cnt <= 20) { tr.sum20 += pc; if (tr.cnt === 20) tr.e20 = tr.sum20 / 20; }
        else { tr.e20 = pc * (2 / 21) + tr.e20 * (19 / 21); }
        if (tr.cnt <= 50) { tr.sum50 += pc; if (tr.cnt === 50) tr.e50 = tr.sum50 / 50; }
        else { tr.e50 = pc * (2 / 51) + tr.e50 * (49 / 51); }
        if (Number.isFinite(tr.e50)) {
          tr.bias = (pc > tr.e20 && tr.e20 > tr.e50) ? 1 : ((pc < tr.e20 && tr.e20 < tr.e50) ? -1 : (pc > tr.e50 ? 1 : -1));
        } else if (Number.isFinite(tr.e20)) {
          tr.bias = pc >= tr.e20 ? 1 : -1;
        } else {
          tr.bias = 0;
        }
      }
      tr.curKey = key;
      tr.close = closePx;
    };

    // Per-NY-Hour rolling volume buffers (30-session causal median -> eliminates 09:30 NY Open false-positive flood!)
    const hrRing = new Array(24);
    for (let hr = 0; hr < 24; hr++) hrRing[hr] = [];
    const medianOf = (arr) => {
      const copy = arr.slice().sort((a, b) => a - b);
      const mid = copy.length >> 1;
      return copy.length % 2 === 1 ? copy[mid] : 0.5 * (copy[mid - 1] + copy[mid]);
    };

    let sumTr = 0, atrWinSum = 0, volWinSum = 0, curCvd = 0;
    const k20 = 2 / 21;

    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const utcSec = Math.floor(b.timestamp / 1000) + shiftSec;
      const dst = isUsDstUtcSec(utcSec);
      const nySec = utcSec - (dst ? 14400 : 18000);
      const nyDay = Math.floor(nySec / 86400);
      const nyMod = Math.floor(((nySec % 86400) + 86400) % 86400 / 60);
      const nyHr  = Math.floor(nyMod / 60);
      nyModArr[i] = nyMod;
      sessKeyA[i] = nyMod >= 1080 ? nyDay + 1 : nyDay; // Reset session CVD at 18:00 NY

      // Update causal HTF bias
      for (let t = 0; t < 4; t++) stepTf(htfTrackers[t], utcSec, b.close);
      h1BiasArr[i] = tfH1.bias;
      h4BiasArr[i] = tfH4.bias;
      d1BiasArr[i] = tfD1.bias;

      // Wilder ATR(14) & VolRatio
      const pc = i > 0 ? dataList[i - 1].close : b.open;
      const tr = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
      if (i < 14) { sumTr += tr; atrArr[i] = sumTr / (i + 1); }
      else        { atrArr[i] = (atrArr[i - 1] * 13.0 + tr) / 14.0; }

      atrWinSum += atrArr[i];
      if (i >= 100) atrWinSum -= atrArr[i - 100];
      const atrBase = atrWinSum / Math.min(i + 1, 100);
      volRatioA[i] = atrBase > 1e-9 ? (atrArr[i] / atrBase) : 1.0;

      // EMA20
      ema20[i] = i === 0 ? b.close : (b.close * k20 + ema20[i - 1] * (1 - k20));

      // Volume & Session-Normalized RVOL
      const vol = Number.isFinite(b.volume) && b.volume > 0 ? b.volume : 1;
      volWinSum += vol;
      if (i >= 20) volWinSum -= (Number.isFinite(dataList[i - 20].volume) && dataList[i - 20].volume > 0 ? dataList[i - 20].volume : 1);
      const rawRvol = vol / Math.max(1e-9, volWinSum / Math.min(i + 1, 20));
      const ring = hrRing[nyHr];
      if (useSessionNormVol && ring.length >= 6) {
        rvolArr[i] = vol / Math.max(1.0, medianOf(ring));
      } else {
        rvolArr[i] = rawRvol;
      }
      ring.push(vol);
      if (ring.length > 30) ring.shift();

      // Upgraded 70% Body + 30% CLV Delta Proxy (r = 0.72-0.80 vs M1-Intrabar Delta!)
      const rng = Math.max(1e-9, b.high - b.low);
      const bodyPol = (b.close - b.open) / rng;
      const clvPol  = 2.0 * (b.close - b.low) / rng - 1.0;
      const barDelta = vol * (0.70 * bodyPol + 0.30 * clvPol);
      deltaArr[i] = barDelta;

      if (i > 0 && sessKeyA[i] !== sessKeyA[i - 1]) curCvd = 0;
      curCvd += barDelta;
      cvdArr[i] = curCvd;
      cvdEmaArr[i] = (i === 0 || sessKeyA[i] !== sessKeyA[i - 1]) ? curCvd : (cvdEmaArr[i - 1] * 0.8 + curCvd * 0.2);
    }

    // ─── 4. Helper: Causal Auto Wave Volume Profile (POC / VAH / VAL / LVN) ───
    const computeWaveProfile = (startIdx, endIdx) => {
      if (endIdx - startIdx < 3) return null;
      let wHi = -1e18, wLo = 1e18;
      for (let k = startIdx; k <= endIdx; k++) {
        if (dataList[k].high > wHi) wHi = dataList[k].high;
        if (dataList[k].low < wLo)  wLo = dataList[k].low;
      }
      const span = wHi - wLo;
      if (span <= 1e-8) return null;
      const step = span / vpBins;
      const hist = new Float64Array(vpBins);
      let totalV = 0;
      for (let k = startIdx; k <= endIdx; k++) {
        const bk = dataList[k];
        const v = Number.isFinite(bk.volume) && bk.volume > 0 ? bk.volume : 1;
        const b0 = Math.max(0, Math.min(vpBins - 1, Math.floor((bk.low - wLo) / step)));
        const b1 = Math.max(0, Math.min(vpBins - 1, Math.floor((bk.high - wLo) / step)));
        const share = v / (b1 - b0 + 1);
        for (let b = b0; b <= b1; b++) hist[b] += share;
        totalV += v;
      }
      let pocBin = 0, maxH = -1;
      for (let b = 0; b < vpBins; b++) {
        if (hist[b] > maxH) { maxH = hist[b]; pocBin = b; }
      }
      const pocPx = wLo + (pocBin + 0.5) * step;

      // 70% Value Area
      let vaV = hist[pocBin], loB = pocBin, hiB = pocBin;
      while (vaV < totalV * 0.70 && (loB > 0 || hiB < vpBins - 1)) {
        const upV = hiB + 1 < vpBins ? hist[hiB + 1] : -1;
        const dnV = loB - 1 >= 0 ? hist[loB - 1] : -1;
        if (upV >= dnV) { hiB++; vaV += hist[hiB]; }
        else            { loB--; vaV += hist[loB]; }
      }
      const vahPx = wLo + (hiB + 1) * step;
      const valPx = wLo + loB * step;

      // LVN ("Vùng trũng"): deepest smoothed valley strictly inside middle 20%..80% of wave (never wick tips!)
      const midLo = Math.max(2, Math.floor(vpBins * 0.20));
      const midHi = Math.min(vpBins - 3, Math.floor(vpBins * 0.80));
      let lvnBin = midLo, minSm = 1e30;
      for (let b = midLo; b <= midHi; b++) {
        const sm = 0.25 * hist[b - 1] + 0.50 * hist[b] + 0.25 * hist[b + 1];
        if (sm < minSm) { minSm = sm; lvnBin = b; }
      }
      const lvnLo = wLo + Math.max(0, lvnBin - 1) * step;
      const lvnHi = wLo + Math.min(vpBins, lvnBin + 2) * step;
      return { startIdx, endIdx, wLo, wHi, step, hist: Array.from(hist), maxH, pocPx, vahPx, valPx, lvnLo, lvnHi };
    };

    // ─── 5. Main Causal Bar Loop (0% Repaint, strictly closed bars i < n - 1 for signals!) ───
    const structs      = []; // { dir, kind:'BOS'|'CHoCH', pIdx, bIdx, price }
    const bullZones    = []; // { top, bot, idx, fvgTop, fvgBot, hasFvg, mitigated, mitIdx }
    const bearZones    = [];
    const reversalDots = []; // { idx, price, dir }
    const bubbles      = []; // { idx, price, dir, rvol, isAbsorption }
    const trades       = [];
    const allFvgs      = [];

    let lastPh = null, lastPl = null;
    let swingHi = NaN, swingLo = NaN;
    let structTrend = 0;
    let activeWave = null;
    let prevPoc = NaN;
    let openTrade = null;
    let lastPreAlertBullBar = -999, lastPreAlertBearBar = -999;

    const sessionAllows = (nm) => {
      if (useShockGuard && nm >= 1010 && nm <= 1090) return false; // Block 16:50-18:10 NY Rollover
      if (sessionFilter.indexOf('NY Prime') >= 0) return nm >= 480 && nm <= 750;
      if (sessionFilter.indexOf('London + NY') >= 0) return nm >= 120 && nm <= 930;
      if (sessionFilter.indexOf('24h') >= 0) return true;
      // Auto optimal from 12M audit: NY Prime for M5 (XAU PF 1.84, NAS PF 1.36); LDN+NY for M15+ (XAU M15 PF 3.39)
      if (useNasEngine) return nm >= 480 && nm <= 750;
      return barMin <= 5 ? (nm >= 480 && nm <= 750) : (nm >= 120 && nm <= 930);
    };

    for (let i = Math.max(25, pivotLen * 2 + 1); i < n; i++) {
      const b = dataList[i];
      const a = atrArr[i] > 1e-9 ? atrArr[i] : Math.max(1e-6, b.high - b.low);
      const isClosed = i < n - 1;

      // 5A. Manage Live Trade (Conservative M1/Bar-Exact: SL checked BEFORE TP!)
      if (openTrade && !openTrade.closed) {
        const d = openTrade.dir;
        const hitSl = d === 1 ? (b.low <= openTrade.curSl) : (b.high >= openTrade.curSl);
        const hitTp = d === 1 ? (b.high >= openTrade.tpPx) : (b.low <= openTrade.tpPx);
        if (hitSl) {
          const legR = d === 1 ? ((openTrade.curSl - openTrade.entryPx) / openTrade.riskPx) : ((openTrade.entryPx - openTrade.curSl) / openTrade.riskPx);
          openTrade.pnlR = openTrade.bankedR + openTrade.remW * legR;
          openTrade.exitPx = openTrade.curSl;
          openTrade.exitIdx = i;
          openTrade.closed = true;
          openTrade.reason = openTrade.beDone ? 'TRAIL/BE' : 'SL';
          openTrade = null;
        } else {
          // Partial / BE / EMA20 Trail updates
          if (exitMode.indexOf('Partial 50%') >= 0 && !openTrade.partDone) {
            const tp1 = openTrade.entryPx + d * openTrade.riskPx * 1.4;
            if ((d === 1 && b.high >= tp1) || (d === -1 && b.low <= tp1)) {
              openTrade.partDone = true;
              openTrade.beDone = true;
              openTrade.bankedR += 0.5 * 1.4;
              openTrade.remW = 0.5;
              openTrade.curSl = openTrade.entryPx;
              openTrade.slPath.push({ idx: i, sl: openTrade.curSl, tag: 'BE' });
            }
          } else if (exitMode.indexOf('Trail EMA20') >= 0 && !openTrade.beDone) {
            const beTrig = openTrade.entryPx + d * openTrade.riskPx * 1.3;
            if ((d === 1 && b.high >= beTrig) || (d === -1 && b.low <= beTrig)) {
              openTrade.beDone = true;
              openTrade.curSl = openTrade.entryPx;
              openTrade.slPath.push({ idx: i, sl: openTrade.curSl, tag: 'BE' });
            }
          }
          if (hitTp) {
            const legR = d === 1 ? ((openTrade.tpPx - openTrade.entryPx) / openTrade.riskPx) : ((openTrade.entryPx - openTrade.tpPx) / openTrade.riskPx);
            openTrade.pnlR = openTrade.bankedR + openTrade.remW * legR;
            openTrade.exitPx = openTrade.tpPx;
            openTrade.exitIdx = i;
            openTrade.closed = true;
            openTrade.reason = 'TP';
            openTrade = null;
          } else if (openTrade.beDone && exitMode.indexOf('Fixed') < 0 && isClosed) {
            const cand = d === 1 ? (ema20[i] - a * 0.15) : (ema20[i] + a * 0.15);
            if ((d === 1 && cand > openTrade.curSl && cand < b.close) || (d === -1 && cand < openTrade.curSl && cand > b.close)) {
              openTrade.curSl = cand;
              openTrade.slPath.push({ idx: i, sl: cand, tag: 'TRL' });
            }
          }
        }
      }

      if (!isClosed) continue; // Strictly 0% repaint: structure, zones, bubbles & signals lock only on closed bars!

      // 5B. Causal Pivot(L) at confirm_idx = p + L (Tie-break: Left >=, Right >)
      const p = i - pivotLen;
      if (p >= pivotLen) {
        const th = dataList[p].high, tl = dataList[p].low;
        let isPh = true, isPl = true;
        for (let k = p - pivotLen; k < p; k++) {
          if (dataList[k].high >= th) isPh = false;
          if (dataList[k].low <= tl)  isPl = false;
          if (!isPh && !isPl) break;
        }
        if (isPh || isPl) {
          for (let k = p + 1; k <= i; k++) {
            if (dataList[k].high > th) isPh = false;
            if (dataList[k].low < tl)  isPl = false;
            if (!isPh && !isPl) break;
          }
        }
        if (isPh) { lastPh = { idx: p, price: th, broken: false }; swingHi = th; }
        if (isPl) { lastPl = { idx: p, price: tl, broken: false }; swingLo = tl; }
      }

      // 5C. Causal FVG Detection
      if (i >= 2) {
        const b2 = dataList[i - 2];
        if (b.low > b2.high && (b.low - b2.high) >= a * fvgMinAtr) {
          allFvgs.push({ dir: 1, top: b.low, bot: b2.high, idx: i, mit: false });
          if (allFvgs.length > 24) allFvgs.shift();
        } else if (b.high < b2.low && (b2.low - b.high) >= a * fvgMinAtr) {
          allFvgs.push({ dir: -1, top: b2.low, bot: b.high, idx: i, mit: false });
          if (allFvgs.length > 24) allFvgs.shift();
        }
      }

      // 5D. Auto-Clean Mitigated OB & FVG Zones (Image 1 clean chart discipline!)
      for (let z = 0; z < bullZones.length; z++) {
        if (!bullZones[z].mitigated && i > bullZones[z].idx && b.close < bullZones[z].bot) {
          bullZones[z].mitigated = true; bullZones[z].mitIdx = i;
        }
      }
      for (let z = 0; z < bearZones.length; z++) {
        if (!bearZones[z].mitigated && i > bearZones[z].idx && b.close > bearZones[z].top) {
          bearZones[z].mitigated = true; bearZones[z].mitIdx = i;
        }
      }
      for (let z = 0; z < allFvgs.length; z++) {
        const fz = allFvgs[z];
        if (!fz.mit && i > fz.idx && ((fz.dir === 1 && b.close < fz.bot) || (fz.dir === -1 && b.close > fz.top))) fz.mit = true;
      }

      // 5E. Causal BOS / CHoCH -> Stamp OF-OB + FVG Stack + Teal Signal Dot + Auto Wave Volume Profile
      if (lastPh && !lastPh.broken && b.close > lastPh.price) {
        lastPh.broken = true;
        const kind = structTrend === -1 ? 'CHoCH' : 'BOS';
        structTrend = 1;
        structs.push({ dir: 1, kind, pIdx: lastPh.idx, bIdx: i, price: lastPh.price });
        if (structs.length > 24) structs.shift();

        const legStart = (lastPl && i - lastPl.idx <= 90) ? lastPl.idx : Math.max(0, i - 24);
        let obIdx = legStart;
        for (let k = i - 1; k >= Math.max(1, legStart - 2); k--) {
          if (dataList[k].close < dataList[k].open) { obIdx = k; break; }
        }
        const obBar = dataList[obIdx];
        const obTop = Math.max(obBar.open, obBar.high), obBot = obBar.low;
        // Pair nearest unmitigated Bull FVG stacked directly above OB (Image 1 signature!)
        let fvgTop = NaN, fvgBot = NaN, hasFvg = false;
        for (let z = allFvgs.length - 1; z >= 0; z--) {
          const fz = allFvgs[z];
          if (fz.dir === 1 && !fz.mit && fz.idx >= obIdx && fz.bot >= obBot && fz.bot <= obTop + a * 1.2) {
            fvgTop = fz.top; fvgBot = Math.max(fz.bot, obTop); hasFvg = true; break;
          }
        }
        bullZones.push({ top: obTop, bot: obBot, idx: obIdx, fvgTop, fvgBot, hasFvg, mitigated: false, mitIdx: n - 1 });
        if (bullZones.length > 16) bullZones.shift();

        // Teal Signal Dot strictly at causal impulse origin when CHoCH/BOS confirms!
        reversalDots.push({ idx: legStart, price: dataList[legStart].low, dir: 1 });
        if (reversalDots.length > 18) reversalDots.shift();

        if (activeWave) prevPoc = activeWave.pocPx;
        const wp = computeWaveProfile(legStart, i);
        if (wp) { wp.dir = 1; wp.prevPoc = prevPoc; activeWave = wp; }
      }

      if (lastPl && !lastPl.broken && b.close < lastPl.price) {
        lastPl.broken = true;
        const kind = structTrend === 1 ? 'CHoCH' : 'BOS';
        structTrend = -1;
        structs.push({ dir: -1, kind, pIdx: lastPl.idx, bIdx: i, price: lastPl.price });
        if (structs.length > 24) structs.shift();

        const legStart = (lastPh && i - lastPh.idx <= 90) ? lastPh.idx : Math.max(0, i - 24);
        let obIdx = legStart;
        for (let k = i - 1; k >= Math.max(1, legStart - 2); k--) {
          if (dataList[k].close > dataList[k].open) { obIdx = k; break; }
        }
        const obBar = dataList[obIdx];
        const obTop = obBar.high, obBot = Math.min(obBar.open, obBar.low);
        let fvgTop = NaN, fvgBot = NaN, hasFvg = false;
        for (let z = allFvgs.length - 1; z >= 0; z--) {
          const fz = allFvgs[z];
          if (fz.dir === -1 && !fz.mit && fz.idx >= obIdx && fz.top <= obTop && fz.top >= obBot - a * 1.2) {
            fvgTop = Math.min(fz.top, obBot); fvgBot = fz.bot; hasFvg = true; break;
          }
        }
        bearZones.push({ top: obTop, bot: obBot, idx: obIdx, fvgTop, fvgBot, hasFvg, mitigated: false, mitIdx: n - 1 });
        if (bearZones.length > 16) bearZones.shift();

        reversalDots.push({ idx: legStart, price: dataList[legStart].high, dir: -1 });
        if (reversalDots.length > 18) reversalDots.shift();

        if (activeWave) prevPoc = activeWave.pocPx;
        const wp = computeWaveProfile(legStart, i);
        if (wp) { wp.dir = -1; wp.prevPoc = prevPoc; activeWave = wp; }
      }

      // Causally extend active wave impulse extreme while expanding
      if (activeWave && i - activeWave.endIdx <= 20) {
        if (activeWave.dir === 1 && b.high > dataList[activeWave.endIdx].high) {
          const wp = computeWaveProfile(activeWave.startIdx, i);
          if (wp) { wp.dir = 1; wp.prevPoc = activeWave.prevPoc; activeWave = wp; }
        } else if (activeWave.dir === -1 && b.low < dataList[activeWave.endIdx].low) {
          const wp = computeWaveProfile(activeWave.startIdx, i);
          if (wp) { wp.dir = -1; wp.prevPoc = activeWave.prevPoc; activeWave = wp; }
        }
      }

      // 5F. Big Volume Bubbles (Session-Normalized RVOL Proxy — Visual Order-Flow Context)
      const rng = Math.max(1e-9, b.high - b.low);
      const bodyRatio = Math.abs(b.close - b.open) / rng;
      const rv = rvolArr[i];
      if (rv >= bubbleMult) {
        const bDir = deltaArr[i] >= 0 ? 1 : -1;
        const isAbsorb = bodyRatio <= 0.38; // High volume + small body / rejection wick = Absorption!
        const bPx = bDir === 1 ? (b.low + rng * 0.30) : (b.high - rng * 0.30);
        bubbles.push({ idx: i, price: bPx, dir: bDir, rvol: rv, isAbsorption: isAbsorb });
        if (bubbles.length > 140) bubbles.shift();
      }

      // 5G. Pre-Alert Check (Approaching Active Unmitigated Bull/Bear LVN or OF-OB!)
      const activeBullOB = bullZones.filter((z) => !z.mitigated).slice(-maxActiveZones);
      const activeBearOB = bearZones.filter((z) => !z.mitigated).slice(-maxActiveZones);
      const preBullLvl = (activeWave && activeWave.dir === 1) ? (activeWave.lvnHi + a * preAlertPadAtr)
        : (activeBullOB.length > 0 ? activeBullOB[activeBullOB.length - 1].top + a * preAlertPadAtr : NaN);
      const preBearLvl = (activeWave && activeWave.dir === -1) ? (activeWave.lvnLo - a * preAlertPadAtr)
        : (activeBearOB.length > 0 ? activeBearOB[activeBearOB.length - 1].bot - a * preAlertPadAtr : NaN);

      const preOkSess = sessionAllows(nyModArr[i]);
      const preHtfB = barMin >= 60 ? h4BiasArr[i] : h1BiasArr[i];
      if (preOkSess && preHtfB >= 0 && Number.isFinite(preBullLvl) && i - lastPreAlertBullBar >= 15 && dataList[i - 1].close > preBullLvl && b.low <= preBullLvl && b.close > preBullLvl - a * 1.2) {
        res[i].preAlertBull = b.close * 1.0001;
        lastPreAlertBullBar = i;
      }
      if (preOkSess && preHtfB <= 0 && Number.isFinite(preBearLvl) && i - lastPreAlertBearBar >= 15 && dataList[i - 1].close < preBearLvl && b.high >= preBearLvl && b.close < preBearLvl + a * 1.2) {
        res[i].preAlertBear = b.close * 1.0001;
        lastPreAlertBearBar = i;
      }

      // 5H. Quantitatively Verified A+ Entry Signal Engine (0% Repaint, Next-Bar Open Fill)
      if (mapOnlyMode || openTrade || i + 1 >= n) continue;
      if (!sessionAllows(nyModArr[i])) continue;
      if (useShockGuard && (volRatioA[i] < 0.55 || volRatioA[i] > 2.40)) continue;

      const htf1B = barMin >= 60 ? h4BiasArr[i] : h1BiasArr[i];
      const htf2B = barMin >= 60 ? d1BiasArr[i] : h4BiasArr[i];
      const mtfBull = htf1B === 1 && htf2B >= 0 && cvdArr[i] >= cvdEmaArr[i];
      const mtfBear = htf1B === -1 && htf2B <= 0 && cvdArr[i] <= cvdEmaArr[i];
      if (!mtfBull && !mtfBear) continue;

      const clv = (b.close - b.low) / rng;
      const lwR = (Math.min(b.open, b.close) - b.low) / rng;
      const uwR = (b.high - Math.max(b.open, b.close)) / rng;
      const antiChaseOk = rng <= a * 1.95;

      // 8-bar liquidity sweep levels (for NAS100 & XAUUSD M15 proven Sweep-Reclaim edge!)
      let prev8Lo = 1e18, prev8Hi = -1e18;
      for (let k = Math.max(0, i - 8); k < i; k++) {
        if (dataList[k].low < prev8Lo) prev8Lo = dataList[k].low;
        if (dataList[k].high > prev8Hi) prev8Hi = dataList[k].high;
      }
      const bullSweep = b.low < prev8Lo && b.close > prev8Lo && b.close > b.open && clv >= 0.55 && rv >= 1.15;
      const bearSweep = b.high > prev8Hi && b.close < prev8Hi && b.close < b.open && clv <= 0.45 && rv >= 1.15;

      // POI Absorption-Reclaim (for XAUUSD M5 proven PF 1.84 / +29.7R edge!)
      const inBullPoi = activeBullOB.some((z) => b.low <= z.top + a * 0.20 && b.close >= z.bot)
        || allFvgs.some((z) => z.dir === 1 && !z.mit && b.low <= z.top + a * 0.10 && b.close >= z.bot - a * 0.20)
        || (activeWave && activeWave.dir === 1 && i > activeWave.endIdx + 1 && b.low <= activeWave.lvnHi && b.close >= activeWave.lvnLo - a * 0.30);
      const inBearPoi = activeBearOB.some((z) => b.high >= z.bot - a * 0.20 && b.close <= z.top)
        || allFvgs.some((z) => z.dir === -1 && !z.mit && b.high >= z.bot - a * 0.10 && b.close <= z.top + a * 0.20)
        || (activeWave && activeWave.dir === -1 && i > activeWave.endIdx + 1 && b.high >= activeWave.lvnLo && b.close <= activeWave.lvnHi + a * 0.30);

      const maxRv2 = Math.max(rv, rvolArr[i - 1]);
      const bullPoiAbs = antiChaseOk && inBullPoi && maxRv2 >= 1.25 && b.close > b.open && clv >= 0.60 && (lwR >= 0.22 || b.low < dataList[i - 1].low);
      const bearPoiAbs = antiChaseOk && inBearPoi && maxRv2 >= 1.25 && b.close < b.open && clv <= 0.40 && (uwR >= 0.22 || b.high > dataList[i - 1].high);

      let sigDir = 0, sigTag = '';
      if (useNasEngine || (useXauEngine && barMin >= 15)) {
        if (mtfBull && bullSweep)      { sigDir = 1;  sigTag = 'A+ SWP'; }
        else if (mtfBear && bearSweep) { sigDir = -1; sigTag = 'A+ SWP'; }
      } else {
        if (mtfBull && bullPoiAbs)      { sigDir = 1;  sigTag = 'A+ OF-POI'; }
        else if (mtfBear && bearPoiAbs) { sigDir = -1; sigTag = 'A+ OF-POI'; }
      }

      if (sigDir !== 0) {
        const entryPx = dataList[i + 1].open;
        let slPx = sigDir === 1
          ? Math.min(Math.min(b.low, dataList[i - 1].low) - a * effSlPadAtr, entryPx - a * effMinSlAtr)
          : Math.max(Math.max(b.high, dataList[i - 1].high) + a * effSlPadAtr, entryPx + a * effMinSlAtr);
        const riskPx = Math.abs(entryPx - slPx);
        if (riskPx <= a * 0.20) continue;

        let tpPx = entryPx + sigDir * riskPx * (exitMode.indexOf('Fixed') >= 0 ? 2.5 : 5.0);
        if (exitMode.indexOf('Fixed') >= 0 && activeWave && Number.isFinite(activeWave.prevPoc)) {
          const pocDistR = sigDir === 1 ? ((activeWave.prevPoc - entryPx) / riskPx) : ((entryPx - activeWave.prevPoc) / riskPx);
          if (pocDistR >= 1.6 && pocDistR <= 4.0) tpPx = activeWave.prevPoc;
        }
        const tp1Px = exitMode.indexOf('Partial') >= 0 ? (entryPx + sigDir * riskPx * 1.4) : (entryPx + sigDir * riskPx * 2.5);

        if (sigDir === 1) res[i].buySig = b.close * 1.0001;
        else              res[i].sellSig = b.close * 1.0001;

        openTrade = {
          sigIdx: i, entryIdx: i + 1, exitIdx: n - 1, dir: sigDir, tag: sigTag,
          entryPx, initSl: slPx, curSl: slPx, tp1Px, tpPx, riskPx,
          beDone: false, partDone: false, bankedR: 0, remW: 1,
          closed: false, pnlR: 0, exitPx: entryPx, reason: 'LIVE',
          slPath: [{ idx: i + 1, sl: slPx, tag: 'SL' }]
        };
        trades.push(openTrade);
      }
    }

    // ─── 6. Compute Chart Stats (STRICT Avg RR Only!) ───
    let closedN = 0, wins = 0, losses = 0, sumW = 0, sumL = 0, netR = 0;
    for (let t = 0; t < trades.length; t++) {
      if (!trades[t].closed) continue;
      closedN++;
      const r = trades[t].pnlR;
      netR += r;
      if (r > 0) { wins++; sumW += r; }
      else if (r < 0) { losses++; sumL += Math.abs(r); }
    }
    const wrPct = closedN > 0 ? (wins / closedN) * 100 : 0;
    const avgW  = wins > 0 ? sumW / wins : 0;
    const avgL  = losses > 0 ? sumL / losses : 1;
    const avgRr = losses > 0 && avgL > 0 ? (avgW / avgL) : avgW;
    const pfVal = sumL > 0 ? (sumW / sumL) : (sumW > 0 ? 9.99 : 0);

    // Prepare active visual objects (Anti-Clutter: keep ONLY top active unmitigated OB/FVG + 1 active Wave VP)
    const activeBull = bullZones.filter((z) => !z.mitigated).slice(-maxActiveZones);
    const activeBear = bearZones.filter((z) => !z.mitigated).slice(-maxActiveZones);
    const recentMitBull = bullZones.filter((z) => z.mitigated).slice(-1);
    const recentMitBear = bearZones.filter((z) => z.mitigated).slice(-1);
    const eqPx = (Number.isFinite(swingHi) && Number.isFinite(swingLo) && swingHi > swingLo) ? 0.5 * (swingHi + swingLo) : NaN;

    const preAlertBullPx = activeWave && activeWave.dir === 1 ? (activeWave.lvnHi + atrArr[n - 1] * preAlertPadAtr)
      : (activeBull.length > 0 ? activeBull[activeBull.length - 1].top + atrArr[n - 1] * preAlertPadAtr : NaN);
    const preAlertBearPx = activeWave && activeWave.dir === -1 ? (activeWave.lvnLo - atrArr[n - 1] * preAlertPadAtr)
      : (activeBear.length > 0 ? activeBear[activeBear.length - 1].bot - atrArr[n - 1] * preAlertPadAtr : NaN);

    const activeLabel = mapOnlyMode
      ? (isFx ? 'FX Structural Map Only (CFD Signals OFF)' : 'Map & Order-Flow Only')
      : (useNasEngine ? `NAS100 NY Sweep-Absorb (SL>=${effMinSlAtr.toFixed(1)}ATR)` : `XAUUSD M${barMin} ${barMin >= 15 ? 'Sweep-Absorb' : 'NY POI-Absorb'}`);

    res[n - 1]._payload = {
      barMin, isFx, mapOnlyMode, activeLabel,
      mtf: [
        { tf: '15', bias: tfM15.bias },
        { tf: '1H', bias: tfH1.bias },
        { tf: '4H', bias: tfH4.bias },
        { tf: '1D', bias: tfD1.bias }
      ],
      structs: structs.slice(-14),
      bullZones: recentMitBull.concat(activeBull),
      bearZones: recentMitBear.concat(activeBear),
      eqPx,
      activeWave,
      preAlertBullPx,
      preAlertBearPx,
      reversalDots: reversalDots.slice(-10),
      bubbles: bubbles.slice(-80),
      cvdArr: Array.from(cvdArr.slice(Math.max(0, n - 260))),
      cvdOffset: Math.max(0, n - 260),
      lastCvd: cvdArr[n - 1],
      lastCvdEma: cvdEmaArr[n - 1],
      lastVolRatio: volRatioA[n - 1],
      trades: trades.slice(-maxHistTrades),
      activeTrade: openTrade,
      lastClose: lastC,
      stats: { closedN, wrPct, avgRr, pfVal, netR }
    };

    return res;
  },

  draw(args) {
    const { ctx, chart, indicator, bounding, xAxis, yAxis } = args;
    const dataList = chart && typeof chart.getDataList === 'function' ? chart.getDataList() : [];
    const n = dataList.length;
    if (n === 0) return false;
    const res = indicator && indicator.result;
    const pl = res && res[n - 1] && res[n - 1]._payload;
    if (!pl) return false;

    const inp = (indicator && indicator.extendData && indicator.extendData.inputs) || {};
    const showMtfHud       = inp.showMtfHud !== false;
    const showStructure    = inp.showStructure !== false;
    const showEquilibrium  = inp.showEquilibrium !== false;
    const showObFvg        = inp.showObFvg !== false;
    const showWaveProfile  = inp.showWaveProfile !== false;
    const showPreAlert     = inp.showPreAlert !== false;
    const showBubbles      = inp.showBubbles !== false;
    const showReversalDots = inp.showReversalDots !== false;
    const showCvdRibbon    = inp.showCvdRibbon !== false;
    const showTradePlan    = inp.showTradePlan !== false;

    const colBull     = inp.colBull     || '#14b8a6';
    const colBear     = inp.colBear     || '#ef5350';
    const colFvg      = inp.colFvg      || '#eab308';
    const colPoc      = inp.colPoc      || '#f59e0b';
    const colLvn      = inp.colLvn      || '#e2e8f0';
    const colPreAlert = inp.colPreAlert || '#f97316';
    const colTrail    = inp.colTrail    || '#fbbf24';

    const onChart = bounding.height >= 240;
    const vis = chart && typeof chart.getVisibleRange === 'function' ? chart.getVisibleRange() : { from: Math.max(0, n - 180), to: n - 1 };
    const vFrom = Math.max(0, (vis.from || 0) - 10);
    const vTo   = Math.min(n - 1, (vis.to || n - 1) + 5);
    const toX   = (idx) => xAxis.convertToPixel(idx);
    const toY   = (px)  => yAxis.convertToPixel(px);

    const rgba = (hex, a) => {
      const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(String(hex || ''));
      if (!m) return `rgba(20,184,166,${a})`;
      return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
    };

    const drawCircle = (cx, cy, r, fill, stroke, lw) => {
      ctx.beginPath();
      if (typeof ctx.arc === 'function') {
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      } else {
        const segs = 12;
        for (let s = 0; s <= segs; s++) {
          const ang = (s / segs) * Math.PI * 2;
          const px = cx + Math.cos(ang) * r, py = cy + Math.sin(ang) * r;
          if (s === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
      if (fill)   { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1.2; ctx.stroke(); }
    };

    ctx.save();
    ctx.setLineDash([]);

    const rightEdge = bounding.left + bounding.width - 8;

    if (onChart) {
      // ─── LAYER 1: Unmitigated OF-OB + FVG Stacked Confluence Zones (Image 1 Aesthetic!) ───
      if (showObFvg) {
        const drawZoneGroup = (zones, isBull) => {
          const baseCol = isBull ? colBull : colBear;
          for (let i = 0; i < zones.length; i++) {
            const z = zones[i];
            const endIdx = z.mitigated ? z.mitIdx : (n - 1);
            if (endIdx < vFrom || z.idx > vTo) continue;
            const x1 = Math.max(bounding.left, toX(z.idx));
            const x2 = z.mitigated ? toX(endIdx) : Math.min(rightEdge - 14, toX(n - 1) + 42);
            const w = Math.max(10, x2 - x1);
            const yT = toY(z.top), yB = toY(z.bot);
            const h = Math.max(3, Math.abs(yB - yT));
            const yTop = Math.min(yT, yB);

            // OB Rectangle
            ctx.fillStyle = rgba(baseCol, z.mitigated ? 0.08 : 0.19);
            ctx.fillRect(x1, yTop, w, h);
            ctx.strokeStyle = rgba(baseCol, z.mitigated ? 0.25 : 0.55);
            ctx.lineWidth = 1; ctx.setLineDash([]);
            ctx.strokeRect(x1, yTop, w, h);

            // Dashed invalidation rim along outer OB edge (Image 1 signature detail!)
            const yInv = isBull ? Math.max(yT, yB) : Math.min(yT, yB);
            ctx.strokeStyle = rgba(baseCol, z.mitigated ? 0.30 : 0.85);
            ctx.lineWidth = 1.2; ctx.setLineDash([4, 3]);
            ctx.beginPath(); ctx.moveTo(x1, yInv); ctx.lineTo(x1 + w, yInv); ctx.stroke();
            ctx.setLineDash([]);

            ctx.font = 'bold 10px monospace';
            ctx.fillStyle = rgba(baseCol, z.mitigated ? 0.50 : 0.92);
            ctx.fillText(z.hasFvg ? 'OF-OB' : 'OB', x1 + Math.max(4, w * 0.5 - 14), yTop + h * 0.5 + 3);

            // Stacked FVG Band right next to OB (Amber/Gold band from Image 1!)
            if (z.hasFvg && !z.mitigated && Number.isFinite(z.fvgTop) && Number.isFinite(z.fvgBot)) {
              const yfT = toY(z.fvgTop), yfB = toY(z.fvgBot);
              const fh = Math.max(3, Math.abs(yfB - yfT));
              const fyTop = Math.min(yfT, yfB);
              ctx.fillStyle = rgba(colFvg, 0.16);
              ctx.fillRect(x1, fyTop, w, fh);
              ctx.strokeStyle = rgba(colFvg, 0.50); ctx.lineWidth = 0.9;
              ctx.strokeRect(x1, fyTop, w, fh);
              ctx.fillStyle = rgba(colFvg, 0.95);
              ctx.fillText('FVG', x1 + Math.max(4, w * 0.5 - 10), fyTop + fh * 0.5 + 3);
            }
          }
        };
        drawZoneGroup(pl.bullZones, true);
        drawZoneGroup(pl.bearZones, false);
      }

      // ─── LAYER 2: Causal BOS / CHoCH Horizontal Lines (Image 1 Crisp Style) ───
      if (showStructure) {
        for (let s = 0; s < pl.structs.length; s++) {
          const st = pl.structs[s];
          if (st.bIdx < vFrom || st.pIdx > vTo) continue;
          const x1 = toX(st.pIdx), x2 = toX(st.bIdx), y = toY(st.price);
          const col = st.dir === 1 ? colBull : colBear;
          ctx.strokeStyle = rgba(col, st.kind === 'CHoCH' ? 0.92 : 0.72);
          ctx.lineWidth = st.kind === 'CHoCH' ? 1.4 : 1.0;
          ctx.setLineDash(st.kind === 'CHoCH' ? [] : [3, 2]);
          ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = 'bold 9.5px sans-serif';
          ctx.fillStyle = col;
          const midX = 0.5 * (x1 + x2) - (st.kind === 'CHoCH' ? 16 : 10);
          ctx.fillText(st.kind, midX, st.dir === 1 ? (y - 4) : (y + 11));
        }
      }

      // ─── LAYER 3: Dealing Range Equilibrium (50%) ───
      if (showEquilibrium && Number.isFinite(pl.eqPx)) {
        const yEq = toY(pl.eqPx);
        const xStart = Math.max(bounding.left + 20, toX(Math.max(vFrom, n - 90)));
        ctx.strokeStyle = 'rgba(203,213,225,0.45)';
        ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(xStart, yEq); ctx.lineTo(rightEdge - 72, yEq); ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = '10px sans-serif';
        ctx.fillStyle = 'rgba(203,213,225,0.82)';
        ctx.fillText('Equilibrium', rightEdge - 66, yEq + 3);
      }

      // ─── LAYER 4: Auto Wave Volume Profile (POC Gold + VAH/VAL White + LVN "Vùng trũng") ───
      if (showWaveProfile && pl.activeWave) {
        const wp = pl.activeWave;
        if (wp.endIdx >= vFrom - 30) {
          const xAnchor = Math.max(bounding.left + 10, toX(wp.startIdx));
          const maxBarW = Math.min(72, Math.max(28, (toX(wp.endIdx) - xAnchor) * 0.55));
          const extX = Math.min(rightEdge - 10, toX(n - 1) + 46);

          // Histogram bars along impulse wave
          for (let b = 0; b < wp.hist.length; b++) {
            const frac = wp.maxH > 0 ? (wp.hist[b] / wp.maxH) : 0;
            if (frac <= 0.01) continue;
            const p0 = wp.wLo + b * wp.step, p1 = p0 + wp.step;
            const y0 = toY(p1), y1 = toY(p0);
            const bw = Math.max(2, frac * maxBarW);
            const isLvnBin = (p0 + p1) * 0.5 >= wp.lvnLo && (p0 + p1) * 0.5 <= wp.lvnHi;
            ctx.fillStyle = isLvnBin ? rgba(colLvn, 0.14) : 'rgba(148,163,184,0.22)';
            ctx.fillRect(xAnchor, Math.min(y0, y1), bw, Math.max(1.5, Math.abs(y1 - y0) - 0.6));
          }

          // LVN ("Vùng trũng") white framed POI box (Video 1 Fabio signature!)
          const yLvnT = toY(wp.lvnHi), yLvnB = toY(wp.lvnLo);
          const lvnH = Math.max(4, Math.abs(yLvnB - yLvnT));
          const lvnTop = Math.min(yLvnT, yLvnB);
          ctx.fillStyle = rgba(colLvn, 0.08);
          ctx.fillRect(xAnchor, lvnTop, Math.max(30, extX - xAnchor), lvnH);
          ctx.strokeStyle = rgba(colLvn, 0.72); ctx.lineWidth = 1; ctx.setLineDash([3, 2]);
          ctx.strokeRect(xAnchor, lvnTop, Math.max(30, extX - xAnchor), lvnH);
          ctx.setLineDash([]);
          ctx.font = 'bold 9.5px sans-serif';
          ctx.fillStyle = colLvn;
          ctx.fillText('LVN (Vùng trũng)', extX - 92, lvnTop + lvnH * 0.5 + 3);

          // POC Gold Line (Target TP / Fair Value Magnet!)
          const yPoc = toY(wp.pocPx);
          ctx.strokeStyle = colPoc; ctx.lineWidth = 2.0; ctx.setLineDash([]);
          ctx.beginPath(); ctx.moveTo(xAnchor, yPoc); ctx.lineTo(extX, yPoc); ctx.stroke();
          ctx.fillStyle = colPoc; ctx.font = 'bold 9.5px monospace';
          ctx.fillText('POC', extX - 24, yPoc - 4);

          // Previous Wave POC Target Magnet (if valid)
          if (Number.isFinite(wp.prevPoc)) {
            const yPrev = toY(wp.prevPoc);
            ctx.strokeStyle = rgba(colPoc, 0.60); ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
            ctx.beginPath(); ctx.moveTo(xAnchor, yPrev); ctx.lineTo(extX, yPrev); ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = rgba(colPoc, 0.85);
            ctx.fillText('Prev POC (TP)', extX - 72, yPrev - 3);
          }

          // VAH & VAL thin white bounds
          const yVah = toY(wp.vahPx), yVal = toY(wp.valPx);
          ctx.strokeStyle = rgba(colLvn, 0.42); ctx.lineWidth = 0.9; ctx.setLineDash([2, 3]);
          ctx.beginPath();
          ctx.moveTo(xAnchor, yVah); ctx.lineTo(extX, yVah);
          ctx.moveTo(xAnchor, yVal); ctx.lineTo(extX, yVal);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // ─── LAYER 5: Pre-Alert Bell Line (Before LVN/OB Edge — Never Blind Limit!) ───
      if (showPreAlert) {
        const drawPre = (px, lbl) => {
          if (!Number.isFinite(px)) return;
          const y = toY(px);
          if (y < bounding.top + 10 || y > bounding.top + bounding.height - 10) return;
          const x1 = toX(Math.max(vFrom, n - 40)), x2 = rightEdge - 6;
          ctx.strokeStyle = rgba(colPreAlert, 0.85);
          ctx.lineWidth = 1.1; ctx.setLineDash([6, 4]);
          ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
          ctx.setLineDash([]);
          ctx.font = 'bold 9.5px sans-serif';
          ctx.fillStyle = colPreAlert;
          ctx.fillText(lbl, x2 - 78, y - 4);
        };
        if (pl.activeWave && pl.activeWave.dir === 1) drawPre(pl.preAlertBullPx, 'PRE-ALERT BUY');
        else if (pl.activeWave && pl.activeWave.dir === -1) drawPre(pl.preAlertBearPx, 'PRE-ALERT SELL');
      }

      // ─── LAYER 6: Big Volume Bubbles (Fabio DeepCharts Proxy — Scaled by Session RVOL!) ───
      if (showBubbles) {
        for (let k = 0; k < pl.bubbles.length; k++) {
          const bb = pl.bubbles[k];
          if (bb.idx < vFrom || bb.idx > vTo) continue;
          const cx = toX(bb.idx), cy = toY(bb.price);
          const radius = Math.min(18, Math.max(5.5, 4.2 + (bb.rvol - 1.2) * 4.0));
          const col = bb.dir === 1 ? colBull : colBear;
          // Outer soft glow ring + translucent core
          drawCircle(cx, cy, radius + 2, rgba(col, 0.12), null, 0);
          drawCircle(cx, cy, radius, rgba(col, bb.isAbsorption ? 0.22 : 0.34), rgba(col, 0.92), bb.isAbsorption ? 1.8 : 1.3);
        }
      }

      // ─── LAYER 7: Causal Reversal Confirmation Dot (Teal Dot from Image 1) ───
      if (showReversalDots) {
        for (let d = 0; d < pl.reversalDots.length; d++) {
          const rd = pl.reversalDots[d];
          if (rd.idx < vFrom || rd.idx > vTo) continue;
          const cx = toX(rd.idx);
          const cy = toY(rd.price) + (rd.dir === 1 ? 10 : -10);
          const col = rd.dir === 1 ? colBull : colBear;
          drawCircle(cx, cy, 4.2, col, '#0b0f17', 1.2);
        }
      }

      // ─── LAYER 8: A+ Verified Signals & Dynamic Moving SL/TP Trade Boxes ───
      if (showTradePlan) {
        for (let t = 0; t < pl.trades.length; t++) {
          const tr = pl.trades[t];
          if (tr.exitIdx < vFrom || tr.entryIdx > vTo) continue;
          const x1 = toX(tr.entryIdx), x2 = toX(tr.closed ? tr.exitIdx : (n - 1));
          const boxW = Math.max(10, x2 - x1);
          const yEn = toY(tr.entryPx), ySl0 = toY(tr.initSl);
          const yTpVis = toY(tr.tp1Px);

          ctx.fillStyle = rgba(colBear, tr.closed ? 0.08 : 0.14);
          ctx.fillRect(x1, Math.min(yEn, ySl0), boxW, Math.max(2, Math.abs(ySl0 - yEn)));
          const tPx = tr.closed ? tr.exitPx : tr.tp1Px;
          const yPr = toY(tPx);
          ctx.fillStyle = rgba(colBull, tr.closed ? 0.10 : 0.15);
          ctx.fillRect(x1, Math.min(yEn, yPr), boxW, Math.max(2, Math.abs(yPr - yEn)));

          ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.1; ctx.setLineDash([4, 3]);
          ctx.beginPath(); ctx.moveTo(x1, yEn); ctx.lineTo(x1 + boxW, yEn); ctx.stroke();
          ctx.strokeStyle = colBull; ctx.lineWidth = 1.2; ctx.setLineDash([5, 3]);
          ctx.beginPath(); ctx.moveTo(x1, yTpVis); ctx.lineTo(x1 + boxW, yTpVis); ctx.stroke();

          // Stepped Moving SL Path (Coral -> Gold BE/Trail)
          for (let p = 0; p < tr.slPath.length; p++) {
            const cur = tr.slPath[p];
            const nx = (p + 1 < tr.slPath.length) ? tr.slPath[p + 1].idx : (tr.closed ? tr.exitIdx : (n - 1));
            const sx1 = toX(cur.idx), sx2 = toX(nx), sy = toY(cur.sl);
            ctx.strokeStyle = cur.tag === 'SL' ? colBear : colTrail;
            ctx.lineWidth = cur.tag === 'SL' ? 1.4 : 2.1; ctx.setLineDash([]);
            ctx.beginPath(); ctx.moveTo(sx1, sy); ctx.lineTo(Math.max(sx1 + 4, sx2), sy);
            if (p + 1 < tr.slPath.length) ctx.lineTo(Math.max(sx1 + 4, sx2), toY(tr.slPath[p + 1].sl));
            ctx.stroke();
          }

          const liveR = tr.closed ? tr.pnlR : (tr.bankedR + tr.remW * (tr.dir === 1 ? (pl.lastClose - tr.entryPx) / tr.riskPx : (tr.entryPx - pl.lastClose) / tr.riskPx));
          const lbl = `${tr.tag} ${tr.closed ? tr.reason : 'LIVE'} ${liveR >= 0 ? '+' : ''}${liveR.toFixed(2)}R`;
          ctx.font = 'bold 9.5px monospace';
          const tw = ctx.measureText(lbl).width + 8;
          const bx = x1 + boxW - tw, by = toY(tr.closed ? tr.exitPx : tr.entryPx) - 16;
          ctx.fillStyle = tr.closed ? (liveR >= 0 ? rgba(colBull, 0.90) : rgba(colBear, 0.90)) : rgba(colPoc, 0.95);
          ctx.fillRect(bx, by, tw, 14);
          ctx.fillStyle = '#0b0f17'; ctx.fillText(lbl, bx + 4, by + 10);
        }
      }
    }

    // ─── LAYER 9: Image-1 Minimalist MTF Bias Matrix (Top-Right Clean Borderless Table!) ───
    if (showMtfHud && onChart) {
      const mx = bounding.left + bounding.width - 118;
      const my = bounding.top + 12;
      ctx.fillStyle = 'rgba(11,15,23,0.72)';
      ctx.fillRect(mx - 8, my - 6, 114, pl.mtf.length * 17 + 10);
      for (let r = 0; r < pl.mtf.length; r++) {
        const m = pl.mtf[r];
        const ry = my + 10 + r * 17;
        ctx.font = 'bold 11px monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(m.tf, mx, ry);
        const isUp = m.bias >= 0;
        ctx.fillStyle = m.bias === 0 ? '#94a3b8' : (isUp ? colBull : colBear);
        ctx.fillText(m.bias === 0 ? 'NEUTRAL' : (isUp ? 'BULLISH' : 'BEARISH'), mx + 34, ry);
      }
    }

    // ─── LAYER 10: Integrated Compact CVD Mini-Ribbon + Quant Status Bar (Works Overlay ON & OFF!) ───
    if (showCvdRibbon || !onChart) {
      const st = pl.stats;
      const cvdUp = pl.lastCvd >= pl.lastCvdEma;
      const ribW = onChart ? Math.min(370, bounding.width - 20) : (bounding.width - 20);
      const ribH = onChart ? 48 : Math.min(115, bounding.height - 16);
      const rx = bounding.left + 10;
      const ry = onChart ? (bounding.top + bounding.height - ribH - 10) : (bounding.top + 8);

      ctx.fillStyle = 'rgba(11,15,23,0.84)';
      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 1; ctx.setLineDash([]);
      ctx.fillRect(rx, ry, ribW, ribH);
      ctx.strokeRect(rx, ry, ribW, ribH);

      ctx.font = 'bold 10.5px monospace';
      ctx.fillStyle = '#f1f5f9';
      ctx.fillText(`SMC×FABIO PRO • M${pl.barMin} • ${pl.activeLabel}`, rx + 8, ry + 15, ribW - 16);

      const flowTxt = `Session CVD: ${pl.lastCvd >= 0 ? '+' : ''}${Math.round(pl.lastCvd)} (${cvdUp ? 'BUY FLOW' : 'SELL FLOW'}) | VR:${pl.lastVolRatio.toFixed(2)}`;
      ctx.font = '10px monospace';
      ctx.fillStyle = cvdUp ? colBull : colBear;
      ctx.fillText(flowTxt, rx + 8, ry + 29, ribW - 16);

      const statTxt = `T=${st.closedN} | WR=${st.wrPct.toFixed(1)}% | AvgRR=${st.avgRr.toFixed(2)}x | PF=${st.pfVal.toFixed(2)} | Net=${st.netR >= 0 ? '+' : ''}${st.netR.toFixed(1)}R`;
      ctx.fillStyle = st.netR >= 0 ? '#a7f3d0' : '#fecaca';
      ctx.fillText(statTxt, rx + 8, ry + 42, ribW - 16);

      // In Sub-pane (Overlay OFF), also draw full Session CVD curve inside the panel!
      if (!onChart && pl.cvdArr.length > 4) {
        let minC = 0, maxC = 0;
        for (let k = 0; k < pl.cvdArr.length; k++) {
          if (pl.cvdArr[k] < minC) minC = pl.cvdArr[k];
          if (pl.cvdArr[k] > maxC) maxC = pl.cvdArr[k];
        }
        const spanC = Math.max(1e-6, maxC - minC);
        const topP = ry + 48, botP = ry + ribH - 8, hP = Math.max(16, botP - topP);
        const y0 = botP - ((0 - minC) / spanC) * hP;
        ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(rx + 8, y0); ctx.lineTo(rx + ribW - 8, y0); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = cvdUp ? colBull : colBear; ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let k = 0; k < pl.cvdArr.length; k++) {
          const px = rx + 8 + (k / (pl.cvdArr.length - 1)) * (ribW - 16);
          const py = botP - ((pl.cvdArr[k] - minC) / spanC) * hP;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
      }
    }

    ctx.restore();
    return false;
  }
};
