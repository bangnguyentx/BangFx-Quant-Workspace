/**
 * BangFx Quant Portfolio & Bot Analytics Engine
 * 100% Real-Data Single-Pass Chronological Compounding & Attribution Engine.
 * Metric Standard: STRICT Avg RR (Mean Win R / Mean Loss R).
 */

const DAY_SEC = 86400;
const WEEKDAYS_VI = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export function hydrateSandboxBundle(bundle) {
  const botMap = new Map();
  for (const b of bundle.bots) {
    botMap.set(b.magic, b);
  }
  const reasons = bundle.reasons || [];
  const trades = new Array(bundle.trades.length);
  for (let i = 0; i < bundle.trades.length; i++) {
    const t = bundle.trades[i];
    const magic = t[0];
    const bot = botMap.get(magic);
    const openTs = t[2];
    const closeTs = t[3];
    const openDt = new Date(openTs * 1000);
    const closeDt = new Date(closeTs * 1000);
    const closeYmd = closeDt.toISOString().slice(0, 10);
    const closeYm = closeYmd.slice(0, 7);

    trades[i] = {
      id: `SIM_${magic}_${t[1]}`,
      accountId: "SANDBOX_12M_VANTAGE",
      magic,
      botId: bot ? bot.botId : `M${magic}`,
      suite: bot ? bot.suite : "OTHER",
      tier: bot ? bot.tier : "PROP",
      symbol: bot ? bot.symbol : "UNKNOWN",
      tf: bot ? bot.tf : "M15",
      holdClass: bot ? bot.holdClass : "SWING_WEEKEND",
      verdict: bot ? bot.verdict : "PASS",
      openTs,
      closeTs,
      openIso: openDt.toISOString().slice(0, 16).replace("T", " "),
      closeIso: closeDt.toISOString().slice(0, 16).replace("T", " "),
      closeYmd,
      closeYm,
      weekday: openDt.getUTCDay(),
      hourUtc: openDt.getUTCHours(),
      dir: t[4] === 1 ? "BUY" : "SELL",
      rMultiple: t[5],
      openPx: t[6],
      closePx: t[7],
      sl: t[8],
      tp: t[9],
      commission: 0,
      swap: 0,
      liveNetMoney: null, // Computed dynamically from riskPct simulator in sandbox
      reason: reasons[t[10]] || "EXIT",
      isOos: t[11] === 1,
      defaultRisk: bot ? bot.defaultRisk : 0.25,
    };
  }
  return { botMap, trades };
}

export function hydrateLiveTrades(rows, botMap) {
  const trades = [];
  for (const r of rows) {
    const magic = Number(r.magic_number || 0);
    const bot = botMap.get(magic);
    const openMs = Date.parse(r.open_time_utc || r.close_time_utc);
    const closeMs = Date.parse(r.close_time_utc || r.open_time_utc);
    const openTs = Number.isFinite(openMs) ? Math.floor(openMs / 1000) : 0;
    const closeTs = Number.isFinite(closeMs) ? Math.floor(closeMs / 1000) : openTs;
    const openDt = new Date(openTs * 1000);
    const closeDt = new Date(closeTs * 1000);
    const closeYmd = closeDt.toISOString().slice(0, 10);
    const closeYm = closeYmd.slice(0, 7);

    trades.push({
      id: String(r.position_id),
      accountId: String(r.account_id || "LIVE"),
      magic,
      botId: r.bot_id || bot?.botId || (magic ? `M${magic}` : "MANUAL"),
      suite: r.suite || bot?.suite || "LIVE",
      tier: r.tier || bot?.tier || "PROP",
      symbol: String(r.symbol || bot?.symbol || "UNKNOWN").toUpperCase(),
      tf: r.tf || bot?.tf || "—",
      holdClass: r.hold_class || bot?.holdClass || "SWING_WEEKEND",
      verdict: r.verdict || bot?.verdict || "PASS",
      openTs,
      closeTs,
      openIso: openDt.toISOString().slice(0, 16).replace("T", " "),
      closeIso: closeDt.toISOString().slice(0, 16).replace("T", " "),
      closeYmd,
      closeYm,
      weekday: openDt.getUTCDay(),
      hourUtc: openDt.getUTCHours(),
      dir: String(r.direction || "BUY").toUpperCase() === "SELL" ? "SELL" : "BUY",
      rMultiple: Number(r.r_multiple || 0),
      openPx: Number(r.open_price || 0),
      closePx: Number(r.close_price || 0),
      sl: Number(r.sl || 0),
      tp: Number(r.tp || 0),
      commission: Number(r.commission || 0),
      swap: Number(r.swap || 0),
      liveNetMoney: Number(r.net_pnl_money ?? r.profit_money ?? 0),
      reason: String(r.close_reason || "CLOSED"),
      isOos: true,
      defaultRisk: bot ? bot.defaultRisk : Number(r.risk_pct_ref || 0.25),
    });
  }
  trades.sort((a, b) => a.closeTs - b.closeTs || a.openTs - b.openTs);
  return trades;
}

