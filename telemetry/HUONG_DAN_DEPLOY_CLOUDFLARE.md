# HƯỚNG DẪN TRIỂN KHAI ZERO-COST TRÊN CLOUDFLARE (D1 SQLite + WORKERS + PAGES)

> **Chi phí thực tế:** `0 đồng / tháng` (Cloudflare Free Tier hỗ trợ 100,000 request/ngày, 5 GB D1 SQLite, băng thông Cloudflare Pages không giới hạn — dư sức chạy hàng chục tài khoản MT5 VPS 24/7).

---

## Kiến Trúc Kết Nối Tổng Thể

```text
[MT5 VPS 24/7]
  └─ BangFx_Telemetry_Bridge.mq5 (1 chart duy nhất, 0 đặt lệnh)
        │  HTTPS POST JSON + Header: X-API-Key
        ▼
[Cloudflare Worker: telemetry/worker/]  ◄──►  [Cloudflare D1 SQLite: telemetry/d1/schema.sql]
        ▲  HTTPS GET JSON (CORS locked)
        │
[Cloudflare Pages SPA: telemetry/web/]  ──►  Mở mượt trên iPhone / Android / iPad / Desktop
```

---

## BƯỚC 1: Chuẩn Bị Tài Khoản & Đăng Nhập Wrangler CLI

1. Tạo tài khoản miễn phí tại `https://dash.cloudflare.com`.
2. Trên máy tính của bạn (đã cài Node.js 20+), mở Terminal tại thư mục gốc repo `BangFx-Quant-Workspace`:

```bash
cd telemetry/worker
npm install
npx wrangler login
```
*(Trình duyệt sẽ mở ra — bấm **Allow** để cấp quyền cho Wrangler CLI).*

---

## BƯỚC 2: Tạo Database D1 SQLite, Nạp Schema & Dữ Liệu 12M Thật

1. Tạo database D1 mới:
```bash
npx wrangler d1 create bangfx-telemetry-db
```
2. Copy dòng `database_id = "..."` vừa in ra và dán thay thế cho `"YOUR_D1_DATABASE_ID"` trong file `telemetry/worker/wrangler.toml`.
3. Chạy khởi tạo bảng (`schema.sql`) và nạp sổ cái 47 bot + dữ liệu Sandbox 12M (`seed_12m_47bots.sql`):
```bash
npm run db:schema:remote
npm run db:seed:remote
```
*(Kiểm tra nhanh: `npx wrangler d1 execute bangfx-telemetry-db --remote --command "SELECT COUNT(*) FROM bot_registry;"` → trả về `47`).*

---

## BƯỚC 3: Đặt Khóa Bảo Mật (`INGEST_API_KEY`) & Deploy Cloudflare Worker

1. Tạo một chuỗi khóa bí mật dài ít nhất 32 ký tự (VD: dùng mật khẩu ngẫu nhiên `openssl rand -hex 24`) và nạp vào Worker Secrets (**tuyệt đối không ghi thẳng vào file git**):
```bash
npx wrangler secret put INGEST_API_KEY
```
2. *(Khuyến nghị bảo mật cho tài khoản tiền thật)* Nếu bạn muốn khóa luôn cả quyền **đọc** dữ liệu Live (không cho người ngoài biết URL xem lịch sử lệnh của bạn):
   - Mở `telemetry/worker/wrangler.toml`, đổi `REQUIRE_READ_AUTH = "true"`.
   - Chạy thêm:
   ```bash
   npx wrangler secret put READ_API_KEY
   ```
3. Deploy Worker lên mạng toàn cầu:
```bash
npm run deploy
```
4. Ghi lại URL Worker vừa xuất hiện, ví dụ:
   `https://bangfx-telemetry-worker.<ten-ban>.workers.dev`
   Kiểm tra ngay bằng trình duyệt: mở `https://bangfx-telemetry-worker.<ten-ban>.workers.dev/api/health` → thấy `{"ok":true,"service":"bangfx-telemetry-worker",...}` là thành công!

---

## BƯỚC 4: Deploy Giao Diện Web Liquid Glass Lên Cloudflare Pages

