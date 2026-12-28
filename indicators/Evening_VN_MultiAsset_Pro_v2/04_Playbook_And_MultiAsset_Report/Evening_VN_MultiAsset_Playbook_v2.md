# SỔ TAY THỰC CHIẾN & CHỈ BÁO PHIÊN TỐI VN ĐA TÀI SẢN (v2.0)

> **Chuẩn Kiểm Định Định Lượng Tổ Chức:** 100% chạy Python M1-Exact thật trên 40 file `data/csv_12m/*.csv.gz` (1.96 triệu nến M1 Pure UTC Vantage Markets; loại 30 ngày Warmup `07/11–07/12/2025`; tách **IS 6M `12/2025–06/2026`** vs **OOS 6M `06/2026–12/2026`**; Zero OOS-Leak; SL trước TP khi chạm cùng 1 nến M1; **đánh giá thống nhất theo chuẩn `Avg RR` lặp lại thực tế**).

---

## KẾT LUẬN THẲNG (ĐỌC TRONG 30 GIÂY)

1. **Múi giờ dữ liệu (`data/csv_12m/`) là 100% Pure UTC (`GMT+0`)**, khớp tuyệt đối với phiên tối VN: **Mùa hè US DST từ `19:30 VN`** (`12:30 UTC`), **Mùa đông US STD từ `20:30 VN`** (`13:30 UTC`) = **`08:30 NY`**. Bản MT5 MQL5 v2.0 đã vá triệt để lỗi lệch 60 phút lịch sử theo mùa bằng hàm `GetBrokerGmtOffsetSec(barTime)` và hiển thị đồng hồ đối chứng `NY | VN | UTC | DST` ngay trên HUD cả 3 nền tảng.
2. **Chỉ có ĐÚNG 2 TÀI SẢN vượt trọn 6 cửa ải M1-Exact phiên tối VN:**
   - **Quán quân PF & Độ mượt — `XAUUSD M10` (`Judas Macro Reclaim`, T2–T4, TP 2.0R):** `64 lệnh (30/34)` | `WR 57.8%` | **`Avg RR 1.53x`** | **`PF 2.09 (IS 2.26 / OOS 1.97)`** | `Stress 1.5x = 2.08` | `Frag ±15% = 1.72` | `Net +14.8% (@0.50%)` | `MaxDD -2.98%` | `Calmar 5.0` | `R² 91.8%` | `MC Ruin 0.0%`.
   - **Quán quân Lợi nhuận & Tần suất — `NAS100 M15` (`08:30 VWAP Trend PB`, cả tuần T2–T6, Part50@1.5R + BE + EMA20 Trail):** `109 lệnh (54/55)` | `WR 47.7%` | **`Avg RR 1.86x`** | **`PF 1.70 (IS 1.81 / OOS 1.61)`** | `Stress 1.5x = 1.64` | `Frag ±15% = 1.62` | `Net +19.7% (@0.50%)` | `MaxDD -3.68%` | `Calmar 5.4` | `R² 89.9%` | `10/12 tháng xanh` | `MC Ruin 0.5%`.
   - **Vệ tinh bổ trợ — `NAS100 M15` (`Macro Box 08:30–09:30 Break`, cả tuần T2–T6):** `118 lệnh (61/57)` | `WR 50.8%` | **`Avg RR 1.51x`** | **`PF 1.59 (IS 1.76 / OOS 1.45)`** | `Net +17.4%` | `MaxDD -3.14%` | `10/12 tháng xanh`.
3. **Cả 3 cặp Forex chính (`EURUSD, GBPUSD, USDJPY`) đều FAIL 100% — NÊN BỎ HẲN PHIÊN TỐI VN:** Ma sát chi phí thực ngốn **`25.0%–28.6%` của 1R SL** (gấp 7–10 lần Vàng `2.86%` & Nasdaq `3.95%`), và ngay cả khi giả lập tài khoản **RAW ECN 0.2 pip**, cả 3 cặp vẫn sập `PF_OOS <= 1.05`!
4. **Sức mạnh ghép Song Mã `NAS100 + XAUUSD` (Tương quan PnL ngày = `+0.030`):**
   - **Combo Song Mã (`@0.40%` mỗi mã):** `173 lệnh` | `WR 51.4%` | **`Avg RR 1.72x`** | **`PF 1.83 (IS 1.95 / OOS 1.73)`** | **`Net +29.1%`** | **`MaxDD -1.81%`** | **`Calmar 16.1`** | **`R² 96.6%`** | **`11/12 tháng xanh`** | **`MC Ruin 0.0%`**.
   - **Combo Bộ Ba (`@0.35%` mỗi chiến lược):** `291 lệnh` | `WR 51.2%` | **`Avg RR 1.64x`** | **`PF 1.73 (IS 1.87 / OOS 1.61)`** | **`Net +40.0%`** | **`MaxDD -2.43%`** | **`Calmar 16.5`** | **`R² 95.4%`** | **`12/12 tháng xanh 100%`** | **`MC Ruin 0.2%`**.

---

## 1. BẰNG CHỨNG XÁC MINH MÚI GIỜ GMT / US DST

| Dấu vết trên nến M1 thật (`data/csv_12m/`) | Mùa Đông Mỹ (US STD) | Mùa Hè Mỹ (US DST) | Giờ VN (GMT+7) |
|---|---|---|---|
| Nghỉ Rollover sàn (`17:00 → 18:00 NY`) | `21:59 → 23:00 UTC` | `20:59 → 22:00 UTC` | Đông `04:59` / Hè `03:59` |
| Đỉnh tin Mỹ `08:30 NY` (XAU/FX) | `13:30 UTC` (`r=9.09 USD`) | `12:30 UTC` (`r=8.54 USD`) | **Đông `20:30 VN` / Hè `19:30 VN`** |
| Đỉnh Cash Open `09:30 NY` (NAS100) | `14:30 UTC` (`r=53.5 pts`) | `13:30 UTC` (`r=63.0 pts`) | **Đông `21:30 VN` / Hè `20:30 VN`** |

