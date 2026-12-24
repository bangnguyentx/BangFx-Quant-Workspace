# Platform Code Patterns & Pre-Flight Audit Checklist

## 1. The Free Chart (JavaScript / KlineCharts v10+)
- **Output Format:** Exactly 2 fenced blocks — Block 1 JSON Inputs schema, Block 2 JS Factory Function.
- **Native Crossover Alert Trick (`Cắt lên -> Giá`, zero Y-axis squashing):** Base value `close * 0.9999` on normal bars; jump to `close * 1.0001` on signal bar for `buySignal` / `sellSignal` figures.
- **Critical Prohibitions:**
  - NEVER declare `showPriceLabel` input id (owned by platform).
  - NEVER write to `indicator.extendData` (wipes user settings & triggers infinite recalc); store draw state on `indicator._myState`.
  - NEVER call `Intl.DateTimeFormat`, `toLocaleString`, `getHours()`, `getDay()` inside bar loops; use `bv.tzParts` / `bv.session` with explicit timezone (`America/New_York`, `UTC`).
  - NEVER use `find`/`filter`/`shift`/`unshift` on growing arrays inside bar loops.
- **Styling & Draw:** Put `"tab": "style"` on color/width/line-style inputs with descriptive names; keep bool toggles on Inputs tab. Always `ctx.save(); ctx.setLineDash([]);` at top of `draw()`, cull with `bv.visible(args)`, and return `false` when `figures` must render. Support Quant Table in both `Overlay: ON` (Bottom Dock) and `Overlay: OFF` (Sub-pane).
- **IS/OOS Optimizer Guard:** 70/30 or 50/50 split, flag `totalTrades < 20`, cache by `[n, lastTs, inputs]` on `indicator._optCache`.

## 2. MetaTrader 5 (MQL5 EA)
- `#include <Trade\Trade.mqh>` + `#include <Trade\PositionInfo.mqh>`, unique `MagicNumber`, `SetDeviationInPoints`.
- Custom Wilder RMA `ComputeWilderATR()` (no `iATR()`), closed-bar `shift = 1` via `iTime(_Symbol, _Period, 0)`, closed HTF `FindClosedHtfIndex()`.
- `OrderCheck()`, `NormalizeDouble(..., _Digits)`, `NormalizeVolume()`, `SYMBOL_TRADE_STOPS_LEVEL`.
- Exact UTC/US DST NY sessions via `TimeGMT()`.
- Standardized switches: `InpUseCustomCapital = false`, `InpEnablePortGuard = false`, `Auto-OFF Regime Guard`, `InpParityCheckMode = false`, `InpExportParityCsv = false`, `Partial 50% + MinLot Fallback`, Independent DCA (if used).
- Mini Dashboard hidden during non-visual Tester (`if(MQLInfoInteger(MQL_TESTER) && !MQLInfoInteger(MQL_VISUAL_MODE)) return;`), cleaned in `OnDeinit()` via `ObjectsDeleteAll(0, g_PanelPrefix)`.

## 3. Pine Script v5 / v6 (TradingView)
- `Calculated bars` window (default `1500`) to prevent `RE10110` timeout.
- Minimal `request.security()` calls with `lookahead=barmerge.lookahead_off`.
- FIFO object arrays (<500 lines/labels/boxes).
- No reserved keywords as variable names (`as`, `type`, `var`, `varip`, `method`, `switch`, etc.).
- Explicit typed `na` (`int(na)`, `float(na)`, `line(na)`, `label(na)`, `box(na)`), single statement per line, `nz(ta.change(time("D")))`, register signals/stats strictly inside `if barstate.isconfirmed`.
