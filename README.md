# BangFx Quant & MQL5 Parity — Production Release Manifest

Kho lưu trữ định lượng toàn diện của **BangFx Quant Trading & MQL5 Parity Engineering** — đã qua kiểm định 12 tháng M1-Exact (`Vantage Markets Pure UTC`, 1.96 triệu nến M1, loại Warmup 30d, tách IS 6M vs OOS 6M, Zero OOS-Leak, Stress 1.5x, Fragility ±15%, MC 1,000 vòng, chuẩn hiển thị **`Avg RR`**).

> **Trạng thái Production (Cập nhật 2027-01-01):**
> - **47/47 Bot MQL5 (`92001–92047`) + 6 Bot lõi V6 NextGen16 + `BangFx_Telemetry_Bridge.mq5` (v1.1)** đã vá đồng bộ: Weekend-Safe US-DST (`GetBrokerGmtOffsetSec`), Live Filling Mode (`SetTypeFillingBySymbol` + `ResolveFillingMode` chống lỗi `10030`), `SYMBOL_TRADE_TICK_VALUE_LOSS`, Equity GlobalVariable chống mất Daily DD khi reboot VPS, và loại sạch **`92015` (Blacklist)** khỏi mọi combo Quỹ.
> - **Trước khi thuê VPS hay mua Quỹ:** làm theo đúng **[Checklist Chạy Thử 0 Đồng](docs/PRE_LIVE_ZERO_COST_TEST_CHECKLIST.md)** ngay trên máy tính cá nhân.

---

## 1. Release Manifest — 6 File ZIP Chuẩn Production Tại Thư Mục Gốc

*(Mọi file cũ / trùng lặp đã được dọn gọn sang [`archive/`](archive/ARCHIVE_MANIFEST.md) để tránh giải nén nhầm.)*

| File ZIP Tại Root | Phân Loại Sử Dụng | Yêu Cầu Tài Khoản / Nền Tảng | Nội Dung Cốt Lõi (Đã Khóa Sẵn Risk & Patched 100%) |
| :--- | :--- | :--- | :--- |
| **`MartinLuk_P3_AllCombos_ReadyToRun_MT5.zip`** *(GÓI TỔNG SỐ 1)* | **TK Quỹ SWING + TK Quỹ Standard + TK Cá Nhân + Bridge** | MT5 **Hedging** (`C9-B/C9-A/C8/C6/P3`: **Prop SWING + Swap-Free**; `12_Combo_INTRADAY_CLEAN_6`: **Prop Standard**; `06/07`: **Chỉ TK Cá Nhân**) | Trọn bộ 9 bot P3 (`92039–92047`), **11 thư mục Combo thả thẳng MT5** (đã thay `92015 → 92013`), **`12_Combo_INTRADAY_CLEAN_6_PROP_STANDARD_R0.25/`** (6 bot thuần Intraday) và **`13_Telemetry_Bridge_VPS_Cloudflare/`** (`BangFx_Telemetry_Bridge.mq5` v1.1 + hướng dẫn VPS). |
| **`V6_PropFirm_ZeroLeak_Suite_MT5.zip`** | **TK Quỹ SWING (Gọn 10–16 Bot)** | MT5 **Hedging**, Prop SWING + Swap-Free | `01_V6_Super10_FastPass_R0.30/` (`92001–92010`), `02_V6_NextGen16_Replaced_R0.22/` (16 bot đã vá DST + Filling Mode), báo cáo HTML & 10 CSV đối chiếu MT5. |
| **`V7_AllWeather_And_Convexity_MT5.zip`** | **TK Quỹ SWING (`C6/C1/C3/C4/C5/C7`) & TK Cá Nhân (`C2A/C2B`)** | MT5 **Hedging** (Tách bạch Quỹ vs Cá Nhân) | 11 bot V7 sạch (`92011–92022`, **đã loại sạch `92015` khỏi mọi combo Quỹ**, thay bằng `92013` trong `C5/C6`), Top 3 Solo Stars, báo cáo HTML & CSV đối chiếu. |
| **`MartinLuk_3Way_Suite_MT5.zip`** | **TK Quỹ SWING (`Master 9`, `C8`) & TK Cá Nhân** | MT5 **Hedging**, Prop SWING + Swap-Free | 16 bot Martin Luk 3-Way (`92023–92038`, **`92023` solo đã hạ về `0.30%`**), `Master_9_R0.18/`, `C8_Ultimate19` (đã thay `92015 → 92013`), báo cáo HTML & CSV đối chiếu. |
| **`Evening_VN_MultiAsset_Pro_Indicator_And_Playbook_v3.zip`** | **Chỉ Báo Đánh Tay Phiên Tối VN (`XAUUSD` + `NAS100`)** | The Free Chart JS (PASS 100%) + TradingView Pine v5 + MT5 MQL5 (`0 iATR`) | 6 phương pháp phiên tối VN (tự chuyển US-DST `19:30/20:30 VN`), hộp Entry/SL/TP live 0% Repaint, Playbook HTML v3 kèm thống kê tháng & biểu đồ SVG thật. |
| **`SMC_Fabio_OrderFlow_Pro_v1.zip`** | **Chỉ Báo Đánh Tay SMC Ảnh 1 × Fabio Order-Flow** | The Free Chart JS (Main Overlay + Sub-Pane CVD rời, PASS 100%) + TradingView Pine v5 (LTF 1m Delta) | MTF Bias Matrix, Causal BOS/CHoCH, OF-OB+FVG, Auto Wave Volume Profile (POC/VAH/VAL/LVN), Pre-Alert, Session-Normalized Big Bubbles, CVD & Playbook HTML 12M Audit. |