### Cách A — Tự động qua GitHub (Khuyến nghị, mỗi lần `git push` tự cập nhật)
1. Vào **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Chọn repository `bangnguyentx/BangFx-Quant-Workspace`.
3. Điền chính xác 3 ô Build Settings:
   - **Root directory (path):** `telemetry/web`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Bấm **Save and Deploy** (~45 giây xong). Bạn sẽ nhận được URL chính thức dạng `https://bangfx-quant.pages.dev`.

### Cách B — Deploy thẳng từ CLI (không cần nối GitHub)
```bash
cd telemetry/web
npm install
npm run build
npx wrangler pages deploy dist --project-name=bangfx-quant
```

### Khóa CORS an toàn sau khi có URL Pages
Mở lại `telemetry/worker/wrangler.toml`, sửa `ALLOWED_ORIGIN = "https://bangfx-quant.pages.dev"` (thay bằng URL thật của bạn) rồi chạy `npm run deploy` trong `telemetry/worker/`.

---

## BƯỚC 5: Gắn `BangFx_Telemetry_Bridge.mq5` Vào MT5 VPS & Nối Lên Web

1. Copy file `telemetry/mt5/BangFx_Telemetry_Bridge.mq5` vào `MT5 → MQL5/Experts/` và biên dịch (`F7`, 0 lỗi).
2. Trong MT5, vào **`Tools → Options → Expert Advisors`**:
   - Tích **`Allow WebRequest for listed URL`**
   - Thêm đúng URL Worker: `https://bangfx-telemetry-worker.<ten-ban>.workers.dev`
3. Mở **1 chart duy nhất** bất kỳ (VD `EURUSD M15`) trên mỗi MT5 VPS và kéo `BangFx_Telemetry_Bridge` vào với Inputs:
   - `InpApiBaseUrl`: `https://bangfx-telemetry-worker.<ten-ban>.workers.dev`
   - `InpApiKey`: chuỗi `INGEST_API_KEY` bạn đặt ở Bước 3
   - `InpAccountAlias`: tên gợi nhớ (VD `FTMO_100K_Swing` hoặc `Vantage_Personal`)
   - `InpAccountBranch`: `PROP` hoặc `PERSONAL`
   - `InpBackfillDays`: `90` (hoặc `365` để đồng bộ toàn bộ lịch sử lệnh cũ)
4. Mở trang web `https://bangfx-quant.pages.dev` trên điện thoại / máy tính:
   - Mặc định web mở sẵn **Chế độ 12M Sandbox** (đủ 47 bot & 4,408 lệnh M1-Exact để ghép combo ngay lập tức).
   - Chuyển sang tab **`Live MT5`**, dán URL Worker (và `READ_API_KEY` nếu đã bật `REQUIRE_READ_AUTH`), bấm **Lưu & Kiểm Tra Kết Nối** → toàn bộ tài khoản, lệnh đang chạy và lịch sử lệnh từ MT5 VPS sẽ đồng bộ trực tiếp theo thời gian thực!

---

## Bảo Mật & Mẹo Vận Hành An Toàn
- **Đa tài khoản (Prop + Personal + Demo):** Cứ gắn cùng 1 file `BangFx_Telemetry_Bridge.mq5` lên mỗi MT5 VPS, trỏ về cùng 1 URL Worker + `INGEST_API_KEY` nhưng đặt khác `InpAccountAlias` & `InpAccountBranch`. Web sẽ tự tách riêng và cho lọc từng tài khoản hoặc gộp tổng.
- **Mất mạng VPS không mất lệnh:** Khi VPS có mạng trở lại, Bridge tự quét bù 7 ngày gần nhất theo `POSITION_ID` (Idempotent — không bao giờ bị trùng lệnh trong D1). Nếu VPS tắt dài hơn 7 ngày, chỉ cần mở lại EA với `InpBackfillDays = 30`.
- **Thước đo thống nhất:** Toàn bộ hệ thống Worker, D1 và Web Dashboard chuẩn hóa 100% theo **`Avg RR`** lặp lại thực tế (tuyệt đối không hiển thị chỉ số đột biến đơn lẻ gây ảo giác).
