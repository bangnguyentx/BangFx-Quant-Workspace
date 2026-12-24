# BANGFX QUANT & MQL5 PARITY — ANTIGRAVITY ALL-IN-ONE MASTER WORKSPACE (v2)

Chào mừng AI tiếp quản dự án **BangFx Quant Trading & MQL5 Parity Engineering**.
Toàn bộ các bộ Bot MT5 (đã tách sạch Quỹ vs Cá Nhân), toàn bộ setup/phương pháp, sổ cái Magic Number, quy tắc chống tạo ảo và skill chuẩn đều đã được tích hợp sẵn trong GitHub repo này. *(Riêng 40 file nến CSV 12M được gitignore để repo nhẹ; khi người dùng đính kèm `MT5_Data_12M_*.zip` qua `+ -> Files`, hãy giải nén vào `data/csv_12m/` trước khi chạy Python backtest)*. (đã tách sạch Quỹ vs Cá Nhân), giáo trình PDF, chỉ báo The Free Chart JS, sổ cái Magic Number, quy tắc chống tạo ảo và skill chuẩn đều đã được tích hợp đầy đủ trong workspace này.

---

## 1. SƠ ĐỒ THƯ MỤC DỰ ÁN (ĐỌC TRỰC TIẾP KHÔNG CẦN HỎI LẠI)

```text
BangFx_Antigravity_Quant_Workspace/
├── GEMINI.md & AGENTS.md            # Não bộ tự động nạp của Antigravity
├── README.md                        # Hướng dẫn sử dụng nhanh cho người dùng
├── .agent/
│   ├── rules/quant-master-rules.md  # Luật vận hành luôn bật (Zero-Illusion, Parity 1:1, DCA, VPS)
│   ├── skills/quant-indicator-bot-pro/
│   │   ├── SKILL.md                 # Skill tổng hợp duy nhất (đã gộp quant-pro + mql5-parity-bridge)
│   │   └── references/              # 4 file tài liệu công thức Parity, Prop Gate, Audit, TFC API
│   └── workflows/                   # 6 lệnh "/" dùng thẳng trong ô chat Antigravity:
│       ├── audit-video-or-pdf.md    #   /audit-video-or-pdf
│       ├── backtest-new-idea.md     #   /backtest-new-idea
│       ├── build-mql5-parity-ea.md  #   /build-mql5-parity-ea
│       ├── build-the-free-chart-js.md # /build-the-free-chart-js
│       ├── build-pine-v5-indicator.md # /build-pine-v5-indicator
│       └── separate-prop-vs-personal.md # /separate-prop-vs-personal
├── data/
│   ├── DATA_README.md               # Hướng dẫn đọc data + thông số 5 cặp x 8 khung
│   └── csv_12m/                     # ĐÃ GIẢI NÉN SẴN ĐỦ 40 FILE CSV (Vantage MT5 Pure UTC, 1.96M nến M1)
│       ├── XAUUSD_M1.csv .. XAUUSD_D1.csv
│       ├── NAS100_M1.csv .. NAS100_D1.csv
│       ├── EURUSD_M1.csv .. EURUSD_D1.csv
│       ├── GBPUSD_M1.csv .. GBPUSD_D1.csv
│       └── USDJPY_M1.csv .. USDJPY_D1.csv
├── bots/
│   ├── PropFirm_ONLY/               # 100% SẠCH CHỈ TRADE QUỸ (16 All-Star, 6 Sniper, 34 Bot, 4 Master, HTML Dashboard)
│   ├── Apex_v4_2_Separate_21Bots/   # 21 Bot ICT x MSNR Apex v4.2 (TK1: 11 Solo | TK2: 10 Combo)
│   ├── Personal_Growth_v8_5/        # TÁCH RIÊNG 100%: 14 Bot Personal/Growth v8.5 + 3 Bot FREE v8 + 3 Master Personal
│   └── TheFreeChart_JS_v8_5/        # 6 file JSON/JS chỉ báo The Free Chart (XAUUSD, NAS100, EURUSD)
├── references_library/              # 2 PDF Swing Wave (29 & 30) + các Báo cáo HTML tham chiếu gốc
├── docs/                            # 10 tài liệu chuyên khảo siêu chi tiết (00 -> 09)
├── catalogs/                        # 10 file CSV bảng xếp hạng, Magic Number, tương quan & đối chứng gốc
└── templates/                       # Code mẫu chạy ngay (Quant Lab trỏ thẳng data/csv_12m, Collector đã vá pandas, MQL5 Template, JS Template)
```