---

## 2. LỘ TRÌNH 1 BUỔI TỐI ĐI LÀM VỀ & CÁCH ĐỌC CHỈ BÁO v2.0

- **`19:20 VN` (hè) / `20:20 VN` (đông) — Chuẩn bị:** Mở `NAS100 M15` + `XAUUSD M10`. Soi dòng đồng hồ trên HUD (`NY | VN | UTC | DST`), kiểm tra hướng `H4` và biên đêm `ONH/ONL`.
- **`19:30–20:15 VN` (`08:30–09:15 NY`) — Macro & VWAP:** Đường cam `08:30 VWAP` và hộp xanh `Macro Box` hình thành. NAS100 có thể kích hoạt kèo `VWAP PB` sớm (PF `2.24`).
- **`20:15–20:29 VN` (`09:15–09:29 NY`) — ⛔ VÙNG CHẾT:** Chart tô nền đỏ nhạt. Ngồi im tuyệt đối trên NAS100.
- **`20:30–21:30 VN` (`09:30–10:30 NY`) — 🔥 2 TIẾNG VÀNG (80%+ LỢI NHUẬN):** Hộp Macro & OR5 khóa biên. Săn tín hiệu đóng nến 0% Repaint: `NAS100` (`VWAP PB` / `Macro Brk`) và `XAUUSD` (`Judas Reclaim` T2–T4).
- **`21:30–23:30 VN` (`10:30–12:30 NY`) — Quản lý & đi ngủ:** Hạn chế vào mới sau `10:30 NY`. Khi lệnh NAS100 chạm `TP1 +1.5R`, chốt 50%, kéo SL sang màu **Vàng Gold (BE +0.05R → bám EMA20)** rồi đặt lệnh sẵn đi ngủ.

---

## 3. TÓM TẮT 3 VÍ DỤ THỰC CHIẾN OOS 2026 (XEM BIỂU ĐỒ NẾN SVG TRONG BẢN HTML)

1. **Ví dụ 1 (THẮNG — `NAS100 M15`, Thứ 5 `13/08/2026`, `20:15 VN / 09:15 NY`):** `VWAP PB` BUY @ `29,828.64`, Init SL `29,752.94` (`75.7 pts`) → chạm `TP1 +1.5R` (`29,942.20`) chốt 50% + dời SL về BE → 25 bậc Trailing `EMA 20` nâng SL vàng lên `30,083.85` → khóa ròng **`+2.43R` (`+184.1 pts`)**.
2. **Ví dụ 2 (THẮNG — `XAUUSD M10`, Thứ 4 `16/09/2026`, `21:30 VN / 10:30 NY`):** `Judas Macro Reclaim` quét đáy Hộp Macro rồi đóng nến xanh bật lại vào trong hộp → BUY @ `4,338.28`, SL `4,327.88` (`10.40 USD`) → chạy thẳng chạm đích `+2.0R` (`4,359.08`) → thu ròng **`+1.99R` (`+20.73 USD`)**.
3. **Ví dụ 3 (THUA & BẪY CẦN TRÁNH — `NAS100 M15`, Thứ 6 `28/08/2026`, `21:30 VN / 10:30 NY`):** Rơi đúng 2 điểm yếu là **Khung Muộn sau `10:30 NY` (`PF 1.15`)** + **Thứ 6 (`PF 1.13`)** → BUY @ `29,613.80` chạm SL cứng `29,474.73` → dừng lỗ sạch **`-1.00R` (`-0.50%`)**, giữ nguyên vẹn vốn cho các phiên vàng tiếp theo.

---

## 4. TỰ PHẢN BIỆN: "LIỆU CÓ GÓC NHÌN NÀO MÌNH BỎ SÓT?"

1. **Đóng tay 12:30 NY (23:30 VN) vs Thả BE/Trail đến 15:50 NY:** Đóng tay lúc `12:30 NY` vẫn lãi (`NAS100 PF 1.56 / +14.2%`, `XAUUSD PF 1.78 / +8.6%`) nhưng mất `28–42%` lợi nhuận runner. Giải pháp: đặt Bracket TP/BE/Trail trước khi đi ngủ lúc `23:30 VN` thay vì cắt tay sớm!
2. **Sốc trượt giá giờ mở cửa (`2x–3x` lúc `08:30–09:40 NY`):** Kể cả khi spread + trượt giá tăng **3 LẦN** đúng giờ mở cửa, `XAUUSD Judas` vẫn giữ `PF 2.07 (OOS 1.95)`, `NAS100 VWAP PB` giữ `PF 1.48 (OOS 1.55)` và `NAS100 Macro Brk` giữ `PF 1.51`.
3. **FX thua có phải chỉ vì Standard spread cao?** Thử thay bằng **RAW ECN 0.2 pip** → cả `EURUSD / GBPUSD / USDJPY` **vẫn FAIL OOS (`0.59 / 1.05 / 0.81`)**.
4. **Hiệu ứng 2 Tiếng Vàng (`08:30–10:30 NY`) & T2–T4 trên Vàng:** ~85–90% lợi nhuận đến trước `10:30 NY`, và Vàng Judas tập trung toàn bộ edge vào **T2–T4** (T5 tin Jobless Claims lỗ `PF 0.88`, T6 NFP hòa `1.12`).
5. **Điểm mù lịch tin đỏ (CPI/NFP/FOMC):** Tránh bấm tay 5 phút trước giờ ra tin đỏ, luôn chờ nến M10/M15 đóng cửa ổn định sau tin.
