# 04. KINH THÁNH CHỈ BÁO THE FREE CHART JS & PINE SCRIPT v5/v6

## PHẦN A: THE FREE CHART (JAVASCRIPT / KLINECHARTS v10+)
Mẫu thực tế chạy sạch nằm tại `templates/TheFreeChart_JS_Reference_XAUUSD.js` và `templates/TheFreeChart_JS_Reference_XAUUSD_Inputs.json` (và đủ 3 cặp trong `bots/TheFreeChart_JS_v8_5/`).

### 1. Luật Xuất Code & Giao Diện
- Luôn xuất **ĐÚNG 2 khối code**: Khối 1 là mảng `json` Inputs Schema, Khối 2 là `javascript` Factory (`return { figures, calc, draw }`).
- **CẤM khai báo `"id": "showPriceLabel"`** (nền tảng tự tạo khi `figures.length > 0`).
- Gắn `"tab": "style"` **chỉ** cho màu sắc, độ dày nét, kiểu nét (đặt tên rõ như `"Bull FVG Color"`). **Không** gắn `"tab"` cho boolean toggle.
- Hỗ trợ bảng Quant Dashboard ở **cả 2 chế độ**: `Overlay: ON` (Bottom Dock gọn góc dưới) và `Overlay: OFF` (Sub-pane toàn khung) — không chặn cứng `if (args.onChart) return false;` trước khi vẽ bảng.

### 2. Kỹ Thuật Nổ Alert Chuẩn (`Cắt lên -> Giá`) Sang Telegram / MT5
- Gán nền mặc định `buySignal = close * 0.9999`, `sellSignal = close * 0.9999` (ẩn màu trong suốt `'rgba(0,0,0,0)'`, `size: 0`).
- Khi xuất hiện tín hiệu tại nến đóng cửa: nhảy lên `close * 1.0001` -> kích hoạt chính xác điều kiện **`Cắt lên -> Giá`** trên The Free Chart mà không làm bẹp trục Y.
- Mọi lời gọi `bv.security()` dùng cho Alert bắt buộc phải lấy `timeframe` **lớn hơn** khung chart hiện tại.

### 3. Luật Tối Ưu 60fps & Chống Bug
- **Cấm ghi vào `indicator.extendData`** (gây mất cài đặt và loop vô hạn) -> lưu shape vẽ vào `indicator._state`.
- **Cấm `Intl.DateTimeFormat`, `toLocaleString`, `getHours()`, `getDay()` trong vòng lặp nến** -> dùng `bv.tzParts(t, 'America/New_York')` hoặc `bv.session(t, '0830-1100', 'America/New_York')` (nhanh gấp 25 lần, tự DST, Chủ nhật = `1`).
- `bv.box / bv.line / bv.label / bv.text` nhận **BAR INDEX & PRICE** (không phải pixel). Đầu `draw(args)` gọi `ctx.save(); ctx.setLineDash([]);`, lọc nến nhìn thấy bằng `bv.visible(args)`, cuối hàm gọi `ctx.restore(); return false;` nếu cần `figures` vẫn vẽ.
- Bộ Auto-Optimizer (nếu có) phải chia **IS/OOS (70/30 hoặc 50/50)**, cảnh báo nếu `< 20` lệnh và cache theo khóa `[n, lastTs, inputs]` trên `indicator._optCache`.

---

## PHẦN B: PINE SCRIPT v5 / v6 (TRADINGVIEW)
- **Chuẩn bị sẵn Parity cho MQL5:** Chỉ chốt tín hiệu & thống kê trong `if barstate.isconfirmed`; mọi `request.security()` bắt buộc `lookahead = barmerge.lookahead_off`; dùng `ta.atr()` (Wilder RMA), Pivot tie-break chuẩn và phiên NY theo `"America/New_York"`.
- **Chống Timeout `RE10110` & Tràn 500 Đối Tượng:**
  - Luôn thêm input `Calculated bars` (mặc định `1500`) để khóa vùng tính toán nặng.
  - Quản lý `line/label/box` bằng mảng FIFO (`array.shift` + delete).
- **Pre-Flight Chống Lỗi Biên Dịch:** Không đặt tên biến trùng từ khóa (`as, type, var, varip, method, switch, for, while, if, else`), mỗi lệnh 1 dòng, ép kiểu `na` rõ ràng (`float(na)`, `int(na)`, `line(na)`), dùng `nz(ta.change(time("D")))`.
