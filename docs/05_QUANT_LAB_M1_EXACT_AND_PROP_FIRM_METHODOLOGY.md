# 05. PHƯƠNG PHÁP KIỂM ĐỊNH M1-EXACT, TIÊU CHUẨN QUỸ FTMO & CHUẨN ĐÓNG GÓI ZIP

## 1. Cách Đọc Đúng Các Chỉ Số Trong Báo Cáo Quant
- **`PF` (Profit Factor):** Tổng lãi / Tổng lỗ. Dưới `1.3` là mỏng; từ `1.6–2.0` là tốt; trên `2.2` ổn định cả 2 nửa năm là rất mạnh.
- **`PF_IS` vs `PF_OOS`:** Hiệu suất 6 tháng đầu (In-Sample) so với 6 tháng sau (Out-of-Sample). Một bot thật sự có edge phải **lãi đều cả 2 nửa** (`PF_IS >= 1.20` và `PF_OOS >= 1.30`, không tụt quá 25%).
- **`Stress 1.5x Spread`:** Nhân **1.5 lần** spread thật của sàn (mô phỏng sàn giãn phí / trượt giá) mà bot vẫn lãi với `PF >= 1.25`.
- **`MC 1,000 Ruin` & `MC95 DD`:** Xáo trộn ngẫu nhiên chuỗi lệnh **1,000 lần** (Monte Carlo Bootstrap) để đo xác suất gặp chuỗi xui chạm `>= 10%` Drawdown. Chuẩn Quỹ Elite yêu cầu **`MC Ruin < 1.0%`**.
- **`Sequential Pass +10%` (Số lần Pass liên tiếp):** Chạy từ đầu năm, mỗi khi tài khoản đạt `+10%` thì ghi nhận 1 lần Pass và reset về `100%` thi tài khoản mới. Cho biết 1 năm bot/danh mục pass được bao nhiêu tài khoản.
- **`Full 2-Step Pass` (`+10% → +5%`):** Số lần vượt trọn cả Vòng 1 (+10%) lẫn Vòng 2 (+5%) để nhận tài khoản **Live Funded** trong 1 năm.
- **`Rolling Pass %` & `Min / Trung vị / Max Days`:** Giả sử bạn bắt đầu mua tài khoản thi Quỹ ở **bất kỳ tuần nào trong năm**, tỷ lệ % pass là bao nhiêu và trung vị mất bao nhiêu ngày để đạt `+10%`.
- **`Daily PnL Correlation` (Tương quan ngày):** Đo độ trùng lệnh giữa 2 bot. Dưới `0.15` là tuyệt vời (giúp triệt tiêu rủi ro dính SL chùm); trên `0.90` là **trùng hệt nhau — CẤM chạy chung trên 1 TK Quỹ**.

## 2. Bộ Lọc Quỹ FTMO 2 Cấp Độ (`5A` & `5C`)
| Tiêu chí | Tầng `5A_FTMO_BASIC` | Tầng `5C_ELITE_PROP` (Giữ Quỹ Dài Hạn) |
| :--- | :---: | :---: |
| Số lệnh tối thiểu (12M) | `>= 25` | `>= 25` (`>= 10` ở IS & `>= 10` ở OOS) |
| Lãi 12 tháng | `>= +10%` | `>= +10%` |
| Profit Factor tổng | `>= 1.40` | `>= 1.40` (`PF_IS >= 1.20`, `PF_OOS >= 1.30`, tụt `<= 25%`) |
| Ngày xấu nhất (`WorstDay`) | `< 4.0%` | **`< 3.0%`** (an toàn sâu dưới trần `-5%` FTMO) |
| Tổng sụt giảm (`MaxDD`) | `< 7.0%` | **`< 6.0%`** (an toàn sâu dưới trần `-10%` FTMO) |
| Rolling Pass Rate | Tham khảo | **`>= 90.0%`** |
| Stress Spread 1.5x | Tham khảo | **`PF >= 1.25`** & có lãi |
| Monte Carlo 1,000 Ruin | Tham khảo | **`< 1.0%`** |

## 3. Hai Mẫu Đóng Gói ZIP Tự Động Của Hệ Thống
- **Blueprint A (Kiểm định 1 chiến lược từ Video/PDF/Ảnh):**
  - `00_<Name>_Audit_Report.html` (Dark-theme, kết luận thẳng, bảng Bản Gốc vs Bản Nâng Cấp, SVG equity curve, bảng tháng)
  - `01_MQL5_EA/` (Bot `.mq5` Parity 1:1)
  - `02_Chart_Scripts/` (Pine v5 / The Free Chart JS nếu cần)
  - `03_Python_Lab_And_Logs/` (Python M1-Exact + CSV nhật ký lệnh để diff MT5)
  - `HUONG_DAN_CAI_DAT_VA_PARITY.txt`
- **Blueprint B (Danh mục Đa Bot / Tách Riêng Trade Quỹ):**
  - `00_PROP_FIRM_DASHBOARD_REPORT.html` (Tương tác 1 chạm: bấm nút sắp xếp Pass nhanh nhất / nhiều lần nhất / an toàn nhất / PF / OOS + lọc cặp/bộ/không trùng)
  - `01_ALLSTAR_DEDUP_RECOMMENDED/` (Các gói tinh tuyển chỉnh sẵn Risk danh mục trong `.mq5`)
  - Các thư mục bot theo từng họ + `CSVs & Guides` (loại sạch bot Personal/Collector nếu là gói Quỹ riêng).
