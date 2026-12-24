---
name: quant-indicator-bot-pro
description: All-in-one quantitative trading research, M1-Exact backtesting, cross-platform indicator/EA development, and 1:1 MT5 Parity engineering across Python, MetaTrader 5 (MQL5), Pine Script v5/v6, and The Free Chart JavaScript. Use whenever the user attaches a trading video, PDF, chart screenshot, indicator/EA code, or MT5 CSV/ZIP market data to audit whether a strategy has real edge, build or upgrade setups (ICT, SMC, MSNR, Elliott Wave, Wyckoff, Price Action, Swing Wave, OCO/Breakout, Hybrids), port Pine/JS/Python strategies to MQL5 with ~95-99% mathematical parity, separate Prop-Firm (FTMO) vs Personal bots, generate interactive HTML reports and ready-to-deploy ZIP suites, fix indicator/bot bugs, or debug trade mismatches between chart backtests and MT5 Strategy Tester.
---

# quant-indicator-bot-pro

## Summary

A unified, zero-illusion quantitative engineering system combining end-to-end strategy auditing, M1-Exact Python backtesting, Prop-Firm (FTMO) portfolio design, cross-platform code generation (MQL5, Pine Script v5/v6, The Free Chart JS), and strict 1:1 MT5 mathematical parity. Attach data and a strategy source (video, PDF, screenshot, or code) to run the full pipeline automatically and export a production ZIP suite without repeating instructions.

## Supplementary Resources

Read the relevant reference files before writing code or running a backtest:
- `references/parity-formulas.md`
- `references/quant-zip-and-prop-standards.md`
- `references/platform-audit-patterns.md`
- `references/the-free-chart-api.md`

## Core Workflow

1. **2-Speed Router:** Auto-Execute end-to-end (no clarifying questions) whenever a concrete strategy source (video, PDF, image, code, or archive) + data or explicit zip/port request is attached. Only ask 3-5 optioned questions on broad open-ended builds with no attached strategy rules.
2. **Zero-Illusion M1-Exact Backtest:** Closed-bar triggers, Causal Pivot (`Left >= / Right >`), closed HTF (`htfClose <= chartClose`), next-bar Open + real CSV spread + commission + slippage, pessimistic SL-first collision, warmup exclusion, IS/OOS 6M split, 1.5x Spread Stress, MC 1,000 Bootstrap, FTMO Rolling & Sequential Pass cycles. For Videos/PDFs, always run Dual-Track Audit (Track 1 Exact Original vs Track 2 Prop-Ready Upgrade).
3. **1:1 Parity Contract & Production MQL5:** Emit Parity Contract before `.mq5`. Use Wilder RMA ATR (`ComputeWilderATR`, never `iATR`), SMA-EMA, Wilder RSI, US DST via `TimeGMT()`, `InpUseCustomCapital = false`, `InpEnablePortGuard = false`, `Auto-OFF Regime Guard`, `Partial 50% TP1 + MinLot Fallback`, Independent DCA, `OrderCheck()`, `NormalizeVolume()`, `InpParityCheckMode`, `InpExportParityCsv`, Mini Dashboard.
4. **Adaptive ZIP & Interactive HTML:** Blueprint A (Single-Strategy Audit ZIP) or Blueprint B (Multi-Bot / Prop-Firm-Only ZIP with cross-bot correlation deduplication, unique Magic Numbers, and 1-click interactive HTML dashboard).
5. **3-Step Verification & Reality Check:** Logic Parity Check (`InpParityCheckMode=true`), Real-Tick Reality Check (`Every tick based on real ticks`), Ground Truth Rule, and honest disclosure of real-world drift.