export function filterTrades(allTrades, filters, selectedMagicsSet, latestTs) {
  const {
    accountId = "ALL",
    timeRange = "ALL",
    customFrom = "",
    customTo = "",
    branch = "ALL",
    suite = "ALL",
    symbol = "ALL",
    tf = "ALL",
    dir = "ALL",
    outcome = "ALL",
    holdClass = "ALL",
    hideBlacklisted = true,
    oosSplitTs = 0,
  } = filters;

  let minTs = 0;
  let maxTs = Number.MAX_SAFE_INTEGER;
  const refTs = latestTs || Math.floor(Date.now() / 1000);

  if (timeRange === "TODAY") {
    minTs = refTs - DAY_SEC;
  } else if (timeRange === "7D") {
    minTs = refTs - 7 * DAY_SEC;
  } else if (timeRange === "30D") {
    minTs = refTs - 30 * DAY_SEC;
  } else if (timeRange === "MONTH") {
    const d = new Date(refTs * 1000);
    minTs = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000);
  } else if (timeRange === "IS" && oosSplitTs > 0) {
    maxTs = oosSplitTs - 1;
  } else if (timeRange === "OOS" && oosSplitTs > 0) {
    minTs = oosSplitTs;
  } else if (timeRange === "CUSTOM") {
    if (customFrom) {
      const p = Date.parse(customFrom + "T00:00:00Z");
      if (Number.isFinite(p)) minTs = Math.floor(p / 1000);
    }
    if (customTo) {
      const p = Date.parse(customTo + "T23:59:59Z");
      if (Number.isFinite(p)) maxTs = Math.floor(p / 1000);
    }
  }

  const out = [];
  const hasSelection = selectedMagicsSet && selectedMagicsSet.size > 0;
  for (let i = 0; i < allTrades.length; i++) {
    const tr = allTrades[i];
    if (hasSelection && !selectedMagicsSet.has(tr.magic)) continue;
    if (hideBlacklisted && tr.verdict === "FAIL_BLACKLIST") continue;
    if (accountId !== "ALL" && tr.accountId !== accountId) continue;
    if (tr.closeTs < minTs || tr.closeTs > maxTs) continue;
    if (branch !== "ALL" && tr.tier !== branch) continue;
    if (suite !== "ALL" && tr.suite !== suite) continue;
    if (symbol !== "ALL" && tr.symbol !== symbol) continue;
    if (tf !== "ALL" && tr.tf !== tf) continue;
    if (dir !== "ALL" && tr.dir !== dir) continue;
    if (holdClass !== "ALL" && tr.holdClass !== holdClass) continue;
    if (outcome === "WIN" && tr.rMultiple <= 0 && (tr.liveNetMoney === null || tr.liveNetMoney <= 0)) continue;
    if (outcome === "LOSS" && tr.rMultiple >= 0 && (tr.liveNetMoney === null || tr.liveNetMoney >= 0)) continue;
    out.push(tr);
  }
  return out;
}

