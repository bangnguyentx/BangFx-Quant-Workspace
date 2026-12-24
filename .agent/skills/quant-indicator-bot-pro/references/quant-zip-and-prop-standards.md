# Quant M1-Exact Backtest, Prop-Firm Standards, Auto-OFF Guard & ZIP Blueprints

## 1. M1-Exact Python Simulator Rules
- Support standard MT5 CSVs (`time,open,high,low,close,tick_volume,spread`) in Pure UTC.
- Safe timestamp conversion across pandas 1.x/2.x/3.x (never blind `astype('int64') // 10**9`):
  ```python
  dt_s = pd.to_datetime(df["time"], utc=True)
  ts_sec = (dt_s.astype("int64") // 10**9).to_numpy(dtype=np.int64)
  if len(ts_sec) > 0 and ts_sec[0] < 10**9:
      ts_sec = dt_s.map(lambda x: int(x.timestamp())).to_numpy(dtype=np.int64)
  ```
- Warmup first ~30 days (>= 260 bars) strictly excluded from metrics.
- Split 12M window into **IS (First 6M)** vs **OOS (Last 6M)**.
- Realistic Vantage Markets cost model: Buy enters at `M1_Open + spread_px + slip_px` (exits on Bid); Sell enters at `M1_Open - slip_px` (exits on Ask = `Bid + spread_px`); deduct round-trip commission `comm_px / risk_px` on every trade.
- **Pessimistic Collision Rule:** If a single M1 candle touches both SL and TP/TP1, ALWAYS count as **SL (Loss)** first.

## 2. Video / PDF Dual-Track "Expose & Upgrade" Audit
- **Track 1 (Exact Original):** Code 100% faithful to source rules to verify real edge vs illusion.
- **Track 2 (Upgraded Prop-Ready):** Layer closed HTF bias, IS->OOS validated Auto-OFF Regime Guard, and 5-Mode Exit Tournament (`FULL_TPSL`, `AUTOBE_50`, `PART50_BE`, `TRAIL_EMA20/CHAND`, `FIB_EXT`).
- Open response & HTML report with a blunt verdict and Before/After table.

## 3. FTMO Prop-Firm 2-Tier Gate & Speed Metrics
- **Tier `5A_FTMO_BASIC`:** `Trades >= 25`, `12M Net >= +10%`, `WorstDay < 4.0%`, `MaxDD < 7.0%`, `PF >= 1.40`.
- **Tier `5C_ELITE_PROP`:** Passes `5A` + `WorstDay < 3.0%`, `MaxDD < 6.0%`, `Rolling Pass >= 90%`, `PF_IS >= 1.20`, `PF_OOS >= 1.30`, `PF_OOS >= 0.75 * PF_IS`, `Stress 1.5x Spread PF >= 1.25`, `MC 1,000 Ruin < 1.0%`.
- Always report: **Sequential +10% Pass Cycles**, **Sequential Full 2-Step (+10% -> +5%) Cycles**, **Rolling Pass %**, **Min / Median / Max Days**, and **Cross-Bot Daily PnL Correlation** (`>=0.90` forbidden duplicate).

## 4. Standardized EA Inputs (Custom Capital, Auto-OFF, Portfolio Guard)
- `InpUseCustomCapital = false` (default OFF): supports `ALLOC_FIXED_USD` (e.g. $2,000 on $10k, $20,000 on $100k) or `ALLOC_PCT_OF_ACCOUNT` (e.g. 20%), `InpMaxAllocatedUSD`, `InpDdOnAllocatedCap`.
- `Auto-OFF Regime Guard`: NY Sessions (`Asia/London/NY AM/NY PM/Off`), Weekdays (`T2-T6`), Rollover (`16:50-18:10 NY`), Volatility Ratio (`ATR(14)/SMA(ATR,100)` blocking `<0.55` dead sideway and `>2.50` news shock), Max Spread, Daily/Total DD, Max Loss Streak pause.
- `InpEnablePortGuard = false` (default OFF for solo Tester): caps total open trades/risk per symbol and blocks same-bar same-direction entries across multiple bots via account-scoped GlobalVariables.

## 5. Adaptive ZIP & Interactive HTML Blueprints
- **Blueprint A (Single-Strategy Audit ZIP):** `00_Audit_Report.html` + `01_MQL5_EA/` + `02_Chart_Scripts/` + `03_Python_Lab_And_Logs/` + `HUONG_DAN_CAI_DAT_VA_PARITY.txt`.
- **Blueprint B (Multi-Bot / Prop-Firm Portfolio ZIP):** `00_PROP_FIRM_DASHBOARD_REPORT.html` (interactive 1-click sort/filter) + `01_ALLSTAR_DEDUP_RECOMMENDED/` + `02_PropFirm_Ready/` + `03_Hybrid_SuperSetups/` + `04_Reports_CSVs_And_Guides/`.
