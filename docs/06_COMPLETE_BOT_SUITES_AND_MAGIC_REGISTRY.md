# 06. SỔ CÁI TOÀN BỘ BOT, MAGIC NUMBER & CẢNH BÁO TRÙNG LỆNH

Tài liệu tra cứu chính xác 100% toàn bộ các bot đang có sẵn trong thư mục `bots/` của workspace này.
> **Quy tắc cấp Magic Number mới (Cập nhật Martin Luk P3 Quantum Upgrade — 2026-12-26):**
> - Bot thế hệ cũ (v4.2 / v8 / v8.5 / Master MM): `261515–273091` và `81001–91014`.
> - **Bộ V6 Zero-Leak Parity 1:1:** `92001–92010` (`bots/V6_Upgraded_And_NewAlpha_92001/` & `V6_PropFirm_ZeroLeak_Suite_MT5.zip`).
> - **Bộ V7 All-Weather Smooth & Martin Luk Convexity Parity 1:1:** `92011–92022` (`bots/V7_AllWeather_And_Convexity_92011/` & `V7_AllWeather_And_Convexity_MT5.zip`).
> - **Bộ Martin Luk 3-Way Study Parity 1:1 (Chỉ 7 Ảnh vs Chỉ Video 1 vs Kết Hợp):** `92023–92038` (`bots/MartinLuk_3Way_Study_92023/` & `MartinLuk_3Way_Suite_MT5.zip`).
> - **Bộ Martin Luk P3 Quantum Upgrade Parity 1:1 (Stage-2 VCP + Qullamaggie Flag + Adaptive ER20 + Zero-Risk Pyramid 2X):** `92039–92047` (`bots/MartinLuk_P3_Upgrade_92039/` & `MartinLuk_P3_AllCombos_ReadyToRun_MT5.zip`). *(Kèm chỉ báo vùng giá NAS100 phiên tối VN không mũi tên tại `indicators/NAS100_Evening_VN_Zones/` & `NAS100_Evening_Zones_Indicator_And_Playbook.zip`)*.
> - Mọi bot **tạo mới tiếp theo trong Antigravity** bắt đầu cấp từ **`92048` trở lên** để bảo đảm 0% trùng lặp.

---

## 0D. TỔNG KIỂM ĐỊNH RED-TEAM & GIA CỐ PRODUCTION 47 BOT (`92001` – `92047`) — CẬP NHẬT 2027-01-01

> **Phạm vi:** Rà soát 100% mã nguồn `.mq5` + 47 file `TradeLog_12M.csv` của cả 4 thế hệ (`V6 92001–92010`, `V7 92011–92022`, `Martin Luk 3-Way 92023–92038`, `Martin Luk P3 92039–92047`) trên 1 thước đo thống nhất M1-Exact 12M (Warmup 30d loại sạch, IS 6M vs OOS 6M, `Fragility ±15%`, `Stress 1.5x`, `exTop2 / OOSx1`, `MC 1,000`, tương quan 47×47 = `1,081` cặp, **Swap + Triple-Swap Thứ 4**, và cổng tự động `tools/audit_all_zips.py`, chuẩn **`Avg RR`**). Xem chi tiết tại `docs/REDTEAM_AUDIT_47_BOTS_92001_92047.md` & `docs/PRE_LIVE_ZERO_COST_TEST_CHECKLIST.md`.

### 0D.1. Tóm Tắt Phát Hiện & Hành Động Khắc Phục Đã Đóng Gói 100% Vào 4 File ZIP MT5
1. **Gia cố Live MT5 (47/47 bot + 6 lõi V6 NextGen16 + `BangFx_Telemetry_Bridge.mq5` v1.1):**
   - **Vá Live GMT/US-DST cuối tuần:** `GetBrokerGmtOffsetSec(barServerTime)` kiểm tra `|diff| > 14h` + đánh giá `IsUsDstUtc(barServerTime - 2h)` từng nến (đã đồng bộ lại **100% vào cả 4 file ZIP MT5** thay thế toàn bộ 295 file ZIP cũ trước 28/12).
   - **Vá lỗi Live Filling Mode (`Error 10030`):** Bổ sung `g_Trade.SetTypeFillingBySymbol(_Symbol)` trong `OnInit()` và `req.type_filling = ResolveFillingMode(_Symbol)` trước mọi lệnh `OrderCheck(req, chk)`.
   - **Vá Sizing đa tiền tệ & Hậu tố sàn:** Nâng cấp `CalcRiskLot()` dùng `SYMBOL_TRADE_TICK_VALUE_LOSS` (fallback `SYMBOL_TRADE_TICK_VALUE`) và mở rộng `DetectUnitSize()` hỗ trợ thêm `NDX / TECH100 / NQ` (bên cạnh `XAU / GOLD / NAS / US100 / USTEC`).
   - **Chống mất Daily DD khi reboot VPS:** Lưu `g_PeakEquity` và `g_DayStartEquity` vào GlobalVariable theo tài khoản.
2. **Loại sạch `92015` (`V7_A5 GBPUSD M30` — `FAIL_BLACKLIST`, `OOSx1 PF = 1.09 < 1.15`):** Đã gỡ khỏi **100% các thư mục Combo Quỹ** trong `V7_AllWeather_And_Convexity_MT5.zip`, `MartinLuk_3Way_Suite_MT5.zip` và `MartinLuk_P3_AllCombos_ReadyToRun_MT5.zip` — thay đồng bộ bằng **`92013` (`V7_A3 NAS100 M15 Wave3`)** trong `C5 / C6 / C8 / C9-A / C9-B` và loại gọn khỏi `C1 / C1B / C3 / C4 / C7` (0 trùng Magic).
3. **8 Bot `PASS_WARN` (Có Edge Thật, Gắn Cờ Theo Dõi):**
   - `92023` (`ML_B1_01`): **Đã hạ mặc định Solo Risk từ `0.35% → 0.30%`** trong cả mã nguồn `bots/` lẫn file ZIP (`MC < 0.5%`).
   - 7 bot có `OOS Decay > 45%` do IS rất cao (`3.5–5.3`), nhưng OOS vẫn mạnh (`PF_OOS = 1.68 – 2.54`): `92018, 92019, 92021, 92027, 92029, 92031, 92045` → không tăng risk quá mức và chỉ chạy trong danh mục đa dạng hóa.
4. **Tương Quan 47 × 47 (`1,081` cặp chéo):** **`0` cặp `>= 0.85`** và **`0` cặp `>= 0.70`** — hệ sinh thái `92001–92047` sạch trùng lặp 100%.
5. **Phân Loại Chính Xác Intraday vs Swing & Tác Động Swap Thực Tế (bao gồm Triple Swap Thứ 4):**
   - **INTRADAY (`6` bot — đánh được TK Quỹ Standard cấm giữ cuối tuần):** `92006, 92008, 92011, 92016, 92020, 92034` — **đã đóng gói sẵn thành thư mục `12_Combo_INTRADAY_CLEAN_6_PROP_STANDARD_R0.25/`** trong `MartinLuk_P3_AllCombos_ReadyToRun_MT5.zip`.
   - **OVERNIGHT (`1` bot — nên dùng Swap-Free):** `92005`.
   - **SWING / WEEKEND (`40` bot — BẮT BUỘC TK Prop SWING + Swap-Free):** Trên tài khoản không Swap-Free chịu phí 2 chiều kiểu FTMO + Thứ 4 nhân 3, nhóm hao mòn nặng nhất là các bot giữ dài `EURUSD / NAS100` (`92022: -9.7%` lợi nhuận, `92043: -8.4%`, `92036: -6.6%`, `92032: -6.2%`, `92033: -5.8%`; toàn bộ `C9-B` mất `-37.3R / -4.48pp` tuyến tính).
6. **Cổng Kiểm Định Tự Động & Chuẩn Hiển Thị:** `python3 tools/audit_all_zips.py` xác nhận 100% file ZIP tại root đạt `0 iATR()`, `100%` DST + Filling Mode, `0 × 92015` trong Prop Combos, và **`0` từ cấm** (100% chuẩn **`Avg RR`**).

---

## 0C. BỘ MARTIN LUK P3 QUANTUM UPGRADE PARITY 1:1 (MAGIC `92039` – `92047`) & SIÊU FLAGSHIP `C9-A` / `C9-B`

> **Nguồn kiểm định:** Chiến dịch nâng cấp sâu theo tư liệu Martin Luk P3 (`1,120` cấu hình M1-Exact trên 40 file Pure UTC Vantage Markets `data/csv_12m/*.csv.gz`, 5 cặp × 5 TF `M5–H1`; loại Warmup 30d; IS 6M `12/2025–06/2026` vs OOS 6M `06/2026–12/2026`; Zero OOS-Leak; Stress 1.5x; **Fragility chuẩn ±15% `1.49–3.37` & vượt luôn mốc cực đại ±35% `1.31–6.18`**; `exTop2 / OOSx1`; MC 1,000; Swap 1.80x Dual-Leg & Weekend Gap thực tế; chuẩn hiển thị `Avg RR`). **137/137 file `.mq5` trong `MartinLuk_P3_AllCombos_ReadyToRun_MT5.zip` PASS 100% `tools/audit_all_zips.py`**.
> - **Cơ chế nâng cấp đã kiểm chứng PASS vs FAIL:** **PASS** `Zero-Risk Dual-Leg Winner Pyramiding 2X` (trên Trend Leaders XAU/NAS, đẩy `Avg RR` lên `9.34x`), `Adaptive 2-Engine ER20 Switcher`, `Minervini Stage-2 VCP`, `Qullamaggie Flag`, và `Portfolio-Level Causal DD Throttle` (`InpEnableDdThrottle`). **FAIL (đã loại sạch):** `Single-Bot Progressive Exposure` (`0/11`), `Cross-Asset D1 RS Filter` (`3/9`), `P3_M5_EP_TightFlag` (rớt cả ở `±15%`), và 3 cặp FX Majors (`EURUSD/GBPUSD/USDJPY` = `0/660`).
> - **Yêu cầu tài khoản Swing + Swap-Free:** Các bot giữ lệnh theo `D1EMA9` & `PYRAMID_2X` (`92039, 92043, 92045, 92046`) có lệnh runner qua cuối tuần (`Worst Weekend Gap -7.87R` đến `-8.78R`) → **BẮT BUỘC dùng TK Swing + Swap-Free**, tách bạch tuyệt đối 3 bot Cá Nhân (`92045–92047`) khỏi TK Quỹ.

### 0C.1. Sổ Cái 9 Bot Martin Luk P3 Quantum Upgrade (`bots/MartinLuk_P3_Upgrade_92039/`)

