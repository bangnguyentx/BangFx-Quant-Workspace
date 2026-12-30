# SMC Structural Map × Fabio Order-Flow Pro v1.0 — Quant Audit & Playbook Thực Chiến

> **Kết Luận Thẳng (100% Dữ Liệu Thật Vantage Pure UTC — 1.96 Triệu Nến M1, Warmup 30d Loại Bỏ, IS 6M vs OOS 6M, Stress 1.5x, Chuẩn `Avg RR`):**
> - **Bê nguyên SL siêu sát `0.00 ATR` của Futures NQ sang CFD là tự sát:** `NAS100 M5` thua **`-95.6R` (`PF 0.77`)**, `XAUUSD M5` thua **`-8.6R` (`PF 0.97`)**. Đuổi theo nến nổ Volume khổng lồ (`Chasing`) cũng thua nặng (`NAS100 M5: -68.5R`, `XAUUSD M5: -7.1R`).
> - **FX CFD (`EURUSD` / `GBPUSD`) FAIL toàn diện (`PF 0.18 – 0.62`, `-182R` đến `-427R`):** Chỉ báo **tự động tắt tín hiệu trên FX** và chỉ giữ lớp Bản đồ Cấu trúc Ảnh 1 (`FX Structural Map Only`).
> - **Bản Nâng Cấp Pro v1.0 chứng minh Edge thật trên cả IS 6M, OOS 6M và Stress 1.5x:**
>   1. **`XAUUSD M5` (NY Prime POI Absorption-Reclaim + Anti-Chase + SL Pad `0.25 ATR` + Trail EMA20):** `N = 77 (41 IS / 36 OOS)` | `WR = 42.9%` | **`Avg RR = 2.45x`** | **`PF = 1.84` (`IS 2.39 / OOS 1.34`)** | `Stress 1.5x = 1.84` | **`Net = +29.7R`**.
>   2. **`XAUUSD M15` (London+NY Liquidity Sweep-Absorb + Trail EMA20):** `N = 30 (20 IS / 10 OOS)` | `WR = 63.3%` | **`Avg RR = 1.96x`** | **`PF = 3.39` (`IS 3.81 / OOS 2.58`)** | `Stress 1.5x = 3.37` | **`Net = +25.6R`**.
>   3. **`NAS100 M5` (NY Prime Sweep-Absorb + Structural SL `>= 1.0 ATR` + Fixed 2.5R/Prev POC):** `N = 52 (24 IS / 28 OOS)` | `WR = 38.5%` | **`Avg RR = 2.18x`** | **`PF = 1.36` (`IS 1.12 / OOS 1.65`)** | `Stress 1.5x = 1.35` | **`Net = +10.6R`** *(đảo chiều `+106.2R` so với bản gốc `-95.6R`)*.

---

## 1. Phản Biện Red-Team 7 Câu Hỏi Kỹ Thuật

1. **Góc nhìn bị bỏ sót:** (a) Đuổi nến nổ Volume lớn (`> 1.95 ATR`) là bẫy Climax trên CFD; (b) Vàng M5 hợp với POI Absorption-Reclaim còn NAS100 & Vàng M15 hợp với Liquidity Sweep-Reclaim + Structural SL `>= 1.0 ATR`; (c) FX CFD không có edge Order-Flow; (d) Gom 6 điều kiện cứng vào 1 bộ lọc duy nhất làm hụt mẫu còn `4–16` lệnh/năm.
2. **Rủi ro Repaint & Causal Lag:** Pivot `L = 4` cân bằng tốt nhất giữa độ chuẩn cấu trúc và độ trễ (`L = 7` làm sập PF). Toàn bộ `BOS/CHoCH`, `OF-OB/FVG`, chấm tròn `●`, `Wave Volume Profile` và tín hiệu A+ đều khóa cứng trên **nến đã đóng** (`0% Repaint`), khớp lệnh ở `Open` nến kế tiếp.
3. **Độ lệch OHLCV Proxy vs CME Tape & Méo Volume Theo Giờ:**
   - Công thức CLV cũ chỉ đạt `r = 0.647 – 0.695` so với Delta nội tại M1. Nâng cấp lên **70% Body + 30% CLV** tăng lên **`r = 0.721 – 0.784`**, độ chính xác chiều Big Bubble **`78.1% – 81.3%`**, Session CVD **`r = 0.772 – 0.826`**.
   - Vẫn còn `19% – 21%` sai khác cực tính so với M1 thật → **Pine v5 dùng `request.security_lower_tf("1")`** để lấy LTF 1m Delta thật; **The Free Chart JS** dùng `70/30` và ghi rõ nhãn `Proxy 70/30`.
   - Volume theo giờ NY bị méo `2.7x` (`XAUUSD`: `0.60x -> 1.60x`) đến `3.9x` (`NAS100`: `0.50x -> 1.95x`) → Thay `SMA(20)` phẳng bằng **Causal Session-Normalized RVOL** + chặn giờ Rollover `16:50–18:10 NY` & Shock `VolRatio`.
