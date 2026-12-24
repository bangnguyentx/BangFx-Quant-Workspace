// BangFx V6 Zero-Draw Manual Trading Assistant — The Free Chart (KlineCharts v10+)
// Parity 1:1 MQL5 V6 Suite: M:92001 (EMA-PB) | M:92003 (VWAP) | M:92004 (RSI4) | M:92005 (SMC-OB)
// Editor Settings: Overlay = ON (main chart) or OFF (sub-pane), Precision = Auto
// Alert Telegram/MT5: Chon dieu kien "Cat len -> Gia" tren "BUY Signal (Entry)" hoac "SELL Signal (Entry)"
return {
  figures: [
    {
      key: 'buySignal',
      title: 'BUY Signal (Entry)',
      type: 'line',
      styles: () => ({ style: 'stroke', color: 'rgba(0,0,0,0)', size: 0 })
    },
    {
      key: 'sellSignal',
      title: 'SELL Signal (Entry)',
      type: 'line',
      styles: () => ({ style: 'stroke', color: 'rgba(0,0,0,0)', size: 0 })
    }
  ],

  calc(dataList, indicator) {
    const n = dataList ? dataList.length : 0;
    const res = new Array(n);
    if (n === 0) return res;
    for (let i = 0; i < n; i++) {
      const c = dataList[i].close;
      res[i] = { buySignal: c * 0.9999, sellSignal: c * 0.9999 };
    }
    indicator._hasSubPane = false;

    const inp = indicator.extendData?.inputs || {};
    const autoMatchTf = Boolean(inp.autoMatchTf ?? true);
    const use92001 = Boolean(inp.use92001_EmaRibbon ?? true);
    const use92003 = Boolean(inp.use92003_VwapBounce ?? true);
    const use92004 = Boolean(inp.use92004_Rsi4Snap ?? true);
    const use92005 = Boolean(inp.use92005_SmcIdmOb ?? true);
    const enableAlerts = Boolean(inp.enableAlerts ?? true);
    const enablePreSignalRadar = Boolean(inp.enablePreSignalRadar ?? true);

    const enableRegimeGuard = Boolean(inp.enableRegimeGuard ?? true);
    const minVolRatio = Number(inp.minVolRatio ?? 0.55);
    const maxVolRatio = Number(inp.maxVolRatio ?? 2.50);
    const maxAdrUsed = Number(inp.maxAdrUsed ?? 1.35);
    const blockLondonVwap = Boolean(inp.blockLondonVwap ?? true);
    const avoidRollover = Boolean(inp.avoidRollover ?? true);

    const showStructure = Boolean(inp.showStructure ?? true);
    const showSmcObIdm = Boolean(inp.showSmcObIdm ?? true);
    const showKillzones = Boolean(inp.showKillzones ?? false);
    const showHtfPanel = Boolean(inp.showHtfPanel ?? true);

    const assetUnitMode = inp.assetUnitMode || 'Auto (XAU=giá / FX=pips / IDX=pts)';
    const accountSize = Math.max(100, Number(inp.accountSize ?? 10000));
    const riskPct = Math.max(0.05, Number(inp.riskPct ?? 0.5));
    const spreadUnitsInp = Number(inp.spreadUnits ?? 0.0);

    // ─── 1. Timeframe Detection & Auto-Match V6 Matrix ───
    const NY_TZ = 'America/New_York';
    const H4_MS = 14400000;
    const D1_MS = 86400000;
    const barMs = bv.detectBarMs(dataList) || 900000;
    const barMin = Math.max(1, Math.round(barMs / 60000));
    const curTfTag = barMin < 60
      ? ('M' + barMin)
      : barMin < 1440
        ? ('H' + Math.round(barMin / 60))
        : barMin < 10080
          ? 'D1'
          : 'W1';

    let en92001 = use92001;
    let en92003 = use92003;
    let en92004 = use92004;
    let en92005 = use92005;
    let tfModeLabel = 'MANUAL ' + curTfTag;

    if (autoMatchTf) {
      if (barMin === 60) {
        en92001 = use92001;
        en92003 = use92003;
        en92004 = false;
        en92005 = false;
        tfModeLabel = 'AUTO H1 (92001+03)';
      } else if (barMin === 15) {
        en92001 = false;
        en92003 = false;
        en92004 = false;
        en92005 = use92005;
        tfModeLabel = 'AUTO M15 (92005)';
      } else if (barMin === 10) {
        en92001 = false;
        en92003 = false;
        en92004 = use92004;
        en92005 = false;
        tfModeLabel = 'AUTO M10 (92004)';
      } else {
        tfModeLabel = 'FREE ' + curTfTag;
      }
    }

    // ─── 2. Auto Asset Unit, Spread & Lot Value Detection ───
    const symInfo = (typeof bv.syminfo === 'function' ? bv.syminfo() : null) || {};
    const rawTicker = String(symInfo.ticker || '').toUpperCase();
    const isGold = rawTicker.indexOf('XAU') >= 0 || rawTicker.indexOf('GOLD') >= 0;
    const isSilver = rawTicker.indexOf('XAG') >= 0 || rawTicker.indexOf('SILVER') >= 0;
    const isCrypto = rawTicker.indexOf('BTC') >= 0 || rawTicker.indexOf('ETH') >= 0 || rawTicker.indexOf('SOL') >= 0 || rawTicker.indexOf('USDT') >= 0;
    const isIndex = rawTicker.indexOf('NAS') >= 0 || rawTicker.indexOf('US100') >= 0 || rawTicker.indexOf('NDX') >= 0 || rawTicker.indexOf('USTEC') >= 0 || rawTicker.indexOf('US30') >= 0 || rawTicker.indexOf('US500') >= 0 || rawTicker.indexOf('SPX') >= 0 || rawTicker.indexOf('GER') >= 0;
    const isJpy = rawTicker.indexOf('JPY') >= 0;
    const isFx = !isGold && !isSilver && !isCrypto && !isIndex && (
      rawTicker.indexOf('EUR') >= 0 || rawTicker.indexOf('GBP') >= 0 || rawTicker.indexOf('AUD') >= 0 ||
      rawTicker.indexOf('NZD') >= 0 || rawTicker.indexOf('CAD') >= 0 || rawTicker.indexOf('CHF') >= 0 || isJpy
    );

    let unitSize = 1.0, unitShort = 'pt', unitDec = 1, usdPerUnitPerLot = 1.0, defaultSpreadU = 1.0;
    if (assetUnitMode === 'Giá vàng (1.0 = 1 giá)') {
      unitSize = 1.0; unitShort = 'g'; unitDec = 2; usdPerUnitPerLot = 100.0; defaultSpreadU = 0.22;
    } else if (assetUnitMode === 'Pips FX (0.0001)') {
      unitSize = 0.0001; unitShort = 'p'; unitDec = 1; usdPerUnitPerLot = 10.0; defaultSpreadU = 0.9;
    } else if (assetUnitMode === 'Pips JPY (0.01)') {
      unitSize = 0.01; unitShort = 'p'; unitDec = 1; usdPerUnitPerLot = 6.7; defaultSpreadU = 1.2;
    } else if (assetUnitMode === 'Points (1.0)') {
      unitSize = 1.0; unitShort = 'pt'; unitDec = 1; usdPerUnitPerLot = 1.0; defaultSpreadU = 1.2;
    } else if (isGold) {
      unitSize = 1.0; unitShort = 'g'; unitDec = 2; usdPerUnitPerLot = 100.0; defaultSpreadU = 0.22;
    } else if (isSilver) {
      unitSize = 1.0; unitShort = 'g'; unitDec = 3; usdPerUnitPerLot = 5000.0; defaultSpreadU = 0.03;
    } else if (isFx) {
      unitSize = isJpy ? 0.01 : 0.0001; unitShort = 'p'; unitDec = 1; usdPerUnitPerLot = isJpy ? 6.7 : 10.0; defaultSpreadU = isJpy ? 1.2 : 0.9;
    } else if (isIndex || isCrypto) {
      unitSize = 1.0; unitShort = 'pt'; unitDec = 1; usdPerUnitPerLot = 1.0; defaultSpreadU = 1.2;
    } else {
      const pLast = dataList[n - 1].close;
      if (pLast > 1200 && pLast < 8000) {
        unitSize = 1.0; unitShort = 'g'; unitDec = 2; usdPerUnitPerLot = 100.0; defaultSpreadU = 0.22;
      } else if (pLast > 0 && pLast < 5) {
        unitSize = 0.0001; unitShort = 'p'; unitDec = 1; usdPerUnitPerLot = 10.0; defaultSpreadU = 0.9;
      } else if (pLast >= 50 && pLast <= 250) {
        unitSize = 0.01; unitShort = 'p'; unitDec = 1; usdPerUnitPerLot = 6.7; defaultSpreadU = 1.2;
      }
    }

    const effSpreadU = spreadUnitsInp > 0 ? spreadUnitsInp : defaultSpreadU;
    const halfSpread = effSpreadU * unitSize * 0.5;
    const riskUsd = accountSize * (riskPct / 100.0);

    // ─── 3. Closed HTF Security Engine (Strict lookahead: false, Only 2 calls: H4 + D1) ───
    const needH4 = barMs < H4_MS;
    const needD1 = barMs < D1_MS;

    const h4Series = needH4 ? bv.security({ symbol: '', timeframe: '4h', lookahead: false, calcBarsCount: 240 }, (bars) => {
      const m = bars ? bars.length : 0;
      const out = new Array(m);
      if (m === 0) return out;
      const cA = new Array(m);
      for (let j = 0; j < m; j++) cA[j] = bars[j].close;
      const e20 = bv.ma(cA, 20, 'EMA');
      const e50 = bv.ma(cA, 50, 'EMA');
      for (let j = 0; j < m; j++) {
        let bias = 0;
        if (j >= 50 && Number.isFinite(e20[j]) && Number.isFinite(e50[j])) {
          if (cA[j] > e50[j] && e20[j] > e50[j]) bias = 1;
          else if (cA[j] < e50[j] && e20[j] < e50[j]) bias = -1;
        }
        let panelCandles = null;
        if (j >= m - 2) {
          const fromC = Math.max(0, j - 3);
          panelCandles = [];
          for (let c = fromC; c <= j; c++) {
            panelCandles.push({ open: bars[c].open, high: bars[c].high, low: bars[c].low, close: bars[c].close, ts: bars[c].timestamp });
          }
        }
        out[j] = { bias, panelCandles };
      }
      return out;
    }) : null;

    const d1Series = needD1 ? bv.security({ symbol: '', timeframe: '1d', lookahead: false, calcBarsCount: 160 }, (bars) => {
      const m = bars ? bars.length : 0;
      const out = new Array(m);
      if (m === 0) return out;
      const cA = new Array(m);
      const rA = new Array(m);
      for (let j = 0; j < m; j++) {
        cA[j] = bars[j].close;
        rA[j] = Math.max(0, bars[j].high - bars[j].low);
      }
      const e10 = bv.ma(cA, 10, 'EMA');
      const e20 = bv.ma(cA, 20, 'EMA');
      const e50 = bv.ma(cA, 50, 'EMA');
      let sumRng = 0;
      for (let j = 0; j < m; j++) {
        sumRng += rA[j];
        if (j >= 14) sumRng -= rA[j - 14];
        const useN = j < 14 ? (j + 1) : 14;
        const adr14 = j >= 5 ? (sumRng / useN) : 0;

        let bias1020 = 0;
        if (j >= 22 && Number.isFinite(e10[j]) && Number.isFinite(e20[j])) {
          if (cA[j] > e20[j] && e10[j] > e20[j]) bias1020 = 1;
          else if (cA[j] < e20[j] && e10[j] < e20[j]) bias1020 = -1;
        }
        let bias2050 = 0;
        if (j >= 50 && Number.isFinite(e20[j]) && Number.isFinite(e50[j])) {
          if (cA[j] > e50[j] && e20[j] > e50[j]) bias2050 = 1;
          else if (cA[j] < e50[j] && e20[j] < e50[j]) bias2050 = -1;
        }
        let panelCandles = null;
        if (j >= m - 2) {
          const fromC = Math.max(0, j - 3);
          panelCandles = [];
          for (let c = fromC; c <= j; c++) {
            panelCandles.push({ open: bars[c].open, high: bars[c].high, low: bars[c].low, close: bars[c].close, ts: bars[c].timestamp });
          }
        }
        out[j] = { bias1020, bias2050, adr14, panelCandles };
      }
      return out;
    }) : null;

    if ((needH4 && !h4Series) || (needD1 && !d1Series)) return res;

    // ─── 4. Exact V6 Core Indicators (Wilder ATR14, SMA-Seeded EMA, Wilder RSI4, Expanding ATR SMA) ───
    const trArr = new Array(n);
    const clArr = new Array(n);
    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const pc = i > 0 ? dataList[i - 1].close : b.open;
      trArr[i] = Math.max(b.high - b.low, Math.abs(b.high - pc), Math.abs(b.low - pc));
      clArr[i] = b.close;
    }

    const atrArr = bv.ma(trArr, 14, 'RMA');
    const ema9Arr = bv.ma(clArr, 9, 'EMA');
    const ema10Arr = bv.ma(clArr, 10, 'EMA');
    const ema20Arr = bv.ma(clArr, 20, 'EMA');
    const ema21Arr = bv.ma(clArr, 21, 'EMA');
    const ema50Arr = bv.ma(clArr, 50, 'EMA');

    // Exact MQL5 ComputeWilderRSI(4)
    const rsi4Arr = new Array(n);
    for (let i = 0; i < n; i++) rsi4Arr[i] = 50.0;
    if (n >= 7) {
      let sg = 0.0, sl = 0.0;
      for (let i = 1; i <= 4; i++) {
        const d = clArr[i] - clArr[i - 1];
        if (d > 0) sg += d; else sl += (-d);
      }
      let ag = sg / 4.0, al = sl / 4.0;
      for (let i = 5; i < n; i++) {
        const d = clArr[i] - clArr[i - 1];
        const g = d > 0 ? d : 0.0;
        const l = d < 0 ? (-d) : 0.0;
        ag = (ag * 3.0 + g) / 4.0;
        al = (al * 3.0 + l) / 4.0;
        rsi4Arr[i] = al <= 1e-12 ? (ag > 1e-12 ? 100.0 : 50.0) : (100.0 - 100.0 / (1.0 + ag / al));
      }
    }

    // Exact O(n) Expanding-Seeded SMA(ATR, 50) & SMA(ATR, 100) matching MQL5
    const atrSma50 = new Array(n);
    const atrSma100 = new Array(n);
    let sum50 = 0.0, sum100 = 0.0;
    for (let i = 0; i < n; i++) {
      const av = Number.isFinite(atrArr[i]) && atrArr[i] > 0 ? atrArr[i] : trArr[i];
      atrArr[i] = av;
      sum50 += av;
      if (i >= 50) sum50 -= atrArr[i - 50];
      atrSma50[i] = sum50 / (i < 50 ? (i + 1) : 50);

      sum100 += av;
      if (i >= 100) sum100 -= atrArr[i - 100];
      atrSma100[i] = sum100 / (i < 100 ? (i + 1) : 100);
    }

    // ─── 5. Daily UTC VWAP, Key Levels (PDH/PDL/PWH/PWL/NY Open), NY Sessions & Killzones ───
    const utcVwapArr = new Array(n);
    const utcDayArr = new Int32Array(n);
    const nySessArr = new Int8Array(n);
    const nyModArr = new Int16Array(n);
    const utcHrArr = new Int8Array(n);
    const utcMinArr = new Int8Array(n);
    const adrUsedArr = new Float64Array(n);
    const kzBoxes = [];
    const SESS_NAMES = ['Off', 'Asia', 'London', 'NY AM', 'NY PM'];

    let curUtcDay = -1, utcCumPV = 0.0, utcCumV = 0.0;
    let curNyDay = -1, curDayHi = -1e18, curDayLo = 1e18;
    let pdh = NaN, pdl = NaN, pdStart = 0;
    let curWeekKey = -1, curWeekHi = -1e18, curWeekLo = 1e18;
    let pwh = NaN, pwl = NaN, pwStart = 0;
    let nyMidOpen = NaN, nyMidIdx = 0;
    let openKz = null;

    for (let i = 0; i < n; i++) {
      const b = dataList[i];
      const t = b.timestamp;
      const sec = Math.floor(t / 1000);
      const uDay = Math.floor(sec / 86400);
      const secOfDay = ((sec % 86400) + 86400) % 86400;
      const uHr = Math.floor(secOfDay / 3600);
      const uMin = Math.floor((secOfDay % 3600) / 60);

      utcDayArr[i] = uDay;
      utcHrArr[i] = uHr;
      utcMinArr[i] = uMin;

      if (uDay !== curUtcDay) {
        curUtcDay = uDay;
        utcCumPV = 0.0;
        utcCumV = 0.0;
      }
      const tpBar = (b.high + b.low + b.close) / 3.0;
      const vvBar = Math.max(1.0, Number(b.volume || 1));
      utcCumPV += tpBar * vvBar;
      utcCumV += vvBar;
      utcVwapArr[i] = utcCumPV / utcCumV;

      const tp = bv.tzParts(t, NY_TZ);
      const nyMod = tp ? tp.minuteOfDay : 0;
      const nyDay = tp ? (tp.year * 10000 + tp.month * 100 + tp.dayofmonth) : uDay;
      nyModArr[i] = nyMod;

      let sc = 0;
      if (nyMod >= 510 && nyMod < 660) sc = 3;
      else if (nyMod >= 120 && nyMod < 300) sc = 2;
      else if (nyMod >= 810 && nyMod < 960) sc = 4;
      else if (nyMod >= 1200) sc = 1;
      nySessArr[i] = sc;

      if (nyDay !== curNyDay) {
        if (curNyDay !== -1 && curDayHi > -1e17) {
          pdh = curDayHi;
          pdl = curDayLo;
          pdStart = i;
        }
        curNyDay = nyDay;
        curDayHi = b.high;
        curDayLo = b.low;
        nyMidOpen = b.open;
        nyMidIdx = i;
      } else {
        if (b.high > curDayHi) curDayHi = b.high;
        if (b.low < curDayLo) curDayLo = b.low;
      }

      const wkKey = Math.floor((uDay + 3) / 7);
      if (wkKey !== curWeekKey) {
        if (curWeekKey !== -1 && curWeekHi > -1e17) {
          pwh = curWeekHi;
          pwl = curWeekLo;
          pwStart = i;
        }
        curWeekKey = wkKey;
        curWeekHi = b.high;
        curWeekLo = b.low;
      } else {
        if (b.high > curWeekHi) curWeekHi = b.high;
        if (b.low < curWeekLo) curWeekLo = b.low;
      }

      const d1Snap = d1Series ? d1Series[i] : null;
      const adr14 = d1Snap && d1Snap.adr14 > 1e-9 ? d1Snap.adr14 : 0;
      adrUsedArr[i] = (adr14 > 0 && curDayHi > curDayLo) ? ((curDayHi - curDayLo) / adr14) : 0.5;

      if (showKillzones && barMin <= 60) {
        if (sc > 0) {
          if (!openKz || openKz.sc !== sc || (i - openKz.toIndex) > 1) {
            openKz = { sc, name: SESS_NAMES[sc], fromIndex: i, toIndex: i, top: b.high, bottom: b.low };
            kzBoxes.push(openKz);
            if (kzBoxes.length > 28) kzBoxes.splice(0, 1);
          } else {
            openKz.toIndex = i;
            if (b.high > openKz.top) openKz.top = b.high;
            if (b.low < openKz.bottom) openKz.bottom = b.low;
          }
        } else {
          openKz = null;
        }
      }
    }

    // ─── 6. Causal Structure, SMC OB/IDM & 4-Setup V6 Engine (Parity 1:1 with MQL5) ───
    const PIVOT_LEN = 5;
    const SETUP_META = [
      { id: 0, magic: 92001, code: '92001', label: 'EMA-PB',    tf: 'H1',  exitMode: 'TRAIL_EMA20', cooldown: 2, maxHold: 240, enabled: en92001 },
      { id: 1, magic: 92003, code: '92003', label: 'VWAP-B',    tf: 'H1',  exitMode: 'CHAND_30',    cooldown: 2, maxHold: 240, enabled: en92003 },
      { id: 2, magic: 92004, code: '92004', label: 'RSI4-Snap', tf: 'M10', exitMode: 'CHAND_30',    cooldown: 2, maxHold: 240, enabled: en92004 },
      { id: 3, magic: 92005, code: '92005', label: 'SMC-OB',    tf: 'M15', exitMode: 'CHAND_30',    cooldown: 4, maxHold: 160, enabled: en92005 }
    ];

    const openBySetup = [null, null, null, null];
    const lastSigBySetup = [-999, -999, -999, -999];
    const allTrades = [];

    // Causal Pivot & SMC state (1:1 UPG_05_M92005)
    const shList = [];
    const slList = [];
    const structBreaks = [];
    const obZones = [];
    let lastStructDir = 0;

    let hasBos = false, bosDir = 0, bosBar = -999, bosOrig = 0, bosExt = 0;
    let bosHasOb = false, bosObTop = 0, bosObBot = 0, bosObBar = -1;
    let bosUsedSmc = false, bosIdmSwept = false, bosIdmLvl = 0, bosIdmBar = -1;
    let activeObRef = null;

    const getH4Bias = (i) => {
      if (h4Series && h4Series[i]) return h4Series[i].bias || 0;
      if (i >= 50 && Number.isFinite(ema20Arr[i]) && Number.isFinite(ema50Arr[i])) {
        if (clArr[i] > ema50Arr[i] && ema20Arr[i] > ema50Arr[i]) return 1;
        if (clArr[i] < ema50Arr[i] && ema20Arr[i] < ema50Arr[i]) return -1;
      }
      return 0;
    };
    const getD1Bias1020 = (i) => {
      if (d1Series && d1Series[i]) return d1Series[i].bias1020 || 0;
      if (i >= 22 && Number.isFinite(ema10Arr[i]) && Number.isFinite(ema20Arr[i])) {
        if (clArr[i] > ema20Arr[i] && ema10Arr[i] > ema20Arr[i]) return 1;
        if (clArr[i] < ema20Arr[i] && ema10Arr[i] < ema20Arr[i]) return -1;
      }
      return 0;
    };
    const getD1Bias2050 = (i) => {
      if (d1Series && d1Series[i]) return d1Series[i].bias2050 || 0;
      if (i >= 50 && Number.isFinite(ema20Arr[i]) && Number.isFinite(ema50Arr[i])) {
        if (clArr[i] > ema50Arr[i] && ema20Arr[i] > ema50Arr[i]) return 1;
        if (clArr[i] < ema50Arr[i] && ema20Arr[i] < ema50Arr[i]) return -1;
      }
      return 0;
    };

    const calcSuggestedLot = (riskPrice) => {
      const slUnits = riskPrice / unitSize;
      if (!Number.isFinite(slUnits) || slUnits <= 1e-6 || usdPerUnitPerLot <= 0) return 0.01;
      const raw = riskUsd / (slUnits * usdPerUnitPerLot);
      return Math.max(0.01, Math.floor(raw * 100) / 100);
    };

    const spawnSetupTrade = (sId, isBull, sigBar, slRaw, a) => {
      const meta = SETUP_META[sId];
      if (!meta.enabled) return;
      if (openBySetup[sId]) return;
      if ((sigBar - lastSigBySetup[sId]) < meta.cooldown) return;

      const c0 = dataList[sigBar].close;
      // Exact MQL5 ExecuteEntry SL clamp [0.65*ATR .. 3.20*ATR]
      let slP = isBull ? Math.min(slRaw, c0 - 0.65 * a) : Math.max(slRaw, c0 + 0.65 * a);
      if (isBull && (c0 - slP) > 3.20 * a) slP = c0 - 3.20 * a;
      if (!isBull && (slP - c0) > 3.20 * a) slP = c0 + 3.20 * a;

      const isLiveBar = sigBar === n - 1;
      const fillBase = isLiveBar ? c0 : dataList[sigBar + 1].open;
      const entryP = isBull ? (fillBase + halfSpread) : (fillBase - halfSpread);
      if ((isBull && slP >= entryP) || (!isBull && slP <= entryP)) return;
      const risk = Math.abs(entryP - slP);
      if (risk <= a * 0.15) return;

      // Native Alert spike on confirmed bar close (Cắt lên -> Giá)
      if (enableAlerts) {
        if (isBull) res[sigBar].buySignal = c0 * 1.0001;
        else res[sigBar].sellSignal = c0 * 1.0001;
      }

      const isTrailEma = meta.exitMode === 'TRAIL_EMA20';
      const rrTp1 = isTrailEma ? 1.20 : 1.00;
      const rrHard = isTrailEma ? 10.0 : 15.0;
      const tp1P = isBull ? (entryP + risk * rrTp1) : (entryP - risk * rrTp1);
      const tpHardP = isBull ? (entryP + risk * rrHard) : (entryP - risk * rrHard);
      const bePx = isBull ? (entryP + 0.05 * risk) : (entryP - 0.05 * risk);
      const entryBar = isLiveBar ? sigBar : (sigBar + 1);

      const tr = {
        sId,
        code: meta.code,
        label: meta.label,
        exitMode: meta.exitMode,
        maxHold: meta.maxHold,
        isBull,
        sigBar,
        from: entryBar,
        to: entryBar,
        entry: entryP,
        sl: slP,
        curSl: slP,
        tp1: tp1P,
        tpHard: tpHardP,
        bePx,
        rrTp1,
        rrHard,
        risk,
        riskUnits: risk / unitSize,
        lot: calcSuggestedLot(risk),
        hitTp1: false,
        bestExt: entryP,
        status: 'ACTIVE',
        pnlR: 0,
        pnlUnits: 0,
        exitPrice: entryP,
        isLiveSignal: isLiveBar,
        trailPts: [{ idx: entryBar, sl: slP }]
      };

      lastSigBySetup[sId] = sigBar;
      openBySetup[sId] = tr;
      allTrades.push(tr);
    };

    const updateOpenTradeAtBar = (tr, k) => {
      if (!tr || tr.status !== 'ACTIVE' || k < tr.from) return;
      const fb = dataList[k];
      const aK = atrArr[k];
      const isB = tr.isBull;

      // 1. Check current SL (SL-first conservative tie-break) then Hard TP
      const hitSl = isB ? (fb.low - halfSpread <= tr.curSl) : (fb.high + halfSpread >= tr.curSl);
      const hitTp = isB ? (fb.high - halfSpread >= tr.tpHard) : (fb.low + halfSpread <= tr.tpHard);

      if (hitSl) {
        tr.to = k;
        tr.exitPrice = tr.curSl;
        tr.pnlR = isB ? ((tr.curSl - tr.entry) / tr.risk) : ((tr.entry - tr.curSl) / tr.risk);
        tr.pnlUnits = tr.pnlR * tr.riskUnits;
        tr.status = tr.pnlR > 0.08 ? 'TRAIL' : (tr.pnlR >= -0.02 ? 'BE' : 'LOSS');
        tr.trailPts.push({ idx: k, sl: tr.curSl });
        openBySetup[tr.sId] = null;
        return;
      }
      if (hitTp) {
        tr.to = k;
        tr.exitPrice = tr.tpHard;
        tr.pnlR = tr.rrHard;
        tr.pnlUnits = tr.pnlR * tr.riskUnits;
        tr.status = 'WIN';
        tr.trailPts.push({ idx: k, sl: tr.curSl });
        openBySetup[tr.sId] = null;
        return;
      }

      // 2. Check TP1 BE Lock trigger
      if (!tr.hitTp1) {
        const hitTp1 = isB ? (fb.high - halfSpread >= tr.tp1) : (fb.low + halfSpread <= tr.tp1);
        if (hitTp1) {
          tr.hitTp1 = true;
          tr.curSl = isB ? Math.max(tr.curSl, tr.bePx) : Math.min(tr.curSl, tr.bePx);
          tr.bestExt = isB ? Math.max(tr.entry, tr.tp1, fb.high) : Math.min(tr.entry, tr.tp1, fb.low);
          tr.trailPts.push({ idx: k, sl: tr.curSl });

          // Conservative same-bar BE pullback check
          const cBe = isB ? (fb.close - halfSpread <= tr.bePx) : (fb.close + halfSpread >= tr.bePx);
          if (cBe) {
            tr.to = k;
            tr.exitPrice = tr.bePx;
            tr.pnlR = 0.05;
            tr.pnlUnits = tr.pnlR * tr.riskUnits;
            tr.status = 'BE';
            openBySetup[tr.sId] = null;
            return;
          }
        }
      }

      // 3. Closed-bar Dynamic Trailing SL Update (exact MQL5 ManageOpenPositions)
      if (tr.hitTp1 && aK > 0) {
        if (isB && fb.high > tr.bestExt) tr.bestExt = fb.high;
        if (!isB && fb.low < tr.bestExt) tr.bestExt = fb.low;

        let cand = tr.bePx;
        if (tr.exitMode === 'TRAIL_EMA20') {
          const e20K = ema20Arr[k];
          if (Number.isFinite(e20K)) {
            const trLvl = isB ? (e20K - 0.35 * aK) : (e20K + 0.35 * aK);
            cand = isB ? Math.min(trLvl, fb.close - 0.20 * aK) : Math.max(trLvl, fb.close + 0.20 * aK);
          }
        } else {
          cand = isB ? (tr.bestExt - 3.0 * aK) : (tr.bestExt + 3.0 * aK);
        }

        let newSl = isB ? Math.max(tr.curSl, tr.bePx, cand) : Math.min(tr.curSl, tr.bePx, cand);
        // Prevent invalid trail above/below closed bar close
        if (isB && newSl > fb.close - 0.05 * aK) newSl = Math.max(tr.curSl, Math.min(newSl, fb.close - 0.05 * aK));
        if (!isB && newSl < fb.close + 0.05 * aK) newSl = Math.min(tr.curSl, Math.max(newSl, fb.close + 0.05 * aK));

        if (Math.abs(newSl - tr.curSl) > 1e-8) {
          tr.curSl = newSl;
          tr.trailPts.push({ idx: k, sl: tr.curSl });
        }
      }

      // 4. Max-Hold Timeout (mark-to-market)
      if (tr.maxHold > 0 && (k - tr.from) >= tr.maxHold) {
        const exP = isB ? (fb.close - halfSpread) : (fb.close + halfSpread);
        const rawR = isB ? ((exP - tr.entry) / tr.risk) : ((tr.entry - exP) / tr.risk);
        tr.to = k;
        tr.exitPrice = exP;
        tr.pnlR = Math.max(-1.0, Math.min(tr.rrHard, rawR));
        tr.pnlUnits = tr.pnlR * tr.riskUnits;
        tr.status = tr.pnlR >= 0 ? 'TIME+' : 'TIME-';
        tr.trailPts.push({ idx: k, sl: tr.curSl });
        openBySetup[tr.sId] = null;
        return;
      }

      tr.to = k;
    };

    // Main Causal Bar Loop
    const minWarmup = 52;
    for (let i = 1; i < n; i++) {
      // First update open positions on bar i
      for (let s = 0; s < 4; s++) {
        if (openBySetup[s]) updateOpenTradeAtBar(openBySetup[s], i);
      }

      const b = dataList[i];
      const pb = dataList[i - 1];
      const o0 = b.open, h0 = b.high, l0 = b.low, c0 = b.close;
      const o1 = pb.open, h1 = pb.high, l1 = pb.low, c1 = pb.close;
      const a = atrArr[i];
      if (!Number.isFinite(a) || a <= 1e-8) continue;

      const r0 = Math.max(1e-8, h0 - l0);
      const b0 = Math.abs(c0 - o0);
      const br0 = b0 / r0;
      const uw0 = h0 - Math.max(o0, c0);
      const lw0 = Math.min(o0, c0) - l0;
      const isBullBar = c0 > o0;
      const isBearBar = c0 < o0;

      // Exact Causal Pivot (Left >= / Right >) — runs across entire history for SMC/Structure state
      if (i >= PIVOT_LEN * 2) {
        const p = i - PIVOT_LEN;
        const tH = dataList[p].high, tL = dataList[p].low;
        let isPh = true, isPl = true;
        for (let k = p - PIVOT_LEN; k <= i; k++) {
          if (k === p) continue;
          if (isPh && (k < p ? (dataList[k].high >= tH) : (dataList[k].high > tH))) isPh = false;
          if (isPl && (k < p ? (dataList[k].low <= tL) : (dataList[k].low < tL))) isPl = false;
          if (!isPh && !isPl) break;
        }
        if (isPh) {
          shList.push({ bar: p, px: tH });
          if (shList.length > 16) shList.splice(0, 1);
          if (hasBos && bosDir === -1 && i > bosBar) {
            bosIdmLvl = tH;
            bosIdmBar = p;
            if (activeObRef) { activeObRef.idmLvl = tH; activeObRef.idmBar = p; }
          }
        }
        if (isPl) {
          slList.push({ bar: p, px: tL });
          if (slList.length > 16) slList.splice(0, 1);
          if (hasBos && bosDir === 1 && i > bosBar) {
            bosIdmLvl = tL;
            bosIdmBar = p;
            if (activeObRef) { activeObRef.idmLvl = tL; activeObRef.idmBar = p; }
          }
        }
      }

      // Check Swing High / Low Breaks (BOS / MSS + SMC OB capture 1:1 M92005)
      for (let k = shList.length - 1; k >= 0; k--) {
        const pbar = shList[k].bar, ppx = shList[k].px;
        if (i <= pbar + PIVOT_LEN) continue;
        if (h0 > ppx && c0 < ppx) {
          shList.splice(k, 1);
        } else if (c0 > ppx) {
          const origL = slList.length > 0 ? slList[slList.length - 1].px : (l0 - 2.0 * a);
          let obK = -1;
          for (let bk = 1; bk < 12 && (i - bk) >= 0; bk++) {
            if (dataList[i - bk].close < dataList[i - bk].open) { obK = i - bk; break; }
          }
          if (showStructure) {
            const kind = lastStructDir === -1 ? 'MSS' : 'BOS';
            structBreaks.push({ fromIndex: pbar, toIndex: i, price: ppx, isBull: true, kind });
            if (structBreaks.length > 42) structBreaks.splice(0, 1);
          }
          lastStructDir = 1;
          if (activeObRef) { activeObRef.active = false; activeObRef.toIndex = i; }

          hasBos = true; bosDir = 1; bosBar = i; bosOrig = origL; bosExt = h0;
          bosHasOb = obK >= 0;
          bosObTop = bosHasOb ? dataList[obK].high : 0;
          bosObBot = bosHasOb ? dataList[obK].low : 0;
          bosObBar = obK;
          bosUsedSmc = false; bosIdmSwept = false; bosIdmLvl = 0; bosIdmBar = -1;

          if (bosHasOb && showSmcObIdm) {
            activeObRef = {
              fromIndex: obK, toIndex: i, bosBar: i, top: bosObTop, bottom: bosObBot,
              isBull: true, active: true, mitigated: false, idmLvl: 0, idmBar: -1, idmSwept: false
            };
            obZones.push(activeObRef);
            if (obZones.length > 14) obZones.splice(0, 1);
          } else {
            activeObRef = null;
          }
          shList.splice(k, 1);
          break;
        }
      }

      for (let k = slList.length - 1; k >= 0; k--) {
        const pbar = slList[k].bar, ppx = slList[k].px;
        if (i <= pbar + PIVOT_LEN) continue;
        if (l0 < ppx && c0 > ppx) {
          slList.splice(k, 1);
        } else if (c0 < ppx) {
          const origH = shList.length > 0 ? shList[shList.length - 1].px : (h0 + 2.0 * a);
          let obK = -1;
          for (let bk = 1; bk < 12 && (i - bk) >= 0; bk++) {
            if (dataList[i - bk].close > dataList[i - bk].open) { obK = i - bk; break; }
          }
          if (showStructure) {
            const kind = lastStructDir === 1 ? 'MSS' : 'BOS';
            structBreaks.push({ fromIndex: pbar, toIndex: i, price: ppx, isBull: false, kind });
            if (structBreaks.length > 42) structBreaks.splice(0, 1);
          }
          lastStructDir = -1;
          if (activeObRef) { activeObRef.active = false; activeObRef.toIndex = i; }

          hasBos = true; bosDir = -1; bosBar = i; bosOrig = origH; bosExt = l0;
          bosHasOb = obK >= 0;
          bosObTop = bosHasOb ? dataList[obK].high : 0;
          bosObBot = bosHasOb ? dataList[obK].low : 0;
          bosObBar = obK;
          bosUsedSmc = false; bosIdmSwept = false; bosIdmLvl = 0; bosIdmBar = -1;

          if (bosHasOb && showSmcObIdm) {
            activeObRef = {
              fromIndex: obK, toIndex: i, bosBar: i, top: bosObTop, bottom: bosObBot,
              isBull: false, active: true, mitigated: false, idmLvl: 0, idmBar: -1, idmSwept: false
            };
            obZones.push(activeObRef);
            if (obZones.length > 14) obZones.splice(0, 1);
          } else {
            activeObRef = null;
          }
          slList.splice(k, 1);
          break;
        }
      }

      // Advance active SMC BOS state (age, extension, IDM sweep, invalidation)
      let smcReadyBull = false, smcReadyBear = false;
      if (hasBos) {
        const age = i - bosBar;
        if (age > 35) {
          hasBos = false;
          if (activeObRef) { activeObRef.active = false; activeObRef.toIndex = i; activeObRef = null; }
        } else if (bosDir === 1) {
          if (h0 > bosExt) bosExt = h0;
          if (c0 < bosOrig) {
            hasBos = false;
            if (activeObRef) { activeObRef.active = false; activeObRef.mitigated = true; activeObRef.toIndex = i; activeObRef = null; }
          } else {
            if (activeObRef) activeObRef.toIndex = i;
            if (age >= 2) {
              const leg = bosExt - bosOrig;
              if (leg >= 1.2 * a) {
                const f618 = bosExt - 0.618 * leg;
                if (bosIdmLvl > 0 && l0 < bosIdmLvl) {
                  bosIdmSwept = true;
                  if (activeObRef) activeObRef.idmSwept = true;
                }
                if (!bosUsedSmc && bosHasOb && (bosIdmSwept || l0 <= f618)) smcReadyBull = true;
              }
            }
          }
        } else {
          if (l0 < bosExt) bosExt = l0;
          if (c0 > bosOrig) {
            hasBos = false;
            if (activeObRef) { activeObRef.active = false; activeObRef.mitigated = true; activeObRef.toIndex = i; activeObRef = null; }
          } else {
            if (activeObRef) activeObRef.toIndex = i;
            if (age >= 2) {
              const leg = bosOrig - bosExt;
              if (leg >= 1.2 * a) {
                const f618 = bosExt + 0.618 * leg;
                if (bosIdmLvl > 0 && h0 > bosIdmLvl) {
                  bosIdmSwept = true;
                  if (activeObRef) activeObRef.idmSwept = true;
                }
                if (!bosUsedSmc && bosHasOb && (bosIdmSwept || h0 >= f618)) smcReadyBear = true;
              }
            }
          }
        }
      }

      if (i < minWarmup) continue;

      // Common Guards
      const uHr = utcHrArr[i], uMin = utcMinArr[i];
      const nyMod = nyModArr[i], nySess = nySessArr[i];
      const isUtcRoll = (uHr === 21 && uMin >= 55) || (uHr === 22 && uMin <= 15);
      const isNyRoll = nyMod >= 1010 && nyMod <= 1090;
      const rollBlockedFamB = isUtcRoll || (avoidRollover && isNyRoll);
      const rollBlockedSmc = avoidRollover && isNyRoll;

      const volR50 = atrSma50[i] > 1e-8 ? (a / atrSma50[i]) : 1.0;
      const volR100 = atrSma100[i] > 1e-8 ? (a / atrSma100[i]) : 1.0;
      const vr50Ok = !enableRegimeGuard || (volR50 >= minVolRatio && volR50 <= maxVolRatio);
      const vr100Ok = !enableRegimeGuard || (volR100 >= minVolRatio && volR100 <= maxVolRatio);
      const adrU = adrUsedArr[i];

      const h4b = getH4Bias(i);
      const d1_1020 = getD1Bias1020(i);
      const d1_2050 = getD1Bias2050(i);

      // ── SETUP 1: M:92001 (UPG_01 — EMA Ribbon Pullback, TRAIL_EMA20) ──
      if (en92001 && !rollBlockedFamB && vr50Ok) {
        const e9 = ema9Arr[i], e9p = ema9Arr[i - 1], e21 = ema21Arr[i], e50 = ema50Arr[i];
        if (Number.isFinite(e9) && Number.isFinite(e9p) && Number.isFinite(e21) && Number.isFinite(e50)) {
          if (h4b === 1 && d1_1020 === 1 &&
              e9 > e21 && e21 > e50 &&
              c1 < o1 && l1 <= e9p + a * 0.15 && l1 >= e50 &&
              isBullBar && c0 > h1 && br0 >= 0.50) {
            const slAnc = Math.min(l0, l1);
            if (c0 > slAnc) spawnSetupTrade(0, true, i, Math.min(slAnc - a * 0.35, c0 - a * 0.75), a);
          } else if (h4b === -1 && d1_1020 === -1 &&
              e9 < e21 && e21 < e50 &&
              c1 > o1 && h1 >= e9p - a * 0.15 && h1 <= e50 &&
              isBearBar && c0 < l1 && br0 >= 0.50) {
            const slAnc = Math.max(h0, h1);
            if (c0 < slAnc) spawnSetupTrade(0, false, i, Math.max(slAnc + a * 0.35, c0 + a * 0.75), a);
          }
        }
      }

      // ── SETUP 2: M:92003 (UPG_03 — Daily UTC VWAP Bounce, CHAND_30, ADR<=1.35, London OFF) ──
      if (en92003 && !rollBlockedFamB && vr50Ok && uHr >= 1 && uHr <= 19) {
        const lonBlocked = enableRegimeGuard && blockLondonVwap && nySess === 2;
        const adrBlocked = enableRegimeGuard && adrU > maxAdrUsed;
        const vw0 = utcVwapArr[i], vw1 = utcVwapArr[i - 1];
        if (!lonBlocked && !adrBlocked && vw1 > 0 && Number.isFinite(vw0)) {
          if (h4b === 1 && d1_1020 === 1 &&
              c1 > vw1 && l0 <= vw0 + a * 0.15 && c0 > vw0 && isBullBar && br0 >= 0.45) {
            const slAnc = Math.min(l0, vw0 - a * 0.20);
            if (c0 > slAnc) spawnSetupTrade(1, true, i, Math.min(slAnc - a * 0.35, c0 - a * 0.75), a);
          } else if (h4b === -1 && d1_1020 === -1 &&
              c1 < vw1 && h0 >= vw0 - a * 0.15 && c0 < vw0 && isBearBar && br0 >= 0.45) {
            const slAnc = Math.max(h0, vw0 + a * 0.20);
            if (c0 < slAnc) spawnSetupTrade(1, false, i, Math.max(slAnc + a * 0.35, c0 + a * 0.75), a);
          }
        }
      }

      // ── SETUP 3: M:92004 (B_V8_F02 / UPG_04 — Wilder RSI(4) TrendSnap, CHAND_30) ──
      if (en92004 && !rollBlockedFamB && vr50Ok) {
        const e50 = ema50Arr[i];
        const r4_0 = rsi4Arr[i], r4_1 = rsi4Arr[i - 1];
        if (Number.isFinite(e50)) {
          if (h4b === 1 && d1_1020 === 1 &&
              c0 > e50 && r4_1 <= 30.0 && r4_0 > r4_1 &&
              isBullBar && c0 > h1 && br0 >= 0.45) {
            const slAnc = Math.min(l0, l1);
            if (c0 > slAnc) spawnSetupTrade(2, true, i, Math.min(slAnc - a * 0.35, c0 - a * 0.75), a);
          } else if (h4b === -1 && d1_1020 === -1 &&
              c0 < e50 && r4_1 >= 70.0 && r4_0 < r4_1 &&
              isBearBar && c0 < l1 && br0 >= 0.45) {
            const slAnc = Math.max(h0, h1);
            if (c0 < slAnc) spawnSetupTrade(2, false, i, Math.max(slAnc + a * 0.35, c0 + a * 0.75), a);
          }
        }
      }

      // ── SETUP 4: M:92005 (C_M05 / UPG_05 — SMC BOS + IDM/Fib618 + OB, CHAND_30) ──
      if (en92005 && !rollBlockedSmc && vr100Ok && (smcReadyBull || smcReadyBear)) {
        const b1 = Math.abs(c1 - o1);
        const isBullPin = (r0 >= 0.35 * a) && (lw0 / r0 >= 0.50) && (c0 >= o0 || lw0 / r0 >= 0.58);
        const isBearPin = (r0 >= 0.35 * a) && (uw0 / r0 >= 0.50) && (c0 <= o0 || uw0 / r0 >= 0.58);
        const isBullEng = isBullBar && (c1 < o1) && (c0 >= o1) && (b0 >= b1 * 0.90);
        const isBearEng = isBearBar && (c1 > o1) && (c0 <= o1) && (b0 >= b1 * 0.90);
        const bullConf = isBullPin || isBullEng || (isBullBar && br0 >= 0.48);
        const bearConf = isBearPin || isBearEng || (isBearBar && br0 >= 0.48);

        if (smcReadyBull && h4b === 1 && d1_2050 === 1 &&
            l0 <= bosObTop + 0.10 * a && c0 >= bosObBot - 0.15 * a && bullConf) {
          bosUsedSmc = true;
          if (activeObRef) activeObRef.mitigated = true;
          spawnSetupTrade(3, true, i, Math.min(l0, bosObBot) - 0.35 * a, a);
        } else if (smcReadyBear && h4b === -1 && d1_2050 === -1 &&
            h0 >= bosObBot - 0.10 * a && c0 <= bosObTop + 0.15 * a && bearConf) {
          bosUsedSmc = true;
          if (activeObRef) activeObRef.mitigated = true;
          spawnSetupTrade(3, false, i, Math.max(h0, bosObTop) + 0.35 * a, a);
        }
      }
    }

    // ─── 7. Live Regime Status, 4-Lamp Confluence & Pre-Signal Approaching Radar (Bar n-1) ───
    const lastI = n - 1;
    const lastBar = dataList[lastI];
    const lastAtr = atrArr[lastI] || 1.0;
    const lastVolR = (en92005 && !en92001 && !en92003 && !en92004)
      ? (atrSma100[lastI] > 1e-8 ? lastAtr / atrSma100[lastI] : 1.0)
      : (atrSma50[lastI] > 1e-8 ? lastAtr / atrSma50[lastI] : 1.0);
    const lastAdrU = adrUsedArr[lastI];
    const lastNySess = nySessArr[lastI];
    const lastNyMod = nyModArr[lastI];
    const lastUtcHr = utcHrArr[lastI];
    const lastUtcMin = utcMinArr[lastI];
    const lastRoll = avoidRollover && (
      (lastNyMod >= 1010 && lastNyMod <= 1090) ||
      (lastUtcHr === 21 && lastUtcMin >= 55) ||
      (lastUtcHr === 22 && lastUtcMin <= 15)
    );
    const lastH4 = getH4Bias(lastI);
    const lastD1 = (en92005 && !en92001 && !en92003 && !en92004) ? getD1Bias2050(lastI) : getD1Bias1020(lastI);
    const lastD1_1020 = getD1Bias1020(lastI);
    const lastD1_2050 = getD1Bias2050(lastI);

    let regimeState = 'OK';
    let regimeReason = 'TRADE OK';
    if (lastRoll) {
      regimeState = 'OFF';
      regimeReason = 'AUTO-OFF: ROLLOVER';
    } else if (enableRegimeGuard && lastVolR < minVolRatio) {
      regimeState = 'OFF';
      regimeReason = 'AUTO-OFF: DEAD VOL (' + lastVolR.toFixed(2) + ')';
    } else if (enableRegimeGuard && lastVolR > maxVolRatio) {
      regimeState = 'OFF';
      regimeReason = 'AUTO-OFF: NEWS SHOCK (' + lastVolR.toFixed(2) + ')';
    } else if (en92003 && !en92001 && !en92004 && !en92005 && enableRegimeGuard && blockLondonVwap && lastNySess === 2) {
      regimeState = 'OFF';
      regimeReason = 'AUTO-OFF: LONDON BLOCKED (92003)';
    } else if (en92003 && !en92001 && !en92004 && !en92005 && enableRegimeGuard && lastAdrU > maxAdrUsed) {
      regimeState = 'OFF';
      regimeReason = 'AUTO-OFF: ADR EXHAUST (' + lastAdrU.toFixed(2) + 'x)';
    } else if (lastH4 === 0 || lastD1 === 0 || lastH4 !== lastD1) {
      regimeState = 'WAIT';
      regimeReason = 'WAIT HTF ALIGN (H4/D1)';
    } else if (en92003 && enableRegimeGuard && ((blockLondonVwap && lastNySess === 2) || lastAdrU > maxAdrUsed)) {
      regimeState = 'WARN';
      regimeReason = lastNySess === 2 ? 'TRADE OK • 92003 LON OFF' : 'TRADE OK • 92003 ADR OFF';
    }

    // Open Exploration Feature 1: Pre-Signal / Approaching Radar
    const radarHits = [];
    if (enablePreSignalRadar && regimeState !== 'OFF' && lastI >= minWarmup) {
      const lc = lastBar.close, ll = lastBar.low, lh = lastBar.high;
      const e9L = ema9Arr[lastI], e21L = ema21Arr[lastI], e50L = ema50Arr[lastI];
      const vwL = utcVwapArr[lastI], r4L = rsi4Arr[lastI];

      if (en92001 && !openBySetup[0] && Number.isFinite(e9L) && Number.isFinite(e21L) && Number.isFinite(e50L)) {
        if (lastH4 === 1 && lastD1_1020 === 1 && e9L > e21L && e21L > e50L && ll <= e9L + lastAtr * 0.40 && lc >= e50L) {
          radarHits.push('NEAR [92001] EMA ▲');
        } else if (lastH4 === -1 && lastD1_1020 === -1 && e9L < e21L && e21L < e50L && lh >= e9L - lastAtr * 0.40 && lc <= e50L) {
          radarHits.push('NEAR [92001] EMA ▼');
        }
      }
      if (en92003 && !openBySetup[1] && lastUtcHr >= 1 && lastUtcHr <= 19 &&
          !(enableRegimeGuard && blockLondonVwap && lastNySess === 2) &&
          !(enableRegimeGuard && lastAdrU > maxAdrUsed) && Number.isFinite(vwL)) {
        if (lastH4 === 1 && lastD1_1020 === 1 && Math.abs(lc - vwL) <= lastAtr * 0.45) {
          radarHits.push('NEAR [92003] VWAP ▲');
        } else if (lastH4 === -1 && lastD1_1020 === -1 && Math.abs(lc - vwL) <= lastAtr * 0.45) {
          radarHits.push('NEAR [92003] VWAP ▼');
        }
      }
      if (en92004 && !openBySetup[2] && Number.isFinite(e50L)) {
        if (lastH4 === 1 && lastD1_1020 === 1 && lc > e50L && r4L <= 35.0) {
          radarHits.push('NEAR [92004] RSI4:' + r4L.toFixed(0) + ' ▲');
        } else if (lastH4 === -1 && lastD1_1020 === -1 && lc < e50L && r4L >= 65.0) {
          radarHits.push('NEAR [92004] RSI4:' + r4L.toFixed(0) + ' ▼');
        }
      }
      if (en92005 && !openBySetup[3] && hasBos && bosHasOb && !bosUsedSmc) {
        if (bosDir === 1 && lastH4 === 1 && lastD1_2050 === 1 && ll <= bosObTop + lastAtr * 0.55 && lc >= bosObBot - lastAtr * 0.25) {
          radarHits.push('NEAR [92005] SMC-OB ▲');
        } else if (bosDir === -1 && lastH4 === -1 && lastD1_2050 === -1 && lh >= bosObBot - lastAtr * 0.55 && lc <= bosObTop + lastAtr * 0.25) {
          radarHits.push('NEAR [92005] SMC-OB ▼');
        }
      }
    }

    // ─── 8. Per-Setup & Combined Quant Metrics (Strictly Realized Closed Order) ───
    const closedList = [];
    for (let i = 0; i < allTrades.length; i++) {
      if (allTrades[i].status !== 'ACTIVE') closedList.push(allTrades[i]);
    }
    closedList.sort((aT, bT) => (aT.to - bT.to) || (aT.from - bT.from));

    const perSetupStats = [
      { code: '92001', label: 'EMA-PB',    exit: 'EMA20', on: en92001, t: 0, w: 0, gw: 0, gl: 0, netR: 0, netU: 0, pf: 0, wr: 0 },
      { code: '92003', label: 'VWAP-B',    exit: 'CH30',  on: en92003, t: 0, w: 0, gw: 0, gl: 0, netR: 0, netU: 0, pf: 0, wr: 0 },
      { code: '92004', label: 'RSI4-Snap', exit: 'CH30',  on: en92004, t: 0, w: 0, gw: 0, gl: 0, netR: 0, netU: 0, pf: 0, wr: 0 },
      { code: '92005', label: 'SMC-OB',    exit: 'CH30',  on: en92005, t: 0, w: 0, gw: 0, gl: 0, netR: 0, netU: 0, pf: 0, wr: 0 }
    ];

    let bal = accountSize, peakBal = accountSize, maxDdPct = 0.0;
    let totWins = 0, totGw = 0.0, totGl = 0.0, totNetR = 0.0, totNetU = 0.0;
    const eqCurve = [0.0];

    for (let i = 0; i < closedList.length; i++) {
      const tr = closedList[i];
      const ps = perSetupStats[tr.sId];
      ps.t++;
      ps.netR += tr.pnlR;
      ps.netU += tr.pnlUnits;
      if (tr.pnlR > 0) { ps.w++; ps.gw += tr.pnlR; totWins++; totGw += tr.pnlR; }
      else if (tr.pnlR < 0) { ps.gl += Math.abs(tr.pnlR); totGl += Math.abs(tr.pnlR); }

      totNetR += tr.pnlR;
      totNetU += tr.pnlUnits;
      bal *= (1.0 + (riskPct / 100.0) * tr.pnlR);
      if (bal > peakBal) peakBal = bal;
      const dd = peakBal > 0 ? ((peakBal - bal) / peakBal) * 100.0 : 0.0;
      if (dd > maxDdPct) maxDdPct = dd;
      eqCurve.push(((bal - accountSize) / accountSize) * 100.0);
    }

    for (let s = 0; s < 4; s++) {
      const ps = perSetupStats[s];
      ps.wr = ps.t > 0 ? (ps.w / ps.t) * 100.0 : 0.0;
      ps.pf = ps.gl > 1e-6 ? Math.min(9.99, ps.gw / ps.gl) : (ps.gw > 0 ? 9.99 : 0.0);
    }

    const totClosed = closedList.length;
    const totWr = totClosed > 0 ? (totWins / totClosed) * 100.0 : 0.0;
    const totPf = totGl > 1e-6 ? Math.min(9.99, totGw / totGl) : (totGw > 0 ? 9.99 : 0.0);
    const totRetPct = ((bal - accountSize) / accountSize) * 100.0;

    // Extract active live trade (if any) for prominent HUD banner
    let activeLiveTr = null;
    for (let s = 0; s < 4; s++) {
      if (openBySetup[s]) { activeLiveTr = openBySetup[s]; break; }
    }

    // Compact Mini HTF Panel candles
    const h4Panel = (showHtfPanel && h4Series && h4Series[lastI]) ? h4Series[lastI].panelCandles : null;
    const d1Panel = (showHtfPanel && d1Series && d1Series[lastI]) ? d1Series[lastI].panelCandles : null;

    indicator._v6State = {
      n,
      curTfTag,
      tfModeLabel,
      unitShort,
      unitDec,
      riskPct,
      accountSize,
      effSpreadU,
      lastClose: lastBar.close,
      lastAtr,
      ema9Arr,
      ema20Arr,
      ema50Arr,
      utcVwapArr,
      utcDayArr,
      pdh, pdl, pdStart,
      pwh, pwl, pwStart,
      nyMidOpen, nyMidIdx,
      kzBoxes,
      structBreaks,
      obZones,
      trades: allTrades.length > 40 ? allTrades.slice(allTrades.length - 40) : allTrades,
      activeLiveTr,
      en92001, en92003, en92004, en92005,
      regimeState,
      regimeReason,
      lastH4,
      lastD1,
      lastVolR,
      lastAdrU,
      lastSessName: SESS_NAMES[lastNySess],
      radarHits,
      h4Panel,
      d1Panel,
      perSetupStats,
      totClosed,
      totActive: (openBySetup[0] ? 1 : 0) + (openBySetup[1] ? 1 : 0) + (openBySetup[2] ? 1 : 0) + (openBySetup[3] ? 1 : 0),
      totWr,
      totPf,
      totNetR,
      totNetU,
      totRetPct,
      maxDdPct,
      eqCurve: eqCurve.length > 90 ? eqCurve.slice(eqCurve.length - 90) : eqCurve
    };

    return res;
  },

  draw(args) {
    const { ctx, indicator } = args;
    const st = indicator._v6State;
    if (!st || !ctx) return false;

    const inp = indicator.extendData?.inputs || {};
    const showEmaRibbon = Boolean(inp.showEmaRibbon ?? true);
    const showDailyVwap = Boolean(inp.showDailyVwap ?? true);
    const showSmcObIdm = Boolean(inp.showSmcObIdm ?? true);
    const showStructure = Boolean(inp.showStructure ?? true);
    const showKeyLevels = Boolean(inp.showKeyLevels ?? true);
    const showKillzones = Boolean(inp.showKillzones ?? false);
    const showHtfPanel = Boolean(inp.showHtfPanel ?? true);
    const showRrBoxes = Boolean(inp.showRrBoxes ?? true);
    const showTrailLine = Boolean(inp.showTrailLine ?? true);
    const showAlertMarkers = Boolean(inp.showAlertMarkers ?? true);
    const sniperFocus = Boolean(inp.sniperFocus ?? true);
    const smartDeclutter = Boolean(inp.smartDeclutter ?? true);
    const showHud = Boolean(inp.showHud ?? true);
    const showQuantDock = Boolean(inp.showQuantDock ?? true);
    const hudPos = inp.hudPos || 'Trên Phải';
    const minVolRatio = Number(inp.minVolRatio ?? 0.55);
    const maxVolRatio = Number(inp.maxVolRatio ?? 2.50);
    const maxAdrUsed = Number(inp.maxAdrUsed ?? 1.35);

    const bullCol = inp.bullColor || '#00e676';
    const bearCol = inp.bearColor || '#ff5252';
    const accentCol = inp.accentColor || '#38bdf8';
    const vwapCol = inp.vwapColor || '#ffd600';
    const emaFastCol = inp.emaFastColor || '#22d3ee';
    const emaSlowCol = inp.emaSlowColor || '#a855f7';
    const trailCol = inp.trailColor || '#f59e0b';
    const zoneOp = bv.clamp(Number(inp.zoneOpacity ?? 0.14), 0.04, 0.45);
    const lineW = bv.clamp(Number(inp.lineWidth ?? 2), 1, 4);

    const { left, top, right, bottom, width, height } = bv.bounds(args);
    if (width < 110 || height < 50) return false;
    const isNarrow = width < 560;

    const fmtCd = (periodMs) => {
      const rem = Math.max(0, Math.floor((periodMs - (Date.now() % periodMs)) / 1000));
      const hh = Math.floor(rem / 3600);
      const mm = Math.floor((rem % 3600) / 60);
      const ss = rem % 60;
      return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
    };

    const drawRoundRect = (x, y, w, h, r) => {
      const rr = Math.min(r, w * 0.5, h * 0.5);
      ctx.beginPath();
      ctx.moveTo(x + rr, y);
      ctx.lineTo(x + w - rr, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
      ctx.lineTo(x + w, y + h - rr);
      ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
      ctx.lineTo(x + rr, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
      ctx.lineTo(x, y + rr);
      ctx.quadraticCurveTo(x, y, x + rr, y);
      ctx.closePath();
    };

    const drawEquityCurve = (x, y, w, h, eq, positive) => {
      if (!eq || eq.length < 2 || w < 40 || h < 20) return;
      let mn = 0, mx = 0;
      for (let i = 0; i < eq.length; i++) {
        if (eq[i] < mn) mn = eq[i];
        if (eq[i] > mx) mx = eq[i];
      }
      const span = Math.max(0.25, mx - mn);
      const zeroY = y + h - ((0 - mn) / span) * h;

      ctx.strokeStyle = 'rgba(148,163,184,0.22)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, zeroY);
      ctx.lineTo(x + w, zeroY);
      ctx.stroke();
      ctx.setLineDash([]);

      const col = positive ? bullCol : bearCol;
      ctx.beginPath();
      for (let i = 0; i < eq.length; i++) {
        const px = x + (i / (eq.length - 1)) * w;
        const py = y + h - ((eq[i] - mn) / span) * h;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.lineTo(x + w, zeroY);
      ctx.lineTo(x, zeroY);
      ctx.closePath();
      ctx.fillStyle = bv.withAlpha(col, 0.12);
      ctx.fill();
    };

    const drawQuantPanel = (x, y, w, h, isFullPane) => {
      drawRoundRect(x, y, w, h, 6);
      ctx.fillStyle = 'rgba(10,16,28,0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.28)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const fBold = bv.font(args, { size: isNarrow ? 9 : 10, weight: 'bold' }).css;
      const fReg = bv.font(args, { size: isNarrow ? 8.5 : 9.5, weight: 'normal' }).css;
      ctx.textBaseline = 'middle';

      // Header Row
      ctx.font = fBold;
      ctx.textAlign = 'left';
      ctx.fillStyle = vwapCol;
      ctx.fillText('BANGFX V6 QUANT • ' + st.tfModeLabel, x + 8, y + 13);

      const retStr = (st.totRetPct >= 0 ? '+' : '') + st.totRetPct.toFixed(1) + '%';
      const uStr = (st.totNetU >= 0 ? '+' : '') + st.totNetU.toFixed(1) + st.unitShort;
      const sumStr = st.totClosed + 'T | WR ' + st.totWr.toFixed(0) + '% | PF ' + st.totPf.toFixed(2) + ' | ' + retStr + ' (' + uStr + ') | DD -' + st.maxDdPct.toFixed(1) + '%';

      if (isNarrow && !isFullPane) {
        ctx.fillStyle = st.totRetPct >= 0 ? bullCol : bearCol;
        ctx.fillText(sumStr, x + 8, y + 30);
        return;
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = st.totRetPct >= 0 ? bullCol : bearCol;
      ctx.fillText(sumStr, x + w - 8, y + 13);

      // Divider
      ctx.strokeStyle = 'rgba(148,163,184,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 6, y + 23);
      ctx.lineTo(x + w - 6, y + 23);
      ctx.stroke();

      const eqW = (w >= 410 && h >= 70) ? Math.min(180, Math.floor(w * 0.30)) : 0;
      const tblW = w - eqW - 14;

      if (h >= 78) {
        // 4-Setup Breakdown Table
        ctx.font = fReg;
        const rowH = Math.min(16, (h - 32) / 4.2);
        const startY = y + 32;
        for (let s = 0; s < 4; s++) {
          const ps = st.perSetupStats[s];
          const ry = startY + s * rowH;
          if (ry > y + h - 8) break;
          ctx.textAlign = 'left';
          ctx.fillStyle = ps.on ? '#e2e8f0' : '#64748b';
          ctx.fillText((ps.on ? '● ' : '○ ') + ps.code + ' ' + ps.label, x + 8, ry);

          const c2 = x + Math.min(155, tblW * 0.44);
          const c3 = x + Math.min(220, tblW * 0.64);
          const c4 = x + tblW - 4;

          ctx.fillStyle = ps.on ? '#94a3b8' : '#475569';
          ctx.fillText(ps.t + 'T  ' + ps.wr.toFixed(0) + '%', c2, ry);
          ctx.fillStyle = ps.pf >= 1.4 ? bullCol : (ps.pf >= 1.0 ? '#e2e8f0' : '#94a3b8');
          ctx.fillText('PF ' + ps.pf.toFixed(2), c3, ry);

          ctx.textAlign = 'right';
          ctx.fillStyle = ps.netR >= 0 ? bullCol : bearCol;
          ctx.fillText((ps.netR >= 0 ? '+' : '') + ps.netR.toFixed(1) + 'R', c4, ry);
        }
      } else {
        // Ultra-compact horizontal strip for short height
        ctx.font = fReg;
        ctx.textAlign = 'left';
        let parts = '';
        for (let s = 0; s < 4; s++) {
          const ps = st.perSetupStats[s];
          if (!ps.on && ps.t === 0) continue;
          parts += (parts ? '   ' : '') + '[' + ps.code + '] ' + ps.t + 'T PF ' + ps.pf.toFixed(2) + ' ' + (ps.netR >= 0 ? '+' : '') + ps.netR.toFixed(1) + 'R';
        }
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(parts || 'Chưa có lệnh đóng trong khung dữ liệu hiện tại', x + 8, y + 36);
      }

      if (eqW > 0) {
        drawEquityCurve(x + w - eqW - 6, y + 28, eqW, h - 34, st.eqCurve, st.totRetPct >= 0);
      }
    };

    ctx.save();
    ctx.setLineDash([]);

    // ─── MODE B: SUB-PANE (Overlay = OFF) ───
    if (args.onChart === false) {
      indicator._hasSubPane = true;
      if (typeof bv.forceOverlay === 'function') bv.forceOverlay(args);
      if (showQuantDock) {
        drawQuantPanel(left + 4, top + 4, width - 8, Math.min(height - 8, 124), true);
      }
      ctx.restore();
      return false;
    }

    // ─── MODE A: MAIN CANDLE PANE (Overlay = ON or forceOverlay pass) ───
    const { from: visFrom, to: visTo } = bv.visible(args);
    const visBars = Math.max(1, visTo - visFrom + 1);
    const declutter = smartDeclutter && (visBars > 170 || isNarrow);
    const focusAlpha = (price) => {
      if (!sniperFocus || !Number.isFinite(price)) return 1.0;
      return Math.abs(price - st.lastClose) <= st.lastAtr * 4.5 ? 1.0 : 0.28;
    };

    const iStart = Math.max(0, Math.floor(visFrom));
    const iEnd = Math.min(st.n - 1, Math.ceil(visTo));

    // 1. Killzones Background
    if (showKillzones && st.kzBoxes.length > 0) {
      const kzColors = { 1: '#8b5cf6', 2: '#38bdf8', 3: '#00e676', 4: '#f59e0b' };
      for (let i = 0; i < st.kzBoxes.length; i++) {
        const kb = st.kzBoxes[i];
        if (kb.toIndex < visFrom || kb.fromIndex > visTo) continue;
        const col = kzColors[kb.sc] || accentCol;
        bv.box(args, {
          fromIndex: kb.fromIndex, toIndex: kb.toIndex, top: kb.top, bottom: kb.bottom,
          color: col, fillOpacity: Math.min(0.08, zoneOp * 0.55), borderOpacity: 0.25,
          under: true, text: declutter ? '' : kb.name, forceOverlay: true
        });
      }
    }

    // 2. EMA Ribbon (EMA 20 / EMA 50 + Subtle Fill + EMA 9 guide)
    if (showEmaRibbon && iEnd > iStart) {
      // Soft ribbon fill between EMA20 and EMA50
      const pts20 = [];
      const pts50 = [];
      for (let i = iStart; i <= iEnd; i++) {
        const v20 = st.ema20Arr[i], v50 = st.ema50Arr[i];
        if (!Number.isFinite(v20) || !Number.isFinite(v50)) continue;
        const x = bv.xOfIndex(args, i);
        const y20 = bv.yOfPrice(args, v20);
        const y50 = bv.yOfPrice(args, v50);
        if (Number.isFinite(x) && Number.isFinite(y20) && Number.isFinite(y50)) {
          pts20.push({ x, y: y20, bull: v20 >= v50 });
          pts50.push({ x, y: y50 });
        }
      }
      if (pts20.length >= 2) {
        const lastBullRibbon = pts20[pts20.length - 1].bull;
        ctx.beginPath();
        ctx.moveTo(pts20[0].x, pts20[0].y);
        for (let k = 1; k < pts20.length; k++) ctx.lineTo(pts20[k].x, pts20[k].y);
        for (let k = pts50.length - 1; k >= 0; k--) ctx.lineTo(pts50[k].x, pts50[k].y);
        ctx.closePath();
        ctx.fillStyle = bv.withAlpha(lastBullRibbon ? bullCol : bearCol, 0.055);
        ctx.fill();

        // EMA 20 line
        ctx.beginPath();
        ctx.moveTo(pts20[0].x, pts20[0].y);
        for (let k = 1; k < pts20.length; k++) ctx.lineTo(pts20[k].x, pts20[k].y);
        ctx.strokeStyle = bv.withAlpha(emaFastCol, 0.88);
        ctx.lineWidth = lineW * 0.85;
        ctx.stroke();

        // EMA 50 line
        ctx.beginPath();
        ctx.moveTo(pts50[0].x, pts50[0].y);
        for (let k = 1; k < pts50.length; k++) ctx.lineTo(pts50[k].x, pts50[k].y);
        ctx.strokeStyle = bv.withAlpha(emaSlowCol, 0.90);
        ctx.lineWidth = lineW;
        ctx.stroke();
      }

      // Subtle EMA 9 guide when 92001 active
      if (st.en92001) {
        ctx.beginPath();
        let started = false;
        for (let i = iStart; i <= iEnd; i++) {
          const v9 = st.ema9Arr[i];
          if (!Number.isFinite(v9)) continue;
          const x = bv.xOfIndex(args, i), y = bv.yOfPrice(args, v9);
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = bv.withAlpha(emaFastCol, 0.42);
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 3. Daily UTC VWAP (Clean breaks on UTC day reset — zero diagonal jump artifacts)
    if (showDailyVwap && iEnd > iStart) {
      ctx.beginPath();
      let started = false;
      let prevDay = -1;
      for (let i = iStart; i <= iEnd; i++) {
        const vw = st.utcVwapArr[i];
        const dk = st.utcDayArr[i];
        if (!Number.isFinite(vw)) { started = false; continue; }
        const x = bv.xOfIndex(args, i), y = bv.yOfPrice(args, vw);
        if (!Number.isFinite(x) || !Number.isFinite(y)) { started = false; continue; }
        if (!started || dk !== prevDay) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
        prevDay = dk;
      }
      ctx.strokeStyle = bv.withAlpha(vwapCol, 0.92);
      ctx.lineWidth = lineW * 0.9;
      ctx.stroke();
    }

    // 4. Key Liquidity Levels (PDH/PDL, PWH/PWL, NY Midnight Open)
    if (showKeyLevels) {
      const rightIdx = st.n - 1;
      const lvlDefs = [
        { p: st.pdh, from: st.pdStart, txt: 'PDH', col: '#f87171', dash: [4, 4] },
        { p: st.pdl, from: st.pdStart, txt: 'PDL', col: '#34d399', dash: [4, 4] },
        { p: st.pwh, from: st.pwStart, txt: 'PWH', col: '#fb923c', dash: [6, 3] },
        { p: st.pwl, from: st.pwStart, txt: 'PWL', col: '#2dd4bf', dash: [6, 3] },
        { p: st.nyMidOpen, from: st.nyMidIdx, txt: 'NY Open', col: '#e2e8f0', dash: [2, 3] }
      ];
      for (let k = 0; k < lvlDefs.length; k++) {
        const lv = lvlDefs[k];
        if (!Number.isFinite(lv.p)) continue;
        const fa = focusAlpha(lv.p);
        const fIdx = Math.max(iStart, Math.min(lv.from, rightIdx));
        bv.line(args, {
          fromIndex: fIdx, toIndex: rightIdx + 2, price: lv.p,
          color: lv.col, width: 1, opacity: 0.65 * fa, dash: lv.dash, forceOverlay: true
        });
        if (!declutter || fa > 0.5) {
          bv.text(args, {
            index: rightIdx + 2, price: lv.p, text: lv.txt + ' ' + bv.priceText(args, lv.p),
            color: bv.withAlpha(lv.col, 0.90 * fa), align: 'left', baseline: 'middle',
            size: 9, weight: 'bold', offsetX: 3, forceOverlay: true
          });
        }
      }
    }

    // 5. Auto Structure Breaks (MSS / BOS)
    if (showStructure && st.structBreaks.length > 0) {
      for (let i = 0; i < st.structBreaks.length; i++) {
        const sb = st.structBreaks[i];
        if (sb.toIndex < visFrom || sb.fromIndex > visTo) continue;
        const fa = focusAlpha(sb.price);
        const col = sb.isBull ? bullCol : bearCol;
        bv.line(args, {
          fromIndex: sb.fromIndex, toIndex: sb.toIndex, price: sb.price,
          color: col, width: sb.kind === 'MSS' ? 1.5 : 1,
          opacity: (sb.kind === 'MSS' ? 0.80 : 0.55) * fa,
          dash: sb.kind === 'MSS' ? [] : [4, 3], forceOverlay: true
        });
        if (!declutter || sb.kind === 'MSS') {
          const midIdx = Math.round((sb.fromIndex + sb.toIndex) * 0.5);
          bv.text(args, {
            index: midIdx, price: sb.price, text: sb.kind,
            color: bv.withAlpha(col, 0.85 * fa), align: 'center',
            baseline: sb.isBull ? 'bottom' : 'top', size: 8.5, weight: 'bold',
            offsetY: sb.isBull ? -2 : 2, forceOverlay: true
          });
        }
      }
    }

    // 6. Live SMC Order Block + Inducement (IDM) Zones (M:92005)
    if (showSmcObIdm && st.obZones.length > 0) {
      for (let i = 0; i < st.obZones.length; i++) {
        const z = st.obZones[i];
        const endIdx = z.active ? (st.n - 1 + 3) : z.toIndex;
        if (endIdx < visFrom || z.fromIndex > visTo) continue;
        const midP = (z.top + z.bottom) * 0.5;
        const fa = z.active ? 1.0 : (0.45 * focusAlpha(midP));
        const col = z.isBull ? accentCol : bearCol;

        bv.box(args, {
          fromIndex: z.fromIndex, toIndex: endIdx, top: z.top, bottom: z.bottom,
          color: col, fillOpacity: (z.active ? zoneOp * 1.15 : zoneOp * 0.50) * fa,
          borderOpacity: (z.active ? 0.78 : 0.35) * fa, under: true, forceOverlay: true
        });

        if (z.active || !declutter) {
          const tag = (z.isBull ? 'SMC BULL OB' : 'SMC BEAR OB') + (z.idmSwept ? ' • IDM✓' : '');
          bv.label(args, {
            index: z.fromIndex, price: z.isBull ? z.bottom : z.top, text: tag,
            color: '#0b1220', background: bv.withAlpha(col, 0.90 * fa),
            size: 8.5, weight: 'bold', align: 'left', baseline: z.isBull ? 'top' : 'bottom',
            offsetY: z.isBull ? 2 : -2, forceOverlay: true
          });
        }

        if (z.idmLvl > 0 && z.idmBar >= 0 && (z.active || !declutter)) {
          bv.line(args, {
            fromIndex: z.idmBar, toIndex: endIdx, price: z.idmLvl,
            color: vwapCol, width: 1.2, opacity: 0.75 * fa, dash: [3, 3], forceOverlay: true
          });
          bv.text(args, {
            index: endIdx, price: z.idmLvl, text: z.idmSwept ? 'IDM ✓' : 'IDM $',
            color: bv.withAlpha(vwapCol, 0.92 * fa), align: 'left', baseline: 'middle',
            size: 8.5, weight: 'bold', offsetX: 3, forceOverlay: true
          });
        }
      }
    }

    // 7. V6 Trade Plan R:R Boxes, Dynamic Trailing SL Lines & Entry/Lot Labels
    if (st.trades.length > 0) {
      const latestIdx = st.trades.length - 1;
      for (let i = 0; i < st.trades.length; i++) {
        const tr = st.trades[i];
        const boxTo = tr.status === 'ACTIVE' ? (st.n - 1 + 4) : Math.max(tr.to, tr.from + 2);
        if (boxTo < visFrom || tr.sigBar > visTo) continue;

        const isLatest = (i === latestIdx) || (tr.status === 'ACTIVE');

        if (showRrBoxes) {
          // Green Reward Zone: cap visual height at max(tp1, exit/3R) so 15R hard TP never squishes chart
          const ref3R = tr.isBull ? (tr.entry + tr.risk * 3.0) : (tr.entry - tr.risk * 3.0);
          let greenEdge = ref3R;
          if (tr.status !== 'ACTIVE') {
            if (tr.pnlR > 0.2) greenEdge = tr.exitPrice;
            else greenEdge = tr.tp1;
          }
          const gTop = tr.isBull ? Math.max(tr.entry, greenEdge) : tr.entry;
          const gBot = tr.isBull ? tr.entry : Math.min(tr.entry, greenEdge);
          const rTop = tr.isBull ? tr.entry : tr.sl;
          const rBot = tr.isBull ? tr.sl : tr.entry;

          bv.box(args, {
            fromIndex: tr.from, toIndex: boxTo, top: gTop, bottom: gBot,
            color: bullCol, fillOpacity: isLatest ? 0.11 : 0.06, borderOpacity: isLatest ? 0.55 : 0.28,
            under: true, forceOverlay: true
          });
          bv.box(args, {
            fromIndex: tr.from, toIndex: boxTo, top: rTop, bottom: rBot,
            color: bearCol, fillOpacity: isLatest ? 0.12 : 0.06, borderOpacity: isLatest ? 0.55 : 0.28,
            under: true, forceOverlay: true
          });

          // TP1 (BE Lock) milestone line
          bv.line(args, {
            fromIndex: tr.from, toIndex: boxTo, price: tr.tp1,
            color: vwapCol, width: 1, opacity: isLatest ? 0.72 : 0.35, dash: [3, 3], forceOverlay: true
          });
          if (isLatest) {
            bv.text(args, {
              index: boxTo, price: tr.tp1,
              text: 'TP1 BE (' + tr.rrTp1.toFixed(1) + 'R)',
              color: vwapCol, align: 'left', baseline: 'middle', size: 8.5, weight: 'bold', offsetX: 3, forceOverlay: true
            });
          }
        }

        // Dynamic Stepped Trailing SL Path (TRAIL_EMA20 / CHAND_30)
        if (showTrailLine && tr.trailPts && tr.trailPts.length >= 1) {
          ctx.beginPath();
          let started = false;
          let prevY = NaN;
          for (let p = 0; p < tr.trailPts.length; p++) {
            const pt = tr.trailPts[p];
            const x = bv.xOfIndex(args, pt.idx);
            const y = bv.yOfPrice(args, pt.sl);
            if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
            if (!started) {
              ctx.moveTo(x, y);
              started = true;
            } else {
              // Stepped horizontal-then-vertical trail transition
              if (Number.isFinite(prevY)) ctx.lineTo(x, prevY);
              ctx.lineTo(x, y);
            }
            prevY = y;
          }
          if (started && tr.status === 'ACTIVE') {
            const xEnd = bv.xOfIndex(args, boxTo);
            if (Number.isFinite(xEnd) && Number.isFinite(prevY)) ctx.lineTo(xEnd, prevY);
          }
          ctx.strokeStyle = bv.withAlpha(trailCol, isLatest ? 0.96 : 0.68);
          ctx.lineWidth = isLatest ? Math.max(2, lineW) : 1.5;
          ctx.stroke();

          if (isLatest && tr.status === 'ACTIVE') {
            bv.label(args, {
              index: boxTo, price: tr.curSl,
              text: (tr.hitTp1 ? 'TRAIL SL ' : 'SL ') + bv.priceText(args, tr.curSl),
              color: '#0b1220', background: tr.hitTp1 ? trailCol : bearCol,
              size: 8.5, weight: 'bold', align: 'left', baseline: 'middle', offsetX: 2, forceOverlay: true
            });
          }
        }

        // Signal Marker & Auto Lot Trade Plan Chip
        if (showAlertMarkers) {
          const dirTxt = tr.isBull ? 'BUY' : 'SELL';
          const bgCol = tr.status === 'ACTIVE'
            ? (tr.isBull ? '#059669' : '#dc2626')
            : (tr.pnlR >= 0 ? '#059669' : '#dc2626');
          let chipText = '';
          if (tr.status === 'ACTIVE' || isLatest) {
            const slDistStr = tr.riskUnits.toFixed(st.unitDec) + st.unitShort;
            if (tr.status === 'ACTIVE') {
              chipText = dirTxt + ' [' + tr.code + '] ' + tr.label + ' | SL -' + slDistStr + ' | Lot ' + tr.lot.toFixed(2) + ' (' + st.riskPct.toFixed(1) + '%)';
            } else {
              chipText = dirTxt + ' [' + tr.code + '] ' + tr.status + ' ' + (tr.pnlR >= 0 ? '+' : '') + tr.pnlR.toFixed(2) + 'R | Lot ' + tr.lot.toFixed(2);
            }
          } else if (!declutter) {
            chipText = dirTxt + ' ' + tr.code + ' ' + (tr.pnlR >= 0 ? '+' : '') + tr.pnlR.toFixed(1) + 'R';
          }

          if (chipText) {
            bv.label(args, {
              index: tr.sigBar, price: tr.sl,
              text: chipText, color: '#ffffff', background: bgCol,
              size: isLatest ? 9.5 : 8.5, weight: 'bold', align: 'left',
              baseline: tr.isBull ? 'top' : 'bottom',
              offsetY: tr.isBull ? 4 : -4, forceOverlay: true
            });
          }
        }
      }
    }

    // 8. Top-Corner Zero-Draw Assistant HUD (Regime Banner + 4-Lamp Confluence + Radar + Active Trade)
    let hudBottomY = top + 8;
    const hudLeftAlign = hudPos === 'Trên Trái';
    const hudW = isNarrow ? Math.min(width - 16, 260) : 292;
    const hudX = hudLeftAlign ? (left + 10) : (right - hudW - 10);

    if (showHud) {
      const hasRadar = st.radarHits.length > 0;
      const hasActive = Boolean(st.activeLiveTr);
      const hudH = (isNarrow ? 66 : 74) + (hasRadar ? 20 : 0) + (hasActive ? 20 : 0);
      const hudY = top + 10;
      hudBottomY = hudY + hudH + 6;

      drawRoundRect(hudX, hudY, hudW, hudH, 7);
      ctx.fillStyle = 'rgba(10,16,28,0.92)';
      ctx.fill();

      const borderCol = st.regimeState === 'OFF'
        ? 'rgba(239,68,68,0.65)'
        : st.regimeState === 'OK'
          ? 'rgba(16,185,129,0.55)'
          : 'rgba(245,158,11,0.55)';
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Regime Status Banner Strip
      const bannerBg = st.regimeState === 'OFF'
        ? 'rgba(220,38,38,0.88)'
        : st.regimeState === 'OK'
          ? 'rgba(5,150,105,0.88)'
          : 'rgba(217,119,6,0.88)';
      drawRoundRect(hudX + 4, hudY + 4, hudW - 8, 20, 4);
      ctx.fillStyle = bannerBg;
      ctx.fill();

      ctx.font = bv.font(args, { size: isNarrow ? 9 : 10, weight: 'bold' }).css;
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(st.regimeReason, hudX + 10, hudY + 14);
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,255,255,0.88)';
      ctx.fillText(st.lastSessName + ' • ' + st.curTfTag, hudX + hudW - 10, hudY + 14);

      // 4-Lamp MTF Confluence Traffic Lights (H4 | D1 | VolR | ADR)
      const lampY = hudY + 36;
      const lamps = [
        { lbl: 'H4 ' + (st.lastH4 === 1 ? '▲' : st.lastH4 === -1 ? '▼' : '—'), col: st.lastH4 === 1 ? bullCol : st.lastH4 === -1 ? bearCol : '#94a3b8' },
        { lbl: 'D1 ' + (st.lastD1 === 1 ? '▲' : st.lastD1 === -1 ? '▼' : '—'), col: st.lastD1 === 1 ? bullCol : st.lastD1 === -1 ? bearCol : '#94a3b8' },
        { lbl: 'VR ' + st.lastVolR.toFixed(2), col: (st.lastVolR >= minVolRatio && st.lastVolR <= maxVolRatio) ? bullCol : bearCol },
        { lbl: 'ADR ' + st.lastAdrU.toFixed(2) + 'x', col: st.lastAdrU <= maxAdrUsed ? bullCol : '#f59e0b' }
      ];
      const cellW = (hudW - 12) / 4;
      ctx.font = bv.font(args, { size: isNarrow ? 8.5 : 9, weight: 'bold' }).css;
      for (let k = 0; k < 4; k++) {
        const lx = hudX + 6 + k * cellW;
        drawRoundRect(lx + 1, lampY - 9, cellW - 3, 18, 4);
        ctx.fillStyle = bv.withAlpha(lamps[k].col, 0.14);
        ctx.fill();
        ctx.strokeStyle = bv.withAlpha(lamps[k].col, 0.45);
        ctx.lineWidth = 0.8;
        ctx.stroke();

        ctx.fillStyle = lamps[k].col;
        ctx.textAlign = 'center';
        ctx.fillText(lamps[k].lbl, lx + cellW * 0.5, lampY);
      }

      // Active V6 Setups & Mode Info Line
      ctx.font = bv.font(args, { size: 9, weight: 'normal' }).css;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      let onList = '';
      if (st.en92001) onList += '92001 ';
      if (st.en92003) onList += '92003 ';
      if (st.en92004) onList += '92004 ';
      if (st.en92005) onList += '92005 ';
      ctx.fillText('V6 Active: ' + (onList || 'NONE') + '• Sp ' + st.effSpreadU.toFixed(1) + st.unitShort, hudX + 8, hudY + (isNarrow ? 56 : 60));

      let nextY = hudY + (isNarrow ? 68 : 74);

      // Pre-Signal / Approaching Radar Strip
      if (hasRadar) {
        drawRoundRect(hudX + 5, nextY - 2, hudW - 10, 18, 4);
        ctx.fillStyle = 'rgba(56,189,248,0.18)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56,189,248,0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = bv.font(args, { size: 9, weight: 'bold' }).css;
        ctx.fillStyle = '#38bdf8';
        ctx.textAlign = 'left';
        ctx.fillText('RADAR: ' + st.radarHits.join(' | '), hudX + 10, nextY + 7);
        nextY += 20;
      }

      // Live Active Position Summary Strip
      if (hasActive) {
        const at = st.activeLiveTr;
        drawRoundRect(hudX + 5, nextY - 2, hudW - 10, 18, 4);
        ctx.fillStyle = bv.withAlpha(at.isBull ? bullCol : bearCol, 0.18);
        ctx.fill();
        ctx.strokeStyle = bv.withAlpha(at.isBull ? bullCol : bearCol, 0.55);
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.font = bv.font(args, { size: 9, weight: 'bold' }).css;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'left';
        ctx.fillText(
          'LIVE ' + (at.isBull ? 'BUY' : 'SELL') + ' [' + at.code + '] Lot ' + at.lot.toFixed(2) + ' • SL ' + bv.priceText(args, at.curSl),
          hudX + 10, nextY + 7
        );
      }
    }

    // 9. Mini HTF Candles Panel (H4 + D1 + Real-Time HH:MM:SS Countdown, auto-hidden on mobile)
    if (showHtfPanel && !isNarrow && (st.h4Panel || st.d1Panel)) {
      const pW = hudW;
      const pH = 74;
      const pX = hudX;
      const pY = hudBottomY;

      drawRoundRect(pX, pY, pW, pH, 6);
      ctx.fillStyle = 'rgba(10,16,28,0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,0.24)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const drawMiniTf = (bx, by, bw, bh, title, bias, candles, cdText) => {
        ctx.font = bv.font(args, { size: 9, weight: 'bold' }).css;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = bias === 1 ? bullCol : bias === -1 ? bearCol : '#94a3b8';
        ctx.fillText(title + ' ' + (bias === 1 ? '▲' : bias === -1 ? '▼' : '—'), bx + 6, by + 11);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#94a3b8';
        ctx.font = bv.font(args, { size: 8.5, weight: 'normal' }).css;
        ctx.fillText(cdText, bx + bw - 6, by + 11);

        if (!candles || candles.length === 0) return;
        let hi = -1e18, lo = 1e18;
        for (let c = 0; c < candles.length; c++) {
          if (candles[c].high > hi) hi = candles[c].high;
          if (candles[c].low < lo) lo = candles[c].low;
        }
        const sp = Math.max(1e-6, hi - lo);
        const topC = by + 22, botC = by + bh - 6, ch = Math.max(10, botC - topC);
        const stepX = (bw - 20) / Math.max(1, candles.length);

        for (let c = 0; c < candles.length; c++) {
          const cd = candles[c];
          const cx = bx + 10 + (c + 0.5) * stepX;
          const yH = topC + ((hi - cd.high) / sp) * ch;
          const yL = topC + ((hi - cd.low) / sp) * ch;
          const yO = topC + ((hi - cd.open) / sp) * ch;
          const yC = topC + ((hi - cd.close) / sp) * ch;
          const col = cd.close >= cd.open ? bullCol : bearCol;

          ctx.strokeStyle = col;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(cx, yH);
          ctx.lineTo(cx, yL);
          ctx.stroke();

          const bTop = Math.min(yO, yC);
          const bH = Math.max(2, Math.abs(yC - yO));
          const bW = Math.max(5, stepX * 0.52);
          ctx.fillStyle = col;
          ctx.fillRect(cx - bW * 0.5, bTop, bW, bH);
        }
      };

      const halfW = Math.floor(pW * 0.5);
      drawMiniTf(pX, pY, halfW, pH, 'H4', st.lastH4, st.h4Panel, fmtCd(14400000));
      ctx.strokeStyle = 'rgba(148,163,184,0.18)';
      ctx.beginPath();
      ctx.moveTo(pX + halfW, pY + 6);
      ctx.lineTo(pX + halfW, pY + pH - 6);
      ctx.stroke();
      drawMiniTf(pX + halfW, pY, pW - halfW, pH, 'D1', st.lastD1, st.d1Panel, fmtCd(86400000));
    }

    // 10. Compact Bottom Quant Dock (Only when Overlay = ON, never duplicates Sub-pane)
    if (showQuantDock && !indicator._hasSubPane) {
      const dockW = isNarrow ? (width - 12) : Math.min(width - 20, 500);
      const dockH = isNarrow ? 42 : 98;
      drawQuantPanel(left + 6, bottom - dockH - 6, dockW, dockH, false);
    }

    ctx.restore();
    return false;
  }
};
