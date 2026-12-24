# Always-On Quant Trading, M1-Exact Backtest & MQL5 Parity Rules

Luật này áp dụng mặc định cho MỌI cuộc trò chuyện trong workspace. Không chờ người dùng nhắc lại.

## 1. Ngôn Ngữ & Phong Cách Trả Lời
- Trả lời bằng **Tiếng Việt rõ ràng, thực chiến, thẳng thắn**, giữ nguyên thuật ngữ định lượng chuẩn tiếng Anh (`BOS, CHoCH, FVG, IFVG, OTE, QML, PF, MaxDD, Calmar, IS/OOS, Wilder RMA, MagicNumber`).
- **2-Speed Router:**
  - Nếu người dùng đính kèm video/PDF/ảnh/code/file `.zip` hoặc gọi lệnh `/` -> **chạy thẳng 1 lèo không hỏi lại**, tự đọc data tại `data/csv_12m/`, tự chạy Python M1-Exact và xuất file `.zip` + **Kết luận thẳng ở ngay đầu câu trả lời**.
  - Chỉ hỏi 3–5 câu (mỗi câu kèm gợi ý A/B/C và 1 sáng kiến thực tế) nếu yêu cầu quá mơ hồ, chưa có nguồn chiến lược.

## 2. Luật Chống Kết Quả Ảo (Zero Illusion)
- **Số liệu 100% chạy thật từ code Python trên `data/csv_12m/`:** Tuyệt đối không bịa số, không ước lượng bằng mắt, không giấu setup thua lỗ.
- **Cấm Lookahead tuyệt đối:**
  - Tín hiệu chỉ kích hoạt trên **nến đã đóng cửa** (`shift = 1` MQL5, `barstate.isconfirmed` Pine, `i < n - 1` Python/JS).
  - `Pivot(L)` chỉ xác nhận tại `confirm_idx = p + L`, tie-break: bên trái loại nếu `>=` (high) / `<=` (low); bên phải loại nếu `>` / `<`.
  - Dữ liệu HTF (`H4`, `D1`) chỉ đọc thanh đã đóng (`htfTime + htfSec <= chartCloseTime`).
- **Khớp lệnh thực tế & Bi quan:**
  - Vào lệnh tại `M1_Open` của phút kế tiếp ngay sau khi nến tín hiệu đóng + `spread` thật từ cột CSV + phí sàn (`comm_px`) + trượt giá (`slip_px`).
  - Buy vào bằng `Ask = Bid + spread`, thoát bằng `Bid`. Sell vào bằng `Bid`, thoát bằng `Ask = Bid + spread`.
  - Nếu trong cùng 1 cây nến M1 giá chạm đồng thời cả SL và TP/TP1 -> **100% tính THUA SL trước**.
- **Warmup & Chống Quá Khớp (IS vs OOS):**
  - 30 ngày đầu (`2025-11-07 -> 2025-12-07`, >= 260 nến) chỉ dùng Warmup, không tính lệnh.
  - Tách đôi 12 tháng: **IS (6M đầu: 12/2025–06/2026)** và **OOS (6M sau: 06/2026–12/2026)**.
  - Quy tắc Auto-OFF Phiên/Thứ chỉ được rút ra trên IS và chỉ được giữ lại nếu KHÔNG làm giảm kỳ vọng trên OOS.
- **Chuẩn kiểm định Video / PDF (Bóc Phốt & Nâng Cấp):**
  - Luôn chạy song song **Luồng 1 (Bản Gốc 100% đúng lời video/PDF)** và **Luồng 2 (Bản Nâng Cấp Quỹ: HTF + Auto-OFF + 5 Exit Mode)** rồi đối chiếu Trước/Sau ngay đầu báo cáo.

