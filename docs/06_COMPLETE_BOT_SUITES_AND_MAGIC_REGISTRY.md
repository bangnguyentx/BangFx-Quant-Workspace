# 06. SỔ CÁI TOÀN BỘ BOT, MAGIC NUMBER & CẢNH BÁO TRÙNG LỆNH

Tài liệu tra cứu chính xác 100% toàn bộ các bot đang có sẵn trong thư mục `bots/` của workspace này.
> **Quy tắc cấp Magic Number mới (Cập nhật V6 — 2026-12-24):**
> - Bot thế hệ cũ (v4.2 / v8 / v8.5 / Master MM): `261515–273091` và `81001–91014`.
> - **Bộ V6 Zero-Leak Parity 1:1 (Đã kiểm định 6 bài test tử thần):** `92001–92010` (`bots/V6_Upgraded_And_NewAlpha_92001/` & `V6_PropFirm_ZeroLeak_Suite_MT5.zip`).
> - Mọi bot **tạo mới tiếp theo trong Antigravity** bắt đầu cấp từ **`92011` trở lên** để bảo đảm 0% trùng lặp.

---

## 0. BỘ V6 ZERO-LEAK PARITY 1:1 (KHUYẾN NGHỊ CHÍNH THỨC — MAGIC `92001` – `92010`)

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
