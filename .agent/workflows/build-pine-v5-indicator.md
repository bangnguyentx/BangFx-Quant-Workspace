---
description: Viết mới, chuyển đổi hoặc sửa lỗi chỉ báo/chiến lược Pine Script v5/v6 chống timeout RE10110 và sẵn sàng port MQL5
---
# Workflow: /build-pine-v5-indicator

1. Đọc `docs/04_THE_FREE_CHART_JS_AND_PINE_V5_BIBLE.md` và `.agent/skills/quant-indicator-bot-pro/references/platform-audit-patterns.md`.
2. Khóa chuẩn Parity: `barstate.isconfirmed`, `lookahead=barmerge.lookahead_off`, Wilder ATR/RMA, Pivot Left `>=`/Right `>`, phiên NY timezone `"America/New_York"`, input `Simulated Spread`.
3. Kiểm tra Pre-Flight: `Calculated bars = 1500`, FIFO arrays <500 objects, không tên biến trùng từ khóa hệ thống, ép kiểu `na` rõ ràng, mỗi câu lệnh 1 dòng, `nz(ta.change(time("D")))`.
4. Kết thúc bằng Reality Check & ghi chú Parity khi port sang MT5.