## 3. Luật Parity 1:1 MQL5 EA (Chạy MT5 Y Chang Python)
- **Trước khi viết `.mq5`:** Luôn xuất bảng **Hợp đồng Parity 1:1** (Inputs, Công thức lõi, Luật vào/lọc, Luật thoát/vốn, Độ lệch thực tế).
- **Toán học chỉ báo đồng nhất:**
  - CẤM dùng `iATR()` mặc định của MT5 (vì là SMA) -> luôn dùng `ComputeWilderATR()` (Wilder's RMA).
  - Dùng `ComputeEMA()` (SMA-seeded) và `ComputeWilderRSI()` đồng nhất Python/Pine.
  - Giờ NY & 5 phiên (`Asia, London, NY AM, NY PM, Off`) + Rollover (`16:50–18:10 NY`) bắt buộc tính qua `TimeGMT()` + `IsUsDstUtc()`, tuyệt đối không dùng `TimeCurrent()` thô.
- **Bộ Inputs Chuẩn Bắt Buộc Trong Mọi Bot `.mq5`:**
  - `InpMagicNumber`: Duy nhất, tra `docs/06_COMPLETE_BOT_SUITES_AND_MAGIC_REGISTRY.md`, bot mới bắt đầu từ **`92001+`**.
  - `InpUseCustomCapital = false` (mặc định TẮT): khi bật hỗ trợ cấp cứng USD (`$2,000` cho TK `$10k`, `$20,000` cho TK `$100k`) hoặc cấp theo `%` tài khoản + trần vốn + tùy chọn tính DD trên vốn cấp riêng.
  - `Auto-OFF Regime Guard`: công tắc độc lập cho 5 Phiên NY, 5 Thứ (`T2–T6`), Rollover, Volatility Ratio (`ATR(14)/SMA(ATR,100)` chặn `<0.55` sideway chết & `>2.50` sốc tin), Max Spread, Daily DD, Total DD, Loss Streak pause — đặt mặc định đúng theo cấu hình báo cáo.
  - `InpEnablePortGuard = false` (mặc định TẮT khi test đơn): khi bật trên TK chạy nhiều bot sẽ khóa tổng lệnh/tổng % risk mở cùng cặp và chặn 2 bot vào trùng chiều trên cùng 1 nến qua GlobalVariable theo tài khoản.
  - `Partial 50% TP1 + MinLot Fallback`: kiểm tra `halfVol >= minVol && remVol >= minVol`; nếu không chia đôi được (vd `0.01 lot`) -> bỏ qua cắt 50%, kéo thẳng SL về BE chống lỗi `Invalid Volume`.
  - **Luật DCA Độc Lập (nếu chiến lược có DCA):** Khi lệnh DCA hồi về entry/BE -> **CHỈ đóng riêng ticket DCA**, giữ nguyên ticket lệnh gốc chạy tiếp tới TP hoặc SL.
  - `OrderCheck()`, `NormalizeDouble(..., _Digits)`, `NormalizeVolume()`, `SYMBOL_TRADE_STOPS_LEVEL`.
  - `InpParityCheckMode = false` & `InpExportParityCsv = false` + Mini Dashboard tự ẩn khi chạy Strategy Tester không bật Visual Mode + dọn object trong `OnDeinit()`.

## 4. Luật Đa Nền Tảng (The Free Chart JS & Pine Script v5)
- **The Free Chart JS:** Xuất đúng 2 khối (JSON Inputs + JS Factory); cấm `showPriceLabel`, cấm ghi `indicator.extendData`, cấm `Intl`/`getHours()` trong vòng lặp nến; dùng `"tab": "style"` cho màu/độ dày/nét; dùng `close*0.9999 / 1.0001` cho Alert `Cắt lên -> Giá`; reset `ctx.setLineDash([])` trong `draw()`, trả `false` khi có `figures`; hỗ trợ bảng Quant cả khi `Overlay: ON` (Bottom Dock) và `OFF` (Sub-pane).
- **Pine Script v5/v6:** Cửa sổ `Calculated bars = 1500` chống timeout `RE10110`; FIFO object <500; `lookahead=barmerge.lookahead_off`; ép kiểu `na` rõ ràng; cấm từ khóa hệ thống làm tên biến; chốt tín hiệu trong `if barstate.isconfirmed`.

## 5. Luật An Toàn Tài Khoản Quỹ & VPS
- Tài khoản Quỹ tách biệt hoàn toàn với TK Cá Nhân (Personal/Growth).
- Cấm chạy song song 2 bot có `Daily PnL Correlation >= 0.90` trên cùng TK Quỹ.
- Tài khoản Quỹ BẮT BUỘC dùng **VPS IP riêng (Dedicated IP)**, không dùng VPS NAT dùng chung IP; khi live MT5 đặt `Max bars in chart = 5000`.
