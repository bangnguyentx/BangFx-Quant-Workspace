# The Free Chart (KlineCharts v10+) Developer API Quick Reference

## 1. JSON Inputs Tab Schema
Supported types: `"int"`, `"float"`, `"bool"`, `"color"`, `"time"` (`"HH:MM"`), `"session"` (`"HH:MM-HH:MM"`), `"text"` (<=200 chars), `"select"` (<=40 options), `"symbol"` (`""` = chart symbol), `"timeframe"` (`""` = chart TF, or `"60"`, `"240"`, `"1D"`).
- Add `"tab": "style"` ONLY to color, line-width, and line-style inputs with descriptive names (e.g. `"Asia Color"`). Never put `"tab"` on bool toggles.
- NEVER declare `"id": "showPriceLabel"` (platform reserved). `"showLabels"` for canvas text is allowed.
- Read inputs safely: `const { len = 14 } = indicator.extendData?.inputs || {};`.

## 2. Script Tab Factory Contract
```javascript
return {
  figures: [
    {
      key: 'ma', type: 'line', title: 'EMA: ', // types: 'line' | 'bar' | 'rect' | 'circle' | 'text'
      styles: ({ data, indicator }) => ({
        color: indicator?.extendData?.inputs?.maColor || '#2962ff',
        size: indicator?.extendData?.inputs?.maWidth || 2
      })
    }
  ],
  calc(dataList, indicator) {
    // Must return array of EXACT length dataList.length. Never mutate dataList or write indicator.extendData!
    // Put candle coloring via { barColor: '#00bcd4' } or { barColor: { body, border, wick } } on bar rows.
    // Put draw shapes on indicator._myState = { ... }.
  },
  draw(args) {
    // args: { ctx, bounding, xAxis, yAxis, indicator, chart, onChart }
    // Return false if figures still need default painting; return true ONLY if draw() painted everything.
    return false;
  }
};
```

## 3. Core `bv` Helpers
- **Drawing (by BAR INDEX & PRICE, never pixel; fail silently returning `false` on bad keys):**
  - `bv.box(args, { fromIndex, toIndex, top, bottom, color, fillOpacity, borderOpacity, under, text, forceOverlay, fitScale })`
  - `bv.line(args, { fromIndex, toIndex, price | fromPrice + toPrice, color, width, opacity, dash: [4,4], forceOverlay, fitScale })` (NO `style` key!)
  - `bv.label(args, { index, price, text, color, background, align, baseline, size, weight, offsetX, offsetY, forceOverlay, fitScale })` (`color` = text color, `background` = chip; NO `textColor`!)
  - `bv.text(args, { ...same as label, chip off })`
- **Geometry (returns PIXELS):** `bv.bounds(args)`, `bv.visible(args)` (unclamped, for culling), `bv.visibleBars(args, dataList)` (clamped, for slicing), `bv.halfBar(args, index)`, `bv.xOfIndex(args, i)`, `bv.yOfPrice(args, p)`.
- **Color/Format:** `bv.withAlpha(col, a)`, `bv.clamp(v, lo, hi)`, `bv.parseClock(txt, fb)`, `bv.inWindow(t, s, e)`, `bv.detectBarMs(dataList)`, `bv.font(args, { size, weight })`, `bv.precision(args)`, `bv.priceText(args, val)`.
- **Math:** `bv.ma(values, len, 'SMA'|'EMA'|'WMA'|'RMA')`, `bv.volumeProfile(args, bars, opts)`, `bv.developingLevels(bars, opts, { valueArea })`.
- **Time & Sessions (cached, DST-aware, Sunday = 1):**
  - `bv.hour/minute/second/dayofweek/dayofmonth/month/year(t, tz)`
  - `bv.tzParts(t, tz)` -> `{ year, month, dayofmonth, hour, minute, second, dayofweek, minuteOfDay, offsetMinutes }`
  - `bv.time(t, '09:30-16:00', tz)` (`t` or `null`), `bv.session(t, '1800-1700', tz)` -> `{ start, end, tradingDay } | null`, `bv.syminfo()`.
- **Multi-TF / Multi-Symbol:**
  - `bv.security({ symbol, timeframe, gaps: false, lookahead: false, calcBarsCount }, (bars) => ...)` — returns `undefined` while loading (always guard `if (!v) return dataList.map(() => ({}));`). Max 40 pairs/script. Alerts disallow lower-than-chart timeframes.
  - `bv.securityLowerTf({ symbol, timeframe }, (bars) => ...)` — returns array of intrabars per chart bar (max 200,000 intrabars/script).
- **Sub-pane `force_overlay`:** Pass `forceOverlay: true` (and optional `fitScale: true`) on `bv` shapes, or guard custom canvas drawing with `if (bv.forceOverlay(args))` (candle pane) and `if (!args.onChart)` (own pane).
- **Future Displaced Indicators (`offset > 0`):** Use `realFrom`/`realTo` from `args.chart.getVisibleRange()` and `xAxis.convertToPixel(i)` past `dataList.length - 1`.
- **Limits:** Script <= 500 KB, <= 200 inputs, <= 10M loop steps / 60s timeout. No network/DOM/storage/console.log.
