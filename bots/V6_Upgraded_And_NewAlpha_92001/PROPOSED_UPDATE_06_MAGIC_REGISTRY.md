# ĐỀ XUẤT CẬP NHẬT SỔ CÁI MAGIC NUMBER (`docs/06_COMPLETE_BOT_SUITES_AND_MAGIC_REGISTRY.md`)

> **Nguồn kiểm định:** Chiến dịch Red-Team Audit 6 Bài Test Tử Thần + Nâng Cấp Phẫu Thuật + R&D Alpha Mới trên 100% dữ liệu thật Pure UTC Vantage Markets (`data/csv_12m/*.csv.gz`, 1.964.522 nến M1; Warmup `2025-11-07 -> 2025-12-07` bị loại hoàn toàn; IS 6M `12/2025–06/2026`; OOS 6M `06/2026–12/2026`).

---

## A. CÁC BOT CŨ ĐỀ XUẤT LOẠI KHỎI DANH MỤC QUỸ (10 BOT KHÔNG ĐẠT CHUẨN RED-TEAM)

| UID | Magic Cũ | Cặp / TF | Setup | Lý Do Loại Định Lượng (M1-Exact Clean 12M) |
| :--- | :---: | :---: | :--- | :--- |
| `C_M02` | `91002` | XAUUSD M10 | S20_HYB_EW2_x_ICT_FVG | **OOS-Leak nặng** trong Auto-OFF cũ (`PF 4.14 -> Raw 1.26`, bỏ leak `RollPass 0.0%`, `±15% PF 1.13`) |
| `C_M04` | `91004` | NAS100 M5 | S22_HYB_MSNR_x_ICT_Sweep | **OOS-Leak nặng** (tắt 3/5 ngày T2-T4 chỉ trade T5/T6; `Raw PF 1.07`) |
| `C_M11` | `91011` | EURUSD M10 | S23_HYB_NR7_x_WK_Vol | **OOS-Leak + MaxDD 5.80%** (`Raw PF 1.28`, bỏ leak `RollPass 0.0%`) |
| `A_V85_XAU_04` | `85104` | XAUUSD M5 | V7_M1_Delta_Breakout_EMA | **Param Fragility ±15% sập (`Min_Pert_PF = 1.16`)**, `MC Ruin 1.4%`, trùng `0.932` với `B_V8_F03` |
| `B_V8_F03` | `81003` | XAUUSD M5 | O1_M1Delta_R6_Break | **Trùng `0.932` với `A_V85_XAU_04`**, `Min_Pert_PF = 1.18`, `MaxDD 5.17%`, `MC Ruin 3.4%` |
| `B_V8_F06` | `81006` | XAUUSD H1 | P13_Session_R12 | **Trùng `0.991` với `A_V85_XAU_03`**, `MC Ruin 8.0%` |
| `B_V8_F11` | `83001` | EURUSD H1 | P13_Session_R12 | **Trùng `0.979` với `A_V85_EUR_01`**, `MC Ruin 11.1%` |
| `C_M09` | `91009` | XAUUSD M15 | S15_MSNR_QML_SwapFlip | **OOS Decay `-70.1%`** (`IS 5.50 -> OOS 1.65`), `RollPass 37.5%` |
| `C_M10` | `91010` | NAS100 M30 | S21_HYB_WK_Spring_x_SMC | **Param Fragility ±15% sập (`Min_Pert_PF = 1.06`)** |
| `C_M14` | `91014` | XAUUSD H1 | S11_ICT_Session_Range_Brk | **OOS Decay `-44.6%`** (`IS 3.04 -> OOS 1.68`), `RollPass 12.5%` |

---

## B. SỔ CÁI MỚI — BỘ V6 PARITY 1:1 (MAGIC `92001` – `92010`, KHÔNG TRÙNG SỔ CŨ)

