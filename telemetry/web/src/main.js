/**
 * BangFx Quant Desk v3.0 — Crisp 60FPS Editorial Quant Dashboard
 * Architecture:
 *  - Solid Crisp Surfaces (0 blur lag), Zero Blue, Crisp Light (Default) & Clean Carbon Dark
 *  - LadiPage-inspired Motion DNA: GPU Scroll Progress, Sliding Ink Pill Tabs,
 *    IntersectionObserver Scroll Reveal (once), Instant Zero-Re-Render Hamburger Accordion Menu & Bot Inspector
 *  - rAF-throttled Risk % Simulator
 *  - Metric Standard: STRICT Avg RR Only.
 */
import "./styles/crisp-desk.css";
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

const DESK_NAV = [
  { id: "overview", label: "Tổng Quan" },
  { id: "combo", label: "Ghép Combo" },
  { id: "bots", label: "47 Bot" },
  { id: "ledger", label: "Nhật Ký" },
  { id: "live", label: "Live MT5" },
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
  ["INTRADAY", "Intraday"],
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
  tab: "overview",       // overview | combo | bots | ledger | live
  overviewView: "LIST",  // LIST | DETAIL
  overviewScrollY: 0,
  activeComboId: null,

  menuOpen: false,
  theme: "light",        // light (default Crisp Editorial) | dark (Clean Carbon)
  mode: "SANDBOX",       // SANDBOX | LIVE
  settings: loadSettings(),

  bundle: null,
  botMap: new Map(),
  sandboxTrades: [],
  liveAccounts: [],
  livePositions: [],
  liveTrades: [],
  liveStatus: { connected: false, msg: "Chưa kết nối Worker", latencyMs: 0, lastSync: "" },

  // Overview Leaderboard
  comboSort: "calmar",
  comboFilter: "ALL",
  comboTimeRange: "ALL",

  // 47-Bot Leaderboard
  botSort: "calmar",
  botFilters: {
    suite: "ALL",
    branch: "ALL",
    symbol: "ALL",
    holdClass: "ALL",
    verdict: "ALL",
    search: "",
  },

  // Active Selection / Risk Simulation
  selectedMagics: new Set(),
  riskMode: "GLOBAL",
  globalRiskPct: 0.12,
  perBotRisk: {},
  compounding: true,
  initialBalance: 10000,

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

  ledgerQuery: "",
  ledgerSortKey: "closeTs",
  ledgerSortAsc: false,
  ledgerPage: 1,

  inspectedMagic: null,
};

let equityChart = null;
let liveTimer = null;
let toastTimer = null;
let revealObserver = null;
let riskRafId = 0;
let scrollRafId = 0;

const cache = {
  comboKey: "",
  comboRows: [],
  botKey: "",
  botRows: [],
};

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
  toastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}

// ─── Scroll Progress Bar (GPU scaleX via rAF) ───
function updateScrollProgress() {
  scrollRafId = 0;
  const bar = document.getElementById("sprog-bar");
  if (!bar) return;
  const doc = document.documentElement;
  const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
  const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  bar.style.transform = `scaleX(${ratio.toFixed(4)})`;
}

window.addEventListener(
  "scroll",
  () => {
    if (!scrollRafId) scrollRafId = requestAnimationFrame(updateScrollProgress);
  },
  { passive: true }
);

// ─── IntersectionObserver Scroll Reveal (Once Only, GPU transform + opacity) ───
function observeReveals(root = document) {
  const els = root.querySelectorAll(".rv:not(.in)");
  if (!els.length) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    els.forEach((el) => el.classList.add("in"));
    return;
  }
  if (revealObserver) revealObserver.disconnect();
  revealObserver = new IntersectionObserver(
    (entries) => {
      let step = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const target = entry.target;
        const delay = Math.min(140, step * 35);
        target.style.transitionDelay = `${delay}ms`;
        target.classList.add("in");
        revealObserver.unobserve(target);
        step++;
      }
    },
    { rootMargin: "0px 0px -16px 0px", threshold: 0.02 }
  );
  els.forEach((el) => revealObserver.observe(el));
}

// ─── Sliding Ink Pill Indicator (Pure GPU translate3d + scaleX) ───
function positionSlidingInk(instant = false) {
  const track = document.getElementById("combo-tabx");
  const ink = document.getElementById("combo-tab-ink");
  if (!track || !ink) return;
  const active = track.querySelector(".tab-pill.active");
  if (!active) return;
  const x = active.offsetLeft;
  const w = active.offsetWidth;
  if (instant) {
    ink.style.transition = "none";
    ink.style.transform = `translate3d(${x}px, 0, 0) scaleX(${(w / 100).toFixed(4)})`;
    ink.style.opacity = "1";
    // Force style commit once, then restore GPU transition
    void ink.offsetWidth;
    ink.style.transition = "";
  } else {
    ink.style.transform = `translate3d(${x}px, 0, 0) scaleX(${(w / 100).toFixed(4)})`;
    ink.style.opacity = "1";
  }
}

window.addEventListener("resize", () => positionSlidingInk(true), { passive: true });

// ─── Theme Switcher (Zero Re-Render of DOM Tree!) ───
function applyTheme(theme) {
  state.theme = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", state.theme);
  saveSettings({ theme: state.theme });
  const btn = document.getElementById("btn-theme");
  if (btn) btn.innerHTML = icon(state.theme === "dark" ? "sun" : "moon");
  const drawerBtn = document.getElementById("btn-drawer-theme");
  if (drawerBtn) {
    drawerBtn.innerHTML = `${icon(state.theme === "dark" ? "sun" : "moon")}<span>${state.theme === "dark" ? "Chế độ Sáng" : "Chế độ Tối"}</span>`;
  }
  if (equityChart) equityChart.render();
}

// ─── Instant Zero-Re-Render Menu Drawer Toggle ───
function setMenuOpen(open) {
  state.menuOpen = Boolean(open);
  const drawer = document.getElementById("mdraw");
  const backdrop = document.getElementById("mdraw-backdrop");
  const btn = document.getElementById("btn-menu");
  if (drawer) drawer.classList.toggle("open", state.menuOpen);
  if (backdrop) backdrop.classList.toggle("open", state.menuOpen);
  if (btn) btn.setAttribute("aria-expanded", String(state.menuOpen));
}

// ─── Data Helpers ───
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
  return magics.every((m) => state.botMap.get(m)?.holdClass === "INTRADAY") ? "INTRADAY" : "SWING";
}

