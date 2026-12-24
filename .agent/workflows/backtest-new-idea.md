---
description: Kiểm định nhanh một ý tưởng setup mới trên toàn bộ 5 cặp x 5 khung (M5-H1) bằng dữ liệu thật data/csv_12m/ và chấm điểm Quỹ FTMO
---
# Workflow: /backtest-new-idea

1. Đọc `docs/01_MARKET_DATA_12M_VANTAGE_SPEC.md` và dùng `templates/master_quant_lab_m1_exact.py` làm khung động cơ M1-Exact.
2. Mã hóa ý tưởng setup của người dùng theo chuẩn Zero-Lookahead (Wilder RMA ATR, Causal Pivot, Closed HTF).
3. Quét trên 5 cặp (`XAUUSD, NAS100, EURUSD, GBPUSD, USDJPY`) × 5 khung (`M5, M10, M15, M30, H1`) với dữ liệu `data/csv_12m/` (khớp lệnh từng phút bằng `M1`).
4. Đối kháng 4–5 cơ chế Exit, áp Auto-OFF kiểm chứng IS -> OOS, chạy Stress 1.5x Spread & Monte Carlo 1,000 vòng.
5. Phân hạng minh bạch: `5C_ELITE_PROP`, `5A_PROP_STRONG`, `5A_FTMO_BASIC`, hoặc `REJECTED`, và đánh dấu nếu 1 logic thắng trên từ 2 cặp trở lên (`Multi-Pair Shared`).
6. Xuất báo cáo HTML + CSV xếp hạng + file `.mq5` Parity 1:1 (nếu có cấu hình đạt chuẩn).
