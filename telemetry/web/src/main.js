/**
 * BangFx Quant Desk v2.0 — True Liquid Glass Telemetry & Portfolio Ranking
 * Features:
 *  - Overview: Executive Summary (2 Tiles) + Default Combo Leaderboard (#1 -> #N) -> Full Detail Drill-Down
 *  - 47-Bot Dynamic Leaderboard (#1 -> #47) + Slide-Over Bot Inspector
 *  - Custom Combo Lab (Tick/Untick 47 Bots + Risk Simulator — Pure Lab, No Leaderboard Pollution)
 *  - Hamburger Slide-Out Glass Drawer (<1200px) & Collapsible Glass Sidebar (>=1200px)
 *  - Metric Standard: STRICT Avg RR Only.
 */
import "./styles/liquid-glass.css";
import { icon } from "./ui/icons.js";
import {
  hydrateSandboxBundle,
  hydrateLiveTrades,
  filterTrades,
  computePortfolioStats,
} from "./engine/analytics.js";
import { EquityDrawdownChart, renderMiniSparkline } from "./engine/charts.js";
import {
  loadSettings,
  saveSettings,
  testWorkerConnection,
  fetchLiveTelemetry,
} from "./api/client.js";

const NAV_ITEMS = [
  { id: "overview", label: "Tổng Quan & Xếp Hạng Combo", short: "Tổng Quan", ico: "trophy", badge: "10" },
  { id: "combo", label: "Ghép Combo Tùy Chỉnh", short: "Ghép Combo", ico: "combo", badge: "LAB" },
  { id: "bots", label: "Xếp Hạng 47 Bot", short: "47 Bot", ico: "bots", badge: "47" },
  { id: "ledger", label: "Nhật Ký Lệnh", short: "Nhật Ký", ico: "ledger", badge: "" },
  { id: "live", label: "Kết Nối Live MT5", short: "Live MT5", ico: "live", badge: "" },
];

const COMBO_SORT_OPTIONS = [
  ["calmar", "Calmar cao nhất"],
  ["netReturnPct", "Net Return %"],
  ["avgMonthlyPct", "Lãi TB/Tháng"],
  ["profitFactor", "Profit Factor"],
  ["avgRr", "Avg RR"],
  ["maxDdAsc", "MaxDD thấp nhất"],
  ["worstDayAsc", "Worst Day thấp nhất"],
];

const COMBO_FILTER_OPTIONS = [
  ["ALL", "Tất cả"],
  ["PROP", "Chuẩn Quỹ"],
  ["INTRADAY", "Intraday (Không Qua Tuần)"],
  ["SWING", "Swing"],
  ["PERSONAL", "Cá Nhân"],
];

const BOT_SORT_OPTIONS = [
  ["calmar", "Calmar cao nhất"],
  ["netReturnPct", "Net Return %"],
  ["profitFactor", "Profit Factor"],
  ["avgRr", "Avg RR"],
  ["winratePct", "Winrate %"],
  ["maxDdAsc", "MaxDD thấp nhất"],
  ["totalTrades", "Số lệnh"],
];

const state = {
  ready: false,
  tab: "overview", // overview | combo | bots | ledger | live
  overviewView: "LIST", // LIST | DETAIL
  overviewScrollY: 0,
  activeComboId: null,

  // Navigation Drawer / Collapsible Desktop Sidebar
  navDrawerOpen: false,
  desktopSidebarOpen: true,

  // Theme & Data Mode
  theme: "dark",
  mode: "SANDBOX", // SANDBOX | LIVE
  settings: loadSettings(),

  // Loaded Data
  bundle: null,
  botMap: new Map(),
  sandboxTrades: [],
  liveAccounts: [],
  livePositions: [],
  liveTrades: [],
  liveStatus: { connected: false, msg: "Chưa kết nối Worker", latencyMs: 0, lastSync: "" },

  // Overview Leaderboard Sort & Filter
  comboSort: "calmar",
  comboFilter: "ALL",
  comboTimeRange: "ALL", // ALL | IS | OOS | 30D | 7D

  // 47-Bot Leaderboard Sort & Filter
  botSort: "calmar",
  botFilters: {
    suite: "ALL",
    branch: "ALL",
    symbol: "ALL",
    holdClass: "ALL",
    verdict: "ALL",
    search: "",
  },

  // Active Combo Detail / Lab / Ledger Simulation State
  selectedMagics: new Set(),
  riskMode: "GLOBAL", // GLOBAL | DEFAULT | CUSTOM | LIVE_ACTUAL
  globalRiskPct: 0.12,
  perBotRisk: {},
  compounding: true,
  initialBalance: 10000,

  // Detail & Ledger Filters
  filters: {
    accountId: "ALL",
    timeRange: "ALL",
    customFrom: "",
    customTo: "",
    branch: "ALL",
    suite: "ALL",
    symbol: "ALL",
    tf: "ALL",
    dir: "ALL",
    outcome: "ALL",
    holdClass: "ALL",
    hideBlacklisted: true,
  },

  // Ledger
  ledgerQuery: "",
  ledgerSortKey: "closeTs",
  ledgerSortAsc: false,
  ledgerPage: 1,

  // Bot Inspector Sheet
  inspectedMagic: null,
};

let equityChart = null;
let liveTimer = null;
let toastTimer = null;

// Lightweight memo cache for Combo & 47-Bot leaderboards
const cache = {
  comboKey: "",
  comboRows: [],
  botKey: "",
  botRows: [],
};