function getPresetById(id) {
  return (state.bundle?.presets || []).find((p) => p.id === id) || null;
}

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

  const filtered = cache.comboRows.filter((item) => {
    const f = state.comboFilter;
    if (f === "PROP") return item.preset.branch === "PROP";
    if (f === "PERSONAL") return item.preset.branch === "PERSONAL";
    if (f === "INTRADAY") return item.holdCategory === "INTRADAY";
    if (f === "SWING") return item.holdCategory === "SWING";
    return true;
  });

  const s = state.comboSort;
  const sorted = [...filtered].sort((a, b) => {
    const sa = a.stats, sb = b.stats;
    if (s === "netReturnPct") return sb.netReturnPct - sa.netReturnPct;
    if (s === "avgMonthlyPct") return sb.avgMonthlyPct - sa.avgMonthlyPct;
    if (s === "profitFactor") return sb.profitFactor - sa.profitFactor;
    if (s === "avgRr") return sb.avgRr - sa.avgRr;
    if (s === "maxDdAsc") return sa.maxDdPct - sb.maxDdPct;
    if (s === "worstDayAsc") return sa.worstDayPct - sb.worstDayPct;
    return sb.calmar - sa.calmar;
  });

  return sorted.map((row, idx) => ({ ...row, rank: idx + 1 }));
}

