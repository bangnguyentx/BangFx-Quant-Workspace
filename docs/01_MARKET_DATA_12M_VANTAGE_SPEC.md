# 01. CHI TIẾT KHO DỮ LIỆU MT5 12–13 THÁNG THẬT (`data/csv_12m/`)

## 1. Tổng Quan Kho Dữ Liệu Đã Tích Hợp Sẵn
- **Nguồn dữ liệu thật:** Kéo trực tiếp từ máy chủ **Vantage Markets MT5** (Standard STP) thông qua script chia nhỏ theo từng đoạn 14 ngày (chống MT5 cắt cụt lịch sử M1).
- **Vị trí trong Workspace:** Toàn bộ **40 file CSV đã được giải nén sẵn** trong thư mục **`data/csv_12m/`** (không cần giải nén thêm).
- **Chuẩn múi giờ:** **Pure UTC (`YYYY-MM-DD HH:MM:SS`)**. Toàn bộ timestamp giờ server NY-Close (`GMT+2` mùa đông / `GMT+3` mùa hè US DST) đã được quy đổi ngược chính xác từng cây nến về UTC, và đã cắt bỏ cây nến cuối đang chạy dở (anti-repaint).
- **Tổng số nến M1 thật:** **1,964,522 nến M1** (5 cặp tiền × ~380k–400k nến/cặp).

## 2. Phân Chia Mốc Thời Gian Kiểm Định (Cố Định Cho Mọi Backtest)
- **Toàn bộ phạm vi file CSV:** `2025-11-07 11:25:00 UTC` → `2026-12-07 11:23:00 UTC` (~13 tháng).
- **30 ngày đầu — Warmup Only (`2025-11-07 → 2025-12-07`):** Chỉ để hội tụ Wilder RMA ATR(14), EMA(20/50), Pivot, ZigZag, H4/D1 Bias. **Tuyệt đối không tính lệnh trong 30 ngày này.**
- **6 tháng đầu — In-Sample / IS (`2025-12-07 → 2026-06-07`):** Dùng để đánh giá nửa năm đầu và phát hiện phiên/thứ xấu (Auto-OFF).
- **6 tháng sau — Out-of-Sample / OOS (`2026-06-07 → 2026-12-07`):** Dùng để kiểm chứng độc lập chống quá khớp (overfitting).

## 3. Bảng Thông Số Chính Xác Của 5 Cặp Tiền (40 File CSV)

| Cặp tiền | M1 (nến) | M5 (nến) | M10 (nến) | M15 (nến) | M30 (nến) | H1 (nến) | H4 (nến) | D1 (nến) | Point MT5 | 1 Unit (giá/pt/pip) | Spread trung vị (CSV pts → thực tế) | Phí + Slip mô phỏng |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`XAUUSD`** | 380,970 | 76,320 | 38,165 | 25,445 | 12,722 | 6,365 | 1,634 | 277 | `0.01` | `1.0` ($1) | `21 pts` (`$0.21`) | `$0.07 + $0.05` |
| **`NAS100`** | 381,181 | 76,246 | 38,130 | 25,419 | 12,709 | 6,358 | 1,634 | 278 | `0.01` | `1.0` (1pt) | `180 pts` (`1.80pt`) | `0.30 + 0.25 pt` |
| **`EURUSD`** | 400,779 | 80,335 | 40,174 | 26,784 | 13,392 | 6,695 | 1,673 | 278 | `0.00001` | `0.0001` (1p) | `13 pts` (`1.3 pips`) | `0.7 + 0.2 pips` |
| **`GBPUSD`** | 400,700 | 80,330 | 40,173 | 26,783 | 13,391 | 6,695 | 1,673 | 278 | `0.00001` | `0.0001` (1p) | `15 pts` (`1.5 pips`) | `0.7 + 0.3 pips` |
| **`USDJPY`** | 400,892 | 80,337 | 40,173 | 26,783 | 13,391 | 6,695 | 1,673 | 278 | `0.001` | `0.01` (1p) | `18 pts` (`1.8 pips`) | `0.7 + 0.2 pips` |

## 4. Ý Nghĩa 7 Cột Trong Mỗi File CSV
`time,open,high,low,close,tick_volume,spread`
- **`time`:** Thời điểm mở nến theo **Pure UTC**.
- **`open, high, low, close`:** Giá Bid OHLC đã lọc trùng và đảm bảo chuẩn logic `High >= max(O,C)`, `Low <= min(O,C)`.
- **`tick_volume`:** Số lượng tick thật của sàn (rất quan trọng cho **Wyckoff Effort vs Result**, **NR7 × Volume Surge**, và **M1-Delta**).
- **`spread`:** Spread thực tế tại cây nến đó theo **points MT5** (để tính giá Ask thật = `Bid + spread * point`).

## 5. Hai Lỗi Lịch Sử Đã Được Vá Vĩnh Viễn
1. **Lỗi lệch 2–3 tiếng ở bộ 6M cũ:** Lệnh `python -c` cũ lưu nguyên giờ server Vantage (`23:55 -> 01:00` rollover) gây lệch phiên Asia/London/NY -> **Đã vá hoàn toàn bằng hàm `convert_server_ts_array_to_utc` theo US DST trong bộ 12M này.**
2. **Lỗi hiển thị `0 ngay / SHORT` trên pandas mới:** Do `pandas >= 2.x/3.x` trả datetime độ phân giải giây/micro-giây làm `astype("int64") // 10**9` ra `0` -> **Đã vá bằng hàm `series_to_epoch_sec()` trong `templates/mt5_data_collector_12m.py` và `templates/master_quant_lab_m1_exact.py`.**
