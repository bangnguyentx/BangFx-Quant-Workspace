# 02. SIÊU BÁCH KHOA TOÀN THƯ MỌI PHƯƠNG PHÁP & SETUP ĐÃ XÂY DỰNG

Tài liệu này mô tả rõ ràng, dễ hiểu và chuẩn hóa toán học (Zero-Lookahead) **toàn bộ 8+ hệ trường phái** đã từng nghiên cứu, gửi tài liệu hoặc tạo bot trong dự án.

---

## TRƯỜNG PHÁI 1: ICT × MSNR APEX v4 / v4.1 / v4.2 (30 SETUP KINH ĐIỂN)

**Thông số lõi 1:1:** `PivotLen=5`, `DispMult=1.15`, `FvgMinAtr=0.20`, `DojiMaxRatio=0.34`, `PinWickMin=0.50`, `PullbackPct=0.25`, `SlPadAtr=0.40`, `MinSlAtr=0.65`, `Sensitivity=Balanced`.
**Bộ 21 bot tách sẵn:** Nằm tại `bots/Apex_v4_2_Separate_21Bots/` (11 bot Solo + 10 bot Combo).

### Nhóm A — BOS Continuation (Setup #01 → #10)
Sau khi phá cấu trúc (BOS), chờ sóng hồi ít nhất `25%` biên sóng đẩy (tối thiểu `0.32 ATR`) rồi vào theo tín hiệu xác nhận:
1. **`#01 BOS+Doji`:** Nến Doji thân nhỏ (`body/rng <= 0.34`, `rng >= 0.24 ATR`) báo cạn lực hồi.
2. **`#02 BOS+Pin`:** Pinbar từ chối thuận chiều (`wick/rng >= 0.50`). *(Vua Solo H1 XAUUSD: WR 47.3%, PF 1.63, R² 86.7%)*
3. **`#03 BOS+Eng`:** Nến Engulfing nuốt `>= 95%` thân nến trước.
4. **`#04 BOS+FVG`:** Giá hồi chạm vùng FVG thuận chiều + nến đóng xác nhận.
5. **`#05 BOS+Inside`:** Cụm Inside Bar (`h1 <= h2 && l1 >= l2`) phá vỡ thuận hướng BOS.
6. **`#06 BOS+2Leg`:** Sóng hồi 2 nhịp (Nhịp hồi 1 -> bật nhẹ -> nhịp hồi 2 kết thúc).
7. **`#07 BOS+DblRej`:** 2 cây nến liên tiếp rút râu từ chối `>= 30%` biên độ tại vùng hồi.
8. **`#08 BOS+Maru`:** Nến Marubozu đặc (`body/rng >= 0.70`, `body >= 1.12 avgBody`) phá đỉnh/đáy nến trước. *(GOLD H1 PF 1.84; GOLD M30 PF 1.64)*
9. **`#09 BOS+OBFVG`:** Hợp lưu Order Block gốc của sóng BOS chồng khít vùng FVG. *(GOLD H1 PF 1.73, DD chỉ 1.23%)*
10. **`#10 BOS+MOpen`:** Hồi retest chính xác mức giá mở cửa `00:00 NY` (Midnight Open).

### Nhóm B — Liquidity Sweep (Setup #11 → #18)
11. **`#11 M1-SwpFVG` (ICT Model 1):** Quét thanh khoản ERL -> MSS/BOS đảo chiều -> tạo FVG -> hồi test FVG.
12. **`#12 M4-IFVG` (ICT Model 4):** Quét thanh khoản -> đóng nến phá ngược FVG biến thành **Inversion FVG (IFVG)** -> vào ngay nếu Displacement hoặc chờ retest IFVG.
13. **`#13 Swp+OB`:** Quét thanh khoản -> CHoCH -> hồi chạm Order Block gốc.
14. **`#14 TurtleSoup`:** Râu nến vượt qua Swing High/Low cũ nhưng thân nến đóng rút ngược vào bên trong (`wick >= 35%` hoặc đảo màu). *(GOLD H1 PF 1.41)*
15. **`#15 Swp+Eng`:** Xuất hiện Engulfing đảo chiều trong vòng 3 nến sau Sweep. *(M15 Top volume & M30 GOLD)*
16. **`#16 PD-Reclaim`:** Quét PDH/PDL (đỉnh/đáy ngày NY hôm trước) và đóng nến rút vào trong.
17. **`#17 Swp+Doji` & `#18 Swp+Pin`:** Quét thanh khoản -> BOS -> hồi tạo Doji hoặc Pinbar.