4. **Rủi ro SL quá sát trên CFD:** Thêm đệm `0.25 ATR` cho XAUUSD M5 và khóa sàn cấu trúc `>= 1.0 ATR` (`+0.40–0.45 ATR` pad) cho NAS100 CFD.
5. **Chống rối chart & Xử lý CVD trên The Free Chart:** Giữ tối đa `2` vùng unmitigated `OF-OB + FVG` mỗi phe, chỉ `1` Wave Volume Profile active. Bản Main Overlay tích hợp sẵn **CVD Mini-Ribbon**, đi kèm 1 script **Sub-Pane CVD độc lập** (`SMC_Fabio_CVD_Subpane.js`, Overlay OFF).
6. **Kiểm định định lượng M1-Exact:** Mọi ngưỡng mặc định đều được chứng minh bằng dữ liệu thật (xem file `Quant_Audit_12M_Summary.csv` và `SMC_Fabio_OrderFlow_Playbook.html`).
7. **Native Alerts & Tuân thủ Schema:** Đủ 4 Native Alerts (`Pre-Alert Bull/Bear` đã lọc phiên + HTF, `A+ Buy/Sell Confirmed`). PASS 100% `validate_tfc_schema.mjs`, `test_tfc_runtime.mjs` (Overlay ON & OFF) và Pine v5 static lint (`0` lỗi).

---

## 2. Bảng Kiểm Định 12 Tháng M1-Exact (Chuẩn `Avg RR`)

| Cặp / Khung | Cấu Hình | Lệnh (IS/OOS) | WR | Avg RR | PF 12M | PF IS / OOS | Stress 1.5x | Net R | Phán Quyết |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| XAUUSD M5 | SMC OB/FVG đơn lẻ | 968 (479/489) | 29.1% | 2.19x | 0.90 | 0.86 / 0.94 | 0.89 | -68.3R | FAIL |
| XAUUSD M5 | Fabio Raw Tight `SL=0` 24h | 412 (236/176) | 32.5% | 2.01x | 0.97 | 1.06 / 0.85 | 0.96 | -8.6R | FAIL |
| **XAUUSD M5** | **PRO v1.0 NY POI-Absorb + Trail EMA20** | **77 (41/36)** | **42.9%** | **2.45x** | **1.84** | **2.39 / 1.34** | **1.84** | **+29.7R** | **PASS ELITE** |
| **XAUUSD M15** | **PRO v1.0 LDN+NY Sweep-Absorb + Trail** | **30 (20/10)** | **63.3%** | **1.96x** | **3.39** | **3.81 / 2.58** | **3.37** | **+25.6R** | **PASS ELITE** |
| XAUUSD M15 | PRO v1.0 Alt POI-Absorb + Partial 50% | 138 (81/57) | 50.0% | 1.30x | 1.30 | 1.03 / 1.83 | 1.28 | +20.7R | PASS ALT |
| NAS100 M5 | Fabio Raw Tight `SL=0` 24h | 574 (319/255) | 28.6% | 1.92x | 0.77 | 0.81 / 0.72 | 0.72 | -95.6R | FAIL (STOP-HUNT) |
| **NAS100 M5** | **PRO v1.0 NY Sweep + `SL>=1.0 ATR` + Fix 2.5R** | **52 (24/28)** | **38.5%** | **2.18x** | **1.36** | **1.12 / 1.65** | **1.35** | **+10.6R** | **PASS (+106.2R)** |
| **NAS100 M15** | **PRO v1.0 NY Sweep + `SL>=1.0 ATR` + Fix 2.5R** | **30 (18/12)** | **40.0%** | **2.05x** | **1.36** | **1.22 / 1.62** | 1.23 | **+6.3R** | **PASS ELITE** |
| EURUSD / GBPUSD | Tất cả biến thể CFD | 132–1076 | 14–30% | 1.23–2.05x | 0.18–0.62 | < 0.68 | < 0.53 | -40 → -427R | TẮT TÍN HIỆU |

---

## 3. Quy Trình Thực Chiến 4 Bước Phiên Tối VN

1. **Định hướng 0.5s (MTF Matrix + CVD):** Chỉ ưu tiên kèo cùng chiều `1H/4H` và đồng pha với `Session CVD` (`BUY CONTROL` / `SELL CONTROL`).
2. **Đón chuông `🔔 Pre-Alert`:** Khi giá hồi gần biên `LVN "Vùng trũng"` / `OF-OB + FVG`, bật chế độ quan sát — **tuyệt đối không đặt Limit mù**.
3. **Kích hoạt A+ Đóng Nến (`0% Repaint`):** Vào lệnh ở Open nến sau khi xuất hiện nhãn `▲/▼ A+ OF-POI` hoặc `▲/▼ A+ SWP` với biên độ nến kiểm soát (`<= 1.95 ATR`). Không đuổi nến Climax.
4. **Quản trị lệnh chuẩn CFD:** `XAUUSD` dùng Pad `0.25 ATR` + BE tại `+1.3R` + Trail EMA20; `NAS100` khóa cứng sàn SL `>= 1.0 ATR` + chốt tại `Prev POC` hoặc `Fixed 2.5R`.
