---
description: Viết mới, port từ Python/Pine/JS hoặc nâng cấp/sửa lỗi Bot MQL5 (.mq5) đạt Parity ~98-99% với MT5
---
# Workflow: /build-mql5-parity-ea

1. Đọc `docs/03_MQL5_EA_ARCHITECTURE_AND_PARITY_BIBLE.md`, `.agent/skills/quant-indicator-bot-pro/references/parity-formulas.md`, và tham khảo khung mẫu `templates/MQL5_Parity_1to1_Master_Template.mq5`.
2. Tra `docs/06_COMPLETE_BOT_SUITES_AND_MAGIC_REGISTRY.md` để cấp `InpMagicNumber` không trùng (mới từ `92001+`).
3. Xuất bảng **Hợp đồng Parity 1:1** trước khi xuất code `.mq5`.
4. Viết đủ 100% code `.mq5` không cắt bớt, đảm bảo: Wilder RMA ATR (không `iATR`), SMA-EMA, Wilder RSI, Causal Pivot, Closed HTF, US DST via `TimeGMT()`, `InpUseCustomCapital = false`, `InpEnablePortGuard = false`, Auto-OFF Regime Guard, Partial 50% + MinLot Fallback, Independent DCA (nếu có), `OrderCheck()`, `NormalizeVolume()`, `InpParityCheckMode`, `InpExportParityCsv`, Mini Dashboard.
5. Chạy kiểm tra tĩnh (cân bằng `{}` và `()`, không có `iATR(`, đủ các hàm chuẩn).
6. Kết thúc bằng Quy trình kiểm chứng MT5 3 bước & Reality Check.