### Nhóm C — ICT Chuyên Sâu (Setup #19 → #26)
19. **`#19 M2-PO3` (AMD — Accumulation / Manipulation / Distribution):** Hộp tích lũy 6 nến (`0.45–2.2 ATR`) -> Manipulation phá giả 1 đầu rồi rút ngược vào hộp -> Distribution tạo FVG và retest.
20. **`#20 SilverBullet`:** FVG sinh ra và retest ngay trong 3 khung giờ vàng NY Silver Bullet (`03:00–04:00`, `10:00–11:00`, `14:00–15:00 NY`). *(Sniper H1 XAUUSD WR 83.3%)*
21. **`#21 Unicorn`:** **Breaker Block** (hình thành sau Sweep + Displacement) chồng khớp với **FVG** -> vào khi giá hồi về vùng giao nhau. *(GOLD M15)*
22. **`#22 Breaker`:** Hồi test trực tiếp Breaker Block. *(Nòng cốt Combo H1 #1–#5 & EURUSD M30 GOLD)*
23. **`#23 CISD+FVG`:** Change In State of Delivery (nến đảo chiều đóng vượt giá mở cửa chuỗi nến ngược màu) + FVG -> retest FVG. *(GOLD M15 PF 1.64)*
24. **`#24 Mitigation`:** Đảo cấu trúc không cần quét đỉnh/đáy cũ -> hồi test khối Mitigation Block.
25. **`#25 FVG+Pin`:** Chạm FVG kèm Pinbar từ chối.
26. **`#26 FVG+CE50`:** Chạm chính xác mốc 50% (Consequent Encroachment) của FVG và giữ giá phía trên/dưới CE50. *(Top M15 XAUUSD: 344T, WR 52.3%)*

### Nhóm D — MSNR Malaysian SNR (Setup #27 → #30)
27. **`#27 QML+FVG`:** Cấu trúc Quasimodo 3 giai đoạn (ZigZag 3 swing tạo đỉnh/đáy phá cấu trúc) -> chạm mức QML -> tạo FVG xác nhận -> hồi test FVG. *(EURUSD M30 GOLD)*
28. **`#28 MSNR-1st`:** Chạm lần đầu tiên (**Fresh**) mức đóng cửa chữ A / chữ V tại đỉnh/đáy hoặc Daily OCL (Open/Close Level).
29. **`#29 QML-Body`:** Phản ứng chạm lần 1 trực tiếp tại mức QML xác nhận bằng thân nến.
30. **`#30 SwapFlip`:** Phá vỡ Fresh SNR bằng thân nến mạnh (`>= 52%`) -> chờ giá đi xa (armed) -> hồi test lần 1 vùng đảo vai trò Hỗ trợ ↔ Kháng cự. *(Trên bộ Multi-Method 12M: `S15_MSNR_QML_SwapFlip` đạt chuẩn trên 3 cặp `NAS100, XAUUSD, EURUSD`, PF 2.07–2.78!)*

---

## TRƯỜNG PHÁI 2: SWING WAVE (`29_BullishSwingWave.pdf` & `30_BearishSwingWave.pdf`)

File PDF gốc nằm sẵn trong `references_library/29_BullishSwingWave.pdf` & `30_BearishSwingWave.pdf`.

### Quy Trình 5 Bước Chuẩn Của Giáo Trình (Shujakia)
1. **Đọc cấu trúc sóng:** Sóng tăng = chuỗi đỉnh cao hơn & đáy cao hơn (`HH & HL`); Sóng giảm = `LH & LL`. Sóng đẩy (impulse) đi nhanh, nến to; sóng hồi (corrective) đi chậm, nến nhỏ.
2. **Xác nhận `BOS` & Còi dừng `CHoCH`:** `BOS` phá đỉnh/đáy thuận chiều xác nhận tiếp diễn. Ngay khi giá phá ngược cấu trúc (`CHoCH`) -> **DỪNG tìm lệnh ngay lập tức**.
3. **Khoanh vùng vàng Fibonacci OTE:** Kéo Fib trên sóng đẩy vừa xong, vùng mua/bán đẹp nhất là **`0.618 – 0.786` (trọng tâm `0.705`)**, mạnh nhất khi trùng S/R hoặc cung-cầu.
4. **Chờ nến xác nhận (Cấm vào trần):** Đợi `Pinbar`, `Engulfing` hoặc `BOS khung nhỏ` tại vùng vàng để tránh bắt dao rơi.
5. **SL / TP & Đa khung:** `SL` dưới đáy/trên đỉnh sóng hồi; `TP` tại đỉnh/đáy cũ hoặc **Fib Extension `1.272 – 1.618`**; luôn ưu tiên thuận xu hướng khung lớn (`HTF Bias`).

### Kết Quả Kiểm Định Đối Chứng 12 Tháng Thật (`4A` vs `4B` vs `4C`)
| Biến thể | Mô tả chính xác | Tổ hợp đạt chuẩn | PF cao nhất | Cấu hình mạnh nhất & Bài học rút ra |
| :--- | :--- | :---: | :---: | :--- |
| **`4A` — Classic PDF Gốc** (`S01`) | Giữ nguyên 100% 5 bước PDF (`0.618–0.786` + Pin/Engulf, không khóa HTF) | 2 / 25 | 1.71 | `EURUSD M15` PF 1.71 nhưng **OOS 6M sau tụt về 1.11, MC Ruin 12.3%** -> Bản gốc dễ bị quét khi thị trường đổi pha. |
| **`4B` — Pro Confluence** (`S02`) | Thêm hợp lưu OB/FVG trong `0.50–0.786` + khóa cứng `H4 & D1` | 5 / 24 | 1.83 | `XAUUSD M10`: 113T, PF **1.57** (IS 1.69 / OOS 1.51), MC Ruin **0.5%** -> Gấp 2.5 lần tỷ lệ sống sót so với 4A. |
| **`4C` — Hybrid SwingWave × ICT** (`S03`) | **VÔ ĐỊCH:** SwingWave BOS + Fib OTE + ICT Sweep & FVG + `H4 & D1` | Tinh lọc | **2.13** | **`NAS100 M5` (`PART50_2.5R`):** 46T, **WR 60.9%**, PF **1.95** (IS 2.24 / OOS 1.66), **MaxDD chỉ -2.36%**, MC Ruin **0.9%**. |

---

## TRƯỜNG PHÁI 3: ELLIOTT WAVE (CỔ ĐIỂN 3 LUẬT + HIỆN ĐẠI ABC + FIBONACCI)

- **3 Luật Bất Biến Causal (Zero-Lookahead):**
  1. Sóng 2 tuyệt đối không phá gốc Sóng 1 (`l0 <= w0` hủy ngay).
  2. Sóng 3 không phải sóng ngắn nhất và mở rộng hướng tới `Fib 1.272 – 1.618`.
  3. Sóng 4 không xâm lấn vùng giá Sóng 1.
- **Kết quả lịch sử Elliott v2 (22 setup):** Combo mạnh nhất 6M là `XAUUSD M30 (S06+S07+S10+S16+S20)` đạt PF `1.84`, DD `3.91%` (xem `catalogs/ElliottWave_v2_Combo_Ranking.csv`).
- **Kết quả M1-Exact 12M (2026):**
  - Elliott thuần độc lập (`S04_EW_Classic_W2_W3`, `S05_EW_Modern_ABC_Rev`) chỉ đạt mức `5A_FTMO_BASIC` (`NAS100 M30 ABC` PF `1.57`).
  - **Đột phá khi LAI với ICT (`S20_HYB_EW2_x_ICT_FVG` — Magic `91002`):** Sóng 2 hồi `Fib 0.50–0.786` bắt buộc chạm đúng **FVG còn sống** + thuận `H4 & D1` -> nhảy vọt thành **Quán quân `5C_ELITE_PROP`** trên `XAUUSD M10`: **PF 4.14 (IS 2.89 / OOS 5.65), Rolling Pass 100%, MC Ruin 0.6%**!

---

## TRƯỜNG PHÁI 4: WYCKOFF (CỔ ĐIỂN & HIỆN ĐẠI DÙNG `tick_volume` THẬT)

- **Phát hiện Trading Range (TR):** Vùng đi ngang 20 nến có biên độ `1.2 – 5.5 ATR`.
- **`S06_WK_Spring_UTAD_Vol`:** Quét râu phá biên dưới TR (`Spring`) hoặc biên trên (`UTAD`) -> đóng nến rút ngược vào trong TR -> xác nhận **Effort vs Result** bằng `tick_volume >= 1.25 × SMA(vol, 20)` + thuận `H4 & D1`. Đạt chuẩn trên **3 cặp (`NAS100, XAUUSD, EURUSD`)**.
- **`S07_WK_SOS_LPS_VolDry`:** Phá vỡ TR dứt khoát kèm volume tăng (`SOS/SOW`) -> hồi test biên TR với volume cạn kiệt (`tick_volume <= 1.05 × SMA20`).
- **2 Bản Lai Wyckoff Quán Quân:**
  - **`S23_HYB_NR7_x_WK_Vol` (PA NR7 × Wyckoff Volume Surge):** Phá nến nén NR7 kèm `tick_volume >= 1.25x` -> **`5C_ELITE_PROP`** trên `XAUUSD M5` (PF `2.38`, RollPass `100%`, Ruin `0.8%`, Magic `91003`) và `5A_STRONG` trên `EURUSD M10` (PF `2.10`, Magic `91011`).
  - **`S21_HYB_WK_Spring_x_SMC` (Wyckoff Spring/UTAD × SMC OB):** Quét biên TR kèm volume surge ngay tại SMC OB -> `NAS100 M30` PF `2.17` (OOS `3.43`, Ruin `0.8%`, Magic `91010`).

---

## TRƯỜNG PHÁI 5: SMC (SMART MONEY CONCEPTS)

- **`S12_SMC_BOS_IDM_OB` (Quán quân `5C_ELITE_PROP` — Magic `91005`):** Sau `BOS` -> giá quét thanh khoản dẫn dụ nội bộ (`Inducement - IDM`) hoặc hồi qua `Fib 0.618` -> chạm **Order Block gốc** + nến xác nhận + thuận `H4 & D1` -> **`XAUUSD M15` (`AUTOBE_3.0R`): 67T, WR 58.2%, PF 2.37 (IS 3.01 / OOS 2.06), RollPass 97.8%, MC Ruin 0.9%**.
- **`S13_SMC_CHoCH_OTE_PB`:** Đảo pha cấu trúc khung nhỏ (`CHoCH`) thuận hướng `H4 & D1` -> hồi về vùng Discount/Premium `0.50–0.786` -> `XAUUSD M5` PF `1.76` (IS 1.76 / OOS 1.75), MC Ruin `0.2%`.

---

## TRƯỜNG PHÁI 6: PRICE ACTION, VOLATILITY, MOMENTUM & M1-DELTA (APEX v8 & v8.5)

Đây là nhóm có độ ổn định cao nhất trên 13 tháng Vantage thật (hầu hết **thuần Price Action**, không phụ thuộc volume sàn):

1. **`P9_EMA_Ribbon_PB` (`V8_F01` — Magic `81001` — VUA ĐƠN LẺ TOÀN DỰ ÁN):** Hồi chạm dải EMA 20/50 thuận `H4+D1` + `EMA20_TRAIL_12R` -> `XAUUSD H1`: **54T, PF 5.35 (OOS 6.26), +118.2%, DD -4.20%, 12/12 tháng xanh, 6 lần Pass +10%, Trung vị 42 ngày, Ruin 0.8%**.
2. **`PA10_NR7_TrendCoil` (`V85_XAU_02` — Magic `85102` — VUA AN TOÀN + ĐỀU):** Nến nén hẹp nhất 7 phiên phá vỡ thuận `D1` + SmartGuard (`Block London 02–05 + ADR > 1.35x`) -> `XAUUSD M10`: **197T, PF 2.13 (OOS 2.37), +69.1%, DD -3.57%, 5 lần Pass +10%, Rolling 100%, Ruin 0.2%**.
3. **`PA9_Session_R12_Break` / `S11_ICT_Session_Range_Brk` (VUA ĐA CẶP 5/5):** Phá biên 12 nến trong phiên thanh khoản (`London / NY`) kèm Displacement -> **Logic duy nhất vượt chuẩn trên CẢ 5 CẶP (`XAUUSD, NAS100, EURUSD, GBPUSD, USDJPY`)**. Đỉnh: `XAUUSD H1` (`85103` PF `2.87`, DD `-2.98%`), `EURUSD H1` (`85301` PF `2.48`, OOS `3.31`), `GBPUSD M30` (`91006` PF `2.20`, OOS `2.92`).
4. **`PA8_VWAP_TrendBounce` / `P12_VWAP_Bounce`:** Hồi chạm Daily VWAP (reset theo ngày NY) bật lại thuận xu hướng -> `XAUUSD H1` (`81007` PF `2.50`), `NAS100 H1` (`85201` PF `2.22`, DD `-2.67%`), `NAS100 M30` (`82001` PF `1.92`).
5. **`P8_RSI4_TrendSnap` / `S19_PA_RSI4_TrendSnap`:** Quá bán/quá mua cực ngắn `Wilder RSI(4) <= 25 / >= 75` trong trend `H4+D1`, bật phá đỉnh/đáy nến trước -> `XAUUSD M10` (`81002` PF `2.38`, 172T), `NAS100 M30` (`91013` PF `2.11`, OOS `3.28`).
6. **`P2_SuperTrend_PB` (`V8_F04` — Magic `81004`):** Hồi test SuperTrend thuận H4 + `CHAND_30_15R` -> `XAUUSD H1` (PF `2.47`, DD `-3.95%`).
7. **`P4_Donchian10_Fast` / `S18_PA_Donchian10_Break`:** Phá đỉnh/đáy 10 nến thân mạnh -> `XAUUSD H1` (`91012` PF `1.98`), `XAUUSD M15` (`81008`), `NAS100 M10`, `EURUSD M15`.
8. **`PA6_Micro6_Momentum_Brk` (`V85_XAU_05` — Magic `85105`):** Phá biên 6 nến thuận D1 + chặn Thứ 3 -> `XAUUSD M30` (118T, PF `2.43`, DD `-3.85%`, Ruin `0.2%`).
9. **`V7_M1_Delta_Breakout_EMA` (`85104`) & `V4_M1_Delta_Absorb_PB` (`85203`):** Dùng áp lực mua/bán nội nến `M1` (M1-Delta) xác nhận breakout (`XAUUSD M5` PF `1.88`) hoặc hấp thụ pullback (`NAS100 M15` PF `1.97`, OOS `2.23`, Ruin `0.0%`).

---

## TRƯỜNG PHÁI 7: MA TRẬN LAI 2 TRƯỜNG PHÁI (HYBRID SUPER-SETUPS) & OCO STRADDLE

- **Nguyên lý vàng của Hybrid:** Lấy **Bản đồ bối cảnh** từ trường phái cấu trúc/sóng (`Elliott / Wyckoff / Swing Wave / MSNR`) ghép với **Ngòi nổ bóp SL** của (`ICT Sweep-FVG / SMC OB / PA NR7`). Trong 5 Quán quân `5C_ELITE_PROP` của bộ Multi-Method, có tới **3/5 là Hybrid** (`S20 EW2×ICT`, `S23 NR7×Wyckoff`, `S22 MSNR×ICT`) và thêm `S08 ICT Sweep+CISD+FVG` (`NAS100 M15`, PF `4.93`, Ruin `0.1%`).
- **Chiến lược OCO Straddle (từ Video "2 Lệnh Chờ 14,000 USD"):** Lấy cây nến `H1` đóng lúc `23:00 NY` (tự động DST) -> đặt 2 lệnh chờ OCO (`Buy Stop` trên đỉnh + `Sell Stop` dưới đáy). **Kết luận thực nghiệm:** Có edge thật trên `XAUUSD` (không phải ảo), nhưng **chỉ chạy được trên Vàng và cực kỳ khắc nghiệt về tâm lý / thi quỹ** -> xếp vào nhóm TK cá nhân/thử nghiệm, không đưa vào danh mục Quỹ FTMO.
