# Checklist "Chạy Thử 0 Đồng" Trước Khi Thuê VPS & Mua Tài Khoản Quỹ

> **Mục tiêu:** Tự tay kiểm chứng **100% chuỗi vận hành thực tế** (`MetaEditor Compile` → `MT5 Real-Tick Strategy Tester Parity` → `Lệnh Demo Thật` → `BangFx_Telemetry_Bridge.mq5` → `Cloudflare Worker` → `D1 SQLite` → `Web BangFx Quant Desk`) ngay trên máy tính Windows cá nhân với **chi phí \$0**, phát hiện và loại sạch mọi rủi ro broker/kỹ thuật trước khi bỏ 1 đồng thuê VPS hay mua Challenge Quỹ.

---

## Giai Đoạn 0: Chuẩn Bị Tài Khoản Demo 0 Đồng (5 Phút)

1. Mở **1 tài khoản MT5 Demo miễn phí** tại chính sàn/quỹ bạn dự định trade thật (ưu tiên **FTMO Free Trial** hoặc **Vantage Markets Demo RAW/Standard**):
   - **Bắt buộc kiểm tra 1:** Tài khoản phải là chế độ **`Hedging`** (MT5 thanh tiêu đề / *Tools → Options → Server* — **tuyệt đối KHÔNG dùng `Netting`** vì các bot `PYRAMID_2X` và combo đa bot sẽ gộp lệnh làm sai SL/TP!).
   - **Bắt buộc kiểm tra 2:** Ghi lại chính xác tên mã tài sản trên sàn Demo (VD: `XAUUSD`, `XAUUSDm`, `GOLD`, `NAS100`, `US100.cash`, `USTEC`) và mở *Market Watch → Specification* kiểm tra:
     - `Stops level` (nên = `0` hoặc rất nhỏ)
     - `Filling` (`FOK`, `IOC`, hay `RETURN` — toàn bộ 47 bot bản mới đã tự động nhận diện qua `SetTypeFillingBySymbol` + `ResolveFillingMode`, nhưng vẫn cần quan sát trực tiếp khi test)
     - `Swap long` / `Swap short` & `3-days swap` (Thứ 4): nếu dự định chạy `C9-B`, `C9-A`, `C8`, `C6` hoặc `Master 9`, tài khoản thật bắt buộc phải là **Prop SWING + Swap-Free** (nếu mua tài khoản Quỹ thường cấm giữ qua cuối tuần, chỉ được chạy bộ **`12_Combo_INTRADAY_CLEAN_6_PROP_STANDARD_R0.25/`**!).
2. Cấu hình terminal MT5 Demo chuẩn VPS ngay từ đầu:
   - `Tools → Options → Charts → Max bars in chart`: đặt **`5000`**.
   - `Tools → Options → Expert Advisors`:
     - Tick **`Allow Algorithmic Trading`**
     - Tick **`Allow WebRequest for listed URL`** và thêm đúng URL Cloudflare Worker của bạn (VD: `https://bangfx-telemetry-worker.<subdomain>.workers.dev` — **không cần dấu `/` cuối**, dù bản v1.1 đã tự cắt).

---

## Giai Đoạn 1: Tự Compile Trên `MetaEditor.exe` Thật (10–15 Phút)

> **Tại sao bắt buộc?** Các bài kiểm tra tự động trong repo là Static Audit bằng Python trên Linux — `MetaEditor.exe` thật trên Windows là thước đo biên dịch cuối cùng để xác nhận `0 errors, 0 warnings`.

