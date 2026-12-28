# Hướng Dẫn Cài Đặt `BangFx_Telemetry_Bridge.mq5` Trên MT5 VPS (24/7)

`BangFx_Telemetry_Bridge.mq5` là EA tiện ích **chỉ đọc thụ động (100% Passive Monitor)** — **KHÔNG đặt lệnh, KHÔNG sửa SL/TP, KHÔNG làm chậm hay xung đột với bất kỳ bot nào khác**. Bạn chỉ cần gắn EA này lên **ĐÚNG 1 biểu đồ bất kỳ** trên mỗi tài khoản MT5.

---

## Bước 1: Mở Quyền `WebRequest` Trên MT5
1. Mở MetaTrader 5 trên VPS → chọn **`Tools` → `Options`** (hoặc bấm `Ctrl + O`).
2. Chuyển sang tab **`Expert Advisors`**.
3. Tick bật **`Allow WebRequest for listed URL:`**.
4. Nhấn `+` và thêm chính xác URL Cloudflare Worker của bạn, ví dụ:
   ```text
   https://bangfx-telemetry-api.<ten-ban>.workers.dev
   ```
   *(Lưu ý: không có dấu `/` ở cuối).*
5. Bấm **`OK`**.

## Bước 2: Biên Dịch & Gắn EA Lên 1 Biểu Đồ Duy Nhất
1. Chép file `telemetry/mt5/BangFx_Telemetry_Bridge.mq5` vào thư mục `MQL5/Experts/` của MT5 (File → Open Data Folder → `MQL5/Experts`).
2. Mở MetaEditor (`F4`) → mở `BangFx_Telemetry_Bridge.mq5` → bấm **`F7` (Compile)** (đảm bảo `0 errors, 0 warnings`).
3. Mở 1 biểu đồ nhẹ bất kỳ (VD `EURUSD H1`) và kéo `BangFx_Telemetry_Bridge` thả vào.
4. Điền 4 thông số chính trong tab **Inputs**:
   - `InpApiBaseUrl`: URL Cloudflare Worker (VD `https://bangfx-telemetry-api.xxx.workers.dev`).
   - `InpApiKey`: Khóa bí mật `API_SECRET` khớp với secret đã cài trên Cloudflare Worker (`wrangler secret put API_SECRET`).
   - `InpAccountAlias`: Tên gợi nhớ hiển thị trên Web (VD `FTMO_Swing_100k`, `Personal_Vantage`).
   - `InpAccountBranch`: Chọn `"PROP"`, `"PERSONAL"` hoặc `"DEMO"`.
   - `InpBackfillDays`: Mặc định `180` (hoặc `365` ngày) để tự động đồng bộ bù toàn bộ lịch sử cũ theo cơ chế **Idempotent** (không bao giờ trùng lệnh dù chạy lại nhiều lần).

## Bước 3: Kiểm Tra Trạng Thái Đồng Bộ
Nhìn góc trên bên trái biểu đồ gắn Bridge:
- `Status: OK 200 (...)` và `Backfill: DONE` → đã kết nối thành công 100%, mở trang Web Dashboard là thấy ngay tài khoản & lịch sử lệnh Live!
- Nếu báo `ERR_WEBREQ(4014)` → kiểm tra lại Bước 1 (URL trong `Allow WebRequest` phải khớp chính xác `https://...` từng ký tự).
- Nếu báo `HTTP_401` → kiểm tra lại `InpApiKey` khớp với `API_SECRET` trên Cloudflare Worker.

## Cơ Chế Chống Sai Số & Tự Phục Hồi 24/7
- **Tính R-Multiple chuẩn xác kể cả khi bot chốt lời từng phần / dời BE:** Bridge tự chụp lại **Initial SL Risk** ngay lúc lệnh vừa mở (`BFX_RK_<posId>`) trước khi bot dịch BE/Trail, rồi gom toàn bộ các deal `IN` + nhiều deal `OUT` cùng chung `POSITION_ID` thành 1 bản ghi duy nhất (`profit + commission + swap`).
- **Tự phục hồi khi rớt mạng VPS:** Khi mạng chập chờn, Bridge tự lùi lịch retry (`15s → 30s → 60s → 300s`) không gây treo MT5, và cứ mỗi 5 phút tự quét bù 7 ngày gần nhất theo khóa chính `(account_id, position_id)`.