function getRankedBots() {
  const raw = getActiveRawTrades();
  const key = `${state.mode}|${raw.length}|${state.compounding}|${state.filters.accountId}`;

  if (cache.botKey !== key) {
    const bots = state.bundle?.bots || [];
    const initBal = getBaseInitBalance();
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
  renderView();
  window.scrollTo({ top: 0, behavior: "instant" });
  updateScrollProgress();
}

function closeComboDetail() {
  state.overviewView = "LIST";
  const targetY = state.overviewScrollY;
  renderView();
  requestAnimationFrame(() => {
    window.scrollTo({ top: targetY, behavior: "instant" });
    updateScrollProgress();
  });
}

function verdictBadge(verdict) {
  if (verdict === "FAIL_BLACKLIST") return `<span class="tag tag-ban">${icon("ban", "ico")} BLACKLIST</span>`;
  if (verdict === "PASS_WARN") return `<span class="tag tag-amber">${icon("alert", "ico")} WARN</span>`;
  return `<span class="tag tag-emerald">${icon("shield", "ico")} PASS</span>`;
}

function holdBadge(holdClass) {
  if (holdClass === "INTRADAY") return `<span class="tag tag-emerald">INTRADAY</span>`;
  if (holdClass === "OVERNIGHT") return `<span class="tag tag-amber">OVERNIGHT</span>`;
  return `<span class="tag tag-muted">SWING</span>`;
}

function rankMedalHtml(rank) {
  const cls = rank === 1 ? "r1" : rank === 2 ? "r2" : rank === 3 ? "r3" : "";
  return `<div class="rank-medal ${cls}">#${rank}</div>`;
}

// ─── Persistent Chrome: Sticky Header (Right ☰) + Full-Width Accordion Menu Drawer + Inspector Shell ───
function renderHeaderHtml() {
  const isLive = state.mode === "LIVE";
  const deskLinks = DESK_NAV.map(
    (n) => `<button class="desk-link ${state.tab === n.id ? "active" : ""}" data-nav="${n.id}">${n.label}</button>`
  ).join("");

  return `
    <header class="hdr">
      <div class="hdr-inner">
        <div class="brand-lockup" id="brand-home" role="button" tabindex="0">
          <div class="brand-icon">${icon("brandMark", "ico")}</div>
          <span class="brand-title">BangFx <span class="brand-dot">Quant</span></span>
        </div>

        <nav class="desk-nav" aria-label="Điều hướng nhanh">${deskLinks}</nav>

        <div class="hdr-actions">
          <div class="mode-switch" role="group" aria-label="Chế độ dữ liệu">
            <button class="mode-btn ${!isLive ? "active" : ""}" data-mode="SANDBOX">
              <span class="live-dot sandbox"></span><span>12M</span>
            </button>
            <button class="mode-btn ${isLive ? "active" : ""}" data-mode="LIVE">
              <span class="live-dot ${state.liveStatus.connected ? "ok" : ""}"></span><span>Live</span>
            </button>
          </div>
          <button class="icon-btn" id="btn-theme" title="Chuyển Sáng / Tối" aria-label="Chuyển Sáng hoặc Tối">
            ${icon(state.theme === "dark" ? "sun" : "moon")}
          </button>
          <button class="menu-btn" id="btn-menu" aria-label="Mở menu điều hướng" aria-expanded="${state.menuOpen}">
            ${icon("menu")}
          </button>
        </div>
      </div>
    </header>
  `;
}

function renderMenuDrawerHtml() {
  const isLive = state.mode === "LIVE";
  return `
    <div class="mdraw-backdrop ${state.menuOpen ? "open" : ""}" id="mdraw-backdrop"></div>
    <aside class="mdraw ${state.menuOpen ? "open" : ""}" id="mdraw" aria-label="Menu điều hướng BangFx Quant">
      <div>
        <div class="mdraw-head">
          <div class="brand-lockup" data-nav="overview">
            <div class="brand-icon">${icon("brandMark", "ico")}</div>
            <div>
              <div class="brand-title">BangFx <span class="brand-dot">Quant</span></div>
              <div class="muted" style="font-size:11px">Desk v3.0 • Chuẩn Avg RR</div>
            </div>
          </div>
          <button class="icon-btn" id="btn-close-menu" aria-label="Đóng menu">${icon("close")}</button>
        </div>

        <div class="mdraw-body">
          <button class="mdraw-direct ${state.tab === "overview" ? "active" : ""}" data-nav="overview">
            <span class="mdraw-item-left">
              <span class="ico-badge emerald">${icon("trophy")}</span>
              <span>
                <span class="mdraw-item-title">Tổng Quan &amp; Xếp Hạng Combo</span>
                <span class="mdraw-item-sub">10 dàn Combo mặc định &amp; chi tiết</span>
              </span>
            </span>
            <span class="mdraw-badge mono">10</span>
          </button>

          <details class="mdraw-acc" open>
            <summary>
              <span>Phân Tích &amp; Thử Nghiệm</span>
              <span class="mdraw-chev">${icon("chevronDown")}</span>
            </summary>
            <div class="mdraw-acc-list">
              <button class="mdraw-item ${state.tab === "combo" ? "active" : ""}" data-nav="combo">
                <span class="mdraw-item-left">
                  <span class="ico-badge amber">${icon("combo")}</span>
                  <span>
                    <span class="mdraw-item-title">Ghép Combo Tùy Chỉnh</span>
                    <span class="mdraw-item-sub">Tick 47 bot &amp; kéo thử Risk %</span>
                  </span>
                </span>
                <span class="mdraw-badge mono">LAB</span>
              </button>

              <button class="mdraw-item ${state.tab === "bots" ? "active" : ""}" data-nav="bots">
                <span class="mdraw-item-left">
                  <span class="ico-badge emerald">${icon("bots")}</span>
                  <span>
                    <span class="mdraw-item-title">Xếp Hạng 47 Bot</span>
                    <span class="mdraw-item-sub">Bảng xếp hạng #1 → #47 động</span>
                  </span>
                </span>
                <span class="mdraw-badge mono">47</span>
              </button>

              <button class="mdraw-item ${state.tab === "ledger" ? "active" : ""}" data-nav="ledger">
                <span class="mdraw-item-left">
                  <span class="ico-badge stone">${icon("ledger")}</span>
                  <span>
                    <span class="mdraw-item-title">Nhật Ký Lệnh</span>
                    <span class="mdraw-item-sub">Tìm kiếm, sắp xếp &amp; kiểm tra R</span>
                  </span>
                </span>
              </button>
            </div>
          </details>

          <details class="mdraw-acc" open>
            <summary>
              <span>Vận Hành Live</span>
              <span class="mdraw-chev">${icon("chevronDown")}</span>
            </summary>
            <div class="mdraw-acc-list">
              <button class="mdraw-item ${state.tab === "live" ? "active" : ""}" data-nav="live">
                <span class="mdraw-item-left">
                  <span class="ico-badge emerald">${icon("live")}</span>
                  <span>
                    <span class="mdraw-item-title">Kết Nối Live MT5</span>
                    <span class="mdraw-item-sub">${esc(state.liveStatus.msg)}</span>
                  </span>
                </span>
                <span class="live-dot ${state.liveStatus.connected ? "ok" : ""}"></span>
              </button>
            </div>
          </details>
        </div>
      </div>

      <div class="mdraw-foot">
        <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--ink-2)">
          <span>Dữ liệu: <strong class="mono">${isLive ? "LIVE MT5" : "12M SEED"}</strong></span>
          <span>Bot sạch: <strong class="mono pos">46/47</strong></span>
        </div>
        <div class="mdraw-foot-grid">
          <button class="btn-outline" id="btn-drawer-mode" style="height:38px;font-size:12px">
            ${isLive ? "Dùng 12M Seed" : "Chuyển Live MT5"}
          </button>
          <button class="btn-outline" id="btn-drawer-theme" style="height:38px;font-size:12px">
            ${icon(state.theme === "dark" ? "sun" : "moon")}<span>${state.theme === "dark" ? "Chế độ Sáng" : "Chế độ Tối"}</span>
          </button>
        </div>
      </div>
    </aside>
  `;
}

// ─── Executive Top #1 Card Fragment (Updatable Without Destroying Sliding Ink!) ───
function renderTop1TileHtml(ranked) {
  const top1 = ranked[0] || null;
  const activeSortLabel = (COMBO_SORT_OPTIONS.find((o) => o[0] === state.comboSort) || COMBO_SORT_OPTIONS[0])[1];

  return `
    <div class="exec-top">
      <span class="eyebrow amber">COMBO DẪN ĐẦU #1 • ${esc(activeSortLabel)}</span>
      ${top1 ? `<span class="tag ${top1.propSafe ? "tag-emerald" : "tag-amber"}">${top1.propSafe ? "AN TOÀN QUỸ" : top1.preset.branch}</span>` : ""}
    </div>
    ${top1 ? `
      <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <div style="min-width:0">
          <h2 class="exec-heading">${esc(top1.preset.name)}</h2>
          <p class="panel-sub">Risk chuẩn ${Number(top1.preset.defaultRisk).toFixed(2)}% • ${top1.preset.magics.length} Bot • ${top1.stats.totalTrades} lệnh</p>
        </div>
        <button class="btn-cta" data-open-combo="${esc(top1.preset.id)}">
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
          <span class="exec-mini-val mono amber">${top1.stats.calmar.toFixed(1)} • ${top1.stats.avgRr.toFixed(2)}x</span>
        </div>
        <div class="exec-mini">
          <span class="exec-mini-lbl">MaxDD / WDay</span>
          <span class="exec-mini-val mono neg">-${top1.stats.maxDdPct.toFixed(1)}% / -${top1.stats.worstDayPct.toFixed(1)}%</span>
        </div>
      </div>
    ` : `<p class="muted">Không có Combo nào khớp bộ lọc hiện tại.</p>`}
  `;
}

// ─── Combo Leaderboard Cards Fragment ───
function renderComboCardsHtml(ranked) {
  if (!ranked.length) {
    return `<div class="card panel"><p class="muted">Không có Combo nào khớp bộ lọc hiện tại.</p></div>`;
  }
  return ranked
    .map(({ preset, stats, holdCategory, propSafe, rank }) => {
      const typeLabel = preset.branch === "PERSONAL"
        ? `<span class="tag tag-amber">PERSONAL GROWTH</span>`
        : holdCategory === "INTRADAY"
          ? `<span class="tag tag-emerald">STANDARD INTRADAY</span>`
          : `<span class="tag tag-muted">PROP SWING</span>`;

      return `
        <article class="card card-interactive combo-rank-card rv" data-open-combo="${esc(preset.id)}" role="button" tabindex="0">
          <div class="combo-rank-head">
            <div class="combo-rank-id">
              ${rankMedalHtml(rank)}
              <div style="min-width:0">
                <div class="combo-name">${esc(preset.name)}</div>
                <div class="combo-tags">
                  ${typeLabel}
                  <span class="tag tag-muted mono">${preset.magics.length} Bot</span>
                  <span class="tag tag-muted mono">Risk ${Number(preset.defaultRisk).toFixed(2)}%</span>
                  ${propSafe ? `<span class="tag tag-emerald">${icon("shield", "ico")} AN TOÀN QUỸ</span>` : ""}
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
                <span class="metric-val mono amber">${stats.avgRr.toFixed(2)}x</span>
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
              <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px">
                <span class="muted">Đường cong vốn</span>
                <span class="mono muted">${stats.totalTrades} lệnh</span>
              </div>
              ${renderMiniSparkline(stats.equityCurve, 210, 44, `cb_${preset.id}`)}
            </div>
          </div>

          <div class="combo-rank-foot">
            <span>${esc(preset.note)}</span>
            <span class="mono">R² ${stats.r2.toFixed(1)}% • WR ${stats.winratePct.toFixed(1)}%</span>
          </div>
        </article>
      `;
    })
    .join("");
}

// ─── OVERVIEW VIEW 1: Executive Summary (2 Cards) + Sliding Ink Filter + Full Combo Leaderboard ───
function renderOverviewLeaderboard() {
  const ranked = getRankedCombos();
  const isLive = state.mode === "LIVE";
  const totalPresets = (state.bundle?.presets || []).length;

  return `
    <div class="view-section">
      <div class="exec-grid">
        <article class="card exec-tile">
          <div class="exec-top">
            <span class="eyebrow">TỔNG QUAN DANH MỤC</span>
            <span class="tag ${isLive && state.liveStatus.connected ? "tag-emerald" : "tag-amber"} mono">
              ${isLive ? "LIVE MT5" : "12M REAL SEED"}
            </span>
          </div>
          <div>
            <h1 class="exec-heading">${isLive ? `Đồng Bộ <span class="em">Live MT5</span> (${state.liveAccounts.length} TK)` : `Dữ Liệu Kiểm Định <span class="em">12M M1-Exact</span>`}</h1>
            <p class="panel-sub">${isLive ? esc(state.liveStatus.msg) : "Vantage Pure UTC • Warmup 30d đã loại • Thước đo chuẩn Avg RR"}</p>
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

        <article class="card exec-tile" id="exec-top1-slot">
          ${renderTop1TileHtml(ranked)}
        </article>
      </div>

      <section class="card control-bar" aria-label="Sắp xếp và lọc xếp hạng Combo">
        <div class="control-row" style="justify-content:space-between">
          <div class="tabx" id="combo-tabx" role="tablist" aria-label="Lọc loại Combo">
            <span class="tab-ink" id="combo-tab-ink" aria-hidden="true"></span>
            ${COMBO_FILTER_OPTIONS.map(([k, lbl]) => `
              <button class="tab-pill ${state.comboFilter === k ? "active" : ""}" role="tab" aria-selected="${state.comboFilter === k}" data-combo-filter="${k}">${lbl}</button>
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

      <section aria-label="Bảng xếp hạng toàn bộ Combo mặc định">
        <div class="leaderboard-list" id="combo-leaderboard-region">
          ${renderComboCardsHtml(ranked)}
        </div>
      </section>
    </div>
  `;
}

// ─── Partial Update for Overview Leaderboard (Zero Tab-Bar Destruction -> Silky Sliding Ink!) ───
function refreshOverviewListRegion() {
  const ranked = getRankedCombos();
  const top1Slot = document.getElementById("exec-top1-slot");
  const listSlot = document.getElementById("combo-leaderboard-region");
  if (top1Slot) top1Slot.innerHTML = renderTop1TileHtml(ranked);
  if (listSlot) {
    listSlot.innerHTML = renderComboCardsHtml(ranked);
    observeReveals(listSlot);
  }
  bindComboOpenHandlers(document);
}

// ─── Filter & Risk Simulator Ribbon (Detail / Lab / Ledger) ───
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
    <section class="card control-bar" aria-label="Bộ lọc và mô phỏng Risk">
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
function renderOverviewDetailContent(stats) {
  const preset = getPresetById(state.activeComboId);
  const dailyPctRatio = Math.min(100, (stats.worstDayPct / 5.0) * 100);
  const totalDdRatio = Math.min(100, (stats.maxDdPct / 10.0) * 100);
  const dailyTone = stats.worstDayPct < 2.5 ? "safe" : stats.worstDayPct < 4.0 ? "caution" : "danger";
  const ddTone = stats.maxDdPct < 5.0 ? "safe" : stats.maxDdPct < 8.0 ? "caution" : "danger";
  const openPosCount = state.mode === "LIVE" ? state.livePositions.length : 0;
  const memberMagics = preset ? preset.magics : Array.from(state.selectedMagics);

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

  const memberCards = memberMagics.map((m) => {
    const bot = state.botMap.get(m);
    const bs = stats.botStatsMap.get(m);
    if (!bot) return "";
    return `
      <button class="card card-interactive bot-rank-card" data-inspect-magic="${bot.magic}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div style="min-width:0">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="mono" style="font-weight:800;color:var(--accent)">M:${bot.magic}</span>
              <strong style="font-size:13px">${esc(bot.botId)}</strong>
              <span class="tag tag-muted mono">${bot.symbol} ${bot.tf}</span>
            </div>
            <div class="muted" style="font-size:11.5px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(bot.setup)}</div>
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
          <div><span class="bm-lbl">Avg RR</span><span class="bm-val mono amber">${bs ? bs.avgRr.toFixed(2) : bot.avgRr.toFixed(2)}x</span></div>
        </div>
      </button>
    `;
  }).join("");

  return `
    <div class="hero-grid">
      <article class="card hero-card">
        <div>
          <div class="hero-eyebrow">
            <span class="eyebrow">HIỆU SUẤT CHI TIẾT</span>
            <span class="tag tag-emerald mono">${memberMagics.length} BOT • ${stats.totalTrades} LỆNH</span>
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
            <span class="kpi-val mono amber">${stats.avgRr.toFixed(2)}x</span>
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

      <article class="card gauge-card">
        <div class="panel-head" style="margin-bottom:0">
          <div>
            <h2 class="panel-title">Hàng Rào An Toàn Quỹ (FTMO / Prop)</h2>
            <p class="panel-sub">Đo trực tiếp trên cấu hình Risk đang mô phỏng</p>
          </div>
          <span class="tag ${ddTone === "safe" && dailyTone === "safe" ? "tag-emerald" : ddTone === "danger" ? "tag-ban" : "tag-amber"}">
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

        <div class="subtle-box" style="padding:11px 13px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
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

    <article class="card panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">Đường Cong Vốn &amp; Underwater Drawdown</h2>
          <p class="panel-sub">Di chuột hoặc chạm lướt trên biểu đồ để xem từng ngày (Vạch hổ phách: ranh giới IS 6M → OOS 6M)</p>
        </div>
        <div class="control-group">
          <span class="tag tag-emerald mono">Net ${fmtPct(stats.netReturnPct, 1)}</span>
          <span class="tag tag-ban mono">MaxDD -${stats.maxDdPct.toFixed(2)}%</span>
        </div>
      </div>
      <div class="chart-stage">
        <canvas id="equity-canvas"></canvas>
        <div id="equity-tooltip" class="chart-tooltip"></div>
      </div>
    </article>

    <article class="card panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">Heatmap Lợi Nhuận Từng Tháng (12M)</h2>
          <p class="panel-sub">Tỉ suất lợi nhuận từng tháng kèm tổng kết năm và trung bình tháng</p>
        </div>
        <span class="tag tag-amber mono">${stats.greenMonths}/${stats.totalMonths} Tháng Xanh</span>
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
      <article class="card panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Đóng Góp Theo Mã Tài Sản</h2>
            <p class="panel-sub">Lãi ròng ($) và Profit Factor trong ngoặc</p>
          </div>
        </div>
        <div class="bar-list">${symBars || '<p class="muted">Không có dữ liệu.</p>'}</div>
      </article>

      <article class="card panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Hiệu Suất Theo Thứ Trong Tuần (UTC)</h2>
            <p class="panel-sub">Tổng R-Multiple tích lũy và Winrate từng thứ</p>
          </div>
        </div>
        <div class="bar-list">${wdBars || '<p class="muted">Không có dữ liệu.</p>'}</div>
      </article>
    </div>

    <article class="card panel">
      <div class="panel-head">
        <div>
          <h2 class="panel-title">Bot Thành Phần Trong Combo (${memberMagics.length} Bot)</h2>
          <p class="panel-sub">Chạm vào bất kỳ con bot nào để mở Bot Inspector chi tiết (đóng lại vẫn giữ nguyên màn hình Combo này)</p>
        </div>
      </div>
      <div class="bot-cards-grid">${memberCards}</div>
    </article>
  `;
}

function renderOverviewDetail(stats) {
  const preset = getPresetById(state.activeComboId);
  const rankEntry = getRankedCombos().find((r) => r.preset.id === state.activeComboId);
  const rankNum = rankEntry ? rankEntry.rank : 1;

  return `
    <div class="view-section">
      <div class="card detail-bar">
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
        <span class="tag ${preset?.branch === "PERSONAL" ? "tag-amber" : "tag-emerald"}">${esc(preset?.tag || "COMBO")}</span>
      </div>

      ${renderControlBar(true)}

      <div id="detail-dynamic-body" class="view-section">
        ${renderOverviewDetailContent(stats)}
      </div>
    </div>
  `;
}

// ─── TAB 2: Ghép Combo Tùy Chỉnh (Pure Simulation Lab) ───
function renderComboLabSummaryHtml(stats) {
  const dailyTone = stats.worstDayPct < 2.5 ? "tag-emerald" : stats.worstDayPct < 4.0 ? "tag-amber" : "tag-ban";
  const ddTone = stats.maxDdPct < 5.0 ? "tag-emerald" : stats.maxDdPct < 8.0 ? "tag-amber" : "tag-ban";

  return `
    <div class="panel-head">
      <div>
        <span class="eyebrow">PHÒNG THÍ NGHIỆM</span>
        <h2 class="panel-title" style="margin-top:4px">Kết Quả Ghép Combo Tức Thì</h2>
        <p class="panel-sub">${state.selectedMagics.size} bot đang tick • Tính lãi kép &amp; Risk % ngay lập tức</p>
      </div>
      <div class="control-group">
        <span class="tag ${ddTone} mono">MaxDD -${stats.maxDdPct.toFixed(2)}%</span>
        <span class="tag ${dailyTone} mono">WDay -${stats.worstDayPct.toFixed(2)}%</span>
      </div>
    </div>

    <div class="kpi-strip">
      <div class="kpi-tile"><span class="kpi-label">Net Return 12M</span><span class="kpi-val mono ${stats.netReturnPct >= 0 ? "pos" : "neg"}">${fmtPct(stats.netReturnPct, 1)}</span><span class="kpi-meta mono">TB ${fmtPct(stats.avgMonthlyPct, 2)}/th</span></div>
      <div class="kpi-tile"><span class="kpi-label">Profit Factor</span><span class="kpi-val mono">${stats.profitFactor.toFixed(2)}</span><span class="kpi-meta mono">IS ${stats.pfIs.toFixed(2)} / OOS ${stats.pfOos.toFixed(2)}</span></div>
      <div class="kpi-tile"><span class="kpi-label">Avg RR / WR</span><span class="kpi-val mono amber">${stats.avgRr.toFixed(2)}x</span><span class="kpi-meta mono">WR ${stats.winratePct.toFixed(1)}% • ${stats.totalTrades} lệnh</span></div>
      <div class="kpi-tile"><span class="kpi-label">Calmar / Tháng Xanh</span><span class="kpi-val mono">${stats.calmar.toFixed(1)}</span><span class="kpi-meta mono">${stats.greenMonths}/${stats.totalMonths} xanh • R² ${stats.r2.toFixed(0)}%</span></div>
    </div>

    <div class="subtle-box" style="padding:12px;margin-top:12px">
      <div style="display:flex;justify-content:space-between;font-size:11px;margin-bottom:6px">
        <span class="muted">ĐƯỜNG CONG VỐN MÔ PHỎNG</span>
        <strong class="mono">${fmtUsd(stats.endingBalance)}</strong>
      </div>
      ${renderMiniSparkline(stats.equityCurve, 440, 66, "lab_eq")}
    </div>
  `;
}

function renderComboLabTab(stats) {
  const presets = state.bundle?.presets || [];
  const bots = state.bundle?.bots || [];

  const quickLoadChips = presets.map((p) => `
    <button class="chip-btn" data-lab-preset="${esc(p.id)}">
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
        <input type="number" class="mini-risk-input" step="0.02" min="0.02" max="2.0" value="${Number(curRisk).toFixed(2)}" data-bot-risk="${b.magic}" aria-label="Risk phần trăm bot ${b.magic}" />
      </div>
    `;
  }).join("");

  return `
    <div class="view-section">
      ${renderControlBar(false)}
      <div class="split-layout">
        <div style="display:flex;flex-direction:column;gap:14px">
          <article class="card panel" id="lab-summary-slot">
            ${renderComboLabSummaryHtml(stats)}
          </article>

          <article class="card panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Nạp Nhanh Khung Mẫu Để Thử Nghiệm</h2>
                <p class="panel-sub">Chọn 1 bộ gốc rồi tick thêm/bớt bot bên cạnh</p>
              </div>
            </div>
            <div class="control-row">${quickLoadChips}</div>
          </article>
        </div>

        <article class="card panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Tick Chọn Bot (Magic 92001–92047)</h2>
              <p class="panel-sub">Bấm tên bot để soi Bot Inspector • Nhập Risk % riêng bên phải</p>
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
function renderBotCardsHtml(ranked) {
  if (!ranked.length) {
    return `<div class="card panel"><p class="muted">Không có bot nào khớp bộ lọc.</p></div>`;
  }
  return ranked
    .map(({ bot, stats, rank }) => {
      const isBan = bot.verdict === "FAIL_BLACKLIST";
      return `
        <button class="card card-interactive bot-rank-card rv ${isBan ? "blacklisted" : ""}" data-inspect-magic="${bot.magic}">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
            <div style="display:flex;align-items:flex-start;gap:10px;min-width:0;flex:1">
              ${rankMedalHtml(rank)}
              <div style="min-width:0">
                <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                  <span class="mono" style="font-weight:800;color:var(--accent)">M:${bot.magic}</span>
                  <strong style="font-size:13.5px">${esc(bot.botId)}</strong>
                  <span class="tag tag-muted mono">${bot.symbol} ${bot.tf}</span>
                </div>
                <div class="muted" style="font-size:11.5px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(bot.setup)}</div>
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
            <div><span class="bm-lbl">Avg RR</span><span class="bm-val mono amber">${stats.avgRr.toFixed(2)}x</span></div>
            <div><span class="bm-lbl">MaxDD</span><span class="bm-val mono neg">-${stats.maxDdPct.toFixed(2)}%</span></div>
            <div><span class="bm-lbl">Calmar</span><span class="bm-val mono">${stats.calmar.toFixed(1)}</span></div>
            <div><span class="bm-lbl">Lệnh / WR</span><span class="bm-val mono">${stats.totalTrades} <small class="muted">(${stats.winratePct.toFixed(0)}%)</small></span></div>
          </div>

          <div style="padding-top:4px">
            ${renderMiniSparkline(stats.equityCurve, 220, 34, `bt_${bot.magic}`)}
          </div>
        </button>
      `;
    })
    .join("");
}

function renderBotsLeaderboardTab() {
  const ranked = getRankedBots();
  const bf = state.botFilters;

  return `
    <div class="view-section">
      <section class="card control-bar" aria-label="Sắp xếp và lọc xếp hạng 47 Bot">
        <div class="panel-head" style="margin-bottom:2px">
          <div>
            <span class="eyebrow">BẢNG XẾP HẠNG ĐỘNG</span>
            <h1 class="panel-title" id="bots-heading" style="margin-top:4px">Xếp Hạng 47 Bot Riêng (#1 → #${ranked.length})</h1>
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

      <div class="bot-cards-grid" id="bots-grid-region">${renderBotCardsHtml(ranked)}</div>
    </div>
  `;
}

function refreshBotsGridRegion() {
  const ranked = getRankedBots();
  const grid = document.getElementById("bots-grid-region");
  const head = document.getElementById("bots-heading");
  if (head) head.textContent = `Xếp Hạng 47 Bot Riêng (#1 → #${ranked.length})`;
  if (grid) {
    grid.innerHTML = renderBotCardsHtml(ranked);
    observeReveals(grid);
    bindInspectorTriggers(grid);
  }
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
      <td><button class="chip-btn" style="height:26px;padding:0 8px;font-size:11px" data-inspect-magic="${t.magic}"><span class="mono">M:${t.magic}</span></button></td>
      <td class="mono"><strong>${esc(t.symbol)}</strong></td>
      <td><span class="tag ${t.dir === "BUY" ? "tag-emerald" : "tag-ban"}">${t.dir}</span></td>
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
          <span class="tag ${t.dir === "BUY" ? "tag-emerald" : "tag-ban"}">${t.dir}</span>
          <strong class="mono">${esc(t.symbol)}</strong>
          <button class="chip-btn" style="height:26px;padding:0 8px;font-size:11px" data-inspect-magic="${t.magic}"><span class="mono">M:${t.magic}</span></button>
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
      <article class="card panel">
        <div class="panel-head">
          <div>
            <span class="eyebrow">NHẬT KÝ CHI TIẾT</span>
            <h1 class="panel-title" style="margin-top:4px">Nhật Ký Lệnh (${sorted.length.toLocaleString("en-US")} Lệnh)</h1>
            <p class="panel-sub">Avg RR hiện tại: <strong class="mono amber">${stats.avgRr.toFixed(2)}x</strong> • PF ${stats.profitFactor.toFixed(2)} • WR ${stats.winratePct.toFixed(1)}%</p>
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
    <div class="subtle-box" style="padding:14px;display:flex;flex-direction:column;gap:8px">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div>
          <strong>${esc(a.alias || a.account_id)}</strong>
          <div class="muted mono" style="font-size:11px">${esc(a.broker)} • ${esc(a.server)}</div>
        </div>
        <span class="tag ${a.branch === "PROP" ? "tag-emerald" : "tag-amber"}">${esc(a.branch)}</span>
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
          <span class="tag ${p.direction === "BUY" ? "tag-emerald" : "tag-ban"}">${esc(p.direction)}</span>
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
      <article class="card panel">
        <div class="panel-head">
          <div>
            <span class="eyebrow">VẬN HÀNH LIVE VPS</span>
            <h1 class="panel-title" style="margin-top:4px">Kết Nối Cloudflare Worker + MT5 Telemetry Bridge</h1>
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
          <button class="btn-emerald" id="btn-save-worker">${icon("check")}<span>Lưu &amp; Kiểm Tra Kết Nối</span></button>
          <button class="btn-outline" id="btn-back-sandbox">Quay lại Xếp Hạng 12M</button>
        </div>
      </article>

      <div class="analytics-two-col">
        <article class="card panel">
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

        <article class="card panel">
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

// ─── Zero-Re-Render Bot Inspector Sheet ───
function openInspector(magic) {
  state.inspectedMagic = Number(magic);
  const drawer = document.getElementById("inspector-drawer");
  const backdrop = document.getElementById("inspector-backdrop");
  if (!drawer || !backdrop) return;

  const bot = state.botMap.get(state.inspectedMagic);
  const raw = getActiveRawTrades().filter((t) => t.magic === state.inspectedMagic);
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
        <span class="tag ${t.dir === "BUY" ? "tag-emerald" : "tag-ban"}" style="margin-right:5px">${t.dir}</span>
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

  drawer.innerHTML = `
    <div class="drawer-handle"></div>
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:14px">
      <div>
        <div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap">
          <span class="mono" style="font-weight:800;font-size:16px;color:var(--accent)">M:${state.inspectedMagic}</span>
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
      <span class="tag tag-amber mono">Risk gốc ${bot?.defaultRisk ?? 0.25}%</span>
    </div>

    ${bot?.flags?.length ? `<div class="subtle-box" style="padding:9px 12px;margin-bottom:14px;border-color:var(--amber-border);background:var(--amber-soft);font-size:12px;color:var(--amber-strong)">Cảnh báo Red-Team: ${esc(bot.flags.join(" | "))}</div>` : ""}

    <div class="kpi-strip" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-bottom:14px">
      <div class="kpi-tile"><span class="kpi-label">Net Return (Risk gốc)</span><span class="kpi-val mono ${bStats.netReturnPct >= 0 ? "pos" : "neg"}">${fmtPct(bStats.netReturnPct, 1)}</span><span class="kpi-meta mono">TB ${fmtPct(bStats.avgMonthlyPct, 2)}/th</span></div>
      <div class="kpi-tile"><span class="kpi-label">Avg RR / Winrate</span><span class="kpi-val mono amber">${bStats.avgRr.toFixed(2)}x</span><span class="kpi-meta mono">WR ${bStats.winratePct.toFixed(1)}% • ${bStats.totalTrades} lệnh</span></div>
      <div class="kpi-tile"><span class="kpi-label">IS / OOS PF</span><span class="kpi-val mono">${bStats.pfIs.toFixed(2)} / ${bStats.pfOos.toFixed(2)}</span><span class="kpi-meta mono">Stress 1.5x: ${bot?.stress15Pf?.toFixed(2) || "—"}</span></div>
      <div class="kpi-tile"><span class="kpi-label">MaxDD / Calmar</span><span class="kpi-val mono neg">-${bStats.maxDdPct.toFixed(2)}%</span><span class="kpi-meta mono">Calmar ${bStats.calmar.toFixed(1)}</span></div>
    </div>

    <div class="subtle-box" style="padding:12px;margin-bottom:14px">
      <div class="muted" style="font-size:11px;font-weight:700;margin-bottom:6px">ĐƯỜNG CONG VỐN RIÊNG 12 THÁNG</div>
      ${renderMiniSparkline(bStats.equityCurve, 440, 62, `insp_${state.inspectedMagic}`)}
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
  `;
  drawer.scrollTop = 0;
  drawer.setAttribute("aria-hidden", "false");
  drawer.classList.add("open");
  backdrop.classList.add("open");
  document.getElementById("btn-close-inspector")?.addEventListener("click", closeInspector);
}

function closeInspector() {
  state.inspectedMagic = null;
  const drawer = document.getElementById("inspector-drawer");
  const backdrop = document.getElementById("inspector-backdrop");
  if (drawer) {
    drawer.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
  }
  if (backdrop) backdrop.classList.remove("open");
}

// ─── Mount Persistent Chrome Once, Patch View Content Fast ───
function mountShell() {
  const app = document.getElementById("app");
  app.innerHTML = `
    <div id="chrome-hdr-slot"></div>
    <main class="main-wrap" id="main-view-slot"></main>
    <div id="chrome-menu-slot"></div>
    <div class="inspector-backdrop" id="inspector-backdrop"></div>
    <aside class="inspector-drawer" id="inspector-drawer" aria-hidden="true" aria-label="Chi tiết Bot"></aside>
  `;
  document.getElementById("inspector-backdrop")?.addEventListener("click", closeInspector);
}

function renderChromeSlots() {
  const hdrSlot = document.getElementById("chrome-hdr-slot");
  const menuSlot = document.getElementById("chrome-menu-slot");
  if (hdrSlot) hdrSlot.innerHTML = renderHeaderHtml();
  if (menuSlot) menuSlot.innerHTML = renderMenuDrawerHtml();
  bindChromeEvents();
}

function mountEquityChart(stats) {
  if (equityChart) {
    equityChart.destroy();
    equityChart = null;
  }
  const canvas = document.getElementById("equity-canvas");
  const tt = document.getElementById("equity-tooltip");
  if (canvas && tt && stats) {
    equityChart = new EquityDrawdownChart(canvas, tt);
    equityChart.setData(stats.equityCurve, state.mode === "SANDBOX" ? state.bundle?.oosSplitTs || 0 : 0);
  }
}

function renderView() {
  if (!state.ready) return;
  renderChromeSlots();
  const mainSlot = document.getElementById("main-view-slot");
  if (!mainSlot) return;

  if (equityChart) {
    equityChart.destroy();
    equityChart = null;
  }

  let detailStats = null;
  if (state.tab === "overview") {
    if (state.overviewView === "DETAIL" && state.activeComboId) {
      detailStats = getActiveSelectionAnalytics();
      mainSlot.innerHTML = renderOverviewDetail(detailStats);
    } else {
      mainSlot.innerHTML = renderOverviewLeaderboard();
    }
  } else if (state.tab === "combo") {
    detailStats = getActiveSelectionAnalytics();
    mainSlot.innerHTML = renderComboLabTab(detailStats);
  } else if (state.tab === "bots") {
    mainSlot.innerHTML = renderBotsLeaderboardTab();
  } else if (state.tab === "ledger") {
    detailStats = getActiveSelectionAnalytics();
    mainSlot.innerHTML = renderLedgerTab(detailStats);
  } else if (state.tab === "live") {
    mainSlot.innerHTML = renderLiveTab();
  }

  if (state.tab === "overview" && state.overviewView === "DETAIL" && detailStats) {
    mountEquityChart(detailStats);
  }

  bindViewEvents();
  observeReveals(mainSlot);
  if (state.tab === "overview" && state.overviewView === "LIST") {
    requestAnimationFrame(() => positionSlidingInk(true));
  }
  updateScrollProgress();
}

// ─── Targeted rAF Update When Dragging Risk % Simulator Slider ───
function scheduleRiskRefresh() {
  if (riskRafId) return;
  riskRafId = requestAnimationFrame(() => {
    riskRafId = 0;
    const stats = getActiveSelectionAnalytics();
    if (state.tab === "overview" && state.overviewView === "DETAIL") {
      const slot = document.getElementById("detail-dynamic-body");
      if (slot) {
        slot.innerHTML = renderOverviewDetailContent(stats);
        mountEquityChart(stats);
        bindInspectorTriggers(slot);
      }
    } else if (state.tab === "combo") {
      const slot = document.getElementById("lab-summary-slot");
      if (slot) slot.innerHTML = renderComboLabSummaryHtml(stats);
    } else if (state.tab === "ledger") {
      renderView();
    }
  });
}

async function syncLiveData(silent = false) {
  const { workerUrl, apiKey } = state.settings;
  if (!workerUrl) {
    state.liveStatus = { connected: false, msg: "Chưa nhập Worker URL", latencyMs: 0, lastSync: "" };
    if (!silent) showToast("Nhập Cloudflare Worker URL ở mục Kết Nối Live MT5.");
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
    renderView();
    return true;
  } catch (err) {
    state.liveStatus = { connected: false, msg: `Lỗi: ${err.message}`, latencyMs: 0, lastSync: "" };
    if (!silent) showToast(`Không kết nối được Worker: ${err.message}`);
    renderView();
    return false;
  }
}

async function switchDataMode(m) {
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
  setMenuOpen(false);
  renderView();
}

function bindChromeEvents() {
  document.getElementById("btn-menu")?.addEventListener("click", () => setMenuOpen(!state.menuOpen));
  document.getElementById("btn-close-menu")?.addEventListener("click", () => setMenuOpen(false));
  document.getElementById("mdraw-backdrop")?.addEventListener("click", () => setMenuOpen(false));

  document.getElementById("brand-home")?.addEventListener("click", () => {
    state.tab = "overview";
    state.overviewView = "LIST";
    setMenuOpen(false);
    renderView();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.nav;
      state.tab = target;
      if (target === "overview") state.overviewView = "LIST";
      setMenuOpen(false);
      renderView();
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  });

  document.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", () => switchDataMode(btn.dataset.mode));
  });

  document.getElementById("btn-drawer-mode")?.addEventListener("click", () => {
    switchDataMode(state.mode === "LIVE" ? "SANDBOX" : "LIVE");
  });

  const flipTheme = () => applyTheme(state.theme === "dark" ? "light" : "dark");
  document.getElementById("btn-theme")?.addEventListener("click", flipTheme);
  document.getElementById("btn-drawer-theme")?.addEventListener("click", flipTheme);
}

function bindComboOpenHandlers(root) {
  root.querySelectorAll("[data-open-combo]").forEach((el) => {
    el.addEventListener("click", () => openComboDetail(el.dataset.openCombo));
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openComboDetail(el.dataset.openCombo);
      }
    });
  });
}

