/**
 * BangFx Quant — Liquid Glass Telemetry & Portfolio Desk (v1.0)
 * Modes:
 *  - Real-Data 12M Sandbox (47 Audited Bots, 4,408 Real M1-Exact Trades)
 *  - Live MT5 Cloudflare Worker Telemetry (Multi-Account + Open Positions)
 * Metric Standard: STRICT Avg RR Only.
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
  loadSavedCombos,
  saveCustomCombo,
  deleteCustomCombo,
  testWorkerConnection,
  fetchLiveTelemetry,
} from "./api/client.js";

const NAV_TABS = [
  { id: "overview", label: "Tổng Quan", ico: "overview" },
  { id: "combo", label: "Ghép Combo", ico: "combo" },
  { id: "bots", label: "47 Bot", ico: "bots" },
  { id: "ledger", label: "Nhật Ký", ico: "ledger" },
  { id: "live", label: "Live MT5", ico: "live" },
];

const state = {
  ready: false,
  tab: "overview",
  theme: "dark",
  mode: "SANDBOX", // SANDBOX | LIVE
  settings: loadSettings(),
  bundle: null,
  botMap: new Map(),
  sandboxTrades: [],
  liveAccounts: [],
  livePositions: [],
  liveTrades: [],
  liveStatus: { connected: false, msg: "Chưa kết nối Worker", latencyMs: 0, lastSync: "" },

  // Combo & Risk Simulation
  activePresetId: "C9_B_FLAGSHIP_22",
  selectedMagics: new Set(),
  savedCombos: loadSavedCombos(),
  riskMode: "GLOBAL", // GLOBAL | DEFAULT | CUSTOM | LIVE_ACTUAL
  globalRiskPct: 0.12,
  perBotRisk: {},
  compounding: true,
  initialBalance: 10000,

  // Global Filters
  filters: {
    accountId: "ALL",
    timeRange: "ALL", // ALL | TODAY | 7D | 30D | MONTH | IS | OOS | CUSTOM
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

  // Ledger search/sort/pagination
  ledgerQuery: "",
  ledgerSortKey: "closeTs",
  ledgerSortAsc: false,
  ledgerPage: 1,

  // Bot Inspector Drawer
  inspectedMagic: null,
  botSearch: "",
};

let equityChart = null;
let liveTimer = null;
let toastTimer = null;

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
  toastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function applyTheme(theme) {
  state.theme = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", state.theme);
  saveSettings({ theme: state.theme });
  if (equityChart) equityChart.render();
}

function applyPreset(preset) {
  if (!preset) return;
  state.activePresetId = preset.id;
  state.selectedMagics = new Set(preset.magics);
  if (preset.defaultRisk) {
    state.globalRiskPct = Number(preset.defaultRisk);
    state.riskMode = state.mode === "LIVE" ? "LIVE_ACTUAL" : "GLOBAL";
  }
  if (preset.perBotRisk) {
    state.perBotRisk = { ...preset.perBotRisk };
    state.riskMode = "CUSTOM";
  }
  state.ledgerPage = 1;
}

function getActiveRawTrades() {
  return state.mode === "LIVE" ? state.liveTrades : state.sandboxTrades;
}

function getActiveAnalytics() {
  const raw = getActiveRawTrades();
  const latestTs = raw.length > 0 ? raw[raw.length - 1].closeTs : Math.floor(Date.now() / 1000);
  const filtered = filterTrades(
    raw,
    { ...state.filters, oosSplitTs: state.mode === "SANDBOX" ? state.bundle?.oosSplitTs || 0 : 0 },
    state.selectedMagics.size > 0 ? state.selectedMagics : null,
    latestTs
  );

  let initBal = state.initialBalance;
  if (state.mode === "LIVE" && state.liveAccounts.length > 0) {
    const acc = state.filters.accountId === "ALL"
      ? state.liveAccounts[0]
      : state.liveAccounts.find((a) => a.account_id === state.filters.accountId);
    if (acc && Number(acc.initial_balance) > 0) initBal = Number(acc.initial_balance);
  }

  return computePortfolioStats(filtered, {
    initialBalance: initBal,
    riskMode: state.mode === "LIVE" && state.riskMode === "LIVE_ACTUAL" ? "LIVE_ACTUAL" : state.riskMode,
    globalRiskPct: state.globalRiskPct,
    perBotRisk: state.perBotRisk,
    compounding: state.compounding,
    useLiveMoney: state.mode === "LIVE",
  });
}

function verdictBadge(verdict) {
  if (verdict === "FAIL_BLACKLIST") return `<span class="tag tag-ban">${icon("ban", "ico")} BLACKLIST</span>`;
  if (verdict === "PASS_WARN") return `<span class="tag tag-warn">${icon("alert", "ico")} PASS WARN</span>`;
  return `<span class="tag tag-pass">${icon("shield", "ico")} PASS</span>`;
}

function holdBadge(holdClass) {
  if (holdClass === "INTRADAY") return `<span class="tag tag-pass">INTRADAY</span>`;
  if (holdClass === "OVERNIGHT") return `<span class="tag tag-gold">OVERNIGHT</span>`;
  return `<span class="tag tag-warn">SWING</span>`;
}

// ─── Render Topbar & Mobile Dock ───
function renderChrome() {
  const isLive = state.mode === "LIVE";
  const desktopNav = NAV_TABS.map(
    (t) => `
      <button class="nav-pill ${state.tab === t.id ? "active" : ""}" data-tab="${t.id}">
        ${icon(t.ico)}<span>${t.label}</span>
      </button>`
  ).join("");

  const mobileDock = NAV_TABS.map(
    (t) => `
      <button class="dock-item ${state.tab === t.id ? "active" : ""}" data-tab="${t.id}">
        ${icon(t.ico)}<span>${t.label}</span>
      </button>`
  ).join("");

  return {
    topbar: `
      <header class="topbar">
        <div class="brand-lockup">
          <div class="brand-icon">${icon("brandMark", "ico")}</div>
          <div style="min-width:0">
            <div class="brand-title">BangFx Quant Desk</div>
            <div class="brand-sub">${isLive ? `Live MT5 • ${esc(state.liveStatus.msg)}` : "12M Audited Sandbox • 47 Bot M1-Exact (Chuẩn Avg RR)"}</div>
          </div>
        </div>
        <nav class="desktop-nav" aria-label="Điều hướng chính">${desktopNav}</nav>
        <div class="topbar-actions">
          <div class="mode-switch" role="group" aria-label="Chế độ dữ liệu">
            <button class="mode-btn ${!isLive ? "active" : ""}" data-mode="SANDBOX">
              <span class="live-dot sandbox"></span><span>12M</span>
            </button>
            <button class="mode-btn ${isLive ? "active" : ""}" data-mode="LIVE">
              <span class="live-dot ${state.liveStatus.connected ? "ok" : ""}"></span><span>Live</span>
            </button>
          </div>
          <button class="icon-btn" id="btn-theme" title="Chuyển sáng / tối" aria-label="Đổi giao diện Sáng Tối">
            ${icon(state.theme === "dark" ? "sun" : "moon")}
          </button>
        </div>
      </header>
    `,
    dock: `<nav class="bottom-dock" aria-label="Thanh điều hướng nhanh">${mobileDock}</nav>`,
  };
}

// ─── Render Global Filter & Risk Simulator Ribbon ───
function renderControlBar() {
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
        <select class="pill-select" data-filter="branch" aria-label="Nhánh">
          <option value="ALL" ${f.branch === "ALL" ? "selected" : ""}>Nhánh: Tất cả</option>
          <option value="PROP" ${f.branch === "PROP" ? "selected" : ""}>Chỉ Quỹ (PROP)</option>
          <option value="PERSONAL" ${f.branch === "PERSONAL" ? "selected" : ""}>Cá Nhân (PERSONAL)</option>
        </select>
        <select class="pill-select" data-filter="suite" aria-label="Bộ bot">
          <option value="ALL" ${f.suite === "ALL" ? "selected" : ""}>Bộ: Tất cả</option>
          <option value="V6" ${f.suite === "V6" ? "selected" : ""}>V6 Zero-Leak</option>
          <option value="V7" ${f.suite === "V7" ? "selected" : ""}>V7 All-Weather</option>
          <option value="ML3" ${f.suite === "ML3" ? "selected" : ""}>Martin Luk 3-Way</option>
          <option value="MLP3" ${f.suite === "MLP3" ? "selected" : ""}>Martin Luk P3</option>
        </select>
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
        <select class="pill-select" data-filter="holdClass" aria-label="Kiểu giữ lệnh">
          <option value="ALL" ${f.holdClass === "ALL" ? "selected" : ""}>Giữ: Tất cả</option>
          <option value="INTRADAY" ${f.holdClass === "INTRADAY" ? "selected" : ""}>Thuần Intraday</option>
          <option value="SWING_WEEKEND" ${f.holdClass === "SWING_WEEKEND" ? "selected" : ""}>Swing / Qua Tuần</option>
        </select>
        <button class="chip-btn ${f.hideBlacklisted ? "active" : ""}" id="btn-toggle-blacklist">
          ${icon("shield")}<span>Ẩn Blacklist (92015)</span>
        </button>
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

// ─── TAB 1: Overview ───
function renderOverview(stats) {
  const dailyPctRatio = Math.min(100, (stats.worstDayPct / 5.0) * 100);
  const totalDdRatio = Math.min(100, (stats.maxDdPct / 10.0) * 100);
  const dailyTone = stats.worstDayPct < 2.5 ? "safe" : stats.worstDayPct < 4.0 ? "caution" : "danger";
  const ddTone = stats.maxDdPct < 5.0 ? "safe" : stats.maxDdPct < 8.0 ? "caution" : "danger";

  const openPosCount = state.mode === "LIVE" ? state.livePositions.length : 0;
  const activePreset = [...(state.bundle?.presets || []), ...state.savedCombos].find((p) => p.id === state.activePresetId);
  const comboLabel = activePreset ? activePreset.name : `Tùy chỉnh (${state.selectedMagics.size} Bot)`;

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

  return `
    <div class="view-section">
      <div class="hero-grid">
        <article class="glass-panel hero-card">
          <div>
            <div class="hero-eyebrow">
              <span>${esc(comboLabel)}</span>
              <span class="tag tag-gold mono">${state.selectedMagics.size || 47} BOT • ${stats.totalTrades} LỆNH</span>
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
            <p class="panel-sub">Di chuột hoặc chạm lướt trên biểu đồ để xem chi tiết từng ngày (Vạch vàng: ranh giới IS 6M → OOS 6M)</p>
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
            <p class="panel-sub">Tỉ suất lợi nhuận thực theo từng tháng kèm tổng kết năm và trung bình tháng</p>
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
    </div>
  `;
}

// ─── TAB 2: Custom Combo Builder & Presets ───
function renderComboTab(stats) {
  const allPresets = [...(state.bundle?.presets || []), ...state.savedCombos];
  const bots = state.bundle?.bots || [];

  const presetCards = allPresets.map((p) => {
    const isCustom = String(p.id).startsWith("USER_");
    return `
      <div class="preset-card ${state.activePresetId === p.id ? "active" : ""}" data-preset="${esc(p.id)}" role="button" tabindex="0">
        <div class="preset-top">
          <span class="preset-name">${esc(p.name)}</span>
          <div style="display:flex;align-items:center;gap:6px">
            <span class="tag ${p.branch === "PERSONAL" ? "tag-warn" : "tag-gold"}">${esc(p.tag || p.branch)}</span>
            ${isCustom ? `<button class="icon-btn" style="width:26px;height:26px;min-width:26px" data-del-combo="${esc(p.id)}" title="Xóa combo này">${icon("close")}</button>` : ""}
          </div>
        </div>
        <div class="preset-desc">${esc(p.note || "")}</div>
        <div class="mono" style="font-size:11px;color:var(--ink-muted)">${p.magics.length} Bot • Risk mặc định ${Number(p.defaultRisk || 0.15).toFixed(2)}%</div>
      </div>
    `;
  }).join("");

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
      <div class="split-layout">
        <div style="display:flex;flex-direction:column;gap:14px">
          <article class="glass-panel chart-panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Combo Cài Sẵn (Đã Kiểm Định Red-Team)</h2>
                <p class="panel-sub">Chạm chọn 1 chạm — đã tự động thay 92015 Blacklist bằng 92013</p>
              </div>
            </div>
            <div class="preset-grid">${presetCards}</div>
          </article>

          <article class="glass-panel chart-panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Kết Quả Combo Đang Ghép (Tính Ngay Lập Tức)</h2>
                <p class="panel-sub">${state.selectedMagics.size} bot đang chọn • Chuẩn Avg RR</p>
              </div>
              <button class="btn-primary" id="btn-save-combo">${icon("save")}<span>Lưu Combo</span></button>
            </div>
            <div class="kpi-strip">
              <div class="kpi-tile"><span class="kpi-label">Net Return 12M</span><span class="kpi-val mono ${stats.netReturnPct >= 0 ? "pos" : "neg"}">${fmtPct(stats.netReturnPct, 1)}</span><span class="kpi-meta mono">TB ${fmtPct(stats.avgMonthlyPct, 2)}/th</span></div>
              <div class="kpi-tile"><span class="kpi-label">MaxDD / WorstDay</span><span class="kpi-val mono neg">-${stats.maxDdPct.toFixed(2)}%</span><span class="kpi-meta mono">WDay -${stats.worstDayPct.toFixed(2)}%</span></div>
              <div class="kpi-tile"><span class="kpi-label">Profit Factor</span><span class="kpi-val mono">${stats.profitFactor.toFixed(2)}</span><span class="kpi-meta mono">IS ${stats.pfIs.toFixed(2)} / OOS ${stats.pfOos.toFixed(2)}</span></div>
              <div class="kpi-tile"><span class="kpi-label">Avg RR / WR</span><span class="kpi-val mono" style="color:var(--accent)">${stats.avgRr.toFixed(2)}x</span><span class="kpi-meta mono">WR ${stats.winratePct.toFixed(1)}% • ${stats.greenMonths}/${stats.totalMonths} xanh</span></div>
            </div>
            <div style="margin-top:12px">
              ${renderMiniSparkline(stats.equityCurve, 440, 66)}
            </div>
          </article>
        </div>

        <article class="glass-panel chart-panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Tự Ghép Combo Theo Magic (92001–92047)</h2>
              <p class="panel-sub">Tick chọn/bỏ bot bất kỳ hoặc nhập Risk % riêng bên phải</p>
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

// ─── TAB 3: 47 Bots Directory + Inspector ───
function renderBotsTab() {
  const bots = state.bundle?.bots || [];
  const q = state.botSearch.trim().toLowerCase();
  const f = state.filters;

  const visible = bots.filter((b) => {
    if (f.hideBlacklisted && b.verdict === "FAIL_BLACKLIST") return false;
    if (f.branch !== "ALL" && b.tier !== f.branch) return false;
    if (f.suite !== "ALL" && b.suite !== f.suite) return false;
    if (f.symbol !== "ALL" && b.symbol !== f.symbol) return false;
    if (f.tf !== "ALL" && b.tf !== f.tf) return false;
    if (f.holdClass !== "ALL" && b.holdClass !== f.holdClass) return false;
    if (q) {
      const hay = `${b.magic} ${b.botId} ${b.suite} ${b.symbol} ${b.tf} ${b.setup}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const cards = visible.map((b) => {
    const selected = state.inspectedMagic === b.magic;
    return `
      <button class="bot-card ${selected ? "selected" : ""}" data-inspect-magic="${b.magic}">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div style="min-width:0">
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <span class="mono" style="font-weight:800;color:var(--accent)">M:${b.magic}</span>
              <strong style="font-size:13.5px">${esc(b.botId)}</strong>
              <span class="tag tag-muted mono">${b.symbol} ${b.tf}</span>
            </div>
            <div class="muted" style="font-size:11.5px;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(b.setup)}</div>
          </div>
          ${icon("chevronRight")}
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${verdictBadge(b.verdict)}
          ${holdBadge(b.holdClass)}
          <span class="tag tag-muted">${esc(b.suite)} • ${esc(b.tier)}</span>
        </div>
        <div class="bot-card-metrics">
          <div><span class="bm-lbl">OOS PF</span><span class="bm-val mono pos">${b.pfOos.toFixed(2)}</span></div>
          <div><span class="bm-lbl">Avg RR</span><span class="bm-val mono" style="color:var(--accent)">${b.avgRr.toFixed(2)}x</span></div>
          <div><span class="bm-lbl">Stress 1.5x</span><span class="bm-val mono">${b.stress15Pf.toFixed(2)}</span></div>
          <div><span class="bm-lbl">Frag ±15%</span><span class="bm-val mono">${b.frag15Pf > 0 ? b.frag15Pf.toFixed(2) : "—"}</span></div>
        </div>
      </button>
    `;
  }).join("");

  return `
    <div class="view-section">
      <article class="glass-panel chart-panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Danh Mục Kiểm Định 47 Bot (Magic 92001–92047)</h2>
            <p class="panel-sub">Bấm vào bất kỳ con bot nào để mở Bot Inspector (đường cong vốn riêng, heatmap 12M, thứ/giờ &amp; lịch sử lệnh)</p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;max-width:100%">
            <input id="bot-search-input" class="text-input" type="search" placeholder="Tìm Magic, mã, setup..." value="${esc(state.botSearch)}" style="width:220px" />
          </div>
        </div>
        <div class="bot-cards-grid">${cards || '<p class="muted">Không có bot nào khớp bộ lọc hiện tại.</p>'}</div>
      </article>
    </div>
  `;
}

// ─── TAB 4: Searchable / Sortable Trade Ledger ───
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
      <article class="glass-panel chart-panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Nhật Ký Lệnh Chi Tiết (${sorted.length.toLocaleString("en-US")} Lệnh)</h2>
            <p class="panel-sub">Sắp xếp theo cột, tìm nhanh theo Magic / Mã / Lý do đóng — tự chuyển thẻ gọn trên điện thoại</p>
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

// ─── TAB 5: Live MT5 Bridge Config & Open Positions ───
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
        <div><span class="bm-lbl">Open / Closed</span><span class="bm-val mono">${a.open_count || 0} / ${a.closed_count || 0}</span></div>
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
            <h2 class="panel-title">Kết Nối Cloudflare Worker + MT5 Telemetry Bridge</h2>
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
          <button class="chip-btn" id="btn-back-sandbox">Quay lại Sandbox 12M (47 Bot)</button>
        </div>
      </article>

      <div class="analytics-two-col">
        <article class="glass-panel chart-panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Tài Khoản MT5 Đang Kết Nối (${state.liveAccounts.length})</h2>
              <p class="panel-sub">Cập nhật tự động từ BangFx_Telemetry_Bridge.mq5 trên VPS</p>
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
            ${posCards || '<p class="muted">Hiện không có lệnh đang mở (hoặc đang ở chế độ Sandbox 12M).</p>'}
          </div>
        </article>
      </div>
    </div>
  `;
}

// ─── Bot Inspector Drawer (Any Magic 92001-92047) ───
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
    initialBalance: state.initialBalance,
    riskMode: "DEFAULT",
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
        <div class="kpi-tile"><span class="kpi-label">MaxDD / WorstDay</span><span class="kpi-val mono neg">-${bStats.maxDdPct.toFixed(2)}%</span><span class="kpi-meta mono">WDay -${bStats.worstDayPct.toFixed(2)}%</span></div>
      </div>

      <div class="glass-subtle" style="padding:12px;margin-bottom:14px">
        <div class="muted" style="font-size:11px;font-weight:700;margin-bottom:6px">ĐƯỜNG CONG VỐN RIÊNG 12 THÁNG</div>
        ${renderMiniSparkline(bStats.equityCurve, 440, 62)}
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
  const stats = getActiveAnalytics();
  const { topbar, dock } = renderChrome();

  let bodyHtml = "";
  if (state.tab === "overview") bodyHtml = renderOverview(stats);
  else if (state.tab === "combo") bodyHtml = renderComboTab(stats);
  else if (state.tab === "bots") bodyHtml = renderBotsTab();
  else if (state.tab === "ledger") bodyHtml = renderLedgerTab(stats);
  else if (state.tab === "live") bodyHtml = renderLiveTab();

  if (equityChart) {
    equityChart.destroy();
    equityChart = null;
  }

  app.innerHTML = `
    ${topbar}
    ${state.tab !== "live" ? renderControlBar() : ""}
    <main>${bodyHtml}</main>
    ${dock}
    ${renderInspectorDrawer()}
  `;

  if (state.tab === "overview") {
    const canvas = document.getElementById("equity-canvas");
    const tt = document.getElementById("equity-tooltip");
    if (canvas && tt) {
      equityChart = new EquityDrawdownChart(canvas, tt);
      equityChart.setData(stats.equityCurve, state.mode === "SANDBOX" ? state.bundle?.oosSplitTs || 0 : 0);
    }
  }

  bindEvents();
}

async function syncLiveData(silent = false) {
  const { workerUrl, apiKey } = state.settings;
  if (!workerUrl) {
    state.liveStatus = { connected: false, msg: "Chưa nhập Worker URL", latencyMs: 0, lastSync: "" };
    if (!silent) showToast("Nhập Cloudflare Worker URL ở tab Live MT5 trước.");
    return false;
  }
  try {
    const res = await fetchLiveTelemetry(workerUrl, apiKey);
    state.liveAccounts = res.accounts;
    state.livePositions = res.positions;
    state.liveTrades = hydrateLiveTrades(res.trades, state.botMap);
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

function bindEvents() {
  // Navigation tabs (Desktop + Mobile Dock)
  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tab = btn.dataset.tab;
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  // Data mode switch
  document.querySelectorAll("[data-mode]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const m = btn.dataset.mode;
      state.mode = m;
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

  // Theme toggle
  document.getElementById("btn-theme")?.addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
    render();
  });

  // Filters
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

  document.getElementById("btn-toggle-blacklist")?.addEventListener("click", () => {
    state.filters.hideBlacklisted = !state.filters.hideBlacklisted;
    render();
  });

  // Risk slider (live smooth update)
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
    render();
  });

  // Preset selection & deletion
  document.querySelectorAll("[data-preset]").forEach((card) => {
    card.addEventListener("click", (e) => {
      if (e.target.closest("[data-del-combo]")) return;
      const all = [...(state.bundle?.presets || []), ...state.savedCombos];
      const found = all.find((p) => p.id === card.dataset.preset);
      if (found) {
        applyPreset(found);
        showToast(`Đã áp dụng: ${found.name}`);
        render();
      }
    });
  });

  document.querySelectorAll("[data-del-combo]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.savedCombos = deleteCustomCombo(btn.dataset.delCombo);
      showToast("Đã xóa combo tự lưu.");
      render();
    });
  });

  // Custom Combo Checkboxes & Per-Bot Risk
  document.querySelectorAll("[data-toggle-magic]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const m = Number(cb.dataset.toggleMagic);
      state.activePresetId = "CUSTOM";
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
      state.activePresetId = "CUSTOM";
      if (mode === "CLEAR") state.selectedMagics = new Set();
      else if (mode === "ALL_CLEAN") state.selectedMagics = new Set(bots.filter((b) => b.verdict !== "FAIL_BLACKLIST").map((b) => b.magic));
      else if (mode === "CLEAN_PROP") state.selectedMagics = new Set(bots.filter((b) => b.verdict !== "FAIL_BLACKLIST" && b.tier === "PROP").map((b) => b.magic));
      else if (mode === "INTRADAY") state.selectedMagics = new Set(bots.filter((b) => b.holdClass === "INTRADAY").map((b) => b.magic));
      render();
    });
  });

  document.getElementById("btn-save-combo")?.addEventListener("click", () => {
    if (state.selectedMagics.size === 0) {
      showToast("Hãy tick chọn ít nhất 1 bot trước khi lưu.");
      return;
    }
    const name = `Combo Tùy Chỉnh (${state.selectedMagics.size} Bot)`;
    const id = `USER_${Date.now()}`;
    state.savedCombos = saveCustomCombo({
      id,
      name,
      tag: "CUSTOM",
      branch: "PROP",
      defaultRisk: state.globalRiskPct,
      perBotRisk: state.riskMode === "CUSTOM" ? { ...state.perBotRisk } : undefined,
      note: `Tự ghép từ ${state.selectedMagics.size} bot • Risk ${state.globalRiskPct.toFixed(2)}%`,
      magics: Array.from(state.selectedMagics).sort((a, b) => a - b),
    });
    state.activePresetId = id;
    showToast(`Đã lưu "${name}" vào trình duyệt!`);
    render();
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

  // Bot search
  const botSearch = document.getElementById("bot-search-input");
  if (botSearch) {
    botSearch.addEventListener("input", () => {
      state.botSearch = botSearch.value;
      const pos = botSearch.selectionStart;
      render();
      const el = document.getElementById("bot-search-input");
      if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    });
  }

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
    saveSettings({ mode: "SANDBOX" });
    render();
  });
}

// Keyboard ESC closes inspector drawer smoothly
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.inspectedMagic !== null) {
    state.inspectedMagic = null;
    render();
  }
});

async function bootstrap() {
  applyTheme(state.settings.theme || "dark");
  const resp = await fetch("./data/seed_12m_bundle.json");
  if (!resp.ok) throw new Error(`HTTP ${resp.status} khi nạp seed 12M`);
  const bundle = await resp.json();
  const { botMap, trades } = hydrateSandboxBundle(bundle);
  state.bundle = bundle;
  state.botMap = botMap;
  state.sandboxTrades = trades;
  applyPreset(bundle.presets[0]); // Default: C9-B Flagship Clean (22 Bot)
  state.ready = true;
  render();

  // Auto-poll Live MT5 every 25s only when in LIVE mode with configured worker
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
