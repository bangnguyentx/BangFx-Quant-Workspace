// NAS100 Evening VN Structural Zones (08:30-12:00 NY | 19:30 DST / 20:30 STD VN)
// BangFx Quant Lab — Pure Structural Levels & Zones (ZERO Buy/Sell Arrows!)
// Editor Settings: Overlay = ON (main chart) or OFF (sub-pane HUD), Precision = Auto
return {
  figures: [],

  calc(dataList, indicator) {
    const n = dataList ? dataList.length : 0;
    const res = new Array(n);
    if (n === 0) return res;
    for (let i = 0; i < n; i++) res[i] = {};

    const inp = indicator.extendData?.inputs || {};
    const keepDays     = Math.max(1, Math.min(15, Number(inp.keepDays ?? 5)));
    const showMacroBox = Boolean(inp.showMacroBox ?? true);
    const showVwap0830 = Boolean(inp.showVwap0830 ?? true);
    const showOnHL     = Boolean(inp.showOnHL ?? true);
    const showOr5Box   = Boolean(inp.showOr5Box ?? true);
    const showPdVaPdc  = Boolean(inp.showPdVaPdc ?? true);
    const showFreshFvg = Boolean(inp.showFreshFvg ?? true);
    const showAdrRails = Boolean(inp.showAdrRails ?? true);

    const NY_TZ = 'America/New_York';
    const tr = new Array(n);
    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const pc = i > 0 ? dataList[i - 1].close : b.open;
      tr[i] = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
    }
    const atr = bv.ma(tr, 14, 'RMA');

    // Daily ADR(14) via closed D1 security (lookahead: false)
    const barMs = bv.detectBarMs(dataList) || 300000;
    const d1AdrSeries = barMs < 86400000 ? bv.security({ symbol: '', timeframe: '1d', lookahead: false, calcBarsCount: 60 }, (bars) => {
      const m = bars.length;
      const rng = new Array(m);
      for (let j = 0; j < m; j++) rng[j] = bars[j].high - bars[j].low;
      return bv.ma(rng, 14, 'SMA');
    }) : null;

    const vwMean = new Array(n);
    const vwUp1  = new Array(n);
    const vwDn1  = new Array(n);
    const sessions = [];
    const freshFvgs = [];

    let curDayKey = -1;
    let curDayOpen = NaN, curDayHi = -1e18, curDayLo = 1e18, curRthClose = NaN;
    let curPostHi = -1e18, curPostLo = 1e18;
    let curDayPV = 0, curDayP2V = 0, curDayV = 0;

    let prevPdc = NaN, prevPoc = NaN, prevVah = NaN, prevVal = NaN;
    let prevPostHi = -1e18, prevPostLo = 1e18;

    let onh = -1e18, onl = 1e18;
    let curSess = null;
    let vwActive = false, vwPV = 0, vwP2V = 0, vwV = 0;
    let lastMeta = { isDst: true, nyMod: 0, nyDow: 1, adr14: 300, onr: 0, dayRng: 0, gapPts: 0, vwNow: NaN, close: dataList[n - 1].close };

    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const tp = bv.tzParts(b.timestamp, NY_TZ);
      if (!tp) continue;
      const dk = tp.year * 10000 + tp.month * 100 + tp.dayofmonth;
      const nm = tp.minuteOfDay;
      const dow = tp.dayofweek; // 1=Sun, 2=Mon..6=Fri, 7=Sat

      const utcSec = Math.floor(b.timestamp / 1000);
      const utcHr  = Math.floor((utcSec % 86400 + 86400) % 86400 / 3600);
      const isDst  = ((utcHr - tp.hour + 24) % 24) === 4;

      const adr14 = (d1AdrSeries && Number.isFinite(d1AdrSeries[i]) && d1AdrSeries[i] > 10) ? d1AdrSeries[i] : Math.max(150, (atr[i] || 15) * 18);

      if (dk !== curDayKey) {
        if (curDayKey !== -1 && curDayV > 0) {
          prevPdc = Number.isFinite(curRthClose) ? curRthClose : dataList[i - 1].close;
          const dm = curDayPV / curDayV;
          const dv = Math.max(0, (curDayP2V / curDayV) - dm * dm);
          const ds = Math.sqrt(dv);
          prevPoc = dm;
          prevVah = Math.min(curDayHi, dm + ds);
          prevVal = Math.max(curDayLo, dm - ds);
          prevPostHi = curPostHi;
          prevPostLo = curPostLo;
        }
        curDayKey = dk;
        curDayOpen = b.open; curDayHi = b.high; curDayLo = b.low; curRthClose = NaN;
        curPostHi = -1e18; curPostLo = 1e18;
        curDayPV = 0; curDayP2V = 0; curDayV = 0;
        onh = prevPostHi > -1e17 ? Math.max(b.high, prevPostHi) : b.high;
        onl = prevPostLo <  1e17 ? Math.min(b.low,  prevPostLo) : b.low;
        curSess = null;
        vwActive = false; vwPV = 0; vwP2V = 0; vwV = 0;
      } else {
        if (b.high > curDayHi) curDayHi = b.high;
        if (b.low  < curDayLo) curDayLo = b.low;
      }

      const pxTp = (b.high + b.low + b.close) / 3.0;
      const vv   = Math.max(1.0, Number(b.volume || 1));
      curDayPV  += pxTp * vv;
      curDayP2V += pxTp * pxTp * vv;
      curDayV   += vv;

      if (nm >= 570 && nm < 960) curRthClose = b.close;
      if (nm >= 960) {
        if (b.high > curPostHi) curPostHi = b.high;
        if (b.low  < curPostLo) curPostLo = b.low;
      }
      if (nm < 510) {
        if (b.high > onh) onh = b.high;
        if (b.low  < onl) onl = b.low;
      }

      const inPrime = (nm >= 510 && nm < 720);
      if (inPrime && !curSess) {
        curSess = {
          dk, fromIdx: i, toIdx: i,
          macHi: b.high, macLo: b.low,
          or5From: -1, or5Hi: NaN, or5Lo: NaN, cashOpen: NaN,
          onh: onh > -1e17 ? onh : b.high, onl: onl < 1e17 ? onl : b.low,
          pdVah: prevVah, pdPoc: prevPoc, pdVal: prevVal, pdc: prevPdc,
          dayOpen: curDayOpen, adr14
        };
        sessions.push(curSess);
        if (sessions.length > keepDays) sessions.shift();

        vwActive = true;
        vwPV = pxTp * vv; vwP2V = pxTp * pxTp * vv; vwV = vv;
      } else if (vwActive && nm >= 510 && nm < 960) {
        vwPV += pxTp * vv; vwP2V += pxTp * pxTp * vv; vwV += vv;
      }

      if (inPrime && curSess) {
        curSess.toIdx = i;
        if (nm < 570) {
          if (b.high > curSess.macHi) curSess.macHi = b.high;
          if (b.low  < curSess.macLo) curSess.macLo = b.low;
        }
        if (nm >= 570 && nm < 575) {
          if (curSess.or5From < 0) {
            curSess.or5From = i; curSess.or5Hi = b.high; curSess.or5Lo = b.low; curSess.cashOpen = b.open;
          } else {
            if (b.high > curSess.or5Hi) curSess.or5Hi = b.high;
            if (b.low  < curSess.or5Lo) curSess.or5Lo = b.low;
          }
        }
        if (vwV > 0) {
          const vm = vwPV / vwV;
          const vs = Math.sqrt(Math.max(0, (vwP2V / vwV) - vm * vm));
          vwMean[i] = vm; vwUp1[i] = vm + vs; vwDn1[i] = vm - vs;
        }
      }

      // Fresh FVG detection (08:30-10:30 NY) + auto-mitigation trim
      if (showFreshFvg) {
        for (let k = freshFvgs.length - 1; k >= 0; k--) {
          const fz = freshFvgs[k];
          if (fz.active) {
            fz.toIdx = i;
            const mit = fz.isBull ? (b.close < fz.bot) : (b.close > fz.top);
            if (mit || !inPrime) fz.active = false;
          }
        }
        if (nm >= 510 && nm < 630 && i >= 2) {
          const b2 = dataList[i - 2];
          const minGap = Math.max((atr[i] || 10) * 0.45, adr14 * 0.05);
          if (b.low > b2.high + minGap) {
            freshFvgs.push({ fromIdx: i - 2, toIdx: i, top: b.low, bot: b2.high, isBull: true, active: true });
          } else if (b.high < b2.low - minGap) {
            freshFvgs.push({ fromIdx: i - 2, toIdx: i, top: b2.low, bot: b.high, isBull: false, active: true });
          }
          if (freshFvgs.length > keepDays * 6) freshFvgs.shift();
        }
      }

      if (i === n - 1) {
        const refOpen = (curSess && Number.isFinite(curSess.cashOpen)) ? curSess.cashOpen : b.close;
        lastMeta = {
          isDst, nyMod: nm, nyDow: dow, adr14,
          onr: (onh > -1e17 && onl < 1e17) ? (onh - onl) : 0,
          dayRng: (curDayHi > -1e17 && curDayLo < 1e17) ? (curDayHi - curDayLo) : 0,
          gapPts: Number.isFinite(prevPdc) ? (refOpen - prevPdc) : 0,
          vwNow: Number.isFinite(vwMean[i]) ? vwMean[i] : NaN,
          close: b.close
        };
      }
    }

    indicator._nasEveState = {
      n, sessions, freshFvgs, vwMean, vwUp1, vwDn1, lastMeta,
      flags: { showMacroBox, showVwap0830, showOnHL, showOr5Box, showPdVaPdc, showFreshFvg, showAdrRails }
    };
    return res;
  },

  draw(args) {
    const { ctx, indicator } = args;
    const st = indicator._nasEveState;
    if (!st || !ctx) return false;
    const inp = indicator.extendData?.inputs || {};
    const macroCol = inp.macroColor || '#38bdf8';
    const vwapCol  = inp.vwapColor  || '#fbbf24';
    const onhCol   = inp.onhColor   || '#f87171';
    const onlCol   = inp.onlColor   || '#34d399';
    const or5Col   = inp.or5Color   || '#a78bfa';
    const pdcCol   = inp.pdcColor   || '#f472b6';
    const adrCol   = inp.adrColor   || '#fb923c';
    const showHud  = Boolean(inp.showHud ?? true);
    const F = st.flags;

    const { left, top, width, height, bottom } = bv.bounds(args);
    if (width < 120 || height < 50) return false;

    const drawHudBox = (x, y, w, h) => {
      const lm = st.lastMeta;
      ctx.fillStyle = 'rgba(8,13,26,0.92)';
      ctx.strokeStyle = 'rgba(56,189,248,0.40)';
      ctx.lineWidth = 1;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);

      const dstLbl = lm.isDst ? 'MÙA HÈ (DST) • 19:30 VN' : 'MÙA ĐÔNG (STD) • 20:30 VN';
      const nm = lm.nyMod;
      const phase = (nm >= 510 && nm < 555) ? '08:30 MACRO'
                  : (nm >= 555 && nm < 570) ? '09:15 DEAD ZONE!'
                  : (nm >= 570 && nm < 600) ? '09:30 CASH JUDAS'
                  : (nm >= 600 && nm < 720) ? '10:00–12:00 PRIME' : 'NGOÀI GIỜ TỐI';
      const comp = lm.adr14 > 0 ? (lm.onr / lm.adr14) : 0;
      const compTag = comp < 0.35 ? 'NÉN CHẶT (' + comp.toFixed(2) + 'x → 100% Phá ON)'
                    : comp < 0.60 ? 'TB (' + comp.toFixed(2) + 'x ADR)'
                    : 'KIỆT SỨC (' + comp.toFixed(2) + 'x)';
      const gapAdr = lm.adr14 > 0 ? Math.abs(lm.gapPts) / lm.adr14 : 0;
      const gapTag = (lm.gapPts >= 0 ? '+' : '') + lm.gapPts.toFixed(0) + 'pt (' + (gapAdr < 0.25 ? '68.6% Lấp' : gapAdr < 0.55 ? '27.6% Lấp' : '90% Trend-Go') + ')';
      const adrPct = lm.adr14 > 0 ? (lm.dayRng / lm.adr14 * 100) : 0;
      const vwBias = Number.isFinite(lm.vwNow) ? (lm.close > lm.vwNow ? 'TRÊN 08:30 VWAP' : 'DƯỚI 08:30 VWAP') : 'Chờ 08:30 NY';

      ctx.font = bv.font(args, { size: 10, weight: 'bold' }).css;
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = macroCol;
      ctx.fillText('NAS100 EVENING VN ZONES  |  ' + dstLbl + '  |  ' + phase, x + 8, y + 14);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText('ONR: ' + compTag + '  |  Gap: ' + gapTag + '  |  ADR: ' + adrPct.toFixed(0) + '%  |  ' + vwBias, x + 8, y + 32);
    };

    ctx.save();
    ctx.setLineDash([]);

    if (args.onChart === false) {
      indicator._hasSubPane = true;
      if (typeof bv.forceOverlay === 'function') bv.forceOverlay(args);
      if (showHud) drawHudBox(left + 4, top + 4, width - 8, Math.min(height - 8, 50));
      ctx.restore();
      return false;
    }

    const { from: visFrom, to: visTo } = bv.visible(args);

    // Draw Sessions (Macro Box, OR5 Box, ONH/ONL, PD-VA, PDC, ADR Rails)
    for (let s = 0; s < st.sessions.length; s++) {
      const ss = st.sessions[s];
      if (ss.toIdx < visFrom || ss.fromIdx > visTo) continue;

      if (F.showPdVaPdc && Number.isFinite(ss.pdVah) && Number.isFinite(ss.pdVal)) {
        bv.box(args, { fromIndex: ss.fromIdx, toIndex: ss.toIdx, top: ss.pdVah, bottom: ss.pdVal, color: '#94a3b8', fillOpacity: 0.08, borderOpacity: 0.30, under: true, forceOverlay: true });
        bv.line(args, { fromIndex: ss.fromIdx, fromPrice: ss.pdPoc, toIndex: ss.toIdx, toPrice: ss.pdPoc, color: '#cbd5e1', width: 1.5, dash: [3, 3], forceOverlay: true });
      }
      if (F.showPdVaPdc && Number.isFinite(ss.pdc)) {
        bv.line(args, { fromIndex: ss.fromIdx, fromPrice: ss.pdc, toIndex: ss.toIdx, toPrice: ss.pdc, color: pdcCol, width: 1.4, dash: [5, 4], forceOverlay: true });
        bv.label(args, { index: ss.toIdx, price: ss.pdc, text: 'PDC 16h', color: pdcCol, background: 'rgba(8,13,26,0.75)', size: 9, weight: 'bold', align: 'left', baseline: 'middle', forceOverlay: true });
      }
      if (F.showMacroBox) {
        const mid = (ss.macHi + ss.macLo) * 0.5;
        bv.box(args, { fromIndex: ss.fromIdx, toIndex: ss.toIdx, top: ss.macHi, bottom: ss.macLo, color: macroCol, fillOpacity: 0.12, borderOpacity: 0.65, under: true, forceOverlay: true });
        bv.line(args, { fromIndex: ss.fromIdx, fromPrice: mid, toIndex: ss.toIdx, toPrice: mid, color: macroCol, width: 1.2, dash: [4, 4], forceOverlay: true });
        bv.label(args, { index: ss.fromIdx, price: ss.macHi, text: '08:30–09:30 MACRO', color: macroCol, background: 'rgba(8,13,26,0.75)', size: 9, weight: 'bold', align: 'left', baseline: 'bottom', forceOverlay: true });
      }
      if (F.showOr5Box && ss.or5From >= 0 && Number.isFinite(ss.or5Hi)) {
        bv.box(args, { fromIndex: ss.or5From, toIndex: ss.toIdx, top: ss.or5Hi, bottom: ss.or5Lo, color: or5Col, fillOpacity: 0.14, borderOpacity: 0.70, under: true, forceOverlay: true });
      }
      if (F.showOnHL) {
        bv.line(args, { fromIndex: ss.fromIdx, fromPrice: ss.onh, toIndex: ss.toIdx, toPrice: ss.onh, color: onhCol, width: 1.8, forceOverlay: true });
        bv.line(args, { fromIndex: ss.fromIdx, fromPrice: ss.onl, toIndex: ss.toIdx, toPrice: ss.onl, color: onlCol, width: 1.8, forceOverlay: true });
        bv.label(args, { index: ss.toIdx, price: ss.onh, text: 'ONH', color: onhCol, background: 'rgba(8,13,26,0.75)', size: 9, weight: 'bold', align: 'left', baseline: 'middle', forceOverlay: true });
        bv.label(args, { index: ss.toIdx, price: ss.onl, text: 'ONL', color: onlCol, background: 'rgba(8,13,26,0.75)', size: 9, weight: 'bold', align: 'left', baseline: 'middle', forceOverlay: true });
      }
      if (F.showAdrRails && Number.isFinite(ss.dayOpen) && ss.adr14 > 0) {
        bv.line(args, { fromIndex: ss.fromIdx, fromPrice: ss.dayOpen + 0.85 * ss.adr14, toIndex: ss.toIdx, toPrice: ss.dayOpen + 0.85 * ss.adr14, color: adrCol, width: 1.1, dash: [3, 4], forceOverlay: true });
        bv.line(args, { fromIndex: ss.fromIdx, fromPrice: ss.dayOpen - 0.85 * ss.adr14, toIndex: ss.toIdx, toPrice: ss.dayOpen - 0.85 * ss.adr14, color: adrCol, width: 1.1, dash: [3, 4], forceOverlay: true });
        bv.line(args, { fromIndex: ss.fromIdx, fromPrice: ss.dayOpen + 1.00 * ss.adr14, toIndex: ss.toIdx, toPrice: ss.dayOpen + 1.00 * ss.adr14, color: '#ef4444', width: 1.2, dash: [5, 3], forceOverlay: true });
        bv.line(args, { fromIndex: ss.fromIdx, fromPrice: ss.dayOpen - 1.00 * ss.adr14, toIndex: ss.toIdx, toPrice: ss.dayOpen - 1.00 * ss.adr14, color: '#ef4444', width: 1.2, dash: [5, 3], forceOverlay: true });
      }
    }

    // Fresh Displacement FVG Boxes
    if (F.showFreshFvg) {
      for (let k = 0; k < st.freshFvgs.length; k++) {
        const fz = st.freshFvgs[k];
        if (fz.toIdx < visFrom || fz.fromIdx > visTo) continue;
        bv.box(args, { fromIndex: fz.fromIdx, toIndex: fz.toIdx, top: fz.top, bottom: fz.bot, color: fz.isBull ? '#10b981' : '#ef4444', fillOpacity: fz.active ? 0.18 : 0.06, borderOpacity: fz.active ? 0.55 : 0.20, under: true, forceOverlay: true });
      }
    }

    // NY 08:30 Anchored VWAP + +-1 Sigma Lines
    if (F.showVwap0830) {
      const drawSeries = (arr, col, lw, dashArr) => {
        ctx.save();
        ctx.strokeStyle = col; ctx.lineWidth = lw;
        ctx.setLineDash(dashArr || []);
        ctx.beginPath();
        let active = false;
        for (let i = Math.max(0, visFrom); i <= Math.min(st.n - 1, visTo); i++) {
          const val = arr[i];
          if (!Number.isFinite(val)) { active = false; continue; }
          const x = bv.xOfIndex(args, i), y = bv.yOfPrice(args, val);
          if (!Number.isFinite(x) || !Number.isFinite(y)) { active = false; continue; }
          if (!active) { ctx.moveTo(x, y); active = true; } else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      };
      drawSeries(st.vwMean, vwapCol, 1.8, []);
      drawSeries(st.vwUp1,  vwapCol, 1.0, [3, 4]);
      drawSeries(st.vwDn1,  vwapCol, 1.0, [3, 4]);
    }

    if (showHud && !indicator._hasSubPane) {
      drawHudBox(left + 6, bottom - 52, Math.min(width - 12, 640), 46);
    }
    ctx.restore();
    return false;
  }
};