---

## 2. QUY TẮC VẬN HÀNH SỐNG CÒN (ĐỌC KỸ TRƯỚC MỌI TÁC VỤ)

1. **Tự động đọc data tại chỗ:** Khi cần kiểm định bất kỳ chiến lược nào, đọc thẳng 40 file CSV tại đường dẫn tương đối **`data/csv_12m/<SYMBOL>_<TF>.csv`** (`XAUUSD`, `NAS100`, `EURUSD`, `GBPUSD`, `USDJPY` × `M1, M5, M10, M15, M30, H1, H4, D1`). Không cần yêu cầu người dùng tải lại data 12 tháng.
2. **Định tuyến 2 tốc độ (2-Speed Router):**
   - **Auto-Execute (Chạy thẳng 1 lèo, KHÔNG hỏi lại):** Khi người dùng gửi video, PDF, ảnh chart, code, ý tưởng cụ thể hoặc gọi lệnh `/` -> thực thi thẳng Python trên `data/csv_12m/`, xuất báo cáo HTML/ZIP và mở đầu bằng **Kết luận thẳng**.
   - **Hỏi ngắn 3–5 câu (gợi ý A/B/C):** Chỉ khi yêu cầu quá mơ hồ, chưa có nguồn chiến lược hay mục tiêu rõ ràng.
3. **Tuyệt đối chống tạo ảo (Zero Illusion):**
   - 100% chỉ số phải chạy thật từ Python trên `data/csv_12m/` (vào lệnh ở `M1_Open` nến sau + `spread` thật từ cột CSV + phí sàn + trượt giá; chạm cả SL & TP trong cùng 1 nến M1 **luôn tính thua SL**).
   - 30 ngày đầu (`2025-11-07 -> 2025-12-07`) chỉ dùng **Warmup**; đánh giá chính 12 tháng tách đôi **In-Sample (6M đầu: 12/2025–06/2026)** vs **Out-of-Sample (6M sau: 06/2026–12/2026)**.
   - Với video/PDF chiến lược: luôn chạy **2 luồng song song** — `(1) Bản Gốc 100% đúng nguồn` để bóc phốt xem có edge thật không, và `(2) Bản Nâng Cấp Quỹ` (HTF + Auto-OFF + 5 Exit Mode).
4. **Chuẩn Parity 1:1 MT5 (Mọi file `.mq5` mới/sửa):**
   - Dùng **Wilder RMA `ComputeWilderATR()`** (CẤM dùng `iATR()` SMA của MT5), `ComputeEMA()`, `ComputeWilderRSI()`, `CheckCausalPivot()` (trái `>=` / phải `>`), `FindClosedHtfIndex()` (`htfClose <= chartClose`), `IsUsDstUtc()` qua `TimeGMT()`.
   - Bắt buộc có: `InpMagicNumber` mới từ **`92001+`** (tra `docs/06_COMPLETE_BOT_SUITES_AND_MAGIC_REGISTRY.md` để không trùng), `InpUseCustomCapital = false` (cấp vốn riêng USD hoặc %), `InpEnablePortGuard = false` (chống trùng nhiều bot), `Auto-OFF Regime Guard`, `Partial 50% TP1 + MinLot Fallback`, **Luật DCA độc lập** (nếu dùng DCA: đóng riêng DCA ở entry/BE, giữ lệnh gốc chạy tới TP/SL), `OrderCheck()`, `NormalizeVolume()`, `InpParityCheckMode = false`, `InpExportParityCsv = false`, Mini Dashboard tự ẩn trong Tester không Visual.
5. **Tách bạch tuyệt đối Quỹ vs Cá nhân:** Không bao giờ trộn bot trong `bots/Personal_Growth_v8_5/` vào `bots/PropFirm_ONLY/`, và không chạy song song 3 cặp trùng lệnh 96–99.4% trong `docs/06_COMPLETE_BOT_SUITES_AND_MAGIC_REGISTRY.md`.
