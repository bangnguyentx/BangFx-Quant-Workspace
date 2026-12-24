# Dữ Liệu Lịch Sử 12–13 Tháng (`data/csv_12m/`)

> **Lưu ý GitHub:** 40 file nến CSV (~160 MB) đã được loại khỏi repo GitHub (qua `.gitignore`) để repo siêu nhẹ (~3 MB) và clone tức thì vào **Antigravity Remote (`From GitHub repo...`)**.

## Cách nạp dữ liệu 12M khi cần chạy Backtest M1-Exact trong Antigravity Remote
1. Bấm nút **`+`** ở góc trái khung chat Antigravity → chọn **`Files`**.
2. Chọn 2 file dữ liệu gốc từ điện thoại:
   - `MT5_Data_12M_M5_to_D1_Light.zip` (35 CSV: `M5, M10, M15, M30, H1, H4, D1`)
   - `MT5_Data_12M_M1_Full.zip` (5 CSV `M1`: 1,964,522 nến)
3. Nhắn Antigravity giải nén 2 file đó vào `data/csv_12m/` rồi chạy backtest bằng `templates/master_quant_lab_m1_exact.py`.

## Thông số chuẩn 5 cặp × 8 khung (Vantage Markets Pure UTC)
- Khoảng thời gian: `2025-11-07` → `2026-12-07` (30 ngày đầu Warmup, 6M IS, 6M OOS).
- 7 cột chuẩn: `time,open,high,low,close,tick_volume,spread`.
- Xem chi tiết point, spread trung vị và bản vá DST/pandas trong `docs/01_MARKET_DATA_12M_VANTAGE_SPEC.md`.