function computeR2(values) {
  const n = values.length;
  if (n < 3) return 0;
  let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
  for (let i = 0; i < n; i++) {
    const x = i;
    const y = values[i];
    sumX += x;
    sumY += y;
    sumXY += x * y;
    sumX2 += x * x;
    sumY2 += y * y;
  }
  const num = n * sumXY - sumX * sumY;
  const den = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
  if (!Number.isFinite(den) || den <= 1e-12) return 0;
  const r = num / den;
  return Math.max(0, Math.min(100, r * r * 100));
}

/**
 * Compute full portfolio analytics, equity/drawdown curve, monthly heatmap,
 * and symbol/weekday/hour/bot attribution.
 */
export function computePortfolioStats(trades, options = {}) {
  const {
    initialBalance = 10000,
    riskMode = "GLOBAL",       // GLOBAL | DEFAULT | CUSTOM | LIVE_ACTUAL
    globalRiskPct = 0.12,
    perBotRisk = {},
    compounding = true,
    useLiveMoney = false,
  } = options;

  let bal = initialBalance;
  let peak = initialBalance;
  let maxDdPct = 0;
  let grossWin = 0;
  let grossLoss = 0;
  let winCount = 0;
  let lossCount = 0;
  let winRSum = 0;
  let lossRSum = 0;
  let isWin = 0, isLoss = 0, oosWin = 0, oosLoss = 0;

  const dailyMap = new Map();       // ymd -> { ymd, closeTs, startBal, endBal, pnlMoney, dayRetPct, trades }
  const monthMap = new Map();       // ym  -> { ym, startBal, endBal, pnlMoney, trades, wins }
  const weekdayAgg = WEEKDAYS_VI.map((label, idx) => ({ idx, label, trades: 0, wins: 0, netR: 0, netMoney: 0 }));
  const hourAgg = Array.from({ length: 24 }, (_, h) => ({ hour: h, trades: 0, wins: 0, netR: 0, netMoney: 0 }));
  const symbolMap = new Map();
  const suiteMap = new Map();
  const botStatsMap = new Map();
  const enrichedTrades = new Array(trades.length);

  for (let i = 0; i < trades.length; i++) {
    const tr = trades[i];
    let riskPct = globalRiskPct;
    if (riskMode === "DEFAULT") {
      riskPct = tr.defaultRisk;
    } else if (riskMode === "CUSTOM") {
      riskPct = perBotRisk[tr.magic] !== undefined ? Number(perBotRisk[tr.magic]) : globalRiskPct;
    }

    const baseEquity = compounding ? bal : initialBalance;
    let pnlMoney;
    if (useLiveMoney && tr.liveNetMoney !== null && riskMode === "LIVE_ACTUAL") {
      pnlMoney = tr.liveNetMoney;
    } else {
      pnlMoney = baseEquity * (riskPct / 100.0) * tr.rMultiple;
    }

    const prevBal = bal;
    bal += pnlMoney;
    if (bal < 1) bal = 1;
    if (bal > peak) peak = bal;
    const ddPct = peak > 0 ? ((peak - bal) / peak) * 100.0 : 0;
    if (ddPct > maxDdPct) maxDdPct = ddPct;

    const isWinTrade = pnlMoney > 0;
    const isLossTrade = pnlMoney < 0;
    if (isWinTrade) {
      grossWin += pnlMoney;
      winCount++;
      winRSum += tr.rMultiple;
      if (tr.isOos) oosWin += pnlMoney; else isWin += pnlMoney;
    } else if (isLossTrade) {
      grossLoss += Math.abs(pnlMoney);
      lossCount++;
      lossRSum += Math.abs(tr.rMultiple);
      if (tr.isOos) oosLoss += Math.abs(pnlMoney); else isLoss += Math.abs(pnlMoney);
    }

    // Daily bucket
    let day = dailyMap.get(tr.closeYmd);
    if (!day) {
      day = { ymd: tr.closeYmd, closeTs: tr.closeTs, startBal: prevBal, endBal: bal, peakAfter: peak, ddPct, pnlMoney: 0, trades: 0 };
      dailyMap.set(tr.closeYmd, day);
    }
    day.endBal = bal;
    day.closeTs = tr.closeTs;
    day.peakAfter = peak;
    day.ddPct = Math.max(day.ddPct, ddPct);
    day.pnlMoney += pnlMoney;
    day.trades++;

    // Monthly bucket
    let mo = monthMap.get(tr.closeYm);
    if (!mo) {
      mo = { ym: tr.closeYm, startBal: prevBal, endBal: bal, pnlMoney: 0, trades: 0, wins: 0 };
      monthMap.set(tr.closeYm, mo);
    }
    mo.endBal = bal;
    mo.pnlMoney += pnlMoney;
    mo.trades++;
    if (isWinTrade) mo.wins++;

    // Weekday & Hour attribution
    const wd = weekdayAgg[tr.weekday];
    if (wd) {
      wd.trades++;
      if (isWinTrade) wd.wins++;
      wd.netR += tr.rMultiple;
      wd.netMoney += pnlMoney;
    }
    const hr = hourAgg[tr.hourUtc];
    if (hr) {
      hr.trades++;
      if (isWinTrade) hr.wins++;
      hr.netR += tr.rMultiple;
      hr.netMoney += pnlMoney;
    }

    // Symbol attribution
    let sym = symbolMap.get(tr.symbol);
    if (!sym) {
      sym = { key: tr.symbol, trades: 0, wins: 0, grossWin: 0, grossLoss: 0, netR: 0, netMoney: 0 };
      symbolMap.set(tr.symbol, sym);
    }
    sym.trades++;
    if (isWinTrade) { sym.wins++; sym.grossWin += pnlMoney; }
    else if (isLossTrade) { sym.grossLoss += Math.abs(pnlMoney); }
    sym.netR += tr.rMultiple;
    sym.netMoney += pnlMoney;

    // Suite attribution
    let su = suiteMap.get(tr.suite);
    if (!su) {
      su = { key: tr.suite, trades: 0, wins: 0, grossWin: 0, grossLoss: 0, netR: 0, netMoney: 0 };
      suiteMap.set(tr.suite, su);
    }
    su.trades++;
    if (isWinTrade) { su.wins++; su.grossWin += pnlMoney; }
    else if (isLossTrade) { su.grossLoss += Math.abs(pnlMoney); }
    su.netR += tr.rMultiple;
    su.netMoney += pnlMoney;

    // Per-bot attribution
    let bs = botStatsMap.get(tr.magic);
    if (!bs) {
      bs = { magic: tr.magic, trades: 0, wins: 0, losses: 0, grossWin: 0, grossLoss: 0, winRSum: 0, lossRSum: 0, netMoney: 0, netR: 0 };
      botStatsMap.set(tr.magic, bs);
    }
    bs.trades++;
    bs.netMoney += pnlMoney;
    bs.netR += tr.rMultiple;
    if (isWinTrade) { bs.wins++; bs.grossWin += pnlMoney; bs.winRSum += tr.rMultiple; }
    else if (isLossTrade) { bs.losses++; bs.grossLoss += Math.abs(pnlMoney); bs.lossRSum += Math.abs(tr.rMultiple); }

    enrichedTrades[i] = {
      ...tr,
      simRiskPct: riskPct,
      simPnlMoney: pnlMoney,
      equityAfter: bal,
      ddAfter: ddPct,
    };
  }

  // Daily curve & Worst Day %
  const equityCurve = [];
  let worstDayPct = 0;
  let bestDayPct = 0;
  let cumTrades = 0;
  const logEqSeries = [];
  if (trades.length > 0) {
    const firstTs = trades[0].openTs;
    equityCurve.push({
      ymd: new Date(firstTs * 1000).toISOString().slice(0, 10),
      ts: firstTs,
      equity: initialBalance,
      retPct: 0,
      ddPct: 0,
      cumTrades: 0,
      dayPct: 0,
    });
    logEqSeries.push(Math.log(initialBalance));
  }
  for (const day of dailyMap.values()) {
    cumTrades += day.trades;
    const dayPct = day.startBal > 0 ? (day.pnlMoney / day.startBal) * 100.0 : 0;
    if (dayPct < worstDayPct) worstDayPct = dayPct;
    if (dayPct > bestDayPct) bestDayPct = dayPct;
    const retPct = initialBalance > 0 ? ((day.endBal - initialBalance) / initialBalance) * 100.0 : 0;
    equityCurve.push({
      ymd: day.ymd,
      ts: day.closeTs,
      equity: day.endBal,
      retPct,
      ddPct: -day.ddPct,
      cumTrades,
      dayPct,
    });
    logEqSeries.push(Math.log(Math.max(1, day.endBal)));
  }

  // Monthly heatmap array
  const months = Array.from(monthMap.values())
    .sort((a, b) => a.ym.localeCompare(b.ym))
    .map((m) => {
      const retPct = m.startBal > 0 ? (m.pnlMoney / m.startBal) * 100.0 : 0;
      return { ...m, retPct };
    });

  const greenMonths = months.filter((m) => m.retPct > 0).length;
  const totalTrades = trades.length;
  const netMoney = bal - initialBalance;
  const netReturnPct = initialBalance > 0 ? (netMoney / initialBalance) * 100.0 : 0;
  const activeMonths = Math.max(1, months.length);
  const avgMonthlyPct = months.length > 0
    ? months.reduce((s, m) => s + m.retPct, 0) / activeMonths
    : 0;
  const profitFactor = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? 99.9 : 0);
  const pfIs = isLoss > 0 ? isWin / isLoss : (isWin > 0 ? 99.9 : 0);
  const pfOos = oosLoss > 0 ? oosWin / oosLoss : (oosWin > 0 ? 99.9 : 0);
  const winratePct = totalTrades > 0 ? (winCount / totalTrades) * 100.0 : 0;

  // STRICT Avg RR = Mean Win R / Mean Loss R
  const avgWinR = winCount > 0 ? winRSum / winCount : 0;
  const avgLossR = lossCount > 0 ? lossRSum / lossCount : 1;
  const avgRr = lossCount > 0 && avgLossR > 0 ? avgWinR / avgLossR : avgWinR;

  const calmar = maxDdPct > 0.05 ? netReturnPct / maxDdPct : (netReturnPct > 0 ? 99.9 : 0);
  const r2 = computeR2(logEqSeries);

  // Finalize per-bot map with Avg RR & PF
  for (const bs of botStatsMap.values()) {
    bs.pf = bs.grossLoss > 0 ? bs.grossWin / bs.grossLoss : (bs.grossWin > 0 ? 99.9 : 0);
    bs.wr = bs.trades > 0 ? (bs.wins / bs.trades) * 100.0 : 0;
    const aw = bs.wins > 0 ? bs.winRSum / bs.wins : 0;
    const al = bs.losses > 0 ? bs.lossRSum / bs.losses : 1;
    bs.avgRr = bs.losses > 0 && al > 0 ? aw / al : aw;
  }

  return {
    initialBalance,
    endingBalance: bal,
    netMoney,
    netReturnPct,
    avgMonthlyPct,
    maxDdPct,
    worstDayPct: Math.abs(worstDayPct),
    bestDayPct,
    profitFactor,
    pfIs,
    pfOos,
    winratePct,
    avgRr,
    calmar,
    r2,
    totalTrades,
    winCount,
    lossCount,
    greenMonths,
    totalMonths: months.length,
    equityCurve,
    months,
    weekdayAgg: weekdayAgg.filter((w) => w.idx >= 1 && w.idx <= 5),
    hourAgg,
    symbolAgg: Array.from(symbolMap.values()).sort((a, b) => b.netMoney - a.netMoney),
    suiteAgg: Array.from(suiteMap.values()).sort((a, b) => b.netMoney - a.netMoney),
    botStatsMap,
    enrichedTrades,
  };
}