1. Giải nén [MartinLuk_P3_AllCombos_ReadyToRun_MT5.zip](file:///home/antigravity/bangnguyentx/BangFx-Quant-Workspace/MartinLuk_P3_AllCombos_ReadyToRun_MT5.zip).
2. Mở MT5 → `File → Open Data Folder → MQL5 → Experts`:
   - Tạo thư mục `BangFx_Test/` và copy toàn bộ file `.mq5` của combo bạn định chạy (VD: `11_Combo_C9_B_C8_PLUS_P3_22_R0.12/` hoặc `12_Combo_INTRADAY_CLEAN_6_PROP_STANDARD_R0.25/`).
   - Copy thêm `13_Telemetry_Bridge_VPS_Cloudflare/BangFx_Telemetry_Bridge.mq5` vào `MQL5/Experts/BangFx_Bridge/`.
3. Nhấn **`F4`** mở **MetaEditor**, bấm chuột phải thư mục `BangFx_Test` → **`Compile`** (hoặc bấm `F7` trên từng file đại diện + `BangFx_Telemetry_Bridge.mq5`):
   - **Tiêu chí PASS:** Cửa sổ *Errors* báo **`0 errors, 0 warnings`** và sinh đủ file `.ex5` tương ứng.
   - **Nếu có lỗi/warning lạ:** Copy nguyên văn dòng lỗi (kèm số dòng và bản build MT5 ở `Help → About`) để xử lý ngay trước khi chạy Demo.

---

## Giai Đoạn 2: Đối Chiếu 1:1 Strategy Tester (`Real Ticks` vs `TradeLog_12M.csv`) (20–30 Phút)

Không cần test cả 22 bot cùng lúc — chỉ cần test **3 bot đại diện cho 3 cơ chế khó nhất** trên dữ liệu 1–3 tháng gần nhất:
1. **`92001` (`XAUUSD H1` — `TRAIL_EMA20`):** Đại diện nhánh V6 Smooth Trend.
2. **`92039` (`XAUUSD M5` — `PYRAMID_2X_D1EMA9`):** Đại diện nhánh P3 Dual-Leg Pyramid + D1 EMA9 Runner.
3. **`92040` (`NAS100 M10` — `ML_FIXED_8R`):** Đại diện nhánh NAS100 + Suffix/Index Unit + Re-Entry.

**Cài đặt MT5 Strategy Tester (`Ctrl + R`):**
- Model: **`Every tick based on real ticks`** (hoặc `1 minute OHLC` nếu sàn Demo không đủ tick).
- Deposit: `$100,000` (hoặc `$10,000`), Leverage `1:100`.
- Trong tab Inputs của EA:
  - `InpAutoBrokerGmt = true`, `InpManualBrokerGmt = 2` (với sàn GMT+2/+3 theo DST Mỹ như Vantage/FTMO).
  - Bật `InpParityCheckMode = true` và `InpExportParityCsv = true`.
- Chạy test và kiểm tra 4 điều kiện **PASS**:
  - [ ] **0 lỗi `OrderCheck fail: ret=10030` (Filling Mode)** hay **`ret=10014` (Invalid Volume)** trong tab *Journal*.
  - [ ] Giờ vào lệnh xuất ra trong file CSV ở `Tester/Agent-.../MQL5/Files/` khớp **±1 cây nến** so với `TradeLog_12M.csv` của cùng giai đoạn (không lệch 1 tiếng mùa hè/đông, không lệch ngày).
  - [ ] Trên `92039` (`PYRAMID_2X`), thấy rõ Leg 1 dời BE `+0.15R` trước khi Leg 2 mở thêm (Zero-Risk Pyramid).
  - [ ] Không có lỗi chia 0 (`zero divide`) hoặc tràn mảng (`array out of range`) trong *Journal*.

---

## Giai Đoạn 3: Test Full Pipeline Live Telemetry 0 Đồng (`MT5 → Worker → D1 → Web`) (15 Phút)

1. **Mở 1 chart bất kỳ** trên MT5 Demo (VD `EURUSD M15`, không cần cùng cặp với bot) và thả **`BangFx_Telemetry_Bridge.ex5`** (v1.1) vào **DUY NHẤT 1 chart này**.
2. Điền 4 ô Inputs cốt lõi:
   - `InpApiBaseUrl`: URL Cloudflare Worker (VD `https://bangfx-telemetry-worker.<subdomain>.workers.dev`).
   - `InpApiKey`: Chuỗi `INGEST_API_KEY` bạn đã nạp qua `wrangler secret put INGEST_API_KEY`.
   - `InpAccountAlias`: `Demo_PreLive_Test`.
   - `InpAccountBranch`: `DEMO`.
3. **Kiểm tra Heartbeat (trong 20 giây):**
   - Góc trên trái chart MT5 hiện HUD: `Status: OK 200 (2027-...) | Backfill: DONE`.
   - *Nếu hiện `ERR_WEBREQ(4014)`:* Quên thêm URL vào `Tools → Options → Expert Advisors → Allow WebRequest`.
   - *Nếu hiện `HTTP_401`:* Sai `InpApiKey`.
4. **Kiểm tra Web BangFx Quant Desk (`REQUIRE_READ_AUTH = "true"`):**
   - Mở trang web Cloudflare Pages (hoặc chạy `npm --prefix telemetry/web run dev` tại `http://localhost:5173` — Worker v1.1 đã hỗ trợ CORS sẵn cho cả preview URL lẫn localhost!).
   - Vào **Cài đặt (`☰ → Cài đặt Kết nối`)**:
     - Thử nhập **sai API Key** rồi bấm **Test Kết Nối** → phải báo lỗi **`HTTP 401`** (xác nhận bảo mật đọc hoạt động, không còn báo xanh giả!).
     - Nhập **đúng `READ_API_KEY` / `INGEST_API_KEY`** rồi bấm **Test Kết Nối** → báo xanh + độ trễ `ms`, chuyển chế độ sang **`Live MT5`**.
   - Xác nhận tài khoản `Demo_PreLive_Test` hiện đúng `Balance / Equity`.
5. **Test 1 Lệnh Demo Thật (Kiểm tra `LIVE_CAPTURED R` & Idempotency):**
   - Mở tay **1 lệnh Demo `0.01 lot` có gắn sẵn `SL` và `TP`** (VD `XAUUSDm` hoặc `US100.cash`).
   - Chờ `<= 20 giây` → bấm làm mới trên Web: xác nhận tab **Lệnh Đang Mở** hiện đúng lệnh đó, và tên mã tự chuẩn hóa sạch (`XAUUSDm → XAUUSD`, `US100.cash → NAS100`).
   - Dời SL lệnh Demo lên hòa vốn (BE) hoặc sửa SL rồi **đóng lệnh tay**.
   - Chờ `<= 20 giây` → kiểm tra tab **Nhật Ký Lệnh** trên Web:
     - Lệnh đóng xuất hiện **đúng 1 dòng duy nhất** (dù Bridge sync lại vòng sau cũng **KHÔNG nhân đôi** nhờ khóa `(account_id, position_id)`).
     - Kiểm tra `r_source = LIVE_CAPTURED` và **`r_multiple`** tính theo **SL ban đầu trước khi dời BE** (chính xác từng xu).
     - Chế độ thống kê hiển thị **100% `Avg RR`**.
6. **Test Khởi Động Lại MT5 (Mô Phỏng VPS Reboot Giữa Ngày):**
   - Tắt hẳn MT5 Demo rồi mở lại → xác nhận HUD của `BangFx_Telemetry_Bridge` vẫn giữ nguyên `daily_dd_pct` & `max_dd_pct` (nhờ GlobalVariable `BFX_DK_* / BFX_DE_* / BFX_PK_*`), và toàn bộ EA vẫn khôi phục bình thường.

---

## Giai Đoạn 4: Cổng Quyết Định GO / NO-GO Trước Khi Chi Tiền Thuê VPS & Mua Quỹ

Chỉ thuê VPS và mua tài khoản Quỹ khi **TẤT CẢ 8 Ô DƯỚI ĐÂY ĐỀU TICK XANH**:

- [ ] `python3 tools/audit_all_zips.py` và `node telemetry/worker/test/worker.smoke.mjs` đều **PASS 100%**.
- [ ] Toàn bộ `.mq5` của combo dự định chạy + `BangFx_Telemetry_Bridge.mq5` compile trên `MetaEditor.exe` đạt **`0 errors`**.
- [ ] 3 bot đại diện (`92001`, `92039`, `92040`) chạy Strategy Tester `Real Ticks` có **`0` lỗi `10030` / `10014`** và giờ vào lệnh khớp `TradeLog_12M.csv`.
- [ ] Đã test trọn vòng `MT5 Demo → Bridge → Worker → D1 → Web Live` với 1 lệnh Demo thật (`LIVE_CAPTURED`, không trùng row, `401` chặn đúng khi sai Key).
- [ ] **Chọn đúng loại tài khoản Quỹ khớp combo:**
  - Chạy **`C9-B (22 bot)` / `C9-A (19 bot)` / `C8 (19 bot)` / `C6 (16 bot)` / `Master 9` / `P3 6 bot`** → **BẮT BUỘC TK Prop SWING + Swap-Free** (vì `40/47` bot giữ lệnh qua cuối tuần).
  - Chạy TK Quỹ Standard (cấm giữ cuối tuần) → **CHỈ ĐƯỢC CHẠY `12_Combo_INTRADAY_CLEAN_6_PROP_STANDARD_R0.25/`** (6 bot thuần Intraday).
  - Không bao giờ chạy `92015` (Blacklist) hoặc bot nhánh Personal (`92017–92022` solo, `92045–92047`) trên TK Quỹ.
- [ ] **Thuê VPS IP riêng (Dedicated IP)** — tuyệt đối không dùng VPS NAT dùng chung IP với người khác khi thi/live Quỹ (cấu hình tối thiểu: 2 vCPU / 4 GB RAM cho `C9-B` 22 bot; 2 GB RAM cho `Intraday 6` hoặc `P3 6`).
- [ ] Tắt Windows Auto-Update Reboot trong khung giờ giao dịch (T2–T6) và đặt `Max bars in chart = 5000` trên MT5 VPS.
- [ ] Dọn sạch tài khoản `Demo_PreLive_Test` (hoặc lọc nhánh `PROP` trên Web) trước khi gắn tài khoản Quỹ thật.