### AI Chart Copilot Phiên Tối VN (1 File Tự Đủ — Dùng Cho Mọi LLM)
- **[`BANGFX_EVENING_AI_CHART_COPILOT.md`](BANGFX_EVENING_AI_CHART_COPILOT.md):** Đúng **1 file duy nhất tự đủ 100%** (v1.1 — cắm trực tiếp cùng ảnh chụp điện thoại `thefreechart.com` cho Gemini, ChatGPT, Claude — bản Free lẫn Pro). Tích hợp sẵn bảng chuyển pha **DST Đông/Hè (`UTC+7`)**, bảng vi cấu trúc 12M & **Sàn SL tự co giãn `max(1.0×R10, 0.7×Sàn12M)`**, thước đo sai số lưới **`ΔY`** chống bịa pip, 5 Cổng Chặn Tử Thần, **4 trạng thái phán quyết (`CHỜ LONG/SHORT`, `MAP ONLY [3B]`, `NO-TRADE`)**, ma trận *Pullback sạch vs Gãy cấu trúc*, quy tắc Tie-Breaker `XAU/NAS`, chuẩn tách bạch `Planned R:R` vs `Historical Avg RR`, **Devil's Advocate (3 lý do kèo sẽ thua)**, 4-Line Pre-Flight Self-Audit và lệnh nhanh `QUICK / JSON / REVIEW / NEWS`.

---

## 2. Hệ Thống Giám Sát Live & Phân Tích (`telemetry/`)

- **MT5 Passive Bridge:** [`telemetry/mt5/BangFx_Telemetry_Bridge.mq5`](telemetry/mt5/BangFx_Telemetry_Bridge.mq5) (v1.1 — chỉ đọc, không can thiệp lệnh; lưu `BFX_RK_*` tính đúng R ban đầu trước BE/Trail, bền vững Daily DD qua reboot VPS, chuẩn hóa URL & UID).
- **Cloudflare Worker + D1 SQLite:** [`telemetry/worker/src/index.js`](telemetry/worker/src/index.js) (v1.1 — hỗ trợ `REQUIRE_READ_AUTH = "true"`, CORS Cloudflare Pages Preview + `localhost`, tự chuẩn hóa hậu tố symbol `XAUUSDm/US100.cash/USTEC`, upsert idempotent theo `(account_id, position_id)`).
- **Web Dashboard (BangFx Quant Desk v3.0):** [`telemetry/web/`](telemetry/web/) — giao diện Crisp 60FPS Light Editorial, tự đối chiếu 47 bot (`92001–92047`) & 10 Preset Combo 12M hoặc kết nối Live MT5, chuẩn **`Avg RR`**.

---

## 3. Lệnh Kiểm Định Tự Động & Tài Liệu Tra Cứu Nhanh

Chạy 2 lệnh cổng kiểm định (bắt buộc PASS 100% trước mọi lần release):

```bash
python3 tools/audit_all_zips.py
node telemetry/worker/test/worker.smoke.mjs
```

- **Sổ cái 47 Bot, Magic Number (`92001–92047`, tiếp theo `92048+`) & Blacklist:** [`docs/06_COMPLETE_BOT_SUITES_AND_MAGIC_REGISTRY.md`](docs/06_COMPLETE_BOT_SUITES_AND_MAGIC_REGISTRY.md)
- **Báo cáo Red-Team 47 Bot:** [`docs/REDTEAM_AUDIT_47_BOTS_92001_92047.md`](docs/REDTEAM_AUDIT_47_BOTS_92001_92047.md)
- **Checklist Chạy Thử 0 Đồng Trước Khi Thuê VPS:** [`docs/PRE_LIVE_ZERO_COST_TEST_CHECKLIST.md`](docs/PRE_LIVE_ZERO_COST_TEST_CHECKLIST.md)
- **Hướng dẫn cài Bridge MT5 lên VPS:** [`telemetry/mt5/HUONG_DAN_CAI_DAT_BRIDGE_VPS.md`](telemetry/mt5/HUONG_DAN_CAI_DAT_BRIDGE_VPS.md)
- **Hướng dẫn Deploy Cloudflare Worker/D1/Pages:** [`telemetry/HUONG_DAN_DEPLOY_CLOUDFLARE.md`](telemetry/HUONG_DAN_DEPLOY_CLOUDFLARE.md)
- **Kho lưu trữ bản cũ đã dọn khỏi root:** [`archive/ARCHIVE_MANIFEST.md`](archive/ARCHIVE_MANIFEST.md)