| Magic | Bot ID | Phân Loại | Cặp / TF | Setup & Exit | Solo Risk | Lệnh | PF (IS / OOS) | Stress 1.5x | ±15% MinPF | Net 12M | MaxDD / WDay | Rolling | Med Days | MC Ruin | Corr AS16 | File `.mq5` |
| :---: | :---: | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `92001` | `UPG_01` | Phase 2 UPG | **XAUUSD H1** | `P9_EMA_Ribbon_PB` (`TRAIL_EMA20`) | 0.95% | 56 | **4.63** (4.64/4.62) | 4.62 | 3.13 | **+82.3%** | -2.83% / -0.95% | 100.0% | 69d | 0.4% | +0.447 | `UPG_01_M92001_XAUUSD_H1_EMA_Ribbon_PB_TRAIL_EMA20.mq5` |
| `92002` | `UPG_02` | Phase 2 UPG | **EURUSD M30** | `PA9_Session_R12_Break` (`CHAND_30`) | 1.10% | 42 | **3.41** (3.04/3.84) | 3.12 | 2.43 | **+41.8%** | -2.31% / -1.17% | 100.0% | 85d | 0.3% | +0.152 | `UPG_02_M92002_EURUSD_M30_Session_R12_CHAND30.mq5` |
| `92003` | `UPG_03` | Phase 2 UPG | **XAUUSD H1** | `P12_VWAP_Bounce` (`CHAND_30`) | 0.50% | 86 | **2.78** (2.49/3.14) | 2.67 | 2.48 | **+39.2%** | -2.95% / -1.00% | 100.0% | 113d | 0.1% | +0.248 | `UPG_03_M92003_XAUUSD_H1_VWAP_Bounce_CHAND30.mq5` |
| `92004` | `UPG_04` | Phase 2 UPG | **XAUUSD M10** | `P8_RSI4_TrendSnap` (`CHAND_30`) | 0.45% | 174 | **2.34** (1.94/2.70) | 2.15 | 1.50 | **+54.5%** | -4.21% / -1.36% | 100.0% | 58d | 0.4% | +0.660 | `UPG_04_M92004_XAUUSD_M10_RSI4_TrendSnap_CHAND30.mq5` |
| `92005` | `UPG_05` | Phase 2 UPG | **XAUUSD M15** | `S12_SMC_BOS_IDM_OB` (`CHAND_30`) | 0.60% | 70 | **2.92** (3.15/2.81) | 2.80 | 2.17 | **+32.4%** | -4.65% / -1.20% | 100.0% | 123d | 0.1% | +0.245 | `UPG_05_M92005_XAUUSD_M15_SMC_BOS_IDM_OB_CHAND30.mq5` |
| `92006` | `UPG_06` | Phase 2 UPG | **XAUUSD M5** | `S23_HYB_NR7_x_WK_Vol` (`PART50_2.5R`) | 0.90% | 51 | **2.35** (2.42/2.29) | 2.22 | 1.35 | **+25.8%** | -3.57% / -1.80% | 100.0% | 139d | 0.4% | +0.229 | `UPG_06_M92006_XAUUSD_M5_NR7_WK_Vol_PART50.mq5` |
| `92007` | `UPG_07` | Phase 2 UPG | **XAUUSD M10** | `PA10_NR7_TrendCoil` (`AUTOBE_3.5`) | 0.40% | 172 | **2.00** (2.08/1.94) | 2.00 | 1.45 | **+45.7%** | -3.19% / -0.81% | 100.0% | 98d | 0.4% | +0.584 | `UPG_07_M92007_XAUUSD_M10_NR7_TrendCoil_AUTOBE35.mq5` |
| `92008` | `NEW_A1` | **Phase 3 NEW** | **NAS100 M10** | `E03_NR4_VolSqueeze_SweepBreak` (`EMA20_TRAIL_12R`) | 0.90% | 50 | **3.57** (3.94/3.34) | 2.79 | 1.84 | **+50.0%** | -3.53% / -1.80% | 100.0% | 67d | 0.4% | +0.072 | `NEW_A1_M92008_NAS100_M10_NR4_VolSqueeze_Sweep_M1Delta.mq5` |
| `92009` | `NEW_A2` | **Phase 3 NEW** | **NAS100 M15** | `E06_H4_2BarFlush_VolAbsorb` (`CHAND_25`) | 0.75% | 32 | **3.21** (2.25/4.18) | 3.19 | 1.50 | **+25.0%** | -2.91% / -0.76% | 100.0% | 171d | 0.4% | +0.020 | `NEW_A2_M92009_NAS100_M15_H4_2BarFlush_VolAbsorb.mq5` |
| `92010` | `NEW_A3` | **Phase 3 NEW** | **EURUSD M30** | `E08_LiqSweep_MSS_M1Delta` (`AUTOBE_3.0R`) | 0.95% | 30 | **2.99** (2.89/3.07) | 2.99 | 2.22 | **+28.2%** | -2.91% / -1.00% | 96.3% | 166d | 0.3% | +0.078 | `NEW_A3_M92010_EURUSD_M30_LiqSweep_MSS_M1Delta.mq5` |

---

## C. SO SÁNH DANH MỤC QUỸ THẾ HỆ MỚI (CLEAN 12M M1-EXACT)

| Danh mục | Số Bot | Lệnh | PF (IS / OOS) | Net 12M | MaxDD / WDay | Pass +10% | Full 2-Step | Rolling | Trung vị (Min–Max) | MC Ruin | Corr TB |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **P1_OLD_ALLSTAR_16_CLEAN12M** | 16 | 1353 | **2.29** (2.31/2.27) | **+634.7%** | -4.65% / -2.22% | **19x** (0f) | **12x** | 100.0% | **18d** (1–48d) | 0.60% | 0.067 |
| **P2_V6_UPGRADED_CORE_7** | 7 | 651 | **2.53** (2.46/2.60) | **+262.6%** | -4.17% / -1.50% | **12x** (0f) | **8x** | 100.0% | **30d** (1–78d) | 0.20% | 0.126 |
| **P3_V6_NEW_ALPHA_3_SOLO** | 3 | 112 | **3.29** (3.03/3.49) | **+84.3%** | -4.12% / -1.77% | **6x** (0f) | **3x** | 100.0% | **51d** (7–135d) | 0.20% | -0.010 |
| **P4_V6_ELITE_10_FASTPASS** | 10 | 763 | **2.64** (2.54/2.73) | **+394.0%** | -3.73% / -1.22% | **15x** (0f) | **9x** | 100.0% | **26d** (1–55d) | 0.00% | 0.067 |
| **P5_V6_ELITE_10_FUNDED** | 10 | 763 | **2.64** (2.54/2.73) | **+191.5%** | -2.50% / -0.81% | **10x** (0f) | **7x** | 100.0% | **36d** (2–68d) | 0.00% | 0.067 |
| **P6_NEXTGEN_16_REPLACED** | 16 | 1172 | **2.52** (2.50/2.54) | **+451.9%** | -3.24% / -1.13% | **17x** (0f) | **11x** | 100.0% | **23d** (1–50d) | 0.00% | 0.058 |
