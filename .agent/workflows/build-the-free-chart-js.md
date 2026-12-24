---
description: Viết mới, nâng cấp hoặc sửa lỗi chỉ báo The Free Chart (JSON Inputs + JS Script) chuẩn 60fps, Alert Cắt lên -> Giá và bảng Quant
---
# Workflow: /build-the-free-chart-js

1. Đọc `docs/04_THE_FREE_CHART_JS_AND_PINE_V5_BIBLE.md`, `.agent/skills/quant-indicator-bot-pro/references/the-free-chart-api.md`, và xem mẫu `templates/TheFreeChart_JS_Reference_XAUUSD.js` + `Inputs.json`.
2. Nếu sửa lỗi bản cũ: viết Repro Test trước, chỉ sửa đúng dòng lỗi, giữ 100% tính năng và `defval` cũ.
3. Xuất Compatibility Report ngắn + ĐÚNG 2 khối code (`json` Inputs + `javascript` Factory):
   - Không `showPriceLabel`, không ghi `indicator.extendData`, không `Intl`/`getHours()` trong vòng lặp.
   - `"tab": "style"` chỉ cho màu/độ dày/kiểu nét; Alert dùng `close * 0.9999 / 1.0001`.
   - `ctx.save(); ctx.setLineDash([]);` đầu `draw()`, cull bằng `bv.visible(args)`, trả `false` khi có `figures`.
   - Hỗ trợ bảng Quant ở cả `Overlay: ON` (Bottom Dock) và `Overlay: OFF` (Sub-pane).
4. Kết thúc bằng Reality Check.