function isDesktopViewport() {
  return window.innerWidth >= 1200;
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtPct(v, dec = 2) {
  const n = Number(v || 0);
  return `${n >= 0 ? "+" : ""}${n.toFixed(dec)}%`;
}

function fmtUsd(v, signed = false) {
  const n = Number(v || 0);
  const abs = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (signed) return `${n >= 0 ? "+" : "-"}$${abs}`;
  return `${n < 0 ? "-" : ""}$${abs}`;
}

function showToast(msg) {
  let el = document.getElementById("bfx-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "bfx-toast";
    el.className = "toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2500);
}

function applyTheme(theme) {
  state.theme = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", state.theme);
  saveSettings({ theme: state.theme });
  if (equityChart) equityChart.render();
}

function getActiveRawTrades() {
  return state.mode === "LIVE" ? state.liveTrades : state.sandboxTrades;
}

function getBaseInitBalance() {
  if (state.mode === "LIVE" && state.liveAccounts.length > 0) {
    const acc = state.filters.accountId === "ALL"
      ? state.liveAccounts[0]
      : state.liveAccounts.find((a) => a.account_id === state.filters.accountId);
    if (acc && Number(acc.initial_balance) > 0) return Number(acc.initial_balance);
  }
  return state.initialBalance;
}

function classifyPresetHold(preset) {
  const magics = preset.magics || [];
  if (magics.length === 0) return "SWING";
  const allIntraday = magics.every((m) => state.botMap.get(m)?.holdClass === "INTRADAY");
  return allIntraday ? "INTRADAY" : "SWING";
}

function getPresetById(id) {
  return (state.bundle?.presets || []).find((p) => p.id === id) || null;
}

/**
 * Compute real metrics for ALL default preset combos (memoized for instant 60FPS sort/filter).
 */
function getRankedCombos() {
  const raw = getActiveRawTrades();
  const latestTs = raw.length > 0 ? raw[raw.length - 1].closeTs : Math.floor(Date.now() / 1000);
  const key = `${state.mode}|${raw.length}|${state.comboTimeRange}|${state.compounding}|${state.filters.accountId}`;

  if (cache.comboKey !== key) {
    const presets = state.bundle?.presets || [];
    const initBal = getBaseInitBalance();
    const oosSplitTs = state.mode === "SANDBOX" ? state.bundle?.oosSplitTs || 0 : 0;

    cache.comboRows = presets.map((preset) => {
      const mSet = new Set(preset.magics);
      const filtered = filterTrades(
        raw,
        {
          accountId: state.filters.accountId,
          timeRange: state.comboTimeRange,
          hideBlacklisted: true,
          oosSplitTs,
        },
        mSet,
        latestTs
      );
      const stats = computePortfolioStats(filtered, {
        initialBalance: initBal,
        riskMode: state.mode === "LIVE" ? "LIVE_ACTUAL" : "GLOBAL",
        globalRiskPct: Number(preset.defaultRisk || 0.15),
        compounding: state.compounding,
        useLiveMoney: state.mode === "LIVE",
      });
      const holdCategory = classifyPresetHold(preset);
      const propSafe = preset.branch === "PROP" && stats.maxDdPct < 8.0 && stats.worstDayPct < 4.0;
      return { preset, stats, holdCategory, propSafe };
    });
    cache.comboKey = key;
  }

  // Filter
  const filtered = cache.comboRows.filter((item) => {
    const f = state.comboFilter;
    if (f === "PROP") return item.preset.branch === "PROP";
    if (f === "PERSONAL") return item.preset.branch === "PERSONAL";
    if (f === "INTRADAY") return item.holdCategory === "INTRADAY";
    if (f === "SWING") return item.holdCategory === "SWING";
    return true;
  });

  // Sort
  const s = state.comboSort;
  const sorted = [...filtered].sort((a, b) => {
    const sa = a.stats, sb = b.stats;
    if (s === "netReturnPct") return sb.netReturnPct - sa.netReturnPct;
    if (s === "avgMonthlyPct") return sb.avgMonthlyPct - sa.avgMonthlyPct;
    if (s === "profitFactor") return sb.profitFactor - sa.profitFactor;
    if (s === "avgRr") return sb.avgRr - sa.avgRr;
    if (s === "maxDdAsc") return sa.maxDdPct - sb.maxDdPct;
    if (s === "worstDayAsc") return sa.worstDayPct - sb.worstDayPct;
    return sb.calmar - sa.calmar; // default: calmar
  });

  return sorted.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

/**
 * Compute real solo metrics for ALL 47 bots (memoized for instant #1 -> #47 ranking).
 */
function getRankedBots() {
  const raw = getActiveRawTrades();
  const key = `${state.mode}|${raw.length}|${state.compounding}|${state.filters.accountId}`;

  if (cache.botKey !== key) {
    const bots = state.bundle?.bots || [];
    const initBal = getBaseInitBalance();
    // Group trades by magic in O(N) once
    const byMagic = new Map();
    for (let i = 0; i < raw.length; i++) {
      const tr = raw[i];
      if (state.filters.accountId !== "ALL" && tr.accountId !== state.filters.accountId) continue;
      let arr = byMagic.get(tr.magic);
      if (!arr) { arr = []; byMagic.set(tr.magic, arr); }
      arr.push(tr);
    }

    cache.botRows = bots.map((bot) => {
      const bTrades = byMagic.get(bot.magic) || [];
      const stats = computePortfolioStats(bTrades, {
        initialBalance: initBal,
        riskMode: state.mode === "LIVE" ? "LIVE_ACTUAL" : "DEFAULT",
        globalRiskPct: bot.defaultRisk,
        compounding: state.compounding,
        useLiveMoney: state.mode === "LIVE",
      });
      return { bot, stats };
    });
    cache.botKey = key;
  }

  const bf = state.botFilters;
  const q = bf.search.trim().toLowerCase();
  const filtered = cache.botRows.filter(({ bot }) => {
    if (bf.suite !== "ALL" && bot.suite !== bf.suite) return false;
    if (bf.branch !== "ALL" && bot.tier !== bf.branch) return false;
    if (bf.symbol !== "ALL" && bot.symbol !== bf.symbol) return false;
    if (bf.holdClass !== "ALL" && bot.holdClass !== bf.holdClass) return false;
    if (bf.verdict !== "ALL" && bot.verdict !== bf.verdict) return false;
    if (q) {
      const hay = `${bot.magic} ${bot.botId} ${bot.suite} ${bot.symbol} ${bot.tf} ${bot.setup}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const s = state.botSort;
  const sorted = [...filtered].sort((a, b) => {
    const sa = a.stats, sb = b.stats;
    if (s === "netReturnPct") return sb.netReturnPct - sa.netReturnPct;
    if (s === "profitFactor") return sb.profitFactor - sa.profitFactor;
    if (s === "avgRr") return sb.avgRr - sa.avgRr;
    if (s === "winratePct") return sb.winratePct - sa.winratePct;
    if (s === "maxDdAsc") return sa.maxDdPct - sb.maxDdPct;
    if (s === "totalTrades") return sb.totalTrades - sa.totalTrades;
    return sb.calmar - sa.calmar;
  });

  return sorted.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

function getActiveSelectionAnalytics() {
  const raw = getActiveRawTrades();
  const latestTs = raw.length > 0 ? raw[raw.length - 1].closeTs : Math.floor(Date.now() / 1000);
  const filtered = filterTrades(
    raw,
    { ...state.filters, oosSplitTs: state.mode === "SANDBOX" ? state.bundle?.oosSplitTs || 0 : 0 },
    state.selectedMagics.size > 0 ? state.selectedMagics : null,
    latestTs
  );

  return computePortfolioStats(filtered, {
    initialBalance: getBaseInitBalance(),
    riskMode: state.mode === "LIVE" && state.riskMode === "LIVE_ACTUAL" ? "LIVE_ACTUAL" : state.riskMode,
    globalRiskPct: state.globalRiskPct,
    perBotRisk: state.perBotRisk,
    compounding: state.compounding,
    useLiveMoney: state.mode === "LIVE",
  });
}

function openComboDetail(presetId) {
  const preset = getPresetById(presetId);
  if (!preset) return;
  state.overviewScrollY = window.scrollY || 0;
  state.activeComboId = preset.id;
  state.selectedMagics = new Set(preset.magics);
  state.globalRiskPct = Number(preset.defaultRisk || 0.15);
  state.riskMode = state.mode === "LIVE" ? "LIVE_ACTUAL" : "GLOBAL";
  state.filters.timeRange = state.comboTimeRange;
  state.filters.branch = "ALL";
  state.filters.suite = "ALL";
  state.filters.symbol = "ALL";
  state.filters.tf = "ALL";
  state.filters.dir = "ALL";
  state.filters.outcome = "ALL";
  state.filters.holdClass = "ALL";
  state.tab = "overview";
  state.overviewView = "DETAIL";
  render();
  window.scrollTo({ top: 0, behavior: "instant" });
}

function closeComboDetail() {
  state.overviewView = "LIST";
  const targetY = state.overviewScrollY;
  render();
  requestAnimationFrame(() => window.scrollTo({ top: targetY, behavior: "instant" }));
}

function verdictBadge(verdict) {
  if (verdict === "FAIL_BLACKLIST") return `<span class="tag tag-ban">${icon("ban", "ico")} BLACKLIST</span>`;
  if (verdict === "PASS_WARN") return `<span class="tag tag-warn">${icon("alert", "ico")} WARN</span>`;
  return `<span class="tag tag-pass">${icon("shield", "ico")} PASS</span>`;
}

function holdBadge(holdClass) {
  if (holdClass === "INTRADAY") return `<span class="tag tag-pass">INTRADAY</span>`;
  if (holdClass === "OVERNIGHT") return `<span class="tag tag-gold">OVERNIGHT</span>`;
  return `<span class="tag tag-warn">SWING</span>`;
}

function rankMedalHtml(rank) {
  const cls = rank === 1 ? "r1" : rank === 2 ? "r2" : rank === 3 ? "r3" : "";
  return `<div class="rank-medal ${cls}">#${rank}</div>`;
}

// ─── Chrome: Floating Topbar (☰) + Slide-Out Liquid Glass Navigation Drawer ───
function renderChrome() {
  const isLive = state.mode === "LIVE";
  const drawerVisible = isDesktopViewport() ? state.desktopSidebarOpen : state.navDrawerOpen;
  const activeNav = NAV_ITEMS.find((n) => n.id === state.tab) || NAV_ITEMS[0];
  const presetDetail = state.tab === "overview" && state.overviewView === "DETAIL" ? getPresetById(state.activeComboId) : null;
  const headerSub = presetDetail
    ? `Chi tiết Combo • ${presetDetail.name}`
    : isLive
      ? `Live MT5 • ${state.liveStatus.msg}`
      : `${activeNav.label} • 46/47 Clean (Avg RR)`;

  const navButtons = NAV_ITEMS.map((item) => {
    const active = state.tab === item.id;
    const badgeHtml = item.badge
      ? `<span class="drawer-badge mono">${item.badge}</span>`
      : item.id === "live"
        ? `<span class="live-dot ${state.liveStatus.connected ? "ok" : ""}"></span>`
        : "";
    return `
      <button class="drawer-item ${active ? "active" : ""}" data-nav="${item.id}">
        <span class="drawer-item-left">${icon(item.ico)}<span>${item.label}</span></span>
        ${badgeHtml}
      </button>
    `;
  }).join("");

  return {
    drawerOpenClass: drawerVisible ? "open" : "",
    desktopSidebarClass: state.desktopSidebarOpen ? "desktop-sidebar-open" : "",
    drawerHtml: `
      <div class="nav-backdrop ${!isDesktopViewport() && state.navDrawerOpen ? "open" : ""}" id="nav-backdrop"></div>
      <aside class="nav-drawer ${drawerVisible ? "open" : ""}" id="nav-drawer" aria-label="Menu điều hướng chính">
        <div>
          <div class="drawer-head">
            <div class="brand-lockup" data-nav="overview">
              <div class="brand-icon">${icon("brandMark", "ico")}</div>
              <div style="min-width:0">
                <div class="brand-title">BangFx Quant</div>
                <div class="muted" style="font-size:11px">Portfolio Desk v2.0</div>
              </div>
            </div>
            <button class="icon-btn" id="btn-close-drawer" aria-label="Đóng menu" style="width:36px;height:36px;min-width:36px">
              ${icon("close")}
            </button>
          </div>

          <nav class="drawer-nav-list">${navButtons}</nav>
        </div>

        <div class="drawer-foot">
          <div class="drawer-meta-box">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="muted">Nguồn dữ liệu</span>
              <strong class="mono ${isLive && state.liveStatus.connected ? "pos" : ""}" style="color:${!isLive ? "var(--accent)" : ""}">${isLive ? "LIVE MT5" : "12M SEED"}</strong>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="muted">Chuẩn đo lường</span>
              <strong class="mono">Avg RR Only</strong>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="muted">Bot sạch Red-Team</span>
              <strong class="mono pos">46 / 47</strong>
            </div>
          </div>

          <button class="chip-btn" id="btn-drawer-theme" style="justify-content:center;height:38px;width:100%">
            ${icon(state.theme === "dark" ? "sun" : "moon")}
            <span>${state.theme === "dark" ? "Chuyển sang Kính Sáng" : "Chuyển sang Kính Tối"}</span>
          </button>
        </div>
      </aside>
    `,
    topbarHtml: `
      <header class="topbar">
        <div class="topbar-left">
          <button class="menu-btn" id="btn-menu" aria-label="Mở hoặc đóng menu điều hướng" aria-expanded="${drawerVisible}">
            ${icon("menu")}
          </button>
          <div class="brand-lockup" id="brand-home" role="button" tabindex="0">
            <div class="brand-icon">${icon("brandMark", "ico")}</div>
            <div style="min-width:0">
              <div class="brand-title">BangFx Quant Desk</div>
              <div class="brand-sub">${esc(headerSub)}</div>
            </div>
          </div>
        </div>

        <div class="topbar-actions">
          <div class="mode-switch" role="group" aria-label="Chuyển nguồn dữ liệu">
            <button class="mode-btn ${!isLive ? "active" : ""}" data-mode="SANDBOX">
              <span class="live-dot sandbox"></span><span>12M</span>
            </button>
            <button class="mode-btn ${isLive ? "active" : ""}" data-mode="LIVE">
              <span class="live-dot ${state.liveStatus.connected ? "ok" : ""}"></span><span>Live</span>
            </button>
          </div>
          <button class="icon-btn" id="btn-theme" title="Chuyển sáng / tối" aria-label="Chuyển giao diện Sáng Tối">
            ${icon(state.theme === "dark" ? "sun" : "moon")}
          </button>
        </div>
      </header>
    `,
  };
}

// ─── OVERVIEW VIEW 1: Executive Summary (2 Tiles) + Default Combo Leaderboard (#1 -> #N) ───
function renderOverviewLeaderboard() {
  const ranked = getRankedCombos();
  const top1 = ranked[0] || null;
  const isLive = state.mode === "LIVE";
  const totalPresets = (state.bundle?.presets || []).length;
  const activeSortLabel = (COMBO_SORT_OPTIONS.find((o) => o[0] === state.comboSort) || COMBO_SORT_OPTIONS[0])[1];

  const cardsHtml = ranked.map(({ preset, stats, holdCategory, propSafe, rank }) => {
    const typeLabel = preset.branch === "PERSONAL"
      ? `<span class="tag tag-warn">PERSONAL GROWTH</span>`
      : holdCategory === "INTRADAY"
        ? `<span class="tag tag-pass">STANDARD INTRADAY</span>`
        : `<span class="tag tag-gold">PROP SWING</span>`;

    return `
      <article class="glass-panel glass-interactive combo-rank-card" data-open-combo="${esc(preset.id)}" role="button" tabindex="0">
        <div class="combo-rank-head">
          <div class="combo-rank-id">
            ${rankMedalHtml(rank)}
            <div style="min-width:0">
              <div class="combo-name">${esc(preset.name)}</div>
              <div class="combo-tags">
                ${typeLabel}
                <span class="tag tag-muted mono">${preset.magics.length} Bot</span>
                <span class="tag tag-muted mono">Risk ${Number(preset.defaultRisk).toFixed(2)}%</span>
                ${propSafe ? `<span class="tag tag-pass">${icon("shield", "ico")} AN TOÀN QUỸ</span>` : ""}
              </div>
            </div>
          </div>
          <span class="combo-cta"><span>Xem chi tiết</span>${icon("arrowRight")}</span>
        </div>

        <div class="combo-body">
          <div class="combo-metrics">
            <div class="metric-cell">
              <span class="metric-lbl">Net Return</span>
              <span class="metric-val mono ${stats.netReturnPct >= 0 ? "pos" : "neg"}">${fmtPct(stats.netReturnPct, 1)}</span>
            </div>
            <div class="metric-cell">
              <span class="metric-lbl">Lãi TB/Tháng</span>
              <span class="metric-val mono ${stats.avgMonthlyPct >= 0 ? "pos" : "neg"}">${fmtPct(stats.avgMonthlyPct, 2)}</span>
            </div>
            <div class="metric-cell">
              <span class="metric-lbl">PF (IS/OOS)</span>
              <span class="metric-val mono">${stats.profitFactor.toFixed(2)} <small class="muted">(${stats.pfOos.toFixed(1)})</small></span>
            </div>
            <div class="metric-cell">
              <span class="metric-lbl">Avg RR</span>
              <span class="metric-val mono" style="color:var(--accent)">${stats.avgRr.toFixed(2)}x</span>
            </div>
            <div class="metric-cell">
              <span class="metric-lbl">MaxDD</span>
              <span class="metric-val mono neg">-${stats.maxDdPct.toFixed(2)}%</span>
            </div>
            <div class="metric-cell">
              <span class="metric-lbl">Worst Day</span>
              <span class="metric-val mono ${stats.worstDayPct < 2.5 ? "pos" : "warn"}">-${stats.worstDayPct.toFixed(2)}%</span>
            </div>
            <div class="metric-cell">
              <span class="metric-lbl">Calmar</span>
              <span class="metric-val mono">${stats.calmar.toFixed(1)}</span>
            </div>
            <div class="metric-cell">
              <span class="metric-lbl">Tháng Xanh</span>
              <span class="metric-val mono">${stats.greenMonths}/${stats.totalMonths}</span>
            </div>
          </div>

          <div class="combo-spark-wrap">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:10.5px">
              <span class="muted">Đường cong vốn</span>
              <span class="mono muted">${stats.totalTrades} lệnh</span>
            </div>
            ${renderMiniSparkline(stats.equityCurve, 210, 46, `cb_${preset.id}`)}
          </div>
        </div>

        <div class="combo-rank-foot">
          <span>${esc(preset.note)}</span>
          <span class="mono">R² ${stats.r2.toFixed(1)}% • WR ${stats.winratePct.toFixed(1)}%</span>
        </div>
      </article>
    `;
  }).join("");

  return `
    <div class="view-section">
      <!-- TẦNG 1: 2 Ô THÔNG TIN TỔNG QUÁT (EXECUTIVE SUMMARY) -->
      <div class="exec-grid">
        <article class="glass-panel exec-tile">
          <div class="exec-eyebrow">
            <span>Trạng Thái Hệ Thống &amp; Nguồn Dữ Liệu</span>
            <span class="tag ${isLive && state.liveStatus.connected ? "tag-pass" : "tag-gold"} mono">
              ${isLive ? "LIVE MT5" : "12M REAL SEED"}
            </span>
          </div>
          <div>
            <h1 class="exec-main-title">${isLive ? `Đồng Bộ Live MT5 (${state.liveAccounts.length} TK)` : "Kho Dữ Liệu Kiểm Định 12M M1-Exact"}</h1>
            <p class="panel-sub">${isLive ? esc(state.liveStatus.msg) : "Vantage Pure UTC • Warmup 30d đã loại • Chuẩn Avg RR thực tế"}</p>
          </div>
          <div class="exec-stat-row">
            <div class="exec-mini">
              <span class="exec-mini-lbl">Combo chuẩn</span>
              <span class="exec-mini-val mono">${totalPresets} dàn</span>
            </div>
            <div class="exec-mini">
              <span class="exec-mini-lbl">Bot sạch</span>
              <span class="exec-mini-val mono pos">46/47</span>
            </div>
            <div class="exec-mini">
              <span class="exec-mini-lbl">Risk mẫu</span>
              <span class="exec-mini-val mono">Theo dàn</span>
            </div>
          </div>
        </article>

        <article class="glass-panel exec-tile">
          <div class="exec-eyebrow">
            <span>Combo Dẫn Đầu #1 (${esc(activeSortLabel)})</span>
            ${top1 ? `<span class="tag ${top1.propSafe ? "tag-pass" : "tag-warn"}">${top1.propSafe ? "AN TOÀN QUỸ" : top1.preset.branch}</span>` : ""}
          </div>
          ${top1 ? `
            <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <div style="min-width:0">
                <h2 class="exec-main-title">${esc(top1.preset.name)}</h2>
                <p class="panel-sub">Risk chuẩn ${Number(top1.preset.defaultRisk).toFixed(2)}% • ${top1.preset.magics.length} Bot • ${top1.stats.totalTrades} lệnh</p>
              </div>
              <button class="btn-primary" data-open-combo="${esc(top1.preset.id)}">
                <span>Xem chi tiết #1</span>${icon("arrowRight")}
              </button>
            </div>
            <div class="exec-stat-row">
              <div class="exec-mini">
                <span class="exec-mini-lbl">Net Return</span>
                <span class="exec-mini-val mono ${top1.stats.netReturnPct >= 0 ? "pos" : "neg"}">${fmtPct(top1.stats.netReturnPct, 1)}</span>
              </div>
              <div class="exec-mini">
                <span class="exec-mini-lbl">Calmar / RR</span>
                <span class="exec-mini-val mono" style="color:var(--accent)">${top1.stats.calmar.toFixed(1)} • ${top1.stats.avgRr.toFixed(2)}x</span>
              </div>
              <div class="exec-mini">
                <span class="exec-mini-lbl">MaxDD / WDay</span>
                <span class="exec-mini-val mono neg">-${top1.stats.maxDdPct.toFixed(1)}% / -${top1.stats.worstDayPct.toFixed(1)}%</span>
              </div>
            </div>
          ` : `<p class="muted">Không có Combo nào khớp bộ lọc hiện tại.</p>`}
        </article>
      </div>

      <!-- THANH SORT & FILTER XẾP HẠNG COMBO -->
      <section class="glass-panel control-bar" aria-label="Sắp xếp và lọc xếp hạng Combo">
        <div class="control-row" style="justify-content:space-between">
          <div class="control-group">
            ${COMBO_FILTER_OPTIONS.map(([k, lbl]) => `
              <button class="chip-btn ${state.comboFilter === k ? "active" : ""}" data-combo-filter="${k}">${lbl}</button>
            `).join("")}
          </div>

          <div class="control-group">
            <select class="pill-select" id="sel-combo-sort" aria-label="Sắp xếp Combo">
              ${COMBO_SORT_OPTIONS.map(([k, lbl]) => `<option value="${k}" ${state.comboSort === k ? "selected" : ""}>Xếp theo: ${lbl}</option>`).join("")}
            </select>
            <select class="pill-select" id="sel-combo-time" aria-label="Khung thời gian xếp hạng">
              <option value="ALL" ${state.comboTimeRange === "ALL" ? "selected" : ""}>Kỳ: 12M Toàn bộ</option>
              <option value="IS" ${state.comboTimeRange === "IS" ? "selected" : ""}>Kỳ: IS 6M</option>
              <option value="OOS" ${state.comboTimeRange === "OOS" ? "selected" : ""}>Kỳ: OOS 6M</option>
              <option value="30D" ${state.comboTimeRange === "30D" ? "selected" : ""}>Kỳ: 30 Ngày</option>
              <option value="7D" ${state.comboTimeRange === "7D" ? "selected" : ""}>Kỳ: 7 Ngày</option>
            </select>
          </div>
        </div>
      </section>

      <!-- TẦNG CHÍNH: DANH SÁCH XẾP HẠNG TOÀN BỘ COMBO (#1 -> #N) -->
      <section aria-label="Bảng xếp hạng toàn bộ Combo mặc định">
        <div class="leaderboard-list">
          ${cardsHtml || '<div class="glass-panel chart-panel"><p class="muted">Không có Combo nào khớp bộ lọc.</p></div>'}
        </div>
      </section>
    </div>
  `;
}

// ─── Filter & Risk Simulator Ribbon (For Combo Detail, Lab & Ledger) ───
function renderControlBar(compactMode = false) {
  const f = state.filters;
  const accounts = state.mode === "LIVE"
    ? [{ id: "ALL", label: "Tất cả TK Live" }, ...state.liveAccounts.map((a) => ({ id: a.account_id, label: `${a.alias || a.account_id} (${a.branch})` }))]
    : [{ id: "ALL", label: "Sandbox 12M (Vantage UTC)" }];

  const timeChips = [
    ["ALL", "Tất cả"],
    ["IS", "IS 6M"],
    ["OOS", "OOS 6M"],
    ["30D", "30 ngày"],
    ["7D", "7 ngày"],
    ["TODAY", "Hôm nay"],
    ["MONTH", "Tháng này"],
    ["CUSTOM", "Tùy chọn"],
  ];

  return `
    <section class="glass-panel control-bar" aria-label="Bộ lọc và mô phỏng Risk">
      <div class="control-row">
        <select class="pill-select" data-filter="accountId" aria-label="Tài khoản">
          ${accounts.map((a) => `<option value="${esc(a.id)}" ${f.accountId === a.id ? "selected" : ""}>${esc(a.label)}</option>`).join("")}
        </select>
        ${!compactMode ? `
          <select class="pill-select" data-filter="branch" aria-label="Nhánh">
            <option value="ALL" ${f.branch === "ALL" ? "selected" : ""}>Nhánh: Tất cả</option>
            <option value="PROP" ${f.branch === "PROP" ? "selected" : ""}>Chỉ Quỹ (PROP)</option>
            <option value="PERSONAL" ${f.branch === "PERSONAL" ? "selected" : ""}>Cá Nhân</option>
          </select>
          <select class="pill-select" data-filter="suite" aria-label="Bộ bot">
            <option value="ALL" ${f.suite === "ALL" ? "selected" : ""}>Bộ: Tất cả</option>
            <option value="V6" ${f.suite === "V6" ? "selected" : ""}>V6 Zero-Leak</option>
            <option value="V7" ${f.suite === "V7" ? "selected" : ""}>V7 All-Weather</option>
            <option value="ML3" ${f.suite === "ML3" ? "selected" : ""}>Martin Luk 3-Way</option>
            <option value="MLP3" ${f.suite === "MLP3" ? "selected" : ""}>Martin Luk P3</option>
          </select>
        ` : ""}
        <select class="pill-select" data-filter="symbol" aria-label="Cặp tiền">
          <option value="ALL" ${f.symbol === "ALL" ? "selected" : ""}>Mã: Tất cả</option>
          <option value="XAUUSD" ${f.symbol === "XAUUSD" ? "selected" : ""}>XAUUSD</option>
          <option value="NAS100" ${f.symbol === "NAS100" ? "selected" : ""}>NAS100</option>
          <option value="EURUSD" ${f.symbol === "EURUSD" ? "selected" : ""}>EURUSD</option>
          <option value="GBPUSD" ${f.symbol === "GBPUSD" ? "selected" : ""}>GBPUSD</option>
        </select>
        <select class="pill-select" data-filter="tf" aria-label="Khung thời gian">
          <option value="ALL" ${f.tf === "ALL" ? "selected" : ""}>TF: Tất cả</option>
          ${["M5", "M10", "M15", "M30", "H1"].map((tf) => `<option value="${tf}" ${f.tf === tf ? "selected" : ""}>${tf}</option>`).join("")}
        </select>
        <select class="pill-select" data-filter="dir" aria-label="Chiều lệnh">
          <option value="ALL" ${f.dir === "ALL" ? "selected" : ""}>Chiều: Cả 2</option>
          <option value="BUY" ${f.dir === "BUY" ? "selected" : ""}>Chỉ BUY</option>
          <option value="SELL" ${f.dir === "SELL" ? "selected" : ""}>Chỉ SELL</option>
        </select>
        <select class="pill-select" data-filter="outcome" aria-label="Kết quả">
          <option value="ALL" ${f.outcome === "ALL" ? "selected" : ""}>KQ: Tất cả</option>
          <option value="WIN" ${f.outcome === "WIN" ? "selected" : ""}>Chỉ Thắng</option>
          <option value="LOSS" ${f.outcome === "LOSS" ? "selected" : ""}>Chỉ Thua</option>
        </select>
      </div>

      <div class="control-row">
        ${timeChips.map(([k, lbl]) => `<button class="chip-btn ${f.timeRange === k ? "active" : ""}" data-time="${k}">${lbl}</button>`).join("")}
        ${f.timeRange === "CUSTOM" ? `
          <input type="date" class="pill-select mono" data-filter="customFrom" value="${esc(f.customFrom || "2025-12-08")}" aria-label="Từ ngày" />
          <input type="date" class="pill-select mono" data-filter="customTo" value="${esc(f.customTo || "2026-12-07")}" aria-label="Đến ngày" />
        ` : ""}
      </div>

      <div class="risk-strip">
        <div class="risk-slider-wrap">
          ${icon("sliders")}
          <span style="font-size:12px;font-weight:700;white-space:nowrap">Risk % Simulator</span>
          <input id="risk-slider" class="risk-slider" type="range" min="0.05" max="1.00" step="0.01" value="${state.globalRiskPct.toFixed(2)}" aria-label="Mô phỏng Risk phần trăm mỗi lệnh" />
          <span class="risk-badge mono" id="risk-readout">${state.globalRiskPct.toFixed(2)}%</span>
        </div>
        <div class="control-group">
          <button class="chip-btn ${state.riskMode === "GLOBAL" ? "active" : ""}" data-riskmode="GLOBAL">Đồng bộ %</button>
          <button class="chip-btn ${state.riskMode === "DEFAULT" ? "active" : ""}" data-riskmode="DEFAULT">Risk Gốc Bot</button>
          <button class="chip-btn ${state.riskMode === "CUSTOM" ? "active" : ""}" data-riskmode="CUSTOM">Risk Tùy Chỉnh</button>
          <button class="chip-btn ${state.compounding ? "active" : ""}" id="btn-compound">${state.compounding ? "Lãi Kép" : "Tuyến Tính"}</button>
        </div>
      </div>
    </section>
  `;
}

// ─── OVERVIEW VIEW 2: Full Combo Detail Drill-Down ───
function renderOverviewDetail(stats) {
  const preset = getPresetById(state.activeComboId);
  const rankedList = getRankedCombos();
  const rankEntry = rankedList.find((r) => r.preset.id === state.activeComboId);
  const rankNum = rankEntry ? rankEntry.rank : 1;

  const dailyPctRatio = Math.min(100, (stats.worstDayPct / 5.0) * 100);
  const totalDdRatio = Math.min(100, (stats.maxDdPct / 10.0) * 100);
  const dailyTone = stats.worstDayPct < 2.5 ? "safe" : stats.worstDayPct < 4.0 ? "caution" : "danger";
  const ddTone = stats.maxDdPct < 5.0 ? "safe" : stats.maxDdPct < 8.0 ? "caution" : "danger";
  const openPosCount = state.mode === "LIVE" ? state.livePositions.length : 0;

  const heatCells = stats.months.map((m) => {
    const r = m.retPct;
    const cls = r >= 12 ? "pos-3" : r >= 4 ? "pos-2" : r > 0 ? "pos-1" : r <= -3 ? "neg-2" : r < 0 ? "neg-1" : "flat";
    return `
      <div class="heat-cell ${cls}">
        <span class="heat-ym mono">${m.ym}</span>
        <span class="heat-val mono ${r >= 0 ? "pos" : "neg"}">${fmtPct(r, 1)}</span>
        <span class="heat-sub mono">${m.trades} lệnh • ${m.trades ? Math.round((m.wins / m.trades) * 100) : 0}% WR</span>
      </div>`;
  }).join("");

  const maxSymAbs = Math.max(1, ...stats.symbolAgg.map((s) => Math.abs(s.netMoney)));
  const symBars = stats.symbolAgg.map((s) => {
    const w = Math.min(100, (Math.abs(s.netMoney) / maxSymAbs) * 100);
    const pf = s.grossLoss > 0 ? (s.grossWin / s.grossLoss).toFixed(2) : "∞";
    return `
      <div class="bar-item">
        <strong class="mono">${esc(s.key)}</strong>
        <div class="bar-track"><div class="bar-fill" style="width:${w.toFixed(1)}%;background:${s.netMoney >= 0 ? "var(--pos)" : "var(--neg)"}"></div></div>
        <span class="mono ${s.netMoney >= 0 ? "pos" : "neg"}" style="text-align:right">${fmtUsd(s.netMoney, true).replace(".00", "")} <small class="muted">(${pf})</small></span>
      </div>`;
  }).join("");

  const maxWdAbs = Math.max(1, ...stats.weekdayAgg.map((w) => Math.abs(w.netMoney)));
  const wdBars = stats.weekdayAgg.map((d) => {
    const w = Math.min(100, (Math.abs(d.netMoney) / maxWdAbs) * 100);
    const wr = d.trades ? Math.round((d.wins / d.trades) * 100) : 0;
    return `
      <div class="bar-item">
        <strong class="mono">${d.label} <small class="muted">(${d.trades})</small></strong>
        <div class="bar-track"><div class="bar-fill" style="width:${w.toFixed(1)}%;background:${d.netMoney >= 0 ? "var(--pos)" : "var(--neg)"}"></div></div>
        <span class="mono ${d.netMoney >= 0 ? "pos" : "neg"}" style="text-align:right">${d.netR >= 0 ? "+" : ""}${d.netR.toFixed(1)}R <small class="muted">(${wr}%)</small></span>
      </div>`;
  }).join("");

  // Constituent Bots inside this Combo (Click any bot -> opens Bot Inspector Sheet!)
  const memberMagics = preset ? preset.magics : Array.from(state.selectedMagics);
  const memberCards = memberMagics.map((m) => {
    const bot = state.botMap.get(m);
    const bs = stats.botStatsMap.get(m);
    if (!bot) return "";
    return `
      <button class="glass-panel glass-interactive bot-rank-card" data-inspect-magic="${bot.magic}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div style="min-width:0">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="mono" style="font-weight:800;color:var(--accent)">M:${bot.magic}</span>
              <strong style="font-size:13px">${esc(bot.botId)}</strong>
              <span class="tag tag-muted mono">${bot.symbol} ${bot.tf}</span>
            </div>
            <div class="muted" style="font-size:11px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(bot.setup)}</div>
          </div>
          ${icon("chevronRight")}
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap">
          ${verdictBadge(bot.verdict)}
          ${holdBadge(bot.holdClass)}
          <span class="tag tag-muted">${esc(bot.suite)}</span>
        </div>
        <div class="bot-card-metrics">
          <div><span class="bm-lbl">Đóng góp ($)</span><span class="bm-val mono ${(bs?.netMoney || 0) >= 0 ? "pos" : "neg"}">${bs ? fmtUsd(bs.netMoney, true).replace(".00", "") : "$0"}</span></div>
          <div><span class="bm-lbl">PF / Lệnh</span><span class="bm-val mono">${bs ? bs.pf.toFixed(2) : "—"} <small class="muted">(${bs?.trades || 0})</small></span></div>
          <div><span class="bm-lbl">Avg RR</span><span class="bm-val mono" style="color:var(--accent)">${bs ? bs.avgRr.toFixed(2) : bot.avgRr.toFixed(2)}x</span></div>
        </div>
      </button>
    `;
  }).join("");

  return `
    <div class="view-section">
      <!-- Sticky / Prominent Back Bar -->
      <div class="glass-panel detail-bar">
        <div class="detail-bar-left">
          <button class="btn-back" id="btn-back-combos">
            ${icon("arrowLeft")}<span>Tất cả Combo</span>
          </button>
          ${rankMedalHtml(rankNum)}
          <div style="min-width:0">
            <div class="combo-name">${esc(preset?.name || "Chi tiết Combo")}</div>
            <div class="panel-sub">${esc(preset?.note || "")}</div>
          </div>
        </div>
        <span class="tag ${preset?.branch === "PERSONAL" ? "tag-warn" : "tag-gold"}">${esc(preset?.tag || "COMBO")}</span>
      </div>

      ${renderControlBar(true)}

      <div class="hero-grid">
        <article class="glass-panel hero-card">
          <div>
            <div class="hero-eyebrow">
              <span>${esc(preset?.name || "Combo")}</span>
              <span class="tag tag-gold mono">${memberMagics.length} BOT • ${stats.totalTrades} LỆNH</span>
            </div>
            <div class="hero-balance mono">${fmtUsd(stats.endingBalance)}</div>
            <div class="hero-subline">
              <span class="mono ${stats.netReturnPct >= 0 ? "pos" : "neg"}" style="font-weight:700">${fmtPct(stats.netReturnPct, 1)} (${fmtUsd(stats.netMoney, true)})</span>
              <span class="muted">•</span>
              <span class="muted">Lãi TB/Tháng: <strong class="mono ${stats.avgMonthlyPct >= 0 ? "pos" : "neg"}">${fmtPct(stats.avgMonthlyPct, 2)}</strong></span>
              <span class="muted">•</span>
              <span class="muted">Tháng xanh: <strong class="mono">${stats.greenMonths}/${stats.totalMonths}</strong></span>
            </div>
          </div>

          <div class="kpi-strip">
            <div class="kpi-tile">
              <span class="kpi-label">Profit Factor</span>
              <span class="kpi-val mono ${stats.profitFactor >= 1.5 ? "pos" : ""}">${stats.profitFactor.toFixed(2)}</span>
              <span class="kpi-meta mono">IS ${stats.pfIs.toFixed(2)} / OOS ${stats.pfOos.toFixed(2)}</span>
            </div>
            <div class="kpi-tile">
              <span class="kpi-label">Avg RR (Thực tế)</span>
              <span class="kpi-val mono" style="color:var(--accent)">${stats.avgRr.toFixed(2)}x</span>
              <span class="kpi-meta mono">Winrate ${stats.winratePct.toFixed(1)}%</span>
            </div>
            <div class="kpi-tile">
              <span class="kpi-label">Calmar / R²</span>
              <span class="kpi-val mono">${stats.calmar.toFixed(1)}</span>
              <span class="kpi-meta mono">Độ mượt R² ${stats.r2.toFixed(1)}%</span>
            </div>
            <div class="kpi-tile">
              <span class="kpi-label">Lệnh đang mở</span>
              <span class="kpi-val mono">${openPosCount}</span>
              <span class="kpi-meta">${state.mode === "LIVE" ? "Đồng bộ VPS" : "Chế độ 12M"}</span>
            </div>
          </div>
        </article>

        <article class="glass-panel gauge-card">
          <div class="panel-head" style="margin-bottom:0">
            <div>
              <h2 class="panel-title">Hàng Rào An Toàn Quỹ (FTMO / Prop)</h2>
              <p class="panel-sub">Đo trực tiếp trên cấu hình Risk đang mô phỏng</p>
            </div>
            <span class="tag ${ddTone === "safe" && dailyTone === "safe" ? "tag-pass" : ddTone === "danger" ? "tag-ban" : "tag-warn"}">
              ${ddTone === "safe" && dailyTone === "safe" ? "AN TOÀN QUỸ" : ddTone === "danger" ? "VƯỢT NGƯỠNG" : "CẨN TRỌNG"}
            </span>
          </div>

          <div class="gauge-row">
            <div class="gauge-head">
              <span>Worst Day (Giới hạn Quỹ -5.0%)</span>
              <span class="mono ${dailyTone === "danger" ? "neg" : ""}">-${stats.worstDayPct.toFixed(2)}% / 5.00%</span>
            </div>
            <div class="gauge-track"><div class="gauge-fill ${dailyTone}" style="width:${dailyPctRatio.toFixed(1)}%"></div></div>
          </div>

          <div class="gauge-row">
            <div class="gauge-head">
              <span>Max Drawdown (Giới hạn Quỹ -10.0%)</span>
              <span class="mono ${ddTone === "danger" ? "neg" : ""}">-${stats.maxDdPct.toFixed(2)}% / 10.00%</span>
            </div>
            <div class="gauge-track"><div class="gauge-fill ${ddTone}" style="width:${totalDdRatio.toFixed(1)}%"></div></div>
          </div>

          <div class="glass-subtle" style="padding:11px 13px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <div style="font-size:12px">
              <div class="muted">Ngày lãi tốt nhất</div>
              <strong class="mono pos">+${stats.bestDayPct.toFixed(2)}%</strong>
            </div>
            <div style="font-size:12px;text-align:right">
              <div class="muted">Tỉ lệ Thắng / Thua</div>
              <strong class="mono">${stats.winCount}W / ${stats.lossCount}L</strong>
            </div>
          </div>
        </article>
      </div>

      <article class="glass-panel chart-panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Đường Cong Vốn &amp; Underwater Drawdown</h2>
            <p class="panel-sub">Di chuột hoặc chạm lướt trên biểu đồ để soi từng ngày (Vạch vàng: ranh giới IS 6M → OOS 6M)</p>
          </div>
          <div class="control-group">
            <span class="tag tag-pass mono">Net ${fmtPct(stats.netReturnPct, 1)}</span>
            <span class="tag tag-ban mono">MaxDD -${stats.maxDdPct.toFixed(2)}%</span>
          </div>
        </div>
        <div class="chart-stage">
          <canvas id="equity-canvas"></canvas>
          <div id="equity-tooltip" class="chart-tooltip"></div>
        </div>
      </article>

      <article class="glass-panel chart-panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Heatmap Lợi Nhuận Từng Tháng (12M)</h2>
            <p class="panel-sub">Lãi thực từng tháng kèm tổng kết năm và trung bình tháng</p>
          </div>
          <span class="tag tag-gold mono">${stats.greenMonths}/${stats.totalMonths} Tháng Xanh</span>
        </div>
        <div class="heatmap-grid">
          ${heatCells}
          <div class="heat-cell summary-cell">
            <span class="heat-ym">TỔNG NĂM</span>
            <span class="heat-val mono ${stats.netReturnPct >= 0 ? "pos" : "neg"}">${fmtPct(stats.netReturnPct, 1)}</span>
            <span class="heat-sub mono">${stats.totalTrades} lệnh</span>
          </div>
          <div class="heat-cell summary-cell">
            <span class="heat-ym">LÃI TB / THÁNG</span>
            <span class="heat-val mono ${stats.avgMonthlyPct >= 0 ? "pos" : "neg"}">${fmtPct(stats.avgMonthlyPct, 2)}</span>
            <span class="heat-sub mono">Avg RR ${stats.avgRr.toFixed(2)}x</span>
          </div>
        </div>
      </article>

      <div class="analytics-two-col">
        <article class="glass-panel chart-panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Đóng Góp Theo Mã Tài Sản</h2>
              <p class="panel-sub">Lãi ròng ($) và Profit Factor trong ngoặc</p>
            </div>
          </div>
          <div class="bar-list">${symBars || '<p class="muted">Không có dữ liệu.</p>'}</div>
        </article>

        <article class="glass-panel chart-panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Hiệu Suất Theo Thứ Trong Tuần (UTC)</h2>
              <p class="panel-sub">Tổng R-Multiple tích lũy và Winrate từng thứ</p>
            </div>
          </div>
          <div class="bar-list">${wdBars || '<p class="muted">Không có dữ liệu.</p>'}</div>
        </article>
      </div>

      <article class="glass-panel chart-panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Bot Thành Phần Trong Combo (${memberMagics.length} Bot)</h2>
            <p class="panel-sub">Chạm vào bất kỳ con bot nào để mở Bot Inspector chi tiết (đóng lại sẽ quay về đúng Combo này)</p>
          </div>
        </div>
        <div class="bot-cards-grid">${memberCards}</div>
      </article>
    </div>
  `;
}

// ─── TAB 2: Ghép Combo Tùy Chỉnh (Pure Simulation Lab — ZERO Save-to-Leaderboard!) ───
function renderComboLabTab(stats) {
  const presets = state.bundle?.presets || [];
  const bots = state.bundle?.bots || [];
  const dailyTone = stats.worstDayPct < 2.5 ? "tag-pass" : stats.worstDayPct < 4.0 ? "tag-warn" : "tag-ban";
  const ddTone = stats.maxDdPct < 5.0 ? "tag-pass" : stats.maxDdPct < 8.0 ? "tag-warn" : "tag-ban";

  const quickLoadChips = presets.map((p) => `
    <button class="chip-btn" data-lab-preset="${esc(p.id)}" title="Nạp danh sách bot của ${esc(p.name)} để thử nghiệm">
      ${esc(p.name.split("(")[0].trim())} (${p.magics.length})
    </button>
  `).join("");

  const checklistRows = bots.map((b) => {
    const checked = state.selectedMagics.has(b.magic);
    const isBan = b.verdict === "FAIL_BLACKLIST";
    const curRisk = state.perBotRisk[b.magic] !== undefined ? state.perBotRisk[b.magic] : state.globalRiskPct;
    return `
      <div class="check-row ${checked ? "checked" : ""} ${isBan ? "blacklisted" : ""}">
        <input class="check-box" type="checkbox" data-toggle-magic="${b.magic}" ${checked ? "checked" : ""} aria-label="Chọn bot ${b.magic}" />
        <div style="min-width:0;cursor:pointer" data-inspect-magic="${b.magic}">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <strong class="mono">M:${b.magic}</strong>
            <span style="font-weight:700;font-size:12.5px">${esc(b.botId)}</span>
            <span class="tag tag-muted mono">${b.symbol} ${b.tf}</span>
            ${verdictBadge(b.verdict)}
            ${holdBadge(b.holdClass)}
          </div>
          <div class="muted mono" style="font-size:11px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
            ${esc(b.suite)} • ${esc(b.tier)} • OOS PF ${b.pfOos.toFixed(2)} • Avg RR ${b.avgRr.toFixed(2)}x
          </div>
        </div>
        <input type="number" class="mini-risk-input" step="0.02" min="0.02" max="2.0" value="${Number(curRisk).toFixed(2)}" data-bot-risk="${b.magic}" title="Risk % riêng cho bot ${b.magic}" aria-label="Risk phần trăm bot ${b.magic}" />
      </div>
    `;
  }).join("");

  return `
    <div class="view-section">
      ${renderControlBar(false)}

      <div class="split-layout">
        <div style="display:flex;flex-direction:column;gap:14px">
          <article class="glass-panel chart-panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Phòng Thí Nghiệm Ghép Combo Tức Thì</h2>
                <p class="panel-sub">${state.selectedMagics.size} bot đang tick • Tính lãi kép &amp; Risk % ngay lập tức (không ghi đè Bảng Xếp Hạng)</p>
              </div>
              <div class="control-group">
                <span class="tag ${ddTone} mono">MaxDD -${stats.maxDdPct.toFixed(2)}%</span>
                <span class="tag ${dailyTone} mono">WDay -${stats.worstDayPct.toFixed(2)}%</span>
              </div>
            </div>

            <div class="kpi-strip">
              <div class="kpi-tile"><span class="kpi-label">Net Return 12M</span><span class="kpi-val mono ${stats.netReturnPct >= 0 ? "pos" : "neg"}">${fmtPct(stats.netReturnPct, 1)}</span><span class="kpi-meta mono">TB ${fmtPct(stats.avgMonthlyPct, 2)}/th</span></div>
              <div class="kpi-tile"><span class="kpi-label">Profit Factor</span><span class="kpi-val mono">${stats.profitFactor.toFixed(2)}</span><span class="kpi-meta mono">IS ${stats.pfIs.toFixed(2)} / OOS ${stats.pfOos.toFixed(2)}</span></div>
              <div class="kpi-tile"><span class="kpi-label">Avg RR / WR</span><span class="kpi-val mono" style="color:var(--accent)">${stats.avgRr.toFixed(2)}x</span><span class="kpi-meta mono">WR ${stats.winratePct.toFixed(1)}% • ${stats.totalTrades} lệnh</span></div>
              <div class="kpi-tile"><span class="kpi-label">Calmar / Tháng Xanh</span><span class="kpi-val mono">${stats.calmar.toFixed(1)}</span><span class="kpi-meta mono">${stats.greenMonths}/${stats.totalMonths} xanh • R² ${stats.r2.toFixed(0)}%</span></div>
            </div>

            <div class="glass-subtle" style="padding:12px;margin-top:12px">
              <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:6px">
                <span class="muted">ĐƯỜNG CONG VỐN MÔ PHỎNG</span>
                <strong class="mono">${fmtUsd(stats.endingBalance)}</strong>
              </div>
              ${renderMiniSparkline(stats.equityCurve, 440, 68, "lab_eq")}
            </div>
          </article>

          <article class="glass-panel chart-panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Nạp Nhanh Khung Mẫu Để Chỉnh Sửa</h2>
                <p class="panel-sub">Chọn 1 bộ gốc rồi tick thêm/bớt bot bên cạnh để thử nghiệm</p>
              </div>
            </div>
            <div class="control-row">${quickLoadChips}</div>
          </article>
        </div>

        <article class="glass-panel chart-panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Tick Chọn Bot (Magic 92001–92047)</h2>
              <p class="panel-sub">Bấm tên bot để soi Bot Inspector • Nhập Risk % riêng ở ô bên phải</p>
            </div>
            <div class="control-group">
              <button class="chip-btn" data-bulk="CLEAN_PROP">Chỉ Prop Sạch</button>
              <button class="chip-btn" data-bulk="INTRADAY">Chỉ Intraday (6)</button>
              <button class="chip-btn" data-bulk="ALL_CLEAN">Chọn 46 Sạch</button>
              <button class="chip-btn" data-bulk="CLEAR">Bỏ Hết</button>
            </div>
          </div>
          <div class="bot-checklist">${checklistRows}</div>
        </article>
      </div>
    </div>
  `;
}

// ─── TAB 3: Xếp Hạng 47 Bot Riêng (#1 -> #47) ───
function renderBotsLeaderboardTab() {
  const ranked = getRankedBots();
  const bf = state.botFilters;

  const cards = ranked.map(({ bot, stats, rank }) => {
    const isBan = bot.verdict === "FAIL_BLACKLIST";
    return `
      <button class="glass-panel glass-interactive bot-rank-card ${isBan ? "blacklisted" : ""}" data-inspect-magic="${bot.magic}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
          <div style="display:flex;align-items:flex-start;gap:10px;min-width:0;flex:1">
            ${rankMedalHtml(rank)}
            <div style="min-width:0">
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <span class="mono" style="font-weight:800;color:var(--accent)">M:${bot.magic}</span>
                <strong style="font-size:13.5px">${esc(bot.botId)}</strong>
                <span class="tag tag-muted mono">${bot.symbol} ${bot.tf}</span>
              </div>
              <div class="muted" style="font-size:11px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(bot.setup)}</div>
            </div>
          </div>
          ${icon("chevronRight")}
        </div>

        <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap">
          ${verdictBadge(bot.verdict)}
          ${holdBadge(bot.holdClass)}
          <span class="tag tag-muted">${esc(bot.suite)} • ${esc(bot.tier)}</span>
          <span class="tag tag-muted mono">Risk ${bot.defaultRisk.toFixed(2)}%</span>
        </div>

        <div class="bot-card-metrics">
          <div><span class="bm-lbl">Net %</span><span class="bm-val mono ${stats.netReturnPct >= 0 ? "pos" : "neg"}">${fmtPct(stats.netReturnPct, 1)}</span></div>
          <div><span class="bm-lbl">PF</span><span class="bm-val mono">${stats.profitFactor.toFixed(2)}</span></div>
          <div><span class="bm-lbl">Avg RR</span><span class="bm-val mono" style="color:var(--accent)">${stats.avgRr.toFixed(2)}x</span></div>
          <div><span class="bm-lbl">MaxDD</span><span class="bm-val mono neg">-${stats.maxDdPct.toFixed(2)}%</span></div>
          <div><span class="bm-lbl">Calmar</span><span class="bm-val mono">${stats.calmar.toFixed(1)}</span></div>
          <div><span class="bm-lbl">Lệnh / WR</span><span class="bm-val mono">${stats.totalTrades} <small class="muted">(${stats.winratePct.toFixed(0)}%)</small></span></div>
        </div>

        <div style="padding-top:4px">
          ${renderMiniSparkline(stats.equityCurve, 220, 34, `bt_${bot.magic}`)}
        </div>
      </button>
    `;
  }).join("");

  return `
    <div class="view-section">
      <section class="glass-panel control-bar" aria-label="Sắp xếp và lọc xếp hạng 47 Bot">
        <div class="panel-head" style="margin-bottom:2px">
          <div>
            <h1 class="panel-title">Xếp Hạng 47 Bot Riêng (#1 → #${ranked.length})</h1>
            <p class="panel-sub">Tự động đánh số thứ hạng động theo tiêu chí chọn • Chạm vào từng bot để mở Bot Inspector</p>
          </div>
          <input id="bot-search-input" class="text-input" type="search" placeholder="Tìm Magic, mã, setup..." value="${esc(bf.search)}" style="width:220px" />
        </div>

        <div class="control-row">
          <select class="pill-select" id="sel-bot-sort" aria-label="Sắp xếp 47 Bot">
            ${BOT_SORT_OPTIONS.map(([k, lbl]) => `<option value="${k}" ${state.botSort === k ? "selected" : ""}>Xếp theo: ${lbl}</option>`).join("")}
          </select>
          <select class="pill-select" data-bot-filter="suite" aria-label="Lọc Bộ Bot">
            <option value="ALL" ${bf.suite === "ALL" ? "selected" : ""}>Bộ: Tất cả</option>
            <option value="V6" ${bf.suite === "V6" ? "selected" : ""}>V6 Zero-Leak</option>
            <option value="V7" ${bf.suite === "V7" ? "selected" : ""}>V7 All-Weather</option>
            <option value="ML3" ${bf.suite === "ML3" ? "selected" : ""}>ML 3-Way</option>
            <option value="MLP3" ${bf.suite === "MLP3" ? "selected" : ""}>ML P3</option>
          </select>
          <select class="pill-select" data-bot-filter="branch" aria-label="Lọc Nhánh">
            <option value="ALL" ${bf.branch === "ALL" ? "selected" : ""}>Nhánh: Tất cả</option>
            <option value="PROP" ${bf.branch === "PROP" ? "selected" : ""}>Chỉ Quỹ (PROP)</option>
            <option value="PERSONAL" ${bf.branch === "PERSONAL" ? "selected" : ""}>Cá Nhân</option>
          </select>
          <select class="pill-select" data-bot-filter="symbol" aria-label="Lọc Cặp tiền">
            <option value="ALL" ${bf.symbol === "ALL" ? "selected" : ""}>Mã: Tất cả</option>
            <option value="XAUUSD" ${bf.symbol === "XAUUSD" ? "selected" : ""}>XAUUSD</option>
            <option value="NAS100" ${bf.symbol === "NAS100" ? "selected" : ""}>NAS100</option>
            <option value="EURUSD" ${bf.symbol === "EURUSD" ? "selected" : ""}>EURUSD</option>
            <option value="GBPUSD" ${bf.symbol === "GBPUSD" ? "selected" : ""}>GBPUSD</option>
          </select>
          <select class="pill-select" data-bot-filter="holdClass" aria-label="Kiểu giữ lệnh">
            <option value="ALL" ${bf.holdClass === "ALL" ? "selected" : ""}>Giữ: Tất cả</option>
            <option value="INTRADAY" ${bf.holdClass === "INTRADAY" ? "selected" : ""}>Intraday (6)</option>
            <option value="OVERNIGHT" ${bf.holdClass === "OVERNIGHT" ? "selected" : ""}>Overnight (1)</option>
            <option value="SWING_WEEKEND" ${bf.holdClass === "SWING_WEEKEND" ? "selected" : ""}>Swing (40)</option>
          </select>
          <select class="pill-select" data-bot-filter="verdict" aria-label="Trạng thái Red-Team">
            <option value="ALL" ${bf.verdict === "ALL" ? "selected" : ""}>Trạng thái: Tất cả (47)</option>
            <option value="PASS" ${bf.verdict === "PASS" ? "selected" : ""}>Chỉ PASS (38)</option>
            <option value="PASS_WARN" ${bf.verdict === "PASS_WARN" ? "selected" : ""}>PASS WARN (8)</option>
            <option value="FAIL_BLACKLIST" ${bf.verdict === "FAIL_BLACKLIST" ? "selected" : ""}>BLACKLIST (1)</option>
          </select>
        </div>
      </section>

      <div class="bot-cards-grid">${cards || '<div class="glass-panel chart-panel"><p class="muted">Không có bot nào khớp bộ lọc.</p></div>'}</div>
    </div>
  `;
}

// ─── TAB 4: Nhật Ký Lệnh ───
function renderLedgerTab(stats) {
  const q = state.ledgerQuery.trim().toLowerCase();
  let rows = stats.enrichedTrades;
  if (q) {
    rows = rows.filter((t) =>
      `${t.magic} ${t.botId} ${t.symbol} ${t.dir} ${t.reason} ${t.closeIso}`.toLowerCase().includes(q)
    );
  }
  const key = state.ledgerSortKey;
  const mul = state.ledgerSortAsc ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    const va = a[key], vb = b[key];
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * mul;
    return String(va).localeCompare(String(vb)) * mul;
  });

  const pageSize = 40;
  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const curPage = Math.min(state.ledgerPage, totalPages);
  const slice = sorted.slice((curPage - 1) * pageSize, curPage * pageSize);

  const th = (k, label) => `<th data-sort="${k}">${label}${state.ledgerSortKey === k ? (state.ledgerSortAsc ? " ↑" : " ↓") : ""}</th>`;

  const tableRows = slice.map((t) => `
    <tr>
      <td class="mono">${esc(t.openIso)}</td>
      <td class="mono">${esc(t.closeIso)}</td>
      <td><button class="chip-btn" style="height:24px;padding:0 8px;font-size:11px" data-inspect-magic="${t.magic}"><span class="mono">M:${t.magic}</span></button></td>
      <td class="mono"><strong>${esc(t.symbol)}</strong></td>
      <td><span class="tag ${t.dir === "BUY" ? "tag-pass" : "tag-ban"}">${t.dir}</span></td>
      <td class="mono">${t.openPx.toFixed(t.symbol === "XAUUSD" || t.symbol === "NAS100" ? 2 : 5)} → ${t.closePx.toFixed(t.symbol === "XAUUSD" || t.symbol === "NAS100" ? 2 : 5)}</td>
      <td class="mono muted">${t.sl ? t.sl.toFixed(2) : "—"} / ${t.tp ? t.tp.toFixed(2) : "—"}</td>
      <td class="mono muted">${fmtUsd(t.commission + t.swap, true)}</td>
      <td class="mono ${t.simPnlMoney >= 0 ? "pos" : "neg"}" style="font-weight:700">${fmtUsd(t.simPnlMoney, true)}</td>
      <td class="mono ${t.rMultiple >= 0 ? "pos" : "neg"}" style="font-weight:700">${t.rMultiple >= 0 ? "+" : ""}${t.rMultiple.toFixed(2)}R</td>
      <td><span class="tag tag-muted">${esc(t.reason)}</span></td>
    </tr>
  `).join("");

  const mobileCards = slice.map((t) => `
    <div class="trade-card">
      <div class="tc-top">
        <div style="display:flex;align-items:center;gap:6px">
          <span class="tag ${t.dir === "BUY" ? "tag-pass" : "tag-ban"}">${t.dir}</span>
          <strong class="mono">${esc(t.symbol)}</strong>
          <button class="chip-btn" style="height:24px;padding:0 8px;font-size:11px" data-inspect-magic="${t.magic}"><span class="mono">M:${t.magic}</span></button>
        </div>
        <strong class="mono ${t.simPnlMoney >= 0 ? "pos" : "neg"}">${fmtUsd(t.simPnlMoney, true)} (${t.rMultiple >= 0 ? "+" : ""}${t.rMultiple.toFixed(2)}R)</strong>
      </div>
      <div class="tc-mid mono muted" style="font-size:11.5px">
        <span>Vào: ${t.openPx.toFixed(2)} → Ra: ${t.closePx.toFixed(2)}</span>
        <span class="tag tag-muted">${esc(t.reason)}</span>
      </div>
      <div class="tc-bot mono muted" style="font-size:11px">
        <span>${esc(t.openIso)} → ${esc(t.closeIso)}</span>
        <span>SL ${t.sl ? t.sl.toFixed(2) : "—"}</span>
      </div>
    </div>
  `).join("");

  return `
    <div class="view-section">
      ${renderControlBar(false)}
      <article class="glass-panel chart-panel">
        <div class="panel-head">
          <div>
            <h1 class="panel-title">Nhật Ký Lệnh Chi Tiết (${sorted.length.toLocaleString("en-US")} Lệnh)</h1>
            <p class="panel-sub">Avg RR hiện tại: <strong class="mono" style="color:var(--accent)">${stats.avgRr.toFixed(2)}x</strong> • PF ${stats.profitFactor.toFixed(2)} • WR ${stats.winratePct.toFixed(1)}%</p>
          </div>
          <input id="ledger-search-input" class="text-input" type="search" placeholder="Tìm lệnh, Magic, SL/TP..." value="${esc(state.ledgerQuery)}" style="width:230px" />
        </div>

        <div class="ledger-table-wrap">
          <table class="ledger-table">
            <thead>
              <tr>
                ${th("openTs", "Mở (UTC)")}
                ${th("closeTs", "Đóng (UTC)")}
                ${th("magic", "Magic")}
                ${th("symbol", "Mã")}
                ${th("dir", "Chiều")}
                <th>Giá Vào → Ra</th>
                <th>SL / TP</th>
                <th>Phí + Swap</th>
                ${th("simPnlMoney", "Net PnL")}
                ${th("rMultiple", "R-Mult")}
                ${th("reason", "Lý do")}
              </tr>
            </thead>
            <tbody>${tableRows || '<tr><td colspan="11" class="muted">Không có lệnh khớp bộ lọc.</td></tr>'}</tbody>
          </table>
        </div>

        <div class="ledger-cards">${mobileCards || '<p class="muted">Không có lệnh khớp bộ lọc.</p>'}</div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:14px;flex-wrap:wrap">
          <span class="muted mono" style="font-size:12px">Trang ${curPage} / ${totalPages}</span>
          <div class="control-group">
            <button class="chip-btn" id="btn-prev-page" ${curPage <= 1 ? "disabled" : ""}>← Trước</button>
            <button class="chip-btn" id="btn-next-page" ${curPage >= totalPages ? "disabled" : ""}>Sau →</button>
          </div>
        </div>
      </article>
    </div>
  `;
}

// ─── TAB 5: Kết Nối Live MT5 ───
function renderLiveTab() {
  const s = state.settings;
  const accCards = state.liveAccounts.map((a) => `
    <div class="glass-subtle" style="padding:14px;display:flex;flex-direction:column;gap:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div>
          <strong>${esc(a.alias || a.account_id)}</strong>
          <div class="muted mono" style="font-size:11px">${esc(a.broker)} • ${esc(a.server)}</div>
        </div>
        <span class="tag ${a.branch === "PROP" ? "tag-gold" : "tag-warn"}">${esc(a.branch)}</span>
      </div>
      <div class="bot-card-metrics">
        <div><span class="bm-lbl">Balance</span><span class="bm-val mono">${fmtUsd(a.balance)}</span></div>
        <div><span class="bm-lbl">Equity</span><span class="bm-val mono">${fmtUsd(a.equity)}</span></div>
        <div><span class="bm-lbl">Daily DD</span><span class="bm-val mono neg">-${Number(a.daily_dd_pct || 0).toFixed(2)}%</span></div>
      </div>
    </div>
  `).join("");

  const posCards = state.livePositions.map((p) => `
    <div class="trade-card">
      <div class="tc-top">
        <div style="display:flex;align-items:center;gap:6px">
          <span class="tag ${p.direction === "BUY" ? "tag-pass" : "tag-ban"}">${esc(p.direction)}</span>
          <strong class="mono">${esc(p.symbol)}</strong>
          <span class="tag tag-muted mono">M:${p.magic_number} • ${Number(p.volume).toFixed(2)} lot</span>
        </div>
        <strong class="mono ${Number(p.floating_pnl) >= 0 ? "pos" : "neg"}">${fmtUsd(p.floating_pnl, true)}</strong>
      </div>
      <div class="tc-mid mono muted" style="font-size:11.5px">
        <span>Open ${Number(p.open_price).toFixed(2)} → Now ${Number(p.current_price).toFixed(2)}</span>
        <span>SL ${Number(p.sl).toFixed(2)} • TP ${Number(p.tp).toFixed(2)}</span>
      </div>
    </div>
  `).join("");

  return `
    <div class="view-section">
      <article class="glass-panel chart-panel">
        <div class="panel-head">
          <div>
            <h1 class="panel-title">Kết Nối Cloudflare Worker + MT5 Telemetry Bridge</h1>
            <p class="panel-sub">Trạng thái: <strong class="${state.liveStatus.connected ? "pos" : "muted"}">${esc(state.liveStatus.msg)}</strong> ${state.liveStatus.latencyMs ? `(${state.liveStatus.latencyMs}ms)` : ""}</p>
          </div>
          <button class="chip-btn" id="btn-sync-live">${icon("refresh")}<span>Đồng Bộ Ngay</span></button>
        </div>

        <div class="live-form-grid">
          <div class="field-col">
            <label for="inp-worker-url">Cloudflare Worker API URL</label>
            <input id="inp-worker-url" class="text-input mono" type="url" placeholder="https://bangfx-telemetry-worker.your-subdomain.workers.dev" value="${esc(s.workerUrl || "")}" />
          </div>
          <div class="field-col">
            <label for="inp-api-key">API Key (Tùy chọn nếu bật REQUIRE_READ_AUTH)</label>
            <input id="inp-api-key" class="text-input mono" type="password" placeholder="Nhập X-API-Key / READ_API_KEY" value="${esc(s.apiKey || "")}" />
          </div>
        </div>

        <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
          <button class="btn-primary" id="btn-save-worker">${icon("check")}<span>Lưu &amp; Kiểm Tra Kết Nối</span></button>
          <button class="chip-btn" id="btn-back-sandbox">Quay lại Xếp Hạng 12M</button>
        </div>
      </article>

      <div class="analytics-two-col">
        <article class="glass-panel chart-panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Tài Khoản MT5 Đang Kết Nối (${state.liveAccounts.length})</h2>
              <p class="panel-sub">Đồng bộ tự động từ BangFx_Telemetry_Bridge.mq5 trên VPS</p>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:10px">
            ${accCards || '<p class="muted">Chưa có tài khoản Live nào đẩy heartbeat. Gắn <code>BangFx_Telemetry_Bridge.mq5</code> lên 1 chart MT5 VPS và nhập URL Worker ở trên.</p>'}
          </div>
        </article>

        <article class="glass-panel chart-panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Lệnh Đang Chạy Trực Tiếp (${state.livePositions.length})</h2>
              <p class="panel-sub">Snapshot vị thế mở đồng bộ mỗi 15–30 giây</p>
            </div>
          </div>
          <div style="display:flex;flex-direction:column;gap:9px">
            ${posCards || '<p class="muted">Hiện không có lệnh đang mở (hoặc đang ở chế độ 12M Real Seed).</p>'}
          </div>
        </article>
      </div>
    </div>
  `;
}

// ─── Bot Inspector Sheet (Preserves Underlying Combo Detail State!) ───
function renderInspectorDrawer() {
  const magic = state.inspectedMagic;
  const open = magic !== null;
  if (!open) {
    return `
      <div class="inspector-backdrop" id="inspector-backdrop"></div>
      <aside class="inspector-drawer" id="inspector-drawer" aria-hidden="true"></aside>
    `;
  }

  const bot = state.botMap.get(magic);
  const raw = getActiveRawTrades().filter((t) => t.magic === magic);
  const bStats = computePortfolioStats(raw, {
    initialBalance: getBaseInitBalance(),
    riskMode: state.mode === "LIVE" ? "LIVE_ACTUAL" : "DEFAULT",
    globalRiskPct: bot ? bot.defaultRisk : 0.25,
    compounding: state.compounding,
    useLiveMoney: state.mode === "LIVE",
  });

  const mCells = bStats.months.map((m) => `
    <div class="heat-cell ${m.retPct > 0 ? "pos-2" : m.retPct < 0 ? "neg-1" : "flat"}" style="padding:7px 8px">
      <span class="heat-ym mono">${m.ym.slice(2)}</span>
      <span class="heat-val mono ${m.retPct >= 0 ? "pos" : "neg"}" style="font-size:12px">${fmtPct(m.retPct, 1)}</span>
    </div>`).join("");

  const recentTrades = bStats.enrichedTrades.slice(-12).reverse().map((t) => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid var(--divider);font-size:12px">
      <div>
        <span class="tag ${t.dir === "BUY" ? "tag-pass" : "tag-ban"}" style="margin-right:5px">${t.dir}</span>
        <span class="mono muted">${esc(t.closeIso)}</span>
      </div>
      <strong class="mono ${t.rMultiple >= 0 ? "pos" : "neg"}">${t.rMultiple >= 0 ? "+" : ""}${t.rMultiple.toFixed(2)}R</strong>
    </div>`).join("");

  const maxWd = Math.max(1, ...bStats.weekdayAgg.map((d) => Math.abs(d.netR)));
  const wdHtml = bStats.weekdayAgg.map((d) => `
    <div class="bar-item" style="grid-template-columns:46px minmax(0,1fr) 64px">
      <span class="mono">${d.label}</span>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, (Math.abs(d.netR) / maxWd) * 100).toFixed(0)}%;background:${d.netR >= 0 ? "var(--pos)" : "var(--neg)"}"></div></div>
      <span class="mono ${d.netR >= 0 ? "pos" : "neg"}" style="text-align:right">${d.netR >= 0 ? "+" : ""}${d.netR.toFixed(1)}R</span>
    </div>`).join("");

  return `
    <div class="inspector-backdrop open" id="inspector-backdrop"></div>
    <aside class="inspector-drawer open" id="inspector-drawer" aria-label="Chi tiết Bot">
      <div class="drawer-handle"></div>
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:14px">
        <div>
          <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
            <span class="mono" style="font-weight:800;font-size:16px;color:var(--accent)">M:${magic}</span>
            <strong style="font-size:16px">${esc(bot?.botId || "")}</strong>
          </div>
          <div class="muted" style="font-size:12px;margin-top:3px">${esc(bot?.symbol || "")} ${esc(bot?.tf || "")} • ${esc(bot?.setup || "")} • Exit: ${esc(bot?.exit || "")}</div>
        </div>
        <button class="icon-btn" id="btn-close-inspector" aria-label="Đóng chi tiết bot">${icon("close")}</button>
      </div>

      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px">
        ${verdictBadge(bot?.verdict || "PASS")}
        ${holdBadge(bot?.holdClass || "SWING_WEEKEND")}
        <span class="tag tag-muted mono">Giữ TB ${bot?.medHoldH ?? 0}h • Qua tuần ${bot?.pctWeekend ?? 0}%</span>
        <span class="tag tag-gold mono">Risk gốc ${bot?.defaultRisk ?? 0.25}%</span>
      </div>

      ${bot?.flags?.length ? `<div class="glass-subtle" style="padding:9px 12px;margin-bottom:14px;border-color:var(--warn);font-size:12px;color:var(--warn)">Cảnh báo Red-Team: ${esc(bot.flags.join(" | "))}</div>` : ""}

      <div class="kpi-strip" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:14px">
        <div class="kpi-tile"><span class="kpi-label">Net Return (Risk gốc)</span><span class="kpi-val mono ${bStats.netReturnPct >= 0 ? "pos" : "neg"}">${fmtPct(bStats.netReturnPct, 1)}</span><span class="kpi-meta mono">TB ${fmtPct(bStats.avgMonthlyPct, 2)}/th</span></div>
        <div class="kpi-tile"><span class="kpi-label">Avg RR / Winrate</span><span class="kpi-val mono" style="color:var(--accent)">${bStats.avgRr.toFixed(2)}x</span><span class="kpi-meta mono">WR ${bStats.winratePct.toFixed(1)}% • ${bStats.totalTrades} lệnh</span></div>
        <div class="kpi-tile"><span class="kpi-label">IS / OOS PF</span><span class="kpi-val mono">${bStats.pfIs.toFixed(2)} / ${bStats.pfOos.toFixed(2)}</span><span class="kpi-meta mono">Stress 1.5x: ${bot?.stress15Pf?.toFixed(2) || "—"}</span></div>
        <div class="kpi-tile"><span class="kpi-label">MaxDD / Calmar</span><span class="kpi-val mono neg">-${bStats.maxDdPct.toFixed(2)}%</span><span class="kpi-meta mono">Calmar ${bStats.calmar.toFixed(1)}</span></div>
      </div>

      <div class="glass-subtle" style="padding:12px;margin-bottom:14px">
        <div class="muted" style="font-size:11px;font-weight:700;margin-bottom:6px">ĐƯỜNG CONG VỐN RIÊNG 12 THÁNG</div>
        ${renderMiniSparkline(bStats.equityCurve, 440, 62, `insp_${magic}`)}
      </div>

      <div style="margin-bottom:14px">
        <div class="muted" style="font-size:11px;font-weight:700;margin-bottom:8px">LÃI TỪNG THÁNG (${bStats.greenMonths}/${bStats.totalMonths} XANH)</div>
        <div class="heatmap-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">${mCells}</div>
      </div>

      <div style="margin-bottom:14px">
        <div class="muted" style="font-size:11px;font-weight:700;margin-bottom:8px">PHÂN BỔ THEO THỨ (R-MULTIPLE)</div>
        <div class="bar-list">${wdHtml}</div>
      </div>

      <div>
        <div class="muted" style="font-size:11px;font-weight:700;margin-bottom:6px">12 LỆNH GẦN NHẤT</div>
        ${recentTrades || '<p class="muted">Không có lệnh.</p>'}
      </div>
    </aside>
  `;
}

// ─── Full Render Cycle ───
function render() {
  if (!state.ready) return;
  const app = document.getElementById("app");
  const { drawerHtml, topbarHtml, desktopSidebarClass } = renderChrome();

  let bodyHtml = "";
  let detailStats = null;

  if (state.tab === "overview") {
    if (state.overviewView === "DETAIL" && state.activeComboId) {
      detailStats = getActiveSelectionAnalytics();
      bodyHtml = renderOverviewDetail(detailStats);
    } else {
      bodyHtml = renderOverviewLeaderboard();
    }
  } else if (state.tab === "combo") {
    detailStats = getActiveSelectionAnalytics();
    bodyHtml = renderComboLabTab(detailStats);
  } else if (state.tab === "bots") {
    bodyHtml = renderBotsLeaderboardTab();
  } else if (state.tab === "ledger") {
    detailStats = getActiveSelectionAnalytics();
    bodyHtml = renderLedgerTab(detailStats);
  } else if (state.tab === "live") {
    bodyHtml = renderLiveTab();
  }

  if (equityChart) {
    equityChart.destroy();
    equityChart = null;
  }

  app.innerHTML = `
    <div class="app-layout ${desktopSidebarClass}">
      ${drawerHtml}
      <div class="main-stage">
        ${topbarHtml}
        <main>${bodyHtml}</main>
      </div>
    </div>
    ${renderInspectorDrawer()}
  `;

  if (state.tab === "overview" && state.overviewView === "DETAIL" && detailStats) {
    const canvas = document.getElementById("equity-canvas");
    const tt = document.getElementById("equity-tooltip");
    if (canvas && tt) {
      equityChart = new EquityDrawdownChart(canvas, tt);
      equityChart.setData(detailStats.equityCurve, state.mode === "SANDBOX" ? state.bundle?.oosSplitTs || 0 : 0);
    }
  }

  bindEvents();
}

async function syncLiveData(silent = false) {
  const { workerUrl, apiKey } = state.settings;
  if (!workerUrl) {
    state.liveStatus = { connected: false, msg: "Chưa nhập Worker URL", latencyMs: 0, lastSync: "" };
    if (!silent) showToast("Nhập Cloudflare Worker URL ở tab Kết Nối Live MT5.");
    return false;
  }
  try {
    const res = await fetchLiveTelemetry(workerUrl, apiKey);
    state.liveAccounts = res.accounts;
    state.livePositions = res.positions;
    state.liveTrades = hydrateLiveTrades(res.trades, state.botMap);
    cache.comboKey = "";
    cache.botKey = "";
    state.liveStatus = {
      connected: true,
      msg: `${res.accounts.length} TK • ${res.trades.length} lệnh`,
      latencyMs: res.latencyMs,
      lastSync: new Date().toISOString().slice(11, 19) + " UTC",
    };
    if (!silent) showToast(`Đã đồng bộ Live MT5 (${res.latencyMs}ms)`);
    render();
    return true;
  } catch (err) {
    state.liveStatus = { connected: false, msg: `Lỗi: ${err.message}`, latencyMs: 0, lastSync: "" };
    if (!silent) showToast(`Không kết nối được Worker: ${err.message}`);
    render();
    return false;
  }
}

function toggleMenu() {
  if (isDesktopViewport()) {
    state.desktopSidebarOpen = !state.desktopSidebarOpen;
    saveSettings({ sidebarOpenDesktop: state.desktopSidebarOpen });
  } else {
    state.navDrawerOpen = !state.navDrawerOpen;
  }
  render();
}

function closeMenu() {
  if (isDesktopViewport()) {
    state.desktopSidebarOpen = false;
    saveSettings({ sidebarOpenDesktop: false });
  } else {
    state.navDrawerOpen = false;
  }
  render();
}

function bindEvents() {
  // Hamburger Menu Toggle & Close
  document.getElementById("btn-menu")?.addEventListener("click", toggleMenu);
  document.getElementById("btn-close-drawer")?.addEventListener("click", closeMenu);
  document.getElementById("nav-backdrop")?.addEventListener("click", () => {
    state.navDrawerOpen = false;
    render();
  });

  // Brand logo click -> Overview Leaderboard
  document.getElementById("brand-home")?.addEventListener("click", () => {
    state.tab = "overview";
    state.overviewView = "LIST";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Drawer navigation items
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.nav;
      state.tab = target;
      if (target === "overview") state.overviewView = "LIST";
      if (!isDesktopViewport()) state.navDrawerOpen = false;
      render();
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  });

  // Data mode switch (12M | Live)
  document.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const m = btn.dataset.mode;
      state.mode = m;
      cache.comboKey = "";
      cache.botKey = "";
      saveSettings({ mode: m });
      if (m === "LIVE") {
        state.riskMode = "LIVE_ACTUAL";
        if (!state.settings.workerUrl) state.tab = "live";
        else await syncLiveData(false);
      } else {
        state.riskMode = "GLOBAL";
      }
      render();
    });
  });

  // Theme toggles (Topbar + Drawer footer)
  const flipTheme = () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
    render();
  };
  document.getElementById("btn-theme")?.addEventListener("click", flipTheme);
  document.getElementById("btn-drawer-theme")?.addEventListener("click", flipTheme);

  // Overview Leaderboard Sort & Filter
  document.querySelectorAll("[data-combo-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.comboFilter = btn.dataset.comboFilter;
      render();
    });
  });
  document.getElementById("sel-combo-sort")?.addEventListener("change", (e) => {
    state.comboSort = e.target.value;
    render();
  });
  document.getElementById("sel-combo-time")?.addEventListener("change", (e) => {
    state.comboTimeRange = e.target.value;
    render();
  });

  // Open Combo Detail (Click any Combo Card or #1 Hero CTA)
  document.querySelectorAll("[data-open-combo]").forEach((el) => {
    el.addEventListener("click", () => openComboDetail(el.dataset.openCombo));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openComboDetail(el.dataset.openCombo);
      }
    });
  });

  // Back to Combo Leaderboard
  document.getElementById("btn-back-combos")?.addEventListener("click", closeComboDetail);

  // 47-Bot Leaderboard Sort & Filter
  document.getElementById("sel-bot-sort")?.addEventListener("change", (e) => {
    state.botSort = e.target.value;
    render();
  });
  document.querySelectorAll("[data-bot-filter]").forEach((el) => {
    el.addEventListener("change", () => {
      state.botFilters[el.dataset.botFilter] = el.value;
      render();
    });
  });
  const botSearch = document.getElementById("bot-search-input");
  if (botSearch) {
    botSearch.addEventListener("input", () => {
      state.botFilters.search = botSearch.value;
      const pos = botSearch.selectionStart;
      render();
      const el = document.getElementById("bot-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    });
  }

  // Detail / Lab / Ledger Filters
  document.querySelectorAll("[data-filter]").forEach((el) => {
    el.addEventListener("change", () => {
      state.filters[el.dataset.filter] = el.value;
      state.ledgerPage = 1;
      render();
    });
  });

  document.querySelectorAll("[data-time]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.timeRange = btn.dataset.time;
      state.ledgerPage = 1;
      render();
    });
  });

  // Risk Simulator Slider
  const slider = document.getElementById("risk-slider");
  if (slider) {
    slider.addEventListener("input", () => {
      const v = Number(slider.value);
      const readout = document.getElementById("risk-readout");
      if (readout) readout.textContent = `${v.toFixed(2)}%`;
    });
    slider.addEventListener("change", () => {
      state.globalRiskPct = Number(slider.value);
      state.riskMode = "GLOBAL";
      render();
    });
  }

  document.querySelectorAll("[data-riskmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.riskMode = btn.dataset.riskmode;
      render();
    });
  });

  document.getElementById("btn-compound")?.addEventListener("click", () => {
    state.compounding = !state.compounding;
    cache.comboKey = "";
    cache.botKey = "";
    render();
  });

  // Combo Lab Quick Load & Checkboxes
  document.querySelectorAll("[data-lab-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = getPresetById(btn.dataset.labPreset);
      if (!p) return;
      state.selectedMagics = new Set(p.magics);
      state.globalRiskPct = Number(p.defaultRisk || 0.15);
      state.riskMode = state.mode === "LIVE" ? "LIVE_ACTUAL" : "GLOBAL";
      showToast(`Đã nạp ${p.magics.length} bot từ ${p.name} vào phòng thử nghiệm`);
      render();
    });
  });

  document.querySelectorAll("[data-toggle-magic]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const m = Number(cb.dataset.toggleMagic);
      if (cb.checked) state.selectedMagics.add(m);
      else state.selectedMagics.delete(m);
      render();
    });
  });

  document.querySelectorAll("[data-bot-risk]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const m = Number(inp.dataset.botRisk);
      const val = Math.max(0.02, Math.min(2.0, Number(inp.value) || 0.15));
      state.perBotRisk[m] = val;
      state.riskMode = "CUSTOM";
      render();
    });
  });

  document.querySelectorAll("[data-bulk]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.bulk;
      const bots = state.bundle?.bots || [];
      if (mode === "CLEAR") state.selectedMagics = new Set();
      else if (mode === "ALL_CLEAN") state.selectedMagics = new Set(bots.filter((b) => b.verdict !== "FAIL_BLACKLIST").map((b) => b.magic));
      else if (mode === "CLEAN_PROP") state.selectedMagics = new Set(bots.filter((b) => b.verdict !== "FAIL_BLACKLIST" && b.tier === "PROP").map((b) => b.magic));
      else if (mode === "INTRADAY") state.selectedMagics = new Set(bots.filter((b) => b.holdClass === "INTRADAY").map((b) => b.magic));
      render();
    });
  });

  // Bot Inspector triggers
  document.querySelectorAll("[data-inspect-magic]").forEach((el) => {
    el.addEventListener("click", () => {
      state.inspectedMagic = Number(el.dataset.inspectMagic);
      render();
    });
  });

  document.getElementById("btn-close-inspector")?.addEventListener("click", () => {
    state.inspectedMagic = null;
    render();
  });
  document.getElementById("inspector-backdrop")?.addEventListener("click", () => {
    state.inspectedMagic = null;
    render();
  });

  // Ledger search / sort / pagination
  const ledgerSearch = document.getElementById("ledger-search-input");
  if (ledgerSearch) {
    ledgerSearch.addEventListener("input", () => {
      state.ledgerQuery = ledgerSearch.value;
      state.ledgerPage = 1;
      const pos = ledgerSearch.selectionStart;
      render();
      const el = document.getElementById("ledger-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    });
  }

  document.querySelectorAll("[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const k = th.dataset.sort;
      if (state.ledgerSortKey === k) state.ledgerSortAsc = !state.ledgerSortAsc;
      else { state.ledgerSortKey = k; state.ledgerSortAsc = false; }
      render();
    });
  });

  document.getElementById("btn-prev-page")?.addEventListener("click", () => {
    state.ledgerPage = Math.max(1, state.ledgerPage - 1);
    render();
  });
  document.getElementById("btn-next-page")?.addEventListener("click", () => {
    state.ledgerPage++;
    render();
  });

  // Live MT5 Settings actions
  document.getElementById("btn-save-worker")?.addEventListener("click", async () => {
    const workerUrl = document.getElementById("inp-worker-url")?.value.trim() || "";
    const apiKey = document.getElementById("inp-api-key")?.value.trim() || "";
    state.settings = saveSettings({ workerUrl, apiKey });
    if (!workerUrl) {
      showToast("Đã xóa URL Worker.");
      render();
      return;
    }
    try {
      const h = await testWorkerConnection(workerUrl, apiKey);
      if (h.ok) {
        state.mode = "LIVE";
        state.riskMode = "LIVE_ACTUAL";
        saveSettings({ mode: "LIVE" });
        await syncLiveData(false);
      }
    } catch (err) {
      state.liveStatus = { connected: false, msg: `Lỗi: ${err.message}`, latencyMs: 0, lastSync: "" };
      showToast(`Kiểm tra kết nối thất bại: ${err.message}`);
      render();
    }
  });

  document.getElementById("btn-sync-live")?.addEventListener("click", () => syncLiveData(false));
  document.getElementById("btn-back-sandbox")?.addEventListener("click", () => {
    state.mode = "SANDBOX";
    state.riskMode = "GLOBAL";
    state.tab = "overview";
    state.overviewView = "LIST";
    cache.comboKey = "";
    cache.botKey = "";
    saveSettings({ mode: "SANDBOX" });
    render();
  });
}

// Strict Escape Priority: Bot Inspector -> Nav Drawer -> Combo Detail Back
window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (state.inspectedMagic !== null) {
    state.inspectedMagic = null;
    render();
  } else if (!isDesktopViewport() && state.navDrawerOpen) {
    state.navDrawerOpen = false;
    render();
  } else if (state.tab === "overview" && state.overviewView === "DETAIL") {
    closeComboDetail();
  }
});

// Keep sidebar / drawer visibility synced across viewport breakpoint resize
let lastWasDesktop = isDesktopViewport();
window.addEventListener("resize", () => {
  const nowDesktop = isDesktopViewport();
  if (nowDesktop !== lastWasDesktop) {
    lastWasDesktop = nowDesktop;
    if (!nowDesktop) state.navDrawerOpen = false;
    render();
  }
});

async function bootstrap() {
  applyTheme(state.settings.theme || "dark");
  state.desktopSidebarOpen = state.settings.sidebarOpenDesktop !== false;

  const resp = await fetch("./data/seed_12m_bundle.json");
  if (!resp.ok) throw new Error(`HTTP ${resp.status} khi nạp seed 12M`);
  const bundle = await resp.json();
  const { botMap, trades } = hydrateSandboxBundle(bundle);
  state.bundle = bundle;
  state.botMap = botMap;
  state.sandboxTrades = trades;

  // Initialize Combo Lab & Ledger default selection to Flagship C9-B
  const flagship = bundle.presets[0];
  if (flagship) {
    state.selectedMagics = new Set(flagship.magics);
    state.globalRiskPct = Number(flagship.defaultRisk || 0.12);
  }

  state.ready = true;
  render();

  clearInterval(liveTimer);
  liveTimer = setInterval(() => {
    if (state.mode === "LIVE" && state.settings.workerUrl) syncLiveData(true);
  }, 25000);
}

bootstrap().catch((err) => {
  const app = document.getElementById("app");
  if (app) {
    app.innerHTML = `<div class="boot-loader"><p class="neg">Lỗi khởi tạo ứng dụng: ${esc(err.message)}</p></div>`;
  }
});
