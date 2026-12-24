# 03. KINH THÁNH LẬP TRÌNH MQL5 EA & PARITY BRIDGE 1:1

Mọi bot `.mq5` tạo mới hoặc nâng cấp trong workspace này phải tuân thủ đúng kiến trúc 2 lớp này để chạy trên **MT5 Strategy Tester / Live y chang 98–99% báo cáo Python / Pine / JS**.

---

## 1. Bảng 7 Lỗi Kinh Điển Gây Lệch MT5 ↔ Python & Cách Vá Bắt Buộc

| # | Lỗi hay gặp | Nguyên nhân làm sai lệnh | Cách vá chuẩn 1:1 (Xem code mẫu trong `references/parity-formulas.md`) |
| :-: | :--- | :--- | :--- |
| 1 | **Lệch ATR, SL & ZigZag** | `iATR()` mặc định của MT5 tính **SMA**, còn Python/Pine/JS tính **Wilder RMA** | CẤM gọi `iATR()`. Tự tính bằng `ComputeWilderATR()` trên mảng `ArraySetAsSeries(..., false)` + warmup >= 260 nến. |
| 2 | **Lệch Pivot khi 2 nến bằng giá** | Điều kiện so sánh bên trái và bên phải không khớp | Dùng `CheckCausalPivot()`: bên trái loại nếu `>=` (high) / `<=` (low); bên phải loại nếu `>` / `<`; xác nhận tại `p + L`. |
| 3 | **Lookahead khung lớn (H4/D1)** | Đọc `CopyRates` index `0` của H4/D1 (đọc nến chưa đóng!) | Dùng `FindClosedHtfIndex()` tìm nến HTF mới nhất thỏa `htfTime + htfSec <= chartCloseTime`. |
| 4 | **Lệch giờ phiên NY khi đổi mùa** | Dùng `TimeCurrent()` (server sàn nhảy GMT+2 <-> GMT+3) | Tính qua `TimeGMT()` (live) hoặc `GetBrokerGmtOffsetSec()` (Tester) kết hợp `IsUsDstUtc()` (CN thứ 2 tháng 3 `07:00 UTC` → CN đầu tháng 11 `06:00 UTC`). |
| 5 | **Lỗi `Invalid Volume` khi chốt 50%** | Lệnh `0.01 lot` không thể chia đôi thành `0.005` | Bắt buộc có **MinLot Fallback**: nếu `halfVol < minVol || remVol < minVol`, bỏ qua cắt 50% và kéo thẳng SL về BE. |
| 6 | **Guard che giấu lỗi logic lúc test** | Max Spread / Daily DD chặn lệnh âm thầm | Mọi live blocker nằm sau `if(InpParityCheckMode) return false;` để test logic sạch 100%. |
| 7 | **Tester chạy chậm rùa** | Vẽ bảng Dashboard lên chart ở mỗi tick khi tắt Visual Mode | Đầu `DrawDashboard()` kiểm tra `if(MQLInfoInteger(MQL_TESTER) && !MQLInfoInteger(MQL_VISUAL_MODE)) return;`. |

---

## 2. Cấu Trúc 5 Nhóm Inputs Chuẩn Của Mọi Bot MQL5
Tham khảo mã nguồn hoàn chỉnh tại `templates/MQL5_Parity_1to1_Master_Template.mq5`:

1. **Nhóm 1 — Bot & Exit Config:**
   - `InpMagicNumber` (duy nhất — cấp mới từ `92001+`).
   - Bot Solo **KHÔNG** hiện 30 ô tick gây rối; Bot Combo chỉ hiện đúng các setup thành phần của nó.
   - `InpExitMode`: `EXIT_FULL_25R`, `EXIT_AUTOBE_30R`, `EXIT_PART50_25R`, `EXIT_TRAIL_EMA20`, `EXIT_FIB_1618`.
   - `InpCooldownBars`, `InpMaxHoldBars`, `InpPivotLen`.
2. **Nhóm 2 — Capital & Lot Sizing:**
   - `InpSizingMode` (`SIZING_RISK_PCT` / `SIZING_FIXED_LOT`), `InpRiskPercent`, `InpFixedLot`, `InpBaseCapitalSrc` (`Equity`/`Balance`).
   - **`InpUseCustomCapital = false`** (mặc định tắt), `InpCustomCapMode` (`ALLOC_FIXED_USD` / `ALLOC_PCT_OF_ACCOUNT`), `InpAllocatedCapUSD` (`2000` / `20000`), `InpAllocatedCapPct` (`20.0`), `InpMaxAllocatedUSD`, `InpDdOnAllocatedCap`.
3. **Nhóm 3 — Auto-OFF Regime Guard (Đặt sẵn đúng theo cấu hình báo cáo):**
   - Phiên NY (`Asia`, `London`, `NY AM`, `NY PM`, `Off`), Thứ (`T2–T6`), `InpAvoidRollover = true` (`16:50–18:10 NY`).
   - Biến động (`InpEnableVolRegime = true`, `InpMinVolRatio = 0.55`, `InpMaxVolRatio = 2.50` dựa trên `Wilder_ATR(14)/SMA(ATR,100)`).
   - `InpEnableSpreadFlt = true`, `InpMaxSpreadUnits`, `InpSlippagePoints = 30`.
4. **Nhóm 4 — Prop Firm & Portfolio Guard:**
   - `InpEnableDailyGuard = true` (`2.0–2.8%`), `InpEnableTotalDdGrd = true` (`5.0–6.5%`), `InpEnableLossStreak`, `InpMaxLossStreak`, `InpStreakPauseHrs`.
   - **`InpEnablePortGuard = false`** (tắt mặc định để test đơn), `InpPortfolioTag`, `InpPortMaxTradesSym`, `InpPortMaxRiskPct`, `InpPortBlockSameBar`.
5. **Nhóm 5 — Parity Bridge & Dashboard:**
   - `InpParityCheckMode = false`, `InpExportParityCsv = false`, `InpAutoBrokerGmt = true`, `InpManualBrokerGmt = 2`, `InpShowPanel = true`.

---

## 3. Quy Trình Kiểm Chứng 3 Bước Bắt Buộc Trên MT5 Trước Khi Live
1. **Bước 1 — Logic Parity Check:** Trong Strategy Tester đặt `InpParityCheckMode = true`, `InpExportParityCsv = true`, `InpManualBrokerGmt = 2` (sàn Vantage/ICMarkets/FTMO). Chạy đúng ngày báo cáo Python → mở `MQL5/Files/<Bot>_ParityLog.csv` đối chiếu 20–30 lệnh cuối với CSV log của Python.
2. **Bước 2 — Real-Tick Reality Check:** Đưa cả 2 cờ về `false` → chạy chế độ **`Every tick based on real ticks`** + **`Random delay`**.
3. **Bước 3 — Ground Truth Rule:** Lấy kết quả Real-Tick trên đúng sàn MT5 dự định chạy làm quyết định cuối cùng trước khi gắn Demo / Thi Quỹ.