| Magic | Bot ID | Phân Loại | Cặp / TF | Kiến Trúc Setup & Exit (RE / Pyr2X) | Risk Solo | Lệnh (Pyr) | WR / **Avg RR** | PF (IS / OOS) | Stress 1.5x / **±15%** (Ref ±35%) | exTop2 / OOSx1 | Net 12M | MaxDD / Calmar / R² | Xanh | MC | Corr C8 / C6 | File `.mq5` |
| :---: | :---: | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `92039` | `P3_PROP_01` | **PROP ELITE** *(Swing)* | **XAUUSD M5** | `P3_M2_Qulla_Staircase_Flag` (`PYRAMID_2X_D1EMA9`) | 0.30% | 52 (13) | 25.0% / **14.00x** | **4.93** (5.44/**3.86**) | 4.97 / **3.37** *(6.18)* | **2.60** / 1.40 | **+51.0%** | **-1.98% / 25.8** / 83.1% | 8/12 | 0.1% | **+0.132** / +0.089 | `01_Prop_Elite/P3_PROP_01_PROP_M92039_XAUUSD_M5_P3_M2_Qulla_Staircase_Flag_PYRAMID_2X_D1EMA9.mq5` |
| `92040` | `P3_PROP_02` | **PROP ELITE** | **NAS100 M10** | `P3_M4_Minervini_Sweep_VCP` (`ML_FIXED_8R`, RE=1) | 0.40% | 34 (0) | 29.4% / **7.94x** | **3.31** (3.97/2.65) | 2.86 / **2.44** *(1.98)* | **2.65 / 1.99** | **+24.4%** | **-2.00% / 12.2 / 96.1%** | 6/12 | **0.0%** | **+0.159** / +0.168 | `01_Prop_Elite/P3_PROP_02_PROP_M92040_NAS100_M10_P3_M4_Minervini_Sweep_VCP_ML_FIXED_8R.mq5` |
| `92041` | `P3_PROP_03` | **PROP ELITE** | **NAS100 M5** | `P3_M1_Minervini_Stage2_VCP` (`PYRAMID_2X_8R`) | 0.18% | 243 (75) | 15.6% / **10.03x** | **1.93** (1.75/**2.12**) | 1.72 / **1.49** *(1.31)* | 1.77 / **1.97** | **+35.7%** | -3.22% / 11.1 / **96.1%** | **10/12** | 0.3% | +0.343 / +0.296 | `01_Prop_Elite/P3_PROP_03_PROP_M92041_NAS100_M5_P3_M1_Minervini_Stage2_VCP_PYRAMID_2X_8R.mq5` |
| `92042` | `P3_PROP_04` | **PROP ELITE** | **XAUUSD M15** | `P3_M3_Adaptive_Regime_Switch` (`PYRAMID_2X_8R`) | 0.22% | 132 (36) | 17.4% / **9.71x** | **2.18** (2.26/**2.12**) | 2.18 / **1.92** *(2.20)* | 1.86 / **1.87** | **+28.6%** | -3.32% / 8.6 / 76.3% | **10/12** | 0.2% | +0.391 / +0.388 | `01_Prop_Elite/P3_PROP_04_PROP_M92042_XAUUSD_M15_P3_M3_Adaptive_Regime_Switch_PYRAMID_2X_8R.mq5` |
| `92043` | `P3_PROP_05` | **PROP ELITE** *(Swing)* | **NAS100 M15** | `P3_M3_Adaptive_Regime_Switch` (`VID1_TRIM_D1EMA9`, RE=1) | 0.22% | 76 (0) | 28.9% / **6.65x** | **2.71** (3.14/2.17) | 2.66 / **2.35** *(1.66)* | 1.62 / 1.43 | **+21.8%** | -3.42% / 6.4 / 89.1% | 7/12 | **0.0%** | **+0.207** / +0.165 | `01_Prop_Elite/P3_PROP_05_PROP_M92043_NAS100_M15_P3_M3_Adaptive_Regime_Switch_VID1_TRIM_D1EMA9.mq5` |
| `92044` | `P3_PROP_06` | **PROP ELITE** | **NAS100 M15** | `P3_M1_Minervini_Stage2_VCP` (`ML_FIXED_8R`, RE=1) | 0.25% | 98 (0) | 20.4% / **7.95x** | **2.04** (1.94/**2.17**) | 2.04 / **1.67** *(1.42)* | 1.83 / **1.93** | **+22.1%** | -3.46% / 6.4 / 91.5% | 9/12 | 0.5% | +0.279 / +0.244 | `01_Prop_Elite/P3_PROP_06_PROP_M92044_NAS100_M15_P3_M1_Minervini_Stage2_VCP_ML_FIXED_8R.mq5` |
| `92045` | `P3_PERS_01` | **PERSONAL** *(Swing)* | **XAUUSD M5** | `P3_M3_Adaptive_Regime_Switch` (`PYRAMID_2X_D1EMA9`) | 0.25% | 162 (45) | 21.0% / **10.61x** | **3.04** (4.18/1.91) | 3.01 / **2.83** *(2.79)* | 2.34 / 1.23 | **+76.0%** | -5.50% / **13.8** / 56.9% | 8/12 | 4.2% | +0.340 / +0.336 | `02_Personal_Growth/P3_PERS_01_PERS_M92045_XAUUSD_M5_P3_M3_Adaptive_Regime_Switch_PYRAMID_2X_D1EMA9.mq5` |
| `92046` | `P3_PERS_02` | **PERSONAL** *(Swing)* | **XAUUSD M10** | `P3_M3_Adaptive_Regime_Switch` (`PYRAMID_2X_D1EMA9`) | 0.30% | 104 (32) | 25.0% / **10.03x** | **3.48** (3.58/**3.37**) | 3.39 / **3.23** *(3.16)* | 1.59 / 1.47 | **+64.6%** | -5.29% / **12.2** / 65.3% | 7/12 | 7.8% | +0.289 / +0.286 | `02_Personal_Growth/P3_PERS_02_PERS_M92046_XAUUSD_M10_P3_M3_Adaptive_Regime_Switch_PYRAMID_2X_D1EMA9.mq5` |
| `92047` | `P3_PERS_03` | **PERSONAL** | **XAUUSD H1** | `P3_M3_Adaptive_Regime_Switch` (`SLIDE_RUNNER_EMA20`, RE=1) | 0.45% | 89 (0) | 40.4% / **3.21x** | **2.18** (2.60/1.86) | 2.17 / **1.98** *(2.44)* | 1.69 / 1.38 | **+31.4%** | -5.41% / 5.8 / 73.5% | 7/12 | 1.1% | +0.471 / +0.467 | `02_Personal_Growth/P3_PERS_03_PERS_M92047_XAUUSD_H1_P3_M3_Adaptive_Regime_Switch_SLIDE_RUNNER_EMA20.mq5` |

### 0C.2. Sổ Cái Toàn Bộ 11 Danh Mục Combo + Telemetry Bridge Trong `MartinLuk_P3_AllCombos_ReadyToRun_MT5.zip` (Thả Thẳng MT5)

| Thư Mục Trong ZIP (`MartinLuk_P3_AllCombos_ReadyToRun_MT5.zip`) | Thành Phần (0 × `92015` Blacklist) | Risk/Bot & DD Throttle (Khóa Sẵn) | Lệnh | WR / **Avg RR** | PF (IS/OOS) | Lãi Kép (Tuyến Tính) | MaxDD / WDay | Calmar / R² | Xanh | FTMO Roll (+10%/Med) | MC Ruin | Khuyến Nghị |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`11_Combo_C9_B_C8_PLUS_P3_22_R0.12/`** *(FLAGSHIP SỐ 1)* | **C8 Clean (19 bot, thay `92015→92013`)** + **3 Vệ tinh P3** (`92039, 92040, 92043`) | **0.12%** (OFF) | 2,116 | 36.8% / **3.19x** | **2.41** (2.63/2.21) | **+475.4%** (+176.6%) | **-3.33% / -1.45%** | **142.7** / 96.1% | **12/12** | **100%** (16x / 21d) | **0.00%** | **FLAGSHIP QUỸ SWING SỐ 1** |
| **`10_Combo_C9_A_C6_PLUS_P3_19_R0.14/`** | **C6 Clean (16 bot, thay `92015→92013`)** + **3 Vệ tinh P3** (`92039, 92040, 92043`) | **0.14%** (OFF) | 1,815 | 36.2% / **3.11x** | **2.40** (2.60/2.23) | **+433.3%** (+169.2%) | **-3.57% / -1.55%** | **121.3** / 95.9% | **12/12** | **100%** (15x / 22d) | **0.00%** | **Thay thế C8 (19 bot mượt hơn)** |
| **`12_Combo_INTRADAY_CLEAN_6_PROP_STANDARD_R0.25/`** *(MỚI)* | 6 Bot Thuần Intraday (`92006, 92008, 92011, 92016, 92020, 92034`) | **0.25%** (OFF) | 986 | 38.4% / **2.75x** | **1.89** (2.05/1.75) | *(Xem Web Desk Live)* | **-3.1% / -1.4%** | **>40** / 97%+ | **12/12** | **100%** | **0.00%** | **TK QUỸ STANDARD CẤM QUA TUẦN** |
| **`03_Combo_NEW_P3_PROP_SAFE_R0.14/`** | 6 Bot P3 Prop (`92039–92044`) | **0.14%** (OFF) | 635 | 19.8% / **9.34x** | **2.39** (2.51/2.25) | **+149.8%** (+93.2%) | **-4.04% / -1.55%** | 37.0 / **97.4%** | 11/12 | **100%** (8x / 39d) | **0.00%** | TK Quỹ Live P3 thuần |
| **`04_Combo_NEW_P3_PROP_ELITE_R0.16/`** | 6 Bot P3 Prop (`92039–92044`) | **0.16%** (OFF) | 635 | 19.8% / **9.34x** | **2.39** (2.51/2.25) | **+183.9%** (+106.5%) | -4.61% / -1.77% | 39.9 / **97.2%** | 11/12 | **100%** (9x / 34d) | **0.00%** | Bộ P3 Prop chuẩn |
| **`05_Combo_NEW_P3_PROP_FASTPASS_R0.22/`** | 6 Bot P3 Prop (`92039–92044`) | **0.22%** (**Throttle -2.2%**) | 635 | 19.8% / **9.34x** | **2.39** (2.51/2.25) | **+228.3%** *(Fixed +315.5%)* | **-4.32%** *(Fixed -6.28%)* | **52.8** *(Fixed 50.2)* | 11/12 | **100%** (13x / 28d) | **0.70%** | Thi Quỹ FastPass P3 |
| **`06_Combo_NEW_P3_PERSONAL_BAL_R0.22/`** | Trọn 9 Bot P3 (`92039–92047`) | **0.22%** (**Throttle -3.5%**) | 990 | 22.4% / **8.62x** | **2.59** (2.90/2.27) | **+772.7%** *(~8.7x; Lin +252.5%)* | **-6.75%** *(cứu -3.36pp)* | **114.5** *(OOS +129.2%)* | **12/12** | *(Chỉ TK Cá Nhân)* | 1.60% | **TK Cá Nhân Tăng Trưởng Số 1** |
| **`07_Combo_NEW_P3_PERSONAL_TURBO_R0.30/`** | Trọn 9 Bot P3 (`92039–92047`) | **0.30%** (**Throttle -4.5%**) | 990 | 22.4% / **8.62x** | **2.59** (2.90/2.27) | **+1,703.2%** *(Lin +344.4%)* | **-9.10%** *(cứu -4.45pp)* | **187.2** *(OOS +196.9%)* | **12/12** | *(Chỉ TK Cá Nhân)* | 15.50% | **TK Cá Nhân Turbo (Chú ý MaxLot)** |
| `02_Combo_OLD_ML_MASTER_9_PROP_R0.18/` | 9 Bot ML cũ (`92023–25,29–34`) | **0.18%** | 869 | 28.9% / 5.64x | 2.33 (2.51/2.13) | +322.7% (+146.8%) | -4.08% / -1.81% | 79.1 / 98.1% | 12/12 | 100% (12x / 22d) | 0.00% | Benchmark ML cũ (100% PASS ±15%) |
| `08_Combo_BENCH_C6_16_R0.16/` | 16 Bot C6 Clean *(thay `92015→92013`)* | **0.16%** | 1,653 | 37.0% / 2.67x | 2.22 (2.29/2.17) | +326.8% (+146.3%) | -3.31% / -1.77% | 98.9 / 94.8% | 12/12 | 100% (13x / 25d) | 0.00% | Benchmark C6 cổ điển sạch |
| `09_Combo_BENCH_C8_19_R0.14/` | 19 Bot C8 Clean *(thay `92015→92013`)* | **0.14%** | 1,954 | 37.6% / 2.83x | 2.27 (2.40/2.16) | +413.2% (+164.9%) | -3.45% / -1.55% | 119.7 / 95.2% | 12/12 | 100% (14x / 21d) | 0.00% | Benchmark C8 cổ điển sạch |
| **`13_Telemetry_Bridge_VPS_Cloudflare/`** | `BangFx_Telemetry_Bridge.mq5` (v1.1) + `HUONG_DAN_CAI_DAT_BRIDGE_VPS.md` | *(Passive Monitor)* | — | — | — | — | — | — | — | — | — | **Gắn 1 chart duy nhất đẩy dữ liệu Web Live** |

---

## 0B. BỘ MARTIN LUK 3-WAY STUDY PARITY 1:1 (MAGIC `92023` – `92038`) & `C8_ULTIMATE_19`

> **Nguồn kiểm định:** Chiến dịch đối chứng tách biệt hoàn toàn 3 nguồn tư liệu Martin Luk (`1,951` cấu hình M1-Exact trên 40 file Pure UTC Vantage Markets `data/csv_12m/*.csv.gz`, 5 cặp × 5 TF `M5–H1`; loại Warmup 30 ngày đầu; IS 6M `12/2025–06/2026` vs OOS 6M `06/2026–12/2026`; Zero OOS-Leak; Stress 1.5x; Fragility ±15%; chống ăn may `exTop2 / OOSx1`; MC 1,000 vòng; kiểm định **Swap & Weekend Gap** thực tế trên M1). **16/16 file `.mq5` PASS Static Parity Audit (0 `iATR()`)**.
> - **Lưu ý tài sản (Zero-Illusion):** Edge cực mạnh trên `XAUUSD` (10 bot) và `NAS100` (5 bot); **`GBPUSD` 0% PASS**, **`USDJPY` 0% PASS**, **`EURUSD` 0% trên Bản 1 & 2** và chỉ sống 1 bot duy nhất ở **Bản 3 Kết Hợp (`92038`)**.
> - **Lưu ý TK Swing & Swap-Free:** 5 bot giữ lệnh dài ngày theo `VID1_TRIM_D1EMA9` (`92030, 92031, 92033, 92036, 92037`) có `10.1%–28.6%` lệnh runner giữ qua cuối tuần (`Max 4.8–12.9 ngày`) → **BẮT BUỘC dùng tài khoản Prop SWING (cho phép giữ cuối tuần)** và **khuyến nghị Swap-Free** (đặc biệt `NAS100` `92033, 92036` tiết kiệm `2.4–5.5pp/năm`).

### 0B.1. Sổ Cái 16 Bot Martin Luk 3-Way Parity 1:1 (`bots/MartinLuk_3Way_Study_92023/`)

| Magic | Bot ID | Bản Nguồn | Phân Loại | Cặp / TF | Setup & Exit (Re-Entry Vid2) | Risk | Lệnh | WR / **Avg RR** | PF (IS / OOS) | Stress 1.5x / ±15% | exTop2 / OOSx1 | Net 12M | MaxDD / Calmar / R² | Xanh | MC | MaxV67 | File `.mq5` |
| :---: | :---: | :---: | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `92023` | `ML_B1_01` | **Bản 1 • 7 Ảnh** | **PROP ELITE** *(PASS_WARN)* | **XAUUSD M30** | `V1_S1_BaseBreak_TightSL` (`ML_FIXED_8R`) | **0.30%** *(đã hạ)* | 60 | 23.3% / 7.96x | **2.42** (1.91/**3.03**) | 2.42 / 2.33 | 2.08 / 2.65 | **+21.5%** | -2.38% / 9.0 / 92.1% | 9/12 | <0.5% | 0.380 | `01_Ban1_ChiAnh_SlidesOnly/01_Prop_Elite/ML_B1_01_PROP_M92023_XAUUSD_M30_V1_S1_BaseBreak_TightSL_ML_FIXED_8R.mq5` |
| `92024` | `ML_B1_02` | **Bản 1 • 7 Ảnh** | **PROP ELITE** | **XAUUSD M10** | `V1_S3_AVWAP_FirstPB` (`ML_FIXED_8R`) | 0.25% | 159 | 19.5% / 7.92x | **1.92** (2.32/1.58) | 1.86 / 1.81 | 1.79 / 1.47 | **+33.6%** | -3.72% / 9.0 / 92.2% | **10/12** | 0.5% | 0.269 | `01_Ban1_ChiAnh_SlidesOnly/01_Prop_Elite/ML_B1_02_PROP_M92024_XAUUSD_M10_V1_S3_AVWAP_FirstPB_ML_FIXED_8R.mq5` |
| `92025` | `ML_B1_03` | **Bản 1 • 7 Ảnh** | **PROP ELITE** | **XAUUSD M15** | `V1_S1_BaseBreak_TightSL` (`ML_FIXED_8R`) | 0.20% | 132 | 18.9% / 7.82x | **1.83** (1.89/1.78) | 1.81 / 1.57 | 1.68 / 1.64 | **+19.1%** | -2.97% / 6.4 / 92.6% | 9/12 | **0.0%** | 0.310 | `01_Ban1_ChiAnh_SlidesOnly/01_Prop_Elite/ML_B1_03_PROP_M92025_XAUUSD_M15_V1_S1_BaseBreak_TightSL_ML_FIXED_8R.mq5` |
| `92026` | `ML_B1_04` | **Bản 1 • 7 Ảnh** | **PROP ELITE** | **XAUUSD M10** | `V1_S2_FirstPB_RisingEMA` (`ML_FIXED_8R`) | 0.25% | 80 | 20.0% / 7.93x | **1.98** (2.27/1.64) | 2.01 / 1.92 | 1.74 / 1.37 | **+16.8%** | -3.23% / 5.2 / 86.6% | 9/12 | 0.2% | 0.338 | `01_Ban1_ChiAnh_SlidesOnly/01_Prop_Elite/ML_B1_04_PROP_M92026_XAUUSD_M10_V1_S2_FirstPB_RisingEMA_ML_FIXED_8R.mq5` |
| `92027` | `ML_B1_05` | **Bản 1 • 7 Ảnh** | PERSONAL | **XAUUSD M30** | `V1_S3_AVWAP_FirstPB` (`SLIDE_RUNNER_EMA20`) | 0.50% | 56 | 41.1% / 4.17x | **2.91** (3.90/1.97) | 2.88 / 3.13 | 2.03 / 1.51 | **+35.7%** | -3.88% / 9.2 / 74.7% | **10/12** | 0.2% | 0.339 | `01_Ban1_ChiAnh_SlidesOnly/02_Personal_Convexity/ML_B1_05_PERS_M92027_XAUUSD_M30_V1_S3_AVWAP_FirstPB_SLIDE_RUNNER_EMA20.mq5` |
| `92028` | `ML_B1_06` | **Bản 1 • 7 Ảnh** | PERSONAL | **NAS100 M10** | `V1_S2_FirstPB_RisingEMA` (`ML_FIXED_8R`) | 0.45% | 80 | 18.8% / 7.93x | **1.83** (2.30/1.40) | 1.66 / 1.72 | 1.59 / 1.17 | **+26.4%** | -7.85% / 3.4 / 67.5% | 9/12 | 12.7% | 0.345 | `01_Ban1_ChiAnh_SlidesOnly/02_Personal_Convexity/ML_B1_06_PERS_M92028_NAS100_M10_V1_S2_FirstPB_RisingEMA_ML_FIXED_8R.mq5` |
| `92029` | `ML_B2_01` | **Bản 2 • Video 1** | **PROP ELITE** | **XAUUSD M15** | `V2_M2_EP_Catalyst_Shakeout` (`ML_FIXED_8R`) | 0.50% | 46 | 30.4% / 7.96x | **3.48** (4.68/2.12) | 3.14 / 1.83 | **2.98** / 1.59 | **+47.3%** | **-2.49% / 19.0** / 92.1% | **10/12** | 0.4% | **0.221** | `02_Ban2_ChiVideo1_Video1Only/01_Prop_Elite/ML_B2_01_PROP_M92029_XAUUSD_M15_V2_M2_EP_Catalyst_Shakeout_ML_FIXED_8R.mq5` |
| `92030` | `ML_B2_02` | **Bản 2 • Video 1** | **PROP ELITE** *(Swing)* | **XAUUSD M5** | `V2_M4_ORL_DeepFlush_EMA50` (`VID1_TRIM_D1EMA9`) | 0.25% | 119 | 26.1% / 6.96x | **2.60** (2.24/**3.21**) | 2.36 / 1.97 | 1.74 / **2.22** | **+38.1%** | -2.88% / 13.2 / 92.2% | 9/12 | 0.3% | 0.444 | `02_Ban2_ChiVideo1_Video1Only/01_Prop_Elite/ML_B2_02_PROP_M92030_XAUUSD_M5_V2_M4_ORL_DeepFlush_EMA50_VID1_TRIM_D1EMA9.mq5` |
| `92031` | `ML_B2_03` | **Bản 2 • Video 1** | **PROP ELITE** *(Swing)* | **XAUUSD M15** | `V2_M4_ORL_DeepFlush_EMA50` (`VID1_TRIM_D1EMA9`) | 0.30% | 63 | 28.6% / 7.84x | **3.44** (4.82/1.86) | **3.44** / 2.74 | 1.83 / 1.43 | **+33.3%** | **-2.21% / 15.1** / 75.1% | 7/12 | 0.3% | 0.277 | `02_Ban2_ChiVideo1_Video1Only/01_Prop_Elite/ML_B2_03_PROP_M92031_XAUUSD_M15_V2_M4_ORL_DeepFlush_EMA50_VID1_TRIM_D1EMA9.mq5` |
| `92032` | `ML_B2_04` | **Bản 2 • Video 1** | **PROP ELITE** | **NAS100 H1** | `V2_M3_ORH_Classic_Qullamaggie` (`ML_FIXED_8R`) | 0.50% | 35 | 28.6% / 6.82x | **2.84** (2.30/**3.75**) | 2.84 / 2.12 | 2.18 / **2.86** | **+24.0%** | -3.46% / 7.0 / 91.1% | 7/12 | 0.5% | 0.311 | `02_Ban2_ChiVideo1_Video1Only/01_Prop_Elite/ML_B2_04_PROP_M92032_NAS100_H1_V2_M3_ORH_Classic_Qullamaggie_ML_FIXED_8R.mq5` |
| `92033` | `ML_B3_01` | **Bản 3 • Kết Hợp** | **PROP ELITE** *(Swing)* | **NAS100 M15** | `V3_C1_Macro_ORL_Shakeout_AVWAP` (`VID1_TRIM_D1EMA9`) | 0.45% | 35 | 37.1% / **8.35x** | **4.93** (5.50/**3.93**) | **4.84 / 4.55** | **2.50** / 2.14 | **+45.0%** | -3.99% / 11.3 / 83.7% | 7/12 | **0.0%** | **0.188** | `03_Ban3_KetHop_Slides_Video1_Video2/01_Prop_Elite/ML_B3_01_PROP_M92033_NAS100_M15_V3_C1_Macro_ORL_Shakeout_AVWAP_VID1_TRIM_D1EMA9.mq5` |
| `92034` | `ML_B3_02` | **Bản 3 • Kết Hợp** | **PROP ELITE** | **NAS100 M5** | `V3_C3_VCP_Macro_ReEntry_Loop` (`SLIDE_EMA20`, **RE=1**) | 0.35% | 220 | 43.2% / 2.32x | **1.76** (1.70/1.84) | 1.55 / 1.55 | 1.62 / 1.68 | **+39.2%** | -4.20% / 9.3 / 87.7% | **10/12** | 0.2% | **0.198** | `03_Ban3_KetHop_Slides_Video1_Video2/01_Prop_Elite/ML_B3_02_PROP_M92034_NAS100_M5_V3_C3_VCP_Macro_ReEntry_Loop_SLIDE_RUNNER_EMA20.mq5` |
| `92035` | `ML_B3_03` | **Bản 3 • Kết Hợp** | **PROP ELITE** | **XAUUSD M15** | `V3_C3_VCP_Macro_ReEntry_Loop` (`ML_FIXED_8R`, **RE=1**) | 0.25% | 85 | 22.4% / 7.93x | **2.28** (2.16/2.40) | 2.28 / 2.11 | 2.04 / 2.16 | **+23.3%** | -4.24% / 5.5 / 82.8% | 8/12 | 0.1% | 0.453 | `03_Ban3_KetHop_Slides_Video1_Video2/01_Prop_Elite/ML_B3_03_PROP_M92035_XAUUSD_M15_V3_C3_VCP_Macro_ReEntry_Loop_ML_FIXED_8R.mq5` |
| `92036` | `ML_B3_04` | **Bản 3 • Kết Hợp** | PERSONAL *(Swing)* | **NAS100 M10** | `V3_C1_Macro_ORL_Shakeout_AVWAP` (`VID1_TRIM_D1EMA9`, **RE=1**) | 0.35% | 72 | 27.8% / 7.10x | **2.73** (2.93/2.43) | 2.73 / 2.62 | 1.48 / 1.26 | **+34.9%** | -7.55% / 4.6 / 80.4% | 8/12 | 2.4% | 0.313 | `03_Ban3_KetHop_Slides_Video1_Video2/02_Personal_Convexity/ML_B3_04_PERS_M92036_NAS100_M10_V3_C1_Macro_ORL_Shakeout_AVWAP_VID1_TRIM_D1EMA9.mq5` |
| `92037` | `ML_B3_05` | **Bản 3 • Kết Hợp** | PERSONAL *(Swing)* | **XAUUSD M15** | `V3_C1_Macro_ORL_Shakeout_AVWAP` (`VID1_TRIM_D1EMA9`, **RE=1**) | 0.40% | 68 | 25.0% / 7.54x | **2.51** (2.49/2.55) | 2.50 / 1.83 | 1.29 / 1.81 | **+33.6%** | -7.95% / 4.2 / 49.3% | 8/12 | 8.0% | 0.445 | `03_Ban3_KetHop_Slides_Video1_Video2/02_Personal_Convexity/ML_B3_05_PERS_M92037_XAUUSD_M15_V3_C1_Macro_ORL_Shakeout_AVWAP_VID1_TRIM_D1EMA9.mq5` |
| `92038` | `ML_B3_06` | **Bản 3 • Kết Hợp** | PERSONAL | **EURUSD M10** | `V3_C1_Macro_ORL_Shakeout_AVWAP` (`ML_FIXED_8R`) | 0.50% | 69 | 20.3% / 6.93x | **1.76** (**1.76/1.76**) | 1.60 / 1.63 | 1.50 / 1.52 | **+24.4%** | -5.40% / 4.5 / 81.7% | **10/12** | 17.6% | **0.168** | `03_Ban3_KetHop_Slides_Video1_Video2/02_Personal_Convexity/ML_B3_06_PERS_M92038_EURUSD_M10_V3_C1_Macro_ORL_Shakeout_AVWAP_ML_FIXED_8R.mq5` |

### 0B.2. Sổ Cái Danh Mục Combo Martin Luk & `C8_ULTIMATE_19` Clean (`MartinLuk_3Way_Suite_MT5.zip`)

| Mã Combo | Thành phần (0 × `92015` Blacklist) | Risk/Bot (Khóa Sẵn) | Lệnh | PF (IS/OOS) | WR / Avg RR | Net 12M | MaxDD / WDay | Calmar | R² | Xanh | +10% / 2-Step | Rolling (Med) | MC Ruin | Khuyến nghị dùng |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`C8_ULTIMATE_19`** *(CLEAN)* | **`C6 Clean 16`** (`92001–10` + `92012,13,17,19,20,22`) + **3 Martin Luk Low-Corr** (`92029, 92033, 92034`) | **0.14%** *(thống nhất)* | 1,465 | **2.46** (2.60/2.32) | 36.4% / 3.57x | **+393.4%** | **-4.74% / -1.13%** | **82.9** | **95.3%** | **12/12** | **15x / 9x** | **100.0%** (**21d**) | **0.00%** | **TK Quỹ SWING (đã thay `92015→92013`)** |
| **`C_ML_ALL3_PROP`** (`Master_9_Prop`) | 9 Bot Prop Martin Luk (`92023,24,25,29,30,31,32,33,34`) | **0.18%** *(thống nhất)* | 869 | **2.33** (2.51/2.13) | 28.9% / 5.64x | **+322.7%** | **-4.08%** / -1.81% | **79.1** | **98.1%** | **12/12** | **12x** | **100.0%** (**22d**) | **0.00%** | **Master Prop Martin Luk Thuần (TK Swing)** |
| **`C_B1_SLIDES_PROP`** | Bản 1 Prop 4 Bot (`92023–92026`) | **0.15%** | 431 | 1.97 (2.12/1.83) | 20.0% / 7.90x | +64.7% | -3.59% / -0.90% | 18.0 | 96.5% | 10/12 | 5x | 98.7% (74d) | **0.00%** | Bản 1 Thuần 7 Ảnh (Prop Safe) |
| **`C_B2_VIDEO1_PROP`** | Bản 2 Prop 4 Bot (`92029–92032`) | **0.25%** | 263 | **2.98** (3.17/2.71) | 27.8% / 7.35x | **+138.7%** | **-3.21%** / -1.01% | **43.2** | 96.7% | 11/12 | 7x | 95.4% (34d) | 0.10% | Bản 2 Thuần Video 1 (Calmar cao nhất 3 bản) |
| **`C_B3_COMBINED_PROP`** | Bản 3 Prop 3 Bot (`92033–92035`) | **0.25%** | 340 | 2.25 (**2.30/2.19**) | 37.4% / 3.77x | +93.1% | -4.02% / -1.51% | 23.2 | 95.0% | 11/12 | 6x | **100.0%** (68d) | **0.00%** | Bản 3 Kết Hợp (OOS Decay thấp nhất -4.8%) |
| **`C_B3_COMBINED_PERS`** | Bản 3 All 6 Bot (`92033–92038`) | **0.35%** | 549 | 2.27 (2.35/2.18) | 32.4% / 4.74x | **+407.4%** | -7.30% / -1.98% | **55.8** | 92.1% | 11/12 | **13x** | **100.0%** (27d) | 11.30% | **TK Cá Nhân Growth (3 tài sản gồm EURUSD)** |

---

## 0A. BỘ V7 ALL-WEATHER & MARTIN LUK CONVEXITY PARITY 1:1 (MAGIC `92011` – `92022`)

> **Nguồn kiểm định:** Chiến dịch R&D đa trường phái (`6,870+` cấu hình M1-Exact trên 40 file Pure UTC Vantage Markets `data/csv_12m/*.csv.gz`, 1.96M nến M1; Warmup `2025-11-07 -> 2025-12-07` loại hoàn toàn; IS 6M `12/2025–06/2026`; OOS 6M `06/2026–12/2026`; chọn Exit & Auto-OFF **thuần 100% In-Sample**, 0% OOS-Leak). **Lưu ý Red-Team:** `92015` bị đưa vào **`FAIL_BLACKLIST`** (`OOSx1 PF = 1.09`) và đã bị gỡ sạch khỏi 100% các Combo Quỹ trong `V7_AllWeather_And_Convexity_MT5.zip`.

### 0A.1. Sổ Cái 12 Bot V7 Parity 1:1 (`bots/V7_AllWeather_And_Convexity_92011/`)

| Magic | Bot ID | Nhánh | Cặp / TF | Setup & Trường Phái | Exit Mode | Solo Risk | Lệnh | True WR / **Avg RR** | PF (IS / OOS) | Stress 1.5x / ±15% | exTop2 / OOSx1 | Net 12M | MaxDD / Calmar / R² | Xanh | MC Ruin | Corr V6 (Avg / Port) | File `.mq5` |
| :---: | :---: | :---: | :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `92011` | `V7_A1` | **A • Smooth Prop** | **XAUUSD M10** | `OF_04_MSNR_FreshOCL_Absorb` *(MSNR OCL + M1-Delta)* | `TRAIL_EMA20_10R` | 0.35% | 209 | 33.5% / 2.99x | **2.04** (2.31/1.86) | 1.86 / 1.72 | 1.85 / 1.66 | **+45.0%** | -3.07% / **14.7** / 94.9% | 8/12 | 0.4% | +0.085 / +0.285 | `V7_A1_M92011_XAUUSD_M10_OF_04_MSNR_FreshOCL_Absorb_TRAIL_EMA20_10R.mq5` |
| `92012` | `V7_A2` | **A • Smooth Prop** | **NAS100 M30** | `W2_ML07_Donchian20_Squeeze` *(VCP Squeeze + M1-Delta)* | `TRAIL_EMA20_10R` | 0.50% | 61 | 31.1% / 3.94x | **2.70** (2.52/**2.91**) | 2.40 / 2.35 | 1.99 / 2.04 | **+26.0%** | -3.46% / 7.5 / 91.7% | 9/12 | 0.2% | **-0.043 / -0.035** | `V7_A2_M92012_NAS100_M30_ML07_Donchian20_Squeeze_TRAIL_EMA20_10R.mq5` |
| `92013` | `V7_A3` | **A • Smooth Prop** | **NAS100 M15** | `EW_01_Wave3_Breakout_M1` *(Elliott Wave-3 + M1-Delta)* | `AUTOBE_3.0R` | 0.60% | 64 | 35.9% / 2.98x | **2.09** (2.12/2.06) | 2.03 / 2.13 | 1.91 / 1.85 | **+23.7%** | **-2.39%** / 9.9 / 94.8% | **10/12** | 0.2% | +0.016 / +0.137 | `V7_A3_M92013_NAS100_M15_EW_01_Wave3_Breakout_M1_AUTOBE_3.0R.mq5` |
| `92014` | `V7_A4` | **A • Smooth Prop** | **XAUUSD M15** | `ML_04_InsideBar_DoubleCoil` *(Double Coil + M1-Delta)* | `TRAIL_EMA20_10R` | 0.30% | 86 | 37.2% / 3.25x | **2.69** (2.94/2.49) | 2.36 / 1.75 | 2.18 / 2.06 | **+21.6%** | -3.52% / 6.1 / 89.3% | 9/12 | **0.0%** | +0.053 / +0.237 | `V7_A4_M92014_XAUUSD_M15_ML_04_InsideBar_DoubleCoil_TRAIL_EMA20_10R.mq5` |
| ~~`92015`~~ | `V7_A5` | **FAIL_BLACKLIST** *(CẤM DÙNG QUỸ)* | ~~GBPUSD M30~~ | `EW_01_Wave3_Breakout_M1` *(OOSx1 PF = 1.09 < 1.15)* | `CHAND_30_15R` | 0.00% | 32 | 37.5% / 2.02x | 2.71 (3.18/2.34) | 2.07 / 2.84 | 1.51 / **1.09 FAIL** | +15.0% | -2.74% / 5.5 / 80.8% | 7/12 | 0.3% | +0.009 / +0.090 | *(ĐÃ LOẠI KHỎI MỌI ZIP COMBO — THAY BẰNG `92013`)* |
| `92016` | `V7_A6` | **A • Smooth Prop** *(Intraday)* | **XAUUSD M10** | `AMT_04_VWAP_Sigma_Snap` *(AMT VWAP ± σ + M1-Delta)* | `CHAND_30_15R` | 0.20% | **438** | 34.2% / 1.98x | **1.49** (1.66/1.37) | 1.49 / 1.50 | 1.36 / 1.24 | **+21.8%** | **-2.07%** / 10.6 / **98.1%** | **12/12** | **0.0%** | +0.127 / +0.406 | `V7_A6_M92016_XAUUSD_M10_AMT_04_VWAP_Sigma_Snap_CHAND_30_15R.mq5` |
| `92017` | `V7_B1` | **B • Martin Luk 8R** | **XAUUSD M5** | `WK_01_Spring_M1Absorb` *(Wyckoff Spring + M1 Absorb)* | `ML_FIXED_8R` | 0.45% | 130 | **23.8% / 7.76x** | **2.43** (3.17/1.79) | 2.25 / 1.82 | **2.27 / 1.64** | **+86.5%** | -6.18% / 14.0 / 93.9% | 8/12 | 5.4% | **+0.026 / +0.123** | `V7_B1_M92017_XAUUSD_M5_WK_01_Spring_M1Absorb_ML_FIXED_8R.mq5` |
| `92018` | `V7_B2` | **B • Uncapped 16R** | **XAUUSD M10** | `W2_OF05_M1Delta_CoilSurge` *(Orderflow Coil Runner)* | `ML_EMA20_25R` | 0.55% | 31 | 48.4% / **4.34x** | **4.07** (5.26/2.54) | **4.04** / 2.11 | **2.49 / 1.80** | **+30.0%** | **-1.65% / 18.2** / 92.9% | 9/12 | **0.0%** | +0.102 / +0.424 | `V7_B2_M92018_XAUUSD_M10_OF05_M1Delta_CoilSurge_ML_EMA20_25R.mq5` |
| `92019` | `V7_B3` | **B • Martin Luk 8R** | **NAS100 M15** | `AMT_02_VAH_VAL_Break_Accept` *(AMT Volume Profile)* | `ML_FIXED_8R` | 0.55% | 45 | **26.7% / 7.06x** | **2.57** (3.51/1.68) | 2.56 / 1.44 | **2.08** / 1.21 | **+31.6%** | -4.33% / 7.3 / 85.9% | 7/12 | 3.2% | **-0.041 / -0.004** | `V7_B3_M92019_NAS100_M15_AMT_02_VAH_VAL_Break_Accept_ML_FIXED_8R.mq5` |
| `92020` | `V7_B4` | **B • Martin Luk 8R** *(Intraday)* | **XAUUSD M5** | `W2_AMT07_LondonBreak_POC` *(AMT Prev-Day POC Drive)* | `ML_FIXED_8R` | 0.65% | 36 | **22.2% / 7.92x** | **2.26** (2.88/1.86) | 2.26 / 1.69 | 1.70 / 1.40 | **+24.8%** | -3.87% / 6.4 / 90.9% | 6/12 | 9.9% | **-0.029 / +0.037** | `V7_B4_M92020_XAUUSD_M5_AMT07_LondonBreak_POC_ML_FIXED_8R.mq5` |
| `92021` | `V7_B5` | **B • Martin Luk 8R** | **NAS100 M10** | `ML_05_Sweep_MicroOB_Sniper` *(SMC Sweep Micro-OB)* | `ML_FIXED_8R` | 0.40% | 47 | **27.7% / 7.93x** | **3.03** (3.96/1.99) | **3.13 / 2.92** | **2.57** / 1.49 | **+31.2%** | -5.49% / 5.7 / 83.5% | 6/12 | 0.1% | +0.022 / +0.165 | `V7_B5_M92021_NAS100_M10_ML_05_Sweep_MicroOB_Sniper_ML_FIXED_8R.mq5` |
| `92022` | `V7_B6` | **B • Martin Luk 8R** | **EURUSD M15** | `FX_01_London_R12_DeltaBreak` *(FX Session R12 + Delta)* | `ML_FIXED_8R` | 0.45% | 97 | **23.7% / 5.39x** | **1.68** (1.47/**1.94**) | 1.63 / 1.45 | 1.47 / 1.69 | **+25.7%** | -6.59% / 3.9 / 63.8% | 9/12 | 14.0% | **+0.044 / +0.116** | `V7_B6_M92022_EURUSD_M15_FX_01_London_R12_DeltaBreak_ML_FIXED_8R.mq5` |

> **Lưu ý tách bạch Quỹ vs Cá nhân:** Các bot Nhánh B (`92017–92022`) có WR `22%–28%` nên **KHÔNG chạy đơn lẻ trên TK Quỹ**; chỉ chạy đơn lẻ / `C2B` trên **TK Cá nhân (Growth)**, hoặc ghép vào **Combo Quỹ đa dạng hóa (`C6 @ 0.16%`, `C3 @ 0.14%`, `C7 @ 0.13%`)** nơi `MC Ruin = 0.00%` và `MaxDD <= 4.0%`.

### 0A.2. Sổ Cái 9 Danh Mục Combo V7 Clean (`C1 – C7`, Đóng Gói Sẵn Risk & 0 × `92015` Trong `V7_AllWeather_And_Convexity_MT5.zip`)

| Mã Combo | Thành phần (Đã loại `92015` Blacklist) | Risk/Bot | Lệnh | PF (IS/OOS) | WR / Avg RR | Net 12M | MaxDD / WDay | Calmar | R² | Xanh | +10% / 2-Step | Rolling (Med) | MC Ruin | Corr TB | Khuyến nghị dùng |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **`C6_ULTIMATE_16_CLEAN`** | 10 V6 (`92001–10`) + 6 V7 Sat (`92012,13,17,19,20,22`) | **0.16%** | 1,196 | **2.46** (2.55/2.38) | 48.5% / 3.57x | **+308.0%+** | **-3.86% / -1.14%** | **79.7** | **98.7%** | **12/12** | **14x** (0f) / **9x** | **100.0%** (25d) | **0.00%** | **+0.001** | **FLAGSHIP V7 QUỸ SWING** |
| **`C1_V7_ALLWEATHER_5_CLEAN`** | 5 bot Nhánh A sạch (`92011–92014, 92016`) | **0.20%** | 858 | **1.90** (2.08/1.76) | 53.3% / 2.54x | **+105%+** | **-3.33%** / -1.59% | **32.9** | **98.8%** | **12/12** | 7x (0f) / 4x | 99.1% (43d) | **0.00%** | +0.051 | **TK Live Quỹ (Siêu mượt)** |
| **`C1B_V7_ALLWEATHER_5_FASTPASS`** | 5 bot Nhánh A sạch (`92011–92014, 92016`) | **0.30%** | 858 | 1.90 (2.08/1.76) | 53.3% / 2.54x | **+192%+** | -4.96% / -2.38% | 40.6 | **98.8%** | **12/12** | 10x (0f) / 7x | **100.0%** (32d) | 0.50% | +0.051 | Thi Quỹ Nhánh A |
| **`C2A_V7_MARTINLUK_6_BALANCED`** | 6 bot Nhánh B (`92017–92022`) | **0.22%** | 386 | **2.39** (2.90/1.88) | **26.4% / 6.65x** | **+139.0%** | -5.40% / -1.33% | 25.8 | 96.4% | **11/12** | 8x (0f) / 5x | 99.1% (36d) | **0.00%** | **-0.014** | TK Cá nhân An toàn |
| **`C2B_V7_MARTINLUK_6_PERSONAL_TURBO`** | 6 bot Nhánh B (`92017–92022`) | **0.40%** | 386 | **2.39** (2.90/1.88) | **26.4% / 6.65x** | **+378.0%** | -9.62% / -2.41% | **39.3** | 96.4% | **11/12** | **14x** (0f) / 8x | **100.0%** (20d) | 9.20% | **-0.014** | **TK Cá nhân Tăng tốc** |
| **`C3_V7_HYBRID_11_CLEAN`** | 11 bot V7 sạch (`92011–14, 92016–22`) | **0.14%** | 1,244 | **2.10** (2.45/1.80) | 45.1% / 3.57x | **+188%+** | -4.03% / -1.67% | **48.1** | 98.0% | 11/12 | 11x (0f) / 7x | **100.0%** (31d) | **0.00%** | +0.030 | TK Live Quỹ Hybrid |
| **`C4_V7_HYBRID_11_FASTPASS`** | 11 bot V7 sạch (`92011–14, 92016–22`) | **0.22%** | 1,244 | 2.10 (2.45/1.80) | 45.1% / 3.57x | **+425%+** | -6.26% / -2.62% | **70.1** | 98.0% | 11/12 | **16x** (0f) / **10x** | **100.0%** (20d) | **0.00%** | +0.030 | Thi Quỹ Nhanh 20d |
| **`C5_V7_SATELLITE_6_CLEAN`** | 6 bot V7 Corr thấp với V6 (`92012,13,17,19,20,22`) | **0.22%** | 433 | **2.25** (2.57/1.95) | 32.2% / 5.81x | **+115%+** | -4.47% / -1.33% | 25.0 | **98.1%** | 10/12 | 7x (0f) / 4x | 95.0% (39d) | **0.00%** | **-0.016** | Vệ tinh gắn thêm vào V6 |
| **`C7_GRAND_MASTER_21_CLEAN`** | 10 V6 (`92001–10`) + 11 V7 sạch (`92011–14,16–22`) | **0.13%** | 2,007 | **2.27** (2.48/2.09) | 49.6% / 3.24x | **+435%+** | **-3.92%** / -1.83% | **114.1** | **98.3%** | 11/12 | **17x** (0f) / **11x** | **100.0%** (20d) | **0.00%** | +0.028 | **Grand Master 21 Bot (VPS 4GB+)** |

---

## 0. BỘ V6 ZERO-LEAK PARITY 1:1 (MAGIC `92001` – `92010`)

> **Nguồn kiểm định:** Chiến dịch Red-Team Audit 6 Bài Test Tử Thần + Nâng Cấp Phẫu Thuật (100% IS-only) + R&D Alpha Mới trên 40 file dữ liệu thật Pure UTC Vantage Markets (`data/csv_12m/*.csv.gz`, 1.964.522 nến M1; Warmup `2025-11-07 -> 2025-12-07` bị loại hoàn toàn; IS 6M `12/2025–06/2026`; OOS 6M `06/2026–12/2026`). Toàn bộ 10 file `.mq5` đã qua kiểm tra cú pháp & Parity 1:1 (0 `iATR()`, dùng `ComputeWilderATR()`, `ComputeEMA()` seed SMA, `CheckCausalPivot()`, `FindClosedHtfIndex()`, `IsUsDstUtc()` qua `TimeGMT()`).

### 0.1. Sổ Cái 10 Bot V6 Parity 1:1 (`bots/V6_Upgraded_And_NewAlpha_92001/`)

| Magic | Bot ID | Phân Loại | Cặp / TF | Setup & Exit | Solo Risk | Lệnh | PF (IS / OOS) | Stress 1.5x | ±15% MinPF | Net 12M | MaxDD / WDay | Rolling | Med Days | MC Ruin | Corr AS16 | File `.mq5` |
| :---: | :---: | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `92001` | `UPG_01` | Phase 2 UPG | **XAUUSD H1** | `P9_EMA_Ribbon_PB` (`TRAIL_EMA20`) | 0.95% | 56 | **4.63** (4.64/4.62) | 4.62 | 3.13 | **+82.3%** | -2.83% / -0.95% | 100.0% | 69d | 0.4% | +0.447 | `UPG_01_M92001_XAUUSD_H1_EMA_Ribbon_PB_TRAIL_EMA20.mq5` |
| `92002` | `UPG_02` | Phase 2 UPG | **EURUSD M30** | `PA9_Session_R12_Break` (`CHAND_30`) | 1.10% | 42 | **3.41** (3.04/3.84) | 3.12 | 2.43 | **+41.8%** | -2.31% / -1.17% | 100.0% | 85d | 0.3% | +0.152 | `UPG_02_M92002_EURUSD_M30_Session_R12_CHAND30.mq5` |
| `92003` | `UPG_03` | Phase 2 UPG | **XAUUSD H1** | `P12_VWAP_Bounce` (`CHAND_30`) | 0.50% | 86 | **2.78** (2.49/3.14) | 2.67 | 2.48 | **+39.2%** | -2.95% / -1.00% | 100.0% | 113d | 0.1% | +0.248 | `UPG_03_M92003_XAUUSD_H1_VWAP_Bounce_CHAND30.mq5` |
| `92004` | `UPG_04` | Phase 2 UPG | **XAUUSD M10** | `P8_RSI4_TrendSnap` (`CHAND_30`) | 0.45% | 174 | **2.34** (1.94/2.70) | 2.15 | 1.50 | **+54.5%** | -4.21% / -1.36% | 100.0% | 58d | 0.4% | +0.660 | `UPG_04_M92004_XAUUSD_M10_RSI4_TrendSnap_CHAND30.mq5` |
| `92005` | `UPG_05` | Phase 2 UPG | **XAUUSD M15** | `S12_SMC_BOS_IDM_OB` (`CHAND_30`) | 0.60% | 70 | **2.92** (3.15/2.81) | 2.80 | 2.17 | **+32.4%** | -4.65% / -1.20% | 100.0% | 123d | 0.1% | +0.245 | `UPG_05_M92005_XAUUSD_M15_SMC_BOS_IDM_OB_CHAND30.mq5` |
| `92006` | `UPG_06` | Phase 2 UPG | **XAUUSD M5** | `S23_HYB_NR7_x_WK_Vol` (`PART50_2.5R`) | 0.90% | 51 | **2.35** (2.42/2.29) | 2.22 | 1.35 | **+25.8%** | -3.57% / -1.80% | 100.0% | 139d | 0.4% | +0.229 | `UPG_06_M92006_XAUUSD_M5_NR7_WK_Vol_PART50.mq5` |
| `92007` | `UPG_07` | Phase 2 UPG | **XAUUSD M10** | `PA10_NR7_TrendCoil` (`AUTOBE_3.5`) | 0.40% | 172 | **2.00** (2.08/1.94) | 2.00 | 1.45 | **+45.7%** | -3.19% / -0.81% | 100.0% | 98d | 0.4% | +0.584 | `UPG_07_M92007_XAUUSD_M10_NR7_TrendCoil_AUTOBE35.mq5` |
| `92008` | `NEW_A1` | **Phase 3 NEW** | **NAS100 M10** | `E03_NR4_VolSqueeze_SweepBreak` (`EMA20_TRAIL_12R`) | 0.90% | 50 | **3.57** (3.94/3.34) | 2.79 | 1.84 | **+50.0%** | -3.53% / -1.80% | 100.0% | 67d | 0.4% | **+0.072** | `NEW_A1_M92008_NAS100_M10_NR4_VolSqueeze_Sweep_M1Delta.mq5` |
| `92009` | `NEW_A2` | **Phase 3 NEW** | **NAS100 M15** | `E06_H4_2BarFlush_VolAbsorb` (`CHAND_25`) | 0.75% | 32 | **3.21** (2.25/4.18) | 3.19 | 1.50 | **+25.0%** | -2.91% / -0.76% | 100.0% | 171d | 0.4% | **+0.020** | `NEW_A2_M92009_NAS100_M15_H4_2BarFlush_VolAbsorb.mq5` |
| `92010` | `NEW_A3` | **Phase 3 NEW** | **EURUSD M30** | `E08_LiqSweep_MSS_M1Delta` (`AUTOBE_3.0R`) | 0.95% | 30 | **2.99** (2.89/3.07) | 2.99 | 2.22 | **+28.2%** | -2.91% / -1.00% | 96.3% | 166d | 0.3% | **+0.078** | `NEW_A3_M92010_EURUSD_M30_LiqSweep_MSS_M1Delta.mq5` |

### 0.2. So Sánh Danh Mục Quỹ Thế Hệ Mới V6 (Clean 12M M1-Exact — Đóng Gói Tại `V6_PropFirm_ZeroLeak_Suite_MT5.zip`)

| Danh mục | Số Bot | Risk/Bot | Lệnh | PF (IS / OOS) | Net 12M | MaxDD / WDay | Pass +10% | Full 2-Step | Rolling | Trung vị (Min–Max) | MC Ruin | Corr TB |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **P4_V6_ELITE_10_FASTPASS** *(Khuyến nghị Thi Quỹ)* | **10** | 0.30% | 763 | **2.64** (2.54/2.73) | **+394.0%** | **-3.73% / -1.22%** | **15x** (0f) | **9x** | **100.0%** | **26d** (1–55d) | **0.00%** | 0.067 |
| **P5_V6_ELITE_10_FUNDED** *(Khuyến nghị TK Live)* | **10** | 0.20% | 763 | **2.64** (2.54/2.73) | **+191.5%** | **-2.50% / -0.81%** | **10x** (0f) | **7x** | **100.0%** | **36d** (2–68d) | **0.00%** | 0.067 |
| **P6_NEXTGEN_16_REPLACED** *(10 V6 + 6 Clean Core)* | **16** | 0.22% | 1,172 | **2.52** (2.50/2.54) | **+451.9%** | **-3.24% / -1.13%** | **17x** (0f) | **11x** | **100.0%** | **23d** (1–50d) | **0.00%** | **0.058** |
| **P3_V6_NEW_ALPHA_3_SOLO** *(Chỉ 3 Alpha Mới)* | **3** | 0.60% | 112 | **3.29** (3.03/3.49) | **+84.3%** | -4.12% / -1.77% | **6x** (0f) | **3x** | 100.0% | 51d (7–135d) | 0.20% | **-0.010** |
| **P2_V6_UPGRADED_CORE_7** *(Chỉ 7 Bot Nâng Cấp)* | 7 | 0.30% | 651 | 2.53 (2.46/2.60) | +262.6% | -4.17% / -1.50% | 12x (0f) | 8x | 100.0% | 30d (1–78d) | 0.20% | 0.126 |
| `P1_OLD_ALLSTAR_16_CLEAN12M` *(Cũ — chứa 4 bot lỗi)* | 16 | 0.25% | 1,353 | 2.29 (2.31/2.27) | +634.7% | -4.65% / -2.22% | 19x (0f) | 12x | 100.0% | 18d (1–48d) | **0.60%** | 0.067 |

### 0.3. DANH SÁCH ĐEN — 10 BOT CŨ ĐÃ BỊ LOẠI THẲNG SAU RED-TEAM AUDIT (CẤM CÀI TRADE QUỸ)

| UID | Magic Cũ | Cặp / TF | Setup | Trạng Thái & Lý Do Loại Định Lượng (M1-Exact Clean 12M) |
| :--- | :---: | :---: | :--- | :--- |
| `C_M02` | `91002` | XAUUSD M10 | S20_HYB_EW2_x_ICT_FVG | **CẤM DÙNG (OOS-LEAK NẶNG):** Bị nhìn trộm `sub_oos` (`PF 4.14 -> Raw 1.26`; bỏ leak `RollPass 0.0%`, `±15% PF 1.13`). *(Từng lọt vào All-Star 16 cũ)* |
| `C_M04` | `91004` | NAS100 M5 | S22_HYB_MSNR_x_ICT_Sweep | **CẤM DÙNG (OOS-LEAK NẶNG):** Tắt 3/5 ngày T2–T4 chỉ trade T5/T6; `Raw PF 1.07`. *(Từng lọt vào All-Star 16 cũ)* |
| `C_M11` | `91011` | EURUSD M10 | S23_HYB_NR7_x_WK_Vol | **CẤM DÙNG (OOS-LEAK + DD 5.80%):** `Raw PF 1.28`, bỏ leak `RollPass 0.0%`. *(Từng lọt vào All-Star 16 cũ)* |
| `A_V85_XAU_04` | `85104` | XAUUSD M5 | V7_M1_Delta_Breakout_EMA | **CẤM DÙNG (FRAGILE ±15%):** Dịch tham số ±15% sập xuống `PF 1.16`, `MC Ruin 1.4%`, trùng `0.932` với `B_V8_F03`. *(Từng lọt vào All-Star 16 cũ)* |
| `B_V8_F03` | `81003` | XAUUSD M5 | O1_M1Delta_R6_Break | **CẤM DÙNG (TRÙNG + FRAGILE):** Trùng `0.932` với `A_V85_XAU_04`, `±15% PF 1.18`, `MaxDD 5.17%`, `MC Ruin 3.4%`. |
| `B_V8_F06` | `81006` | XAUUSD H1 | P13_Session_R12 | **CẤM DÙNG (TRÙNG 99.1%):** Trùng `0.991` với `A_V85_XAU_03`, `MC Ruin 8.0%`. |
| `B_V8_F11` | `83001` | EURUSD H1 | P13_Session_R12 | **CẤM DÙNG (TRÙNG 97.9%):** Trùng `0.979` với `A_V85_EUR_01`, `MC Ruin 11.1%`. |
| `C_M09` | `91009` | XAUUSD M15 | S15_MSNR_QML_SwapFlip | **CẤM DÙNG (OOS DECAY -70.1%):** `IS 5.50 -> OOS 1.65`, `RollPass 37.5%`. |
| `C_M10` | `91010` | NAS100 M30 | S21_HYB_WK_Spring_x_SMC | **CẤM DÙNG (FRAGILE ±15%):** Dịch tham số ±15% sập xuống `PF 1.06`. |
| `C_M14` | `91014` | XAUUSD H1 | S11_ICT_Session_Range_Brk | **CẤM DÙNG (OOS DECAY -44.6%):** `IS 3.04 -> OOS 1.68`, `RollPass 12.5%`. |

---

## 1. SO SÁNH 6 DANH MỤC TRADE QUỸ CŨ (LƯU TRỮ TRONG `bots/PropFirm_ONLY/` — XEM MỤC 0 CHO BẢN V6 SẠCH)

| Danh mục | Số Bot | Lệnh | PF (OOS) | Lãi 12–13M | MaxDD / WDay | Pass +10% | Full 2-Step | Rolling | Trung vị (Min–Max) | MC Ruin | Corr TB | Thư mục cài trực tiếp |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `P4_ALLSTAR_16_FASTPASS` *(Cũ — chứa 4 bot lỗi)* | 16 | 1,340 | 2.37 (2.42) | +685.1% | -4.02% / -1.98% | 20x (0f) | 13x | 100.0% | 16d (1–49d) | 0.00% | 0.063 | `bots/PropFirm_ONLY/01_ALLSTAR_DEDUP_RECOMMENDED/A_Fastest_Pass_16Bots_AllStar_R0.25/` *(Thay bằng V6)* |
| `P5_ALLSTAR_16_FUNDED` *(Cũ — chứa 4 bot lỗi)* | 16 | 1,340 | 2.37 (2.42) | +342.9% | -2.91% / -1.43% | 15x (0f) | 9x | 100.0% | 23d (2–60d) | 0.00% | 0.063 | `bots/PropFirm_ONLY/01_ALLSTAR_DEDUP_RECOMMENDED/A_Fastest_Pass_16Bots_AllStar_R0.25/ (Hạ Risk=0.18%)` |
| **P6_SNIPER_6BOT_2GBVPS** | 6 | 492 | 2.64 (2.77) | **+325.9%** | -3.51% / -1.74% | **13x** (0f) | **9x** | 100.0% | **22d** (1–50d) | 0.00% | 0.073 | `bots/PropFirm_ONLY/01_ALLSTAR_DEDUP_RECOMMENDED/B_Compact_6Bot_Sniper_2GB_VPS/` |
| **P2_V8_ELITE_FTMO_12** | 12 | 1,643 | 2.08 (2.00) | **+651.4%** | -6.33% / -2.73% | **19x** (0f) | **12x** | 100.0% | **16d** (1–58d) | 0.00% | 0.187 | `bots/PropFirm_ONLY/03_Family_B_Apex_v8_Elite_FTMO/` |
| `P3_MASTER_MM_14` *(Cũ — có OOS-Leak)* | 14 | 601 | 2.44 (2.50) | +374.3% | -7.15% / -2.66% | 15x (0f) | 10x | 100.0% | 17d (1–61d) | 0.10% | 0.021 | `bots/PropFirm_ONLY/04_Family_C_Master_MultiMethod_Prop/` |
| **P1_V85_3CHART_PROP_8** | 8 | 908 | 2.16 (2.12) | **+226.1%** | -4.19% / -1.98% | **12x** (0f) | **7x** | 100.0% | **27d** (2–58d) | 0.00% | 0.152 | `bots/PropFirm_ONLY/02_Family_A_Apex_v8_5_PropElite/Master_3Charts_All8Setups/` |

---

## 2. CẢNH BÁO ĐỎ — CÁC CẶP BOT TRÙNG LỆNH CHÉO (CẤM CHẠY CHUNG TRÊN 1 TK QUỸ)

| Bot 1 | Bot 2 | Tương quan ngày | Mức cảnh báo |
| :--- | :--- | :---: | :--- |
| `A_V85_XAU_03 (XAUUSD H1, Magic 85103)` | `B_V8_F06 (XAUUSD H1, Magic 81006)` | **+0.991** (+0.994 cũ) | TRÙNG HỆT (>0.95) - CẤM CHẠY CHUNG (LOẠI `B_V8_F06`) |
| `A_V85_EUR_01 (EURUSD H1, Magic 85301)` | `B_V8_F11 (EURUSD H1, Magic 83001)` | **+0.979** (+0.988 cũ) | TRÙNG HỆT (>0.95) - CẤM CHẠY CHUNG (LOẠI `B_V8_F11`) |
| `A_V85_XAU_04 (XAUUSD M5, Magic 85104)` | `B_V8_F03 (XAUUSD M5, Magic 81003)` | **+0.932** (+0.962 cũ) | TRÙNG HỆT (>0.90) - CẢ 2 ĐỀU SẬP ±15% FRAGILITY -> LOẠI CẢ 2 |
| `A_V85_XAU_05 (XAUUSD M30, Magic 85105)` | `B_V8_F10 (XAUUSD M30, Magic 81010)` | **+0.707** | TƯƠNG QUAN CAO (0.60-0.90) |
| `A_V85_XAU_02 (XAUUSD M10, Magic 85102)` | `B_V8_F05 (XAUUSD M10, Magic 81005)` | **+0.652** | TƯƠNG QUAN CAO (0.60-0.90) — Đã thay bằng `UPG_07` (`92007`) |
| `A_V85_XAU_05 (XAUUSD M30, Magic 85105)` | `B_V8_F08 (XAUUSD M15, Magic 81008)` | **+0.667** | Tương quan cao (0.60-0.85) |
| `B_V8_F01 (XAUUSD H1, Magic 81001)` | `B_V8_F04 (XAUUSD H1, Magic 81004)` | **+0.690** | Tương quan cao (0.60-0.85) |
| `B_V8_F01 (XAUUSD H1, Magic 81001)` | `B_V8_F07 (XAUUSD H1, Magic 81007)` | **+0.558** | Tương quan trung bình (0.45-0.60) |
| `A_V85_XAU_04 (XAUUSD M5, Magic 85104)` | `B_V8_F10 (XAUUSD M30, Magic 81010)` | **+0.548** | Tương quan trung bình (0.45-0.60) |
| `B_V8_F03 (XAUUSD M5, Magic 81003)` | `B_V8_F10 (XAUUSD M30, Magic 81010)` | **+0.530** | Tương quan trung bình (0.45-0.60) |
| `B_V8_F08 (XAUUSD M15, Magic 81008)` | `B_V8_F10 (XAUUSD M30, Magic 81010)` | **+0.510** | Tương quan trung bình (0.45-0.60) |
| `A_V85_XAU_04 (XAUUSD M5, Magic 85104)` | `A_V85_XAU_05 (XAUUSD M30, Magic 85105)` | **+0.501** | Tương quan trung bình (0.45-0.60) |
| `A_V85_XAU_05 (XAUUSD M30, Magic 85105)` | `B_V8_F03 (XAUUSD M5, Magic 81003)` | **+0.477** | Tương quan trung bình (0.45-0.60) |

---

## 3. SỔ CÁI ĐẦY ĐỦ 34 BOT TRADE QUỸ THẾ HỆ CŨ (`bots/PropFirm_ONLY/` — ĐÃ GẮN CỜ RED-TEAM AUDIT)

| UID | Họ Bot | Cặp / TF | Setup & Exit | Magic | Solo Risk | Pass +10% | 2-Step | Rolling | Trung vị (Min) | PF (OOS) | Lãi 12–13M | MaxDD | MC Ruin | Trạng thái Red-Team V6 |
| :--- | :--- | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `B_V8_F01` | B: Apex v8 FTMO | **XAUUSD H1** | P9_EMA_Ribbon_PB (EMA20_TRAIL_12R) | `81001` | 1.25% | **6x** | 3x | 100.0% | **42d** (1d) | 5.35 (6.26) | +118.2% | -4.20% | 0.8% | **ĐÃ NÂNG CẤP -> `UPG_01` (`92001`)** |
| `A_V85_XAU_02` | A: Apex v8.5 Prop | **XAUUSD M10** | PA10_NR7_TrendCoil | `85102` | 0.45% | **5x** | 3x | 100.0% | **61d** (15d) | 2.13 (2.37) | +69.1% | -3.57% | 0.2% | **GIỮ / PARITY V6 -> `UPG_07` (`92007`)** |
| `B_V8_F07` | B: Apex v8 FTMO | **XAUUSD H1** | P12_VWAP_Bounce (EMA20_TRAIL_12R) | `81007` | 0.70% | **4x** | 2x | 100.0% | **42d** (3d) | 2.50 (2.43) | +57.6% | -5.49% | 4.5% | **ĐÃ NÂNG CẤP -> `UPG_03` (`92003`)** |
| `B_V8_F04` | B: Apex v8 FTMO | **XAUUSD H1** | P2_SuperTrend_PB (CHAND_30_15R) | `81004` | 0.90% | **4x** | 2x | 92.7% | **51d** (1d) | 2.47 (2.14) | +59.8% | -3.95% | 9.2% | CẦN NÂNG CẤP (Hạ Risk, MC cũ 11.6%) |
| `B_V8_F02` | B: Apex v8 FTMO | **XAUUSD M10** | P8_RSI4_TrendSnap (CHAND_30_15R) | `81002` | 0.55% | **4x** | 2x | 100.0% | **52d** (1d) | 2.38 (2.80) | +70.1% | -5.27% | 2.7% | **ĐÃ NÂNG CẤP -> `UPG_04` (`92004`)** |
| `B_V8_F06` | B: Apex v8 FTMO | **XAUUSD H1** | P13_Session_R12 (AUTOBE_2.5) | `81006` | 1.25% | 4x | 2x | 87.2% | 57d (23d) | 2.86 (2.49) | +57.6% | -3.71% | 2.3% | **LOẠI THẲNG (TRÙNG 99.1% + MC 8.0%)** |
| `B_V8_F09` | B: Apex v8 FTMO | **XAUUSD M30** | P6_NR4_CoilBreak (CHAND_25_15R) | `81009` | 0.75% | **4x** | 2x | 74.0% | **63d** (4d) | 1.92 (1.72) | +51.7% | -4.85% | 7.5% | CẦN NÂNG CẤP (MC cũ 11.5%) |
| `B_V8_F08` | B: Apex v8 FTMO | **XAUUSD M15** | P4_Donchian10_Fast (AUTOBE_4.0) | `81008` | 0.45% | **4x** | 2x | 73.8% | **68d** (21d) | 1.66 (1.51) | +53.3% | -5.38% | 9.5% | CẦN NÂNG CẤP (DD 5.80%, MC 6.6%) |
| `B_V8_F03` | B: Apex v8 FTMO | **XAUUSD M5** | O1_M1Delta_R6_Break (CHAND_30_15R) | `81003` | 0.55% | 4x | 2x | 88.3% | 74d (4d) | 2.05 (1.82) | +61.5% | -5.17% | 2.8% | **LOẠI THẲNG (TRÙNG 93.2% + ±15% 1.18)** |
| `A_V85_XAU_05` | A: Apex v8.5 Prop | **XAUUSD M30** | PA6_Micro6_Momentum_Brk | `85105` | 0.65% | **4x** | 2x | 80.4% | **78d** (28d) | 2.43 (1.89) | +51.2% | -3.85% | 0.2% | CẦN NÂNG CẤP (OOS Decay -46.2%) |
| `B_V8_F05` | B: Apex v8 FTMO | **XAUUSD M10** | P7_NR7_CoilBreak (EMA20_TRAIL_12R) | `81005` | 0.50% | **4x** | 2x | 100.0% | **80d** (10d) | 1.85 (1.94) | +59.4% | -5.37% | 7.0% | TRÙNG `A_V85_XAU_02` -> Dùng `UPG_07` (`92007`) |
| `B_V8_F12` | B: Apex v8 FTMO | **NAS100 M30** | P12_VWAP_Bounce (AUTOBE_4.0) | `82001` | 0.60% | **3x** | 2x | 87.4% | **66d** (14d) | 1.92 (1.81) | +36.4% | -5.39% | 5.7% | Clean Core (Chạy ở Risk 0.22% trong NextGen16) |
| `B_V8_F10` | B: Apex v8 FTMO | **XAUUSD M30** | P16_R6_EMA_Momentum (CHAND_30_15R) | `81010` | 0.75% | **3x** | 2x | 94.7% | **72d** (21d) | 1.90 (1.82) | +51.1% | -4.95% | 7.7% | CẦN NÂNG CẤP (MC cũ 7.7%) |
| `A_V85_XAU_03` | A: Apex v8.5 Prop | **XAUUSD H1** | PA9_Session_R12_Break | `85103` | 1.00% | **3x** | 2x | 78.3% | **83d** (23d) | 2.87 (2.49) | +44.2% | -2.98% | 0.3% | Clean Core (Chạy ở Risk 0.22% trong NextGen16) |
| `A_V85_NAS_01` | A: Apex v8.5 Prop | **NAS100 H1** | PA8_VWAP_TrendBounce | `85201` | 0.65% | **3x** | 1x | 90.2% | **83d** (21d) | 2.22 (2.09) | +36.3% | -2.67% | 1.1% | Clean Core (Chạy ở Risk 0.22% trong NextGen16) |
| `C_M01` | C: Multi-Method 12M | **NAS100 M15** | S08_ICT_Sweep_CISD_FVG (TRAIL_EMA20) | `91001` | 1.25% | **3x** | 2x | 82.8% | **88d** (1d) | 4.93 (4.29) | +60.3% | -3.35% | 0.1% | Clean Core (Chạy ở Risk 0.22% trong NextGen16) |
| `C_M02` | C: Multi-Method 12M | **XAUUSD M10** | S20_HYB_EW2_x_ICT_FVG (TRAIL_EMA20) | `91002` | 1.00% | 3x | 1x | 100.0% | 90d (1d) | 4.14 (5.65) | +39.3% | -3.80% | 0.6% | **LOẠI THẲNG (OOS-LEAK NẶNG — Raw PF 1.26)** |
| `C_M03` | C: Multi-Method 12M | **XAUUSD M5** | S23_HYB_NR7_x_WK_Vol (FULL_2.5R) | `91003` | 0.80% | **3x** | 2x | 90.7% | **97d** (36d) | 2.38 (1.97) | +32.7% | -3.17% | 0.8% | **ĐÃ NÂNG CẤP -> `UPG_06` (`92006`)** |
| `A_V85_XAU_04` | A: Apex v8.5 Prop | **XAUUSD M5** | V7_M1_Delta_Breakout_EMA | `85104` | 0.45% | 3x | 2x | 79.3% | 99d (36d) | 1.88 (1.75) | +41.4% | -3.97% | 0.9% | **LOẠI THẲNG (FRAGILE ±15% PF 1.16 + TRÙNG)** |
| `B_V8_F11` | B: Apex v8 FTMO | **EURUSD H1** | P13_Session_R12 (AUTOBE_3.5) | `83001` | 0.85% | 3x | 2x | 90.0% | 119d (37d) | 2.14 (2.28) | +40.3% | -5.25% | 7.2% | **LOẠI THẲNG (TRÙNG 97.9% + MC 11.1%)** |
| `C_M04` | C: Multi-Method 12M | **NAS100 M5** | S22_HYB_MSNR_x_ICT_Sweep (FULL_2.5R) | `91004` | 1.00% | 2x | 1x | 88.0% | 87d (17d) | 2.86 (4.95) | +26.8% | -3.97% | 0.4% | **LOẠI THẲNG (OOS-LEAK NẶNG — Raw PF 1.07)** |
| `C_M05` | C: Multi-Method 12M | **XAUUSD M15** | S12_SMC_BOS_IDM_OB (AUTOBE_3.0R) | `91005` | 0.70% | **2x** | 1x | 94.4% | **91d** (22d) | 2.37 (2.06) | +30.2% | -4.78% | 0.9% | **ĐÃ NÂNG CẤP -> `UPG_05` (`92005`)** |
| `A_V85_NAS_03` | A: Apex v8.5 Prop | **NAS100 M15** | V4_M1_Delta_Absorb_PB | `85203` | 0.55% | **2x** | 1x | 70.2% | **111d** (26d) | 1.97 (1.56) | +30.0% | -3.89% | 0.3% | CẦN NÂNG CẤP (OOS Decay -43.4%) |
| `A_V85_EUR_02` | A: Apex v8.5 Prop | **EURUSD M30** | PA9_Session_R12_Break | `85302` | 0.75% | **2x** | 1x | 98.3% | **123d** (43d) | 2.17 (2.90) | +28.3% | -3.07% | 1.2% | **ĐÃ NÂNG CẤP -> `UPG_02` (`92002`, PF 3.41)** |
| `A_V85_EUR_01` | A: Apex v8.5 Prop | **EURUSD H1** | PA9_Session_R12_Break | `85301` | 0.65% | **2x** | 1x | 83.9% | **138d** (54d) | 2.48 (2.82) | +34.0% | -2.67% | 0.4% | Clean Core (Chạy ở Risk 0.22% trong NextGen16) |
| `C_M06` | C: Multi-Method 12M | **GBPUSD M30** | S11_ICT_Session_Range_Brk (FULL_2.5R) | `91006` | 0.80% | **2x** | 1x | 85.0% | **148d** (92d) | 2.20 (3.18) | +25.2% | -3.72% | 0.9% | Clean Core (Chạy ở Risk 0.22% trong NextGen16) |
| `C_M09` | C: Multi-Method 12M | **XAUUSD M15** | S15_MSNR_QML_SwapFlip (TRAIL_EMA20) | `91009` | 0.60% | 1x | 1x | 34.3% | 92d (29d) | 2.78 (1.65) | +19.2% | -3.17% | 0.7% | **LOẠI THẲNG (OOS DECAY -70.1%)** |
| `C_M07` | C: Multi-Method 12M | **NAS100 M5** | S03_SW4C_Hybrid_SW_ICT (PART50_2.5R) | `91007` | 1.00% | 1x | 1x | 42.5% | 98d (35d) | 1.95 (1.66) | +18.4% | -2.36% | 0.9% | CẦN NÂNG CẤP (RollPass 43.6%) |
| `C_M11` | C: Multi-Method 12M | **EURUSD M10** | S23_HYB_NR7_x_WK_Vol (TRAIL_EMA20) | `91011` | 0.50% | 1x | 0x | 57.5% | 145d (49d) | 2.10 (2.28) | +14.4% | -5.80% | 0.5% | **LOẠI THẲNG (OOS-LEAK + DD 5.80%)** |
| `C_M13` | C: Multi-Method 12M | **NAS100 M30** | S19_PA_RSI4_TrendSnap (TRAIL_EMA20) | `91013` | 0.60% | **1x** | 1x | 88.5% | **149d** (38d) | 2.11 (3.28) | +19.9% | -4.28% | 0.8% | **GIỮ (EDGE THẬT)** |
| `C_M12` | C: Multi-Method 12M | **XAUUSD H1** | S18_PA_Donchian10_Break (TRAIL_EMA20) | `91012` | 0.70% | 1x | 1x | 54.2% | 150d (56d) | 1.98 (1.96) | +19.0% | -4.19% | 0.9% | CẦN NÂNG CẤP (RollPass 60.5%) |
| `C_M10` | C: Multi-Method 12M | **NAS100 M30** | S21_HYB_WK_Spring_x_SMC (TRAIL_EMA20) | `91010` | 0.70% | 1x | 0x | 68.8% | 200d (76d) | 2.17 (3.43) | +14.5% | -4.14% | 0.8% | **LOẠI THẲNG (FRAGILE ±15% PF 1.06)** |
| `C_M08` | C: Multi-Method 12M | **NAS100 M30** | S15_MSNR_QML_SwapFlip (FULL_2.5R) | `91008` | 0.80% | 1x | 0x | 70.4% | 240d (171d) | 2.07 (2.49) | +16.4% | -2.39% | 0.7% | CẦN NÂNG CẤP (RollPass 70.4%) |
| `C_M14` | C: Multi-Method 12M | **XAUUSD H1** | S11_ICT_Session_Range_Brk (AUTOBE_3.0R) | `91014` | 0.80% | 1x | 0x | 11.5% | 251d (135d) | 2.17 (1.69) | +13.6% | -2.39% | 0.5% | **LOẠI THẲNG (OOS DECAY -44.6%)** |

### 4 Bot Master Quỹ (Nằm Trong `bots/PropFirm_ONLY/`):
- `PROP_XAUUSD_Master_4PropSetups.mq5` — Magic `89101` (1 chart chạy 4 setup Quỹ XAUUSD v8.5)
- `PROP_NAS100_Master_2PropSetups.mq5` — Magic `89201` (1 chart chạy 2 setup Quỹ NAS100 v8.5)
- `PROP_EURUSD_Master_2PropSetups.mq5` — Magic `89301` (1 chart chạy 2 setup Quỹ EURUSD v8.5)
- `XAUUSD_Master_v8_FTMO_10Setups.mq5` — Magic `89001` (1 chart chạy 10 setup FTMO XAUUSD v8)

---

## 4. SỔ CÁI 21 BOT APEX v4.2 (`bots/Apex_v4_2_Separate_21Bots/` — TK1 SOLO vs TK2 COMBO)

| STT | TK Đề Xuất | Cặp / TF | Setup IDs & Tên | Magic | Exit / R:R | Risk% | Gợi ý Auto-OFF Báo cáo |
| :-: | :---: | :---: | :--- | :---: | :---: | :---: | :--- |
| 1 | `TK1_Solo` | XAUUSD M15 | `21` #21 Unicorn | `261521` | Partial 50%+BE 1:2.5 | 0.50% | Nen tranh Phien:[London] | Thu:[T2,T3] | Chieu:[Khong] | MLS:4 |
| 2 | `TK1_Solo` | XAUUSD M15 | `23` #23 CISD+FVG | `261523` | Auto BE 50% 1:3.5 | 0.50% | Nen tranh Phien:[NY PM,Off] | Thu:[T3,T6] | Chieu:[Khong] | MLS:9 |
| 3 | `TK1_Solo` | XAUUSD M15 | `26` #26 FVG+CE50 | `261526` | Partial 50%+BE 1:2.0 | 0.50% | Nen tranh Phien:[NY PM] | Thu:[T3] | Chieu:[Khong] | MLS:6 |
| 4 | `TK1_Solo` | XAUUSD M15 | `15` #15 Swp+Eng | `261515` | Partial 50%+BE 1:2.0 | 0.30% | Nen tranh Phien:[London] | Thu:[T3,T5] | Chieu:[Khong] | MLS:11 |
| 5 | `TK1_Solo` | XAUUSD H1 | `9` #9 BOS+OBFVG | `266009` | Partial 50%+BE 1:2.0 | 1.00% | Nen tranh Phien:[Khong] | Thu:[T6] | Chieu:[Khong] | MLS:4 |
| 6 | `TK1_Solo` | XAUUSD H1 | `8` #8 BOS+Maru | `266008` | Full TP/SL 1:3.0 | 1.00% | Nen tranh Phien:[NY AM] | Thu:[T4] | Chieu:[Khong] | MLS:5 |
| 7 | `TK1_Solo` | XAUUSD H1 | `2` #2 BOS+Pin | `266002` | Partial 50%+BE 1:2.5 | 1.00% | Nen tranh Phien:[Asia,London] | Thu:[Khong] | Chieu:[Khong] | MLS:6 |
| 8 | `TK1_Solo` | XAUUSD H1 | `14` #14 TurtleSoup | `266014` | Full TP/SL 1:3.5 | 1.00% | Nen tranh Phien:[London] | Thu:[T4] | Chieu:[Khong] | MLS:5 |
| 9 | `TK1_Solo` | XAUUSD H1 | `20` #20 SilverBullet | `266020` | Full TP/SL 1:1.5 | 2.00% | Nen tranh Phien:[Khong] | Thu:[Khong] | Chieu:[Khong] | MLS:1 |
| 10 | `TK1_Solo` | XAUUSD M30 | `8` #8 BOS+Maru | `263008` | Auto BE 50% 1:3.0 | 0.50% | Nen tranh Phien:[Asia,London] | Thu:[T2,T3] | Chieu:[Khong] | MLS:10 |
| 11 | `TK1_Solo` | XAUUSD M30 | `15` #15 Swp+Eng | `263015` | Full TP/SL 1:3.0 | 0.50% | Nen tranh Phien:[NY PM] | Thu:[T2,T3] | Chieu:[Khong] | MLS:8 |
| 12 | `TK2_Combo` | XAUUSD M15 | `21-26` #21 Unicorn + #26 FVG+CE50 | `261591` | Partial 50%+BE 1:2.0 | 0.50% | Nen tranh Phien:[Khong] | Thu:[T3] | Chieu:[Khong] | MLS:5 |
| 13 | `TK2_Combo` | XAUUSD M15 | `21-24-26` #21 Unicorn + #24 Mitigation + #26 FVG+CE50 | `261592` | Partial 50%+BE 1:2.0 | 0.50% | Nen tranh Phien:[NY PM] | Thu:[T3] | Chieu:[Khong] | MLS:6 |
| 14 | `TK2_Combo` | XAUUSD M15 | `15-26` #15 Swp+Eng + #26 FVG+CE50 | `261594` | Partial 50%+BE 1:2.0 | 0.50% | Nen tranh Phien:[NY PM] | Thu:[T3,T5] | Chieu:[Khong] | MLS:6 |
| 15 | `TK2_Combo` | XAUUSD H1 | `1-2-6-14-16-22` #1 BOS+Doji + #2 BOS+Pin + #6 BOS+2Leg + #14 TurtleSoup + #16 PD-Reclaim + #22 Breaker | `266091` | Partial 50%+BE 1:3.0 | 0.50% | Nen tranh Phien:[Khong] | Thu:[T4] | Chieu:[Khong] | MLS:11 |
| 16 | `TK2_Combo` | XAUUSD H1 | `2-6-14-16-22` #2 BOS+Pin + #6 BOS+2Leg + #14 TurtleSoup + #16 PD-Reclaim + #22 Breaker | `266092` | Partial 50%+BE 1:3.0 | 0.50% | Nen tranh Phien:[Khong] | Thu:[T4] | Chieu:[Khong] | MLS:9 |
| 17 | `TK2_Combo` | XAUUSD H1 | `2-6-13-14-16-22` #2 BOS+Pin + #6 BOS+2Leg + #13 Swp+OB + #14 TurtleSoup + #16 PD-Reclaim + #22 Breaker | `266093` | Partial 50%+BE 1:3.0 | 0.50% | Nen tranh Phien:[Khong] | Thu:[T4] | Chieu:[Khong] | MLS:9 |
| 18 | `TK2_Combo` | XAUUSD H1 | `2-22` #2 BOS+Pin + #22 Breaker | `266094` | Partial 50%+BE 1:3.0 | 0.50% | Nen tranh Phien:[Khong] | Thu:[Khong] | Chieu:[Khong] | MLS:8 |
| 19 | `TK2_Combo` | XAUUSD H1 | `2-6-14-16-20-22` #2 BOS+Pin + #6 BOS+2Leg + #14 TurtleSoup + #16 PD-Reclaim + #20 SilverBullet + #22 Breaker | `266095` | Partial 50%+BE 1:3.0 | 0.50% | Nen tranh Phien:[Khong] | Thu:[T4] | Chieu:[Khong] | MLS:9 |
| 20 | `TK2_Combo` | XAUUSD M30 | `20-24-29` #20 SilverBullet + #24 Mitigation + #29 QML-Body | `263091` | Partial 50%+BE 1:1.5 | 0.50% | Nen tranh Phien:[Khong] | Thu:[T4] | Chieu:[SELL] | MLS:4 |
| 21 | `TK2_Combo` | EURUSD M30 | `22-27` #22 Breaker + #27 QML+FVG | `273091` | Partial 50%+BE 1:1.5 | 0.50% | Nen tranh Phien:[Asia,London] | Thu:[T6] | Chieu:[BUY] | MLS:3 |

---

## 5. SỔ CÁI BOT CÁ NHÂN / GROWTH (`bots/Personal_Growth_v8_5/` — TÁCH BIỆT HOÀN TOÀN VỚI QUỸ)

| Phân Loại | Bot ID | Cặp / TF | Setup | Magic | Risk% | PF (OOS) | Lãi 13M | MaxDD | File `.mq5` |
| :--- | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| TK CA NHAN (CHUYEN BIET) | `V85_XAU_01` | XAUUSD M10 | PA4_EMA20_Engulf_PB | `86101` | 0.60% | 1.65 (1.39) | +114.8% | -7.77% | `PERS_XAU_M10_EMA20_Engulf_427T_R0.60.mq5` |
| TK CA NHAN (CHUYEN BIET) | `V85_XAU_06` | XAUUSD M5 | PA2_Asian_ORB_Breakout | `86106` | 1.00% | 1.79 (1.85) | +86.0% | -5.53% | `PERS_XAU_M5_AsianORB_R1.00.mq5` |
| TK CA NHAN (CHUYEN BIET) | `V85_XAU_07` | XAUUSD M30 | PA7_InsideBar_TrendBreak | `86107` | 1.15% | 1.76 (2.22) | +59.1% | -5.66% | `PERS_XAU_M30_InsideBar_R1.15.mq5` |
| TK CA NHAN (CHUYEN BIET) | `V85_XAU_08` | XAUUSD H1 | PA8_VWAP_TrendBounce | `86108` | 0.90% | 2.11 (4.18) | +58.9% | -7.84% | `PERS_XAU_H1_VWAPBounce_R0.90.mq5` |
| TK CA NHAN (CHUYEN BIET) | `V85_NAS_02` | NAS100 M10 | PA10_NR7_TrendCoil | `86202` | 0.90% | 1.51 (1.34) | +77.2% | -7.54% | `PERS_NAS_M10_NR7Coil_255T_R0.90.mq5` |
| TK CA NHAN (CHUYEN BIET) | `V85_NAS_04` | NAS100 M30 | PA9_Session_R12_Break | `86204` | 1.00% | 1.69 (1.93) | +40.6% | -5.31% | `PERS_NAS_M30_SessionR12_R1.00.mq5` |
| TK CA NHAN (LAI KEP CAO) | `V85_XAU_02` | XAUUSD M10 | PA10_NR7_TrendCoil | `86102` | 1.00% | 2.13 (2.45) | +213.7% | -7.78% | `PERS_XAU_M10_NR7Coil_R1.00.mq5` |
| TK CA NHAN (LAI KEP CAO) | `V85_XAU_03` | XAUUSD H1 | PA9_Session_R12_Break | `86103` | 2.00% | 2.87 (2.49) | +104.7% | -5.89% | `PERS_XAU_H1_SessionR12_R2.00.mq5` |
| TK CA NHAN (LAI KEP CAO) | `V85_XAU_04` | XAUUSD M5 | V7_M1_Delta_Breakout_EMA | `86104` | 0.90% | 1.88 (1.86) | +96.7% | -7.81% | `PERS_XAU_M5_M1DeltaMom_R0.90.mq5` |
| TK CA NHAN (LAI KEP CAO) | `V85_XAU_05` | XAUUSD M30 | PA6_Micro6_Momentum_Brk | `86105` | 1.35% | 2.43 (1.74) | +132.7% | -7.86% | `PERS_XAU_M30_Micro6Mom_R1.35.mq5` |
| TK CA NHAN (LAI KEP CAO) | `V85_NAS_01` | NAS100 H1 | PA8_VWAP_TrendBounce | `86201` | 1.35% | 2.22 (2.31) | +86.6% | -5.52% | `PERS_NAS_H1_VWAPBounce_R1.35.mq5` |
| TK CA NHAN (LAI KEP CAO) | `V85_NAS_03` | NAS100 M15 | V4_M1_Delta_Absorb_PB | `86203` | 1.15% | 1.97 (2.23) | +71.3% | -7.98% | `PERS_NAS_M15_M1DeltaAbsorb_R1.15.mq5` |
| TK CA NHAN (LAI KEP CAO) | `V85_EUR_01` | EURUSD H1 | PA9_Session_R12_Break | `86301` | 1.50% | 2.48 (3.31) | +92.9% | -6.07% | `PERS_EUR_H1_SessionR12_R1.50.mq5` |
| TK CA NHAN (LAI KEP CAO) | `V85_EUR_02` | EURUSD M30 | PA9_Session_R12_Break | `86302` | 1.75% | 2.17 (2.97) | +75.5% | -7.05% | `PERS_EUR_M30_SessionR12_R1.75.mq5` |
| v8 Trade Tự Do | `V8_G01` | XAUUSD M10 | P9_EMA_Ribbon_PB | `81011` | 0.75% | 1.86 (1.72) | +108.8% | -11.46% | `FREE_XAU_M10_P9_EMARibbon_PB_EMA20Trail.mq5` |
| v8 Trade Tự Do | `V8_G02` | XAUUSD M5 | P7_NR7_CoilBreak | `81012` | 0.65% | 1.51 (1.50) | +92.1% | -12.25% | `FREE_XAU_M5_P7_NR7_CoilBreak_EMA20Trail.mq5` |
| v8 Trade Tự Do | `V8_G03` | NAS100 M15 | O2_M1Delta_Absorb_PB | `82002` | 1.25% | 1.58 (1.55) | +63.5% | -8.84% | `FREE_NAS_M15_O2_M1Delta_AbsorbPB_AutoBE25.mq5` |
