// Apex v8.5 Smart Toxic-Guarded Suite — XAUUSD Indicator & Backtester (1:1 Parity with MQL5 v8)
// Editor Settings: Overlay = ON (main chart) or OFF (sub-pane), Precision = Auto
// Alert Telegram/MT5: Chon dieu kien "Cat len -> Gia" tren figure "Buy Signal" hoac "Sell Signal"
return {
  figures: [
    { key: 'buySig',  title: 'Buy Signal',  type: 'line', styles: () => ({ style: 'stroke', color: 'rgba(0,0,0,0)', size: 0 }) },
    { key: 'sellSig', title: 'Sell Signal', type: 'line', styles: () => ({ style: 'stroke', color: 'rgba(0,0,0,0)', size: 0 }) }
  ],

  calc(dataList, indicator) {
    const n = dataList ? dataList.length : 0;
    const res = new Array(n);
    if (n === 0) return res;
    for (let i = 0; i < n; i++) res[i] = { buySig: dataList[i].close * 0.9999, sellSig: dataList[i].close * 0.9999 };

    const inp = indicator.extendData?.inputs || {};
    const useD1Macro  = Boolean(inp.useD1Macro ?? true);
    const useH1Bias   = Boolean(inp.useH1Bias ?? false);
    const enableAdrGuard = Boolean(inp.enableAdrGuard ?? true);
    const maxAdrUsed = Number(inp.maxAdrUsed ?? 1.35);
    const enableVolGuard = Boolean(inp.enableVolGuard ?? true);
    const maxBarSpike = Number(inp.maxBarSpike ?? 2.5);
    const exitMode    = inp.exitMode || 'Chandelier 2.5x 15R';
    const slAtrPad    = Number(inp.slAtrPad ?? 0.35);
    const minSlAtr    = Number(inp.minSlAtr ?? 0.75);
    const spreadUnits = Number(inp.spreadUnits ?? 0.22);
    const accountSize = Number(inp.accountSize ?? 10000);
    const riskPct     = Number(inp.riskPct ?? 0.5);

    const onPa4  = Boolean(inp.usePa4Engulf ?? false);
    const onPa10 = Boolean(inp.usePa10Nr7 ?? false);
    const onPa9  = Boolean(inp.usePa9R12 ?? false);
    const onPa6  = Boolean(inp.usePa6Mom6 ?? false);
    const onPa2  = Boolean(inp.usePa2AsianOrb ?? false);
    const onPa7  = Boolean(inp.usePa7Inside ?? false);
    const onPa8  = Boolean(inp.usePa8Vwap ?? false);
    const onV7   = Boolean(inp.useV7Mom ?? false);
    const onV4   = Boolean(inp.useV4Absorb ?? false);

    const unitSize = 1.0;
    const unitShort = 'g';
    const halfSp = spreadUnits * unitSize * 0.5;

    const tr = new Array(n), cl = new Array(n), bd = new Array(n), rg = new Array(n);
    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const pc = i > 0 ? dataList[i - 1].close : b.open;
      tr[i] = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
      cl[i] = b.close; bd[i] = Math.abs(b.close - b.open); rg[i] = Math.max(1e-8, b.high - b.low);
    }
    const atr = bv.ma(tr, 14, 'RMA');
    const e9  = bv.ma(cl, 9,  'EMA');
    const e20 = bv.ma(cl, 20, 'EMA');
    const e50 = bv.ma(cl, 50, 'EMA');
    const ab  = bv.ma(bd, 14, 'SMA');
    const atrSma50 = bv.ma(atr, 50, 'SMA');

    const vwap = new Array(n), rvol = new Array(n), asHiArr = new Array(n), asLoArr = new Array(n);
    const slotHist = {};
    let cpv = 0, cv = 0, lastDay = -1, curAsHi = -1e18, curAsLo = 1e18, hasAsian = false;
    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const sec = Math.floor(b.timestamp / 1000);
      const dk = Math.floor(sec / 86400);
      const uhr = Math.floor((sec % 86400) / 3600);
      if (dk !== lastDay) { lastDay = dk; cpv = 0; cv = 0; curAsHi = -1e18; curAsLo = 1e18; hasAsian = false; }
      const v = Math.max(1, Number(b.volume || 1));
      cpv += ((b.high + b.low + b.close) / 3) * v; cv += v; vwap[i] = cpv / cv;

      if (uhr < 6) { if (b.high > curAsHi) curAsHi = b.high; if (b.low < curAsLo) curAsLo = b.low; hasAsian = true; }
      else if (hasAsian) { asHiArr[i] = curAsHi; asLoArr[i] = curAsLo; }

      const sl = Math.floor((sec % 86400) / 60);
      let q = slotHist[sl];
      if (!q) { slotHist[sl] = [v]; rvol[i] = 1.0; }
      else {
        if (q.length >= 3) { let s = 0; for (let k = 0; k < q.length; k++) s += q[k]; rvol[i] = v / (s / q.length); }
        else rvol[i] = 1.0;
        q.push(v); if (q.length > 12) q.shift();
      }
    }

    const barMs = bv.detectBarMs(dataList) || 600000;
    const h4Bias = barMs < 14400000 ? bv.security({ symbol: '', timeframe: '4h', lookahead: false, calcBarsCount: 160 }, (bars) => {
      const m = bars.length, cA = new Array(m), oA = new Array(m);
      for (let j = 0; j < m; j++) cA[j] = bars[j].close;
      const a20 = bv.ma(cA, 20, 'EMA'), a50 = bv.ma(cA, 50, 'EMA');
      for (let j = 0; j < m; j++) oA[j] = (a20[j] > a50[j] && cA[j] > a50[j]) ? 1 : (a20[j] < a50[j] && cA[j] < a50[j]) ? -1 : 0;
      return oA;
    }) : null;

    const h1Bias = barMs < 3600000 ? bv.security({ symbol: '', timeframe: '1h', lookahead: false, calcBarsCount: 160 }, (bars) => {
      const m = bars.length, cA = new Array(m), oA = new Array(m);
      for (let j = 0; j < m; j++) cA[j] = bars[j].close;
      const a20 = bv.ma(cA, 20, 'EMA'), a50 = bv.ma(cA, 50, 'EMA');
      for (let j = 0; j < m; j++) oA[j] = (a20[j] > a50[j] && cA[j] > a50[j]) ? 1 : (a20[j] < a50[j] && cA[j] < a50[j]) ? -1 : 0;
      return oA;
    }) : null;

    const d1Bias = barMs < 86400000 ? bv.security({ symbol: '', timeframe: '1d', lookahead: false, calcBarsCount: 120 }, (bars) => {
      const m = bars.length, cA = new Array(m), oA = new Array(m);
      for (let j = 0; j < m; j++) cA[j] = bars[j].close;
      const a10 = bv.ma(cA, 10, 'EMA'), a20 = bv.ma(cA, 20, 'EMA');
      for (let j = 0; j < m; j++) oA[j] = (a10[j] > a20[j] && cA[j] > a20[j]) ? 1 : (a10[j] < a20[j] && cA[j] < a20[j]) ? -1 : 0;
      return oA;
    }) : null;

    const isPart  = exitMode === 'Partial 50% + Chand 15R';
    const isChand = exitMode.indexOf('Chandelier') === 0 || isPart;
    const hardCap = isChand ? 15.0 : (exitMode === 'Auto BE 1:3.5' ? 3.5 : 2.5);
    const chMult  = (exitMode === 'Chandelier 2.0x 15R') ? 2.0 : (isPart ? 2.2 : 2.5);
    const beMult  = isPart ? 1.5 : (isChand ? 1.0 : (hardCap * 0.5));

    const trades = [];
    let busyUntil = -1, lastEntry = -999;

    for (let i = 60; i < n - 1; i++) {
      if (i <= busyUntil || (i - lastEntry) < 2) continue;
      const b = dataList[i], pb = dataList[i - 1], p2b = dataList[i - 2], a = atr[i];
      if (!Number.isFinite(a) || a <= 1e-8) continue;

      const sec = Math.floor(b.timestamp / 1000);
      const uhr = Math.floor((sec % 86400) / 3600);
      const umin = Math.floor((sec % 3600) / 60);
      if ((uhr === 21 && umin >= 55) || (uhr === 22 && umin <= 15)) continue;
      if (enableVolGuard && (rg[i] / a) > maxBarSpike) continue;

      const h4b = h4Bias ? (h4Bias[i] || 0) : ((e20[i] > e50[i] && b.close > e50[i]) ? 1 : (e20[i] < e50[i] && b.close < e50[i]) ? -1 : 0);
      if (h4b === 0) continue;
      const h1b = h1Bias ? (h1Bias[i] || 0) : h4b;
      const d1b = d1Bias ? (d1Bias[i] || 0) : h4b;

      const bullB = b.close > b.open, bearB = b.close < b.open;
      const br = bd[i] / rg[i], clv = (b.close - b.low) / rg[i];
      const deltaProxy = (b.close - b.open) / rg[i], rv = rvol[i] || 1.0;

      let dir = 0, anc = 0, tag = '';

      if (onPa4 && dir === 0) {
        if (h4b === 1 && pb.close < pb.open && bullB && b.close >= pb.open && bd[i] >= bd[i - 1] * 0.95 && Math.min(b.low, pb.low) <= e20[i] + a * 0.25 && b.close > e50[i] && br >= 0.55) { dir = 1; anc = Math.min(b.low, pb.low); tag = 'PA4-EngulfPB'; }
        else if (h4b === -1 && pb.close > pb.open && bearB && b.close <= pb.open && bd[i] >= bd[i - 1] * 0.95 && Math.max(b.high, pb.high) >= e20[i] - a * 0.25 && b.close < e50[i] && br >= 0.55) { dir = -1; anc = Math.max(b.high, pb.high); tag = 'PA4-EngulfPB'; }
      }
      if (onPa10 && dir === 0) {
        let m6 = 1e18; for (let k = i - 7; k <= i - 2; k++) if (rg[k] < m6) m6 = rg[k];
        if (rg[i - 1] <= m6 && br >= 0.60 && bd[i] >= ab[i] * 1.05) {
          if (h4b === 1 && b.close > pb.high && bullB && b.close > e20[i]) { dir = 1; anc = Math.min(b.low, pb.low); tag = 'PA10-NR7'; }
          else if (h4b === -1 && b.close < pb.low && bearB && b.close < e20[i]) { dir = -1; anc = Math.max(b.high, pb.high); tag = 'PA10-NR7'; }
        }
      }
      if (onPa9 && dir === 0 && uhr >= 6 && uhr <= 16) {
        let r12h = -1e18, r12l = 1e18;
        for (let k = i - 12; k <= i - 1; k++) { if (dataList[k].high > r12h) r12h = dataList[k].high; if (dataList[k].low < r12l) r12l = dataList[k].low; }
        if (h4b === 1 && b.close > r12h && pb.close <= r12h && bullB && br >= 0.60 && bd[i] >= ab[i] * 1.10) { dir = 1; anc = Math.min(b.low, pb.low); tag = 'PA9-R12Brk'; }
        else if (h4b === -1 && b.close < r12l && pb.close >= r12l && bearB && br >= 0.60 && bd[i] >= ab[i] * 1.10) { dir = -1; anc = Math.max(b.high, pb.high); tag = 'PA9-R12Brk'; }
      }
      if (onPa6 && dir === 0) {
        let r6h = -1e18, r6l = 1e18;
        for (let k = i - 6; k <= i - 1; k++) { if (dataList[k].high > r6h) r6h = dataList[k].high; if (dataList[k].low < r6l) r6l = dataList[k].low; }
        if (h4b === 1 && b.close > e20[i] && e9[i] > e20[i] && b.close > r6h && pb.close <= r6h && bullB && clv >= 0.72 && bd[i] >= ab[i] * 1.05) { dir = 1; anc = Math.min(b.low, pb.low); tag = 'PA6-Mom6'; }
        else if (h4b === -1 && b.close < e20[i] && e9[i] < e20[i] && b.close < r6l && pb.close >= r6l && bearB && clv <= 0.28 && bd[i] >= ab[i] * 1.05) { dir = -1; anc = Math.max(b.high, pb.high); tag = 'PA6-Mom6'; }
      }
      if (onPa2 && dir === 0 && uhr >= 7 && uhr <= 16 && Number.isFinite(asHiArr[i])) {
        if (h4b === 1 && b.close > asHiArr[i] && pb.close <= asHiArr[i] && bullB && br >= 0.55) { dir = 1; anc = Math.min(b.low, pb.low); tag = 'PA2-AsiaORB'; }
        else if (h4b === -1 && b.close < asLoArr[i] && pb.close >= asLoArr[i] && bearB && br >= 0.55) { dir = -1; anc = Math.max(b.high, pb.high); tag = 'PA2-AsiaORB'; }
      }
      if (onPa7 && dir === 0) {
        const ins = pb.high <= p2b.high && pb.low >= p2b.low;
        if (h4b === 1 && ins && b.close > pb.high && b.close > e20[i] && bullB && br >= 0.58) { dir = 1; anc = Math.min(b.low, pb.low); tag = 'PA7-Inside'; }
        else if (h4b === -1 && ins && b.close < pb.low && b.close < e20[i] && bearB && br >= 0.58) { dir = -1; anc = Math.max(b.high, pb.high); tag = 'PA7-Inside'; }
      }
      if (onPa8 && dir === 0 && uhr >= 1 && uhr <= 19) {
        if (h4b === 1 && pb.close > vwap[i - 1] && b.low <= vwap[i] + a * 0.12 && b.close > vwap[i] && bullB && br >= 0.45) { dir = 1; anc = Math.min(b.low, vwap[i] - a * 0.20); tag = 'PA8-VWAP'; }
        else if (h4b === -1 && pb.close < vwap[i - 1] && b.high >= vwap[i] - a * 0.12 && b.close < vwap[i] && bearB && br >= 0.45) { dir = -1; anc = Math.max(b.high, vwap[i] + a * 0.20); tag = 'PA8-VWAP'; }
      }
      if (onV7 && dir === 0) {
        let r6h = -1e18, r6l = 1e18;
        for (let k = i - 6; k <= i - 1; k++) { if (dataList[k].high > r6h) r6h = dataList[k].high; if (dataList[k].low < r6l) r6l = dataList[k].low; }
        if (h4b === 1 && b.close > e20[i] && e9[i] > e20[i] && b.close > r6h && pb.close <= r6h && bullB && clv >= 0.72 && rv >= 1.25 && deltaProxy >= 0.35) { dir = 1; anc = Math.min(b.low, pb.low); tag = 'V7-MomDelta'; }
        else if (h4b === -1 && b.close < e20[i] && e9[i] < e20[i] && b.close < r6l && pb.close >= r6l && bearB && clv <= 0.28 && rv >= 1.25 && deltaProxy <= -0.35) { dir = -1; anc = Math.max(b.high, pb.high); tag = 'V7-MomDelta'; }
      }
      if (onV4 && dir === 0) {
        if (h4b === 1 && b.low < pb.low && b.low <= Math.max(e20[i], vwap[i]) + a * 0.25 && b.close > e50[i] && bullB && br >= 0.45 && deltaProxy >= 0.30) { dir = 1; anc = Math.min(b.low, pb.low); tag = 'V4-AbsorbPB'; }
        else if (h4b === -1 && b.high > pb.high && b.high >= Math.min(e20[i], vwap[i]) - a * 0.25 && b.close < e50[i] && bearB && br >= 0.45 && deltaProxy <= -0.30) { dir = -1; anc = Math.max(b.high, pb.high); tag = 'V4-AbsorbPB'; }
      }

      if (dir === 0) continue;
      if (useD1Macro && dir !== d1b) continue;
      if (useH1Bias && dir !== h1b) continue;

      const isB = dir === 1;
      const fillBase = dataList[i + 1].open;
      const entryP = isB ? (fillBase + halfSp) : (fillBase - halfSp);
      if ((isB && entryP <= anc) || (!isB && entryP >= anc)) continue;

      let slP = isB ? (anc - a * slAtrPad) : (anc + a * slAtrPad);
      if (Math.abs(entryP - slP) < a * minSlAtr) slP = isB ? (entryP - a * minSlAtr) : (entryP + a * minSlAtr);
      const risk = Math.abs(entryP - slP);
      if (risk <= a * 0.25) continue;

      if (isB) res[i].buySig = b.close * 1.0001;
      else     res[i].sellSig = b.close * 1.0001;

      const tpP = isB ? (entryP + risk * hardCap) : (entryP - risk * hardCap);
      const trP = isB ? (entryP + risk * beMult)  : (entryP - risk * beMult);
      let curSl = slP, hitS1 = false, bestE = entryP, exIdx = Math.min(n - 1, i + 260), pnlR = null, status = 'OPEN';

      for (let k = i + 1; k <= exIdx; k++) {
        const fb = dataList[k];
        const tSl = isB ? (fb.low - halfSp <= curSl) : (fb.high + halfSp >= curSl);
        const tTp = isB ? (fb.high - halfSp >= tpP)  : (fb.low + halfSp <= tpP);
        const cBe = isB ? (fb.close - halfSp <= entryP) : (fb.close + halfSp >= entryP);
        if (!hitS1) {
          const tTr = isB ? (fb.high - halfSp >= trP) : (fb.low + halfSp <= trP);
          if (tSl) { pnlR = -1.0; exIdx = k; status = 'LOSS'; break; }
          else if (tTp) { pnlR = isPart ? (0.5 * beMult + 0.5 * hardCap) : hardCap; exIdx = k; status = 'WIN'; break; }
          else if (tTr) {
            if (cBe) { pnlR = isPart ? (0.5 * beMult) : 0.0; exIdx = k; status = isPart ? 'PARTIAL' : 'BE'; break; }
            hitS1 = true; curSl = entryP; bestE = isB ? Math.max(bestE, fb.high) : Math.min(bestE, fb.low);
          }
        } else {
          if (tSl) { const rr = isB ? ((curSl - entryP) / risk) : ((entryP - curSl) / risk); pnlR = isPart ? (0.5 * beMult + 0.5 * rr) : rr; exIdx = k; status = pnlR > 0 ? 'TRAIL' : 'BE'; break; }
          else if (tTp) { pnlR = isPart ? (0.5 * beMult + 0.5 * hardCap) : hardCap; exIdx = k; status = 'WIN'; break; }
          if (isChand) {
            if (isB) { if (fb.high > bestE) bestE = fb.high; const cd = bestE - atr[k] * chMult; if (cd > curSl) curSl = cd; }
            else     { if (fb.low < bestE) bestE = fb.low; const cd = bestE + atr[k] * chMult; if (cd < curSl) curSl = cd; }
          }
        }
      }
      if (pnlR === null) {
        const lb = dataList[exIdx];
        const exP = isB ? (lb.close - halfSp) : (lb.close + halfSp);
        const rr = Math.max(-1.0, Math.min(hardCap, isB ? ((exP - entryP) / risk) : ((entryP - exP) / risk)));
        pnlR = (isPart && hitS1) ? (0.5 * beMult + 0.5 * rr) : rr;
        status = 'MTM';
      }

      busyUntil = exIdx; lastEntry = i;
      trades.push({ from: i, to: exIdx, isB, entry: entryP, sl: slP, tp: tpP, tag, status, pnlR, pnlU: pnlR * (risk / unitSize) });
    }

    let bal = accountSize, pk = accountSize, mdd = 0, wins = 0, gw = 0, gl = 0, netU = 0;
    const eq = [0];
    for (let i = 0; i < trades.length; i++) {
      const tr = trades[i]; netU += tr.pnlU;
      if (tr.pnlR > 0) { wins++; gw += tr.pnlR; } else if (tr.pnlR < 0) gl += Math.abs(tr.pnlR);
      bal *= (1 + (riskPct / 100) * tr.pnlR);
      if (bal > pk) pk = bal;
      const dd = (pk - bal) / pk * 100; if (dd > mdd) mdd = dd;
      eq.push((bal / accountSize - 1) * 100);
    }
    const tot = trades.length;
    indicator._v8State = {
      n, vwap, trades: trades.slice(-30), unitShort,
      tot, wr: tot > 0 ? (wins / tot) * 100 : 0,
      pf: gl > 1e-6 ? Math.min(9.99, gw / gl) : (gw > 0 ? 9.99 : 0),
      retPct: (bal / accountSize - 1) * 100, netU, mdd, eq: eq.slice(-80)
    };
    return res;
  },

  draw(args) {
    const { ctx, indicator } = args;
    const st = indicator._v8State;
    if (!st || !ctx) return false;
    const inp = indicator.extendData?.inputs || {};
    const bullCol = inp.bullColor || '#00e676', bearCol = inp.bearColor || '#ff5252', vwapCol = inp.vwapColor || '#ffd600';
    const { left, top, width, height, bottom } = bv.bounds(args);
    if (width < 120 || height < 60) return false;

    const drawDash = (x, y, w, h) => {
      ctx.fillStyle = 'rgba(11,18,32,0.92)'; ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.lineWidth = 1;
      ctx.fillRect(x, y, w, h); ctx.strokeRect(x, y, w, h);
      ctx.font = bv.font(args, { size: 10, weight: 'bold' }).css;
      ctx.fillStyle = '#ffd600'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText('APEX v8 ULTRA-ALPHA • XAUUSD • ' + st.tot + 'T', x + 8, y + 14);
      ctx.fillStyle = st.retPct >= 0 ? bullCol : bearCol;
      ctx.fillText((st.retPct >= 0 ? '+' : '') + st.retPct.toFixed(1) + '% (' + (st.netU >= 0 ? '+' : '') + st.netU.toFixed(1) + st.unitShort + ') | PF ' + st.pf.toFixed(2) + ' | WR ' + st.wr.toFixed(0) + '% | DD -' + st.mdd.toFixed(1) + '%', x + 8, y + 32);
      if (st.eq.length >= 2 && w > 220) {
        const ex = x + w - 130, ey = y + 6, ew = 122, eh = h - 12;
        let mn = 0, mx = 0; for (let i = 0; i < st.eq.length; i++) { if (st.eq[i] < mn) mn = st.eq[i]; if (st.eq[i] > mx) mx = st.eq[i]; }
        const sp = Math.max(1e-4, mx - mn);
        ctx.beginPath();
        for (let i = 0; i < st.eq.length; i++) {
          const px = ex + (i / (st.eq.length - 1)) * ew, py = ey + eh - ((st.eq[i] - mn) / sp) * eh;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = st.retPct >= 0 ? bullCol : bearCol; ctx.lineWidth = 1.6; ctx.stroke();
      }
    };

    ctx.save(); ctx.setLineDash([]);
    if (args.onChart === false) {
      indicator._hasSubPane = true;
      if (typeof bv.forceOverlay === 'function') bv.forceOverlay(args);
      if (inp.showDashboard ?? true) drawDash(left + 4, top + 4, width - 8, Math.min(height - 8, 56));
      ctx.restore(); return false;
    }

    const { from: visFrom, to: visTo } = bv.visible(args);
    if (inp.showVwap ?? true) {
      ctx.beginPath(); let started = false;
      for (let i = Math.max(0, visFrom); i <= Math.min(st.n - 1, visTo); i++) {
        const x = bv.xOfIndex(args, i), y = bv.yOfPrice(args, st.vwap[i]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = vwapCol; ctx.lineWidth = 1.3; ctx.stroke();
    }
    if (inp.showRrBoxes ?? true) {
      for (let i = 0; i < st.trades.length; i++) {
        const tr = st.trades[i];
        if (tr.to < visFrom || tr.from > visTo) continue;
        bv.box(args, { fromIndex: tr.from, toIndex: tr.to, top: tr.isB ? tr.tp : tr.entry, bottom: tr.isB ? tr.entry : tr.tp, color: bullCol, fillOpacity: 0.08, borderOpacity: 0.45, under: true, forceOverlay: true });
        bv.box(args, { fromIndex: tr.from, toIndex: tr.to, top: tr.isB ? tr.entry : tr.sl, bottom: tr.isB ? tr.sl : tr.entry, color: bearCol, fillOpacity: 0.08, borderOpacity: 0.45, under: true, forceOverlay: true });
        bv.label(args, { index: tr.from, price: tr.entry, text: tr.tag + ' ' + tr.status + ' ' + (tr.pnlR >= 0 ? '+' : '') + tr.pnlR.toFixed(1) + 'R', color: '#fff', background: tr.pnlR >= 0 ? '#059669' : '#dc2626', size: 9, weight: 'bold', align: 'left', baseline: 'middle', forceOverlay: true });
      }
    }
    if ((inp.showDashboard ?? true) && !indicator._hasSubPane) {
      drawDash(left + 6, bottom - 54, Math.min(width - 12, 460), 48);
    }
    ctx.restore();
    return false;
  }
};