function bindInspectorTriggers(root) {
  root.querySelectorAll("[data-inspect-magic]").forEach((el) => {
    el.addEventListener("click", () => openInspector(el.dataset.inspectMagic));
  });
}

function bindViewEvents() {
  const mainSlot = document.getElementById("main-view-slot");
  if (!mainSlot) return;

  // Overview Leaderboard Sliding Ink Tabs + Sort/Time (targeted partial refresh -> silky 60FPS!)
  mainSlot.querySelectorAll("[data-combo-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.comboFilter = btn.dataset.comboFilter;
      mainSlot.querySelectorAll("[data-combo-filter]").forEach((b) => {
        const isAct = b.dataset.comboFilter === state.comboFilter;
        b.classList.toggle("active", isAct);
        b.setAttribute("aria-selected", String(isAct));
      });
      positionSlidingInk(false);
      refreshOverviewListRegion();
    });
  });

  document.getElementById("sel-combo-sort")?.addEventListener("change", (e) => {
    state.comboSort = e.target.value;
    refreshOverviewListRegion();
  });

  document.getElementById("sel-combo-time")?.addEventListener("change", (e) => {
    state.comboTimeRange = e.target.value;
    refreshOverviewListRegion();
  });

  bindComboOpenHandlers(mainSlot);
  bindInspectorTriggers(mainSlot);

  // Back to Combo Leaderboard
  document.getElementById("btn-back-combos")?.addEventListener("click", closeComboDetail);

  // 47-Bot Leaderboard Sort/Filter/Search (targeted partial refresh!)
  document.getElementById("sel-bot-sort")?.addEventListener("change", (e) => {
    state.botSort = e.target.value;
    refreshBotsGridRegion();
  });
  mainSlot.querySelectorAll("[data-bot-filter]").forEach((el) => {
    el.addEventListener("change", () => {
      state.botFilters[el.dataset.botFilter] = el.value;
      refreshBotsGridRegion();
    });
  });
  document.getElementById("bot-search-input")?.addEventListener("input", (e) => {
    state.botFilters.search = e.target.value;
    refreshBotsGridRegion();
  });

  // Detail / Lab / Ledger Filters
  mainSlot.querySelectorAll("[data-filter]").forEach((el) => {
    el.addEventListener("change", () => {
      state.filters[el.dataset.filter] = el.value;
      state.ledgerPage = 1;
      renderView();
    });
  });

  mainSlot.querySelectorAll("[data-time]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.filters.timeRange = btn.dataset.time;
      state.ledgerPage = 1;
      renderView();
    });
  });

  // rAF-Throttled Risk Simulator Slider (Live Smooth Recalculation!)
  const slider = document.getElementById("risk-slider");
  if (slider) {
    slider.addEventListener("input", () => {
      const v = Number(slider.value);
      state.globalRiskPct = v;
      state.riskMode = "GLOBAL";
      const readout = document.getElementById("risk-readout");
      if (readout) readout.textContent = `${v.toFixed(2)}%`;
      scheduleRiskRefresh();
    });
    slider.addEventListener("change", () => {
      state.globalRiskPct = Number(slider.value);
      state.riskMode = "GLOBAL";
      scheduleRiskRefresh();
    });
  }

  mainSlot.querySelectorAll("[data-riskmode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.riskMode = btn.dataset.riskmode;
      renderView();
    });
  });

  document.getElementById("btn-compound")?.addEventListener("click", () => {
    state.compounding = !state.compounding;
    cache.comboKey = "";
    cache.botKey = "";
    renderView();
  });

  // Combo Lab Quick Load & Checkboxes
  mainSlot.querySelectorAll("[data-lab-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = getPresetById(btn.dataset.labPreset);
      if (!p) return;
      state.selectedMagics = new Set(p.magics);
      state.globalRiskPct = Number(p.defaultRisk || 0.15);
      state.riskMode = state.mode === "LIVE" ? "LIVE_ACTUAL" : "GLOBAL";
      showToast(`Đã nạp ${p.magics.length} bot từ ${p.name}`);
      renderView();
    });
  });

  mainSlot.querySelectorAll("[data-toggle-magic]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const m = Number(cb.dataset.toggleMagic);
      if (cb.checked) state.selectedMagics.add(m);
      else state.selectedMagics.delete(m);
      cb.closest(".check-row")?.classList.toggle("checked", cb.checked);
      scheduleRiskRefresh();
    });
  });

  mainSlot.querySelectorAll("[data-bot-risk]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const m = Number(inp.dataset.botRisk);
      state.perBotRisk[m] = Math.max(0.02, Math.min(2.0, Number(inp.value) || 0.15));
      state.riskMode = "CUSTOM";
      scheduleRiskRefresh();
    });
  });

  mainSlot.querySelectorAll("[data-bulk]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.bulk;
      const bots = state.bundle?.bots || [];
      if (mode === "CLEAR") state.selectedMagics = new Set();
      else if (mode === "ALL_CLEAN") state.selectedMagics = new Set(bots.filter((b) => b.verdict !== "FAIL_BLACKLIST").map((b) => b.magic));
      else if (mode === "CLEAN_PROP") state.selectedMagics = new Set(bots.filter((b) => b.verdict !== "FAIL_BLACKLIST" && b.tier === "PROP").map((b) => b.magic));
      else if (mode === "INTRADAY") state.selectedMagics = new Set(bots.filter((b) => b.holdClass === "INTRADAY").map((b) => b.magic));
      renderView();
    });
  });

  // Ledger Search / Sort / Pagination
  const ledgerSearch = document.getElementById("ledger-search-input");
  if (ledgerSearch) {
    ledgerSearch.addEventListener("input", () => {
      state.ledgerQuery = ledgerSearch.value;
      state.ledgerPage = 1;
      const pos = ledgerSearch.selectionStart;
      renderView();
      const el = document.getElementById("ledger-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    });
  }

  mainSlot.querySelectorAll("[data-sort]").forEach((th) => {
    th.addEventListener("click", () => {
      const k = th.dataset.sort;
      if (state.ledgerSortKey === k) state.ledgerSortAsc = !state.ledgerSortAsc;
      else { state.ledgerSortKey = k; state.ledgerSortAsc = false; }
      renderView();
    });
  });

  document.getElementById("btn-prev-page")?.addEventListener("click", () => {
    state.ledgerPage = Math.max(1, state.ledgerPage - 1);
    renderView();
  });
  document.getElementById("btn-next-page")?.addEventListener("click", () => {
    state.ledgerPage++;
    renderView();
  });

  // Live MT5 Settings
  document.getElementById("btn-save-worker")?.addEventListener("click", async () => {
    const workerUrl = document.getElementById("inp-worker-url")?.value.trim() || "";
    const apiKey = document.getElementById("inp-api-key")?.value.trim() || "";
    state.settings = saveSettings({ workerUrl, apiKey });
    if (!workerUrl) {
      showToast("Đã xóa URL Worker.");
      renderView();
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
      renderView();
    }
  });

  document.getElementById("btn-sync-live")?.addEventListener("click", () => syncLiveData(false));
  document.getElementById("btn-back-sandbox")?.addEventListener("click", () => switchDataMode("SANDBOX"));
}

// Strict Escape Layering: Bot Inspector -> Menu Drawer -> Combo Detail Back
window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (state.inspectedMagic !== null) closeInspector();
  else if (state.menuOpen) setMenuOpen(false);
  else if (state.tab === "overview" && state.overviewView === "DETAIL") closeComboDetail();
});

async function bootstrap() {
  applyTheme(state.settings.theme || "light");
  const resp = await fetch("./data/seed_12m_bundle.json");
  if (!resp.ok) throw new Error(`HTTP ${resp.status} khi nạp seed 12M`);
  const bundle = await resp.json();
  const { botMap, trades } = hydrateSandboxBundle(bundle);
  state.bundle = bundle;
  state.botMap = botMap;
  state.sandboxTrades = trades;

  const flagship = bundle.presets[0];
  if (flagship) {
    state.selectedMagics = new Set(flagship.magics);
    state.globalRiskPct = Number(flagship.defaultRisk || 0.12);
  }

  mountShell();
  state.ready = true;
  renderView();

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
