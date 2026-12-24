# 08. BỘ 12 CÂU LỆNH MẪU COPY-PASTE DÙNG NGAY TRONG ANTIGRAVITY

Vì toàn bộ dữ liệu 12 tháng (`data/csv_12m/`), bộ luật, skill và danh sách bot đã nằm sẵn trong Project, bạn chỉ cần chọn 1 câu dưới đây để nhắn (không cần giải thích lại quy tắc):

---

### Nhóm 1: Kiểm định Video / PDF / Ảnh / Ý tưởng mới
1. **Kiểm định Video hoặc PDF chiến lược (Bóc phốt + Nâng cấp Quỹ):**
   > `/audit-video-or-pdf Xem kỹ video/PDF mình đính kèm, chạy kiểm định M1-Exact 2 luồng (Bản Gốc vs Bản Nâng Cấp Quỹ) trên data/csv_12m/ rồi xuất file zip chuẩn + kết luận thẳng có edge thật không.`
2. **Kiểm định 1 ý tưởng setup tự nghĩ trên cả 5 cặp:**
   > `/backtest-new-idea Kiểm định setup này trên cả 5 cặp (XAUUSD, NAS100, EURUSD, GBPUSD, USDJPY) từ M5 đến H1 bằng data/csv_12m/: [mô tả quy tắc vào lệnh + SL/TP của bạn]. Xuất báo cáo HTML và lọc con đạt chuẩn 5C Elite Quỹ.`
3. **Nâng cấp 1 bot đang có sẵn trong `bots/`:**
   > `Đọc file bot bots/PropFirm_ONLY/.../[ten_bot].mq5, kiểm định thêm bộ lọc [mô tả lọc mới] trên data/csv_12m/ xem PF OOS và MaxDD có cải thiện thật không rồi mới xuất bản nâng cấp.`

---

### Nhóm 2: Viết & Chuyển đổi Bot MQL5 (Parity 1:1)
4. **Port chiến lược từ Pine Script / JS / Python sang Bot MQL5:**
   > `/build-mql5-parity-ea Chuyển code dưới đây sang file .mq5 chuẩn Parity 1:1 (Wilder ATR, US DST, Custom Capital mặc định tắt, Auto-OFF, Portfolio Guard, ParityCheckMode + CSV log), cấp Magic mới từ 92001+ không trùng sổ cái.`
5. **Debug khi MT5 Strategy Tester ra lệnh lệch với Python/TradingView:**
   > `So sánh file ParityLog.csv mình gửi từ MT5 với log Python trong dự án, chỉ rõ dòng lệnh nào bị lệch đầu tiên (lệch ATR, lệch Pivot, lệch DST hay lệch Spread) và sửa phẫu thuật đúng chỗ lỗi trong file .mq5.`
6. **Gộp nhiều bot đơn lẻ thành 1 file Master Portfolio EA (1 chart chạy tất cả):**
   > `/build-mql5-parity-ea Gộp các bot XAUUSD trong danh mục [tên danh mục] thành 1 file Master EA chạy duy nhất trên 1 chart để tiết kiệm RAM VPS, giữ nguyên từng setup độc lập và không trùng Magic.`

---

### Nhóm 3: Viết Chỉ Báo The Free Chart JS & Pine Script v5
7. **Tạo chỉ báo The Free Chart JS kèm Alert sang Telegram/MT5:**
   > `/build-the-free-chart-js Chuyển setup [tên setup] thành chỉ báo The Free Chart (đúng 2 khối JSON + JS), hỗ trợ Alert Cắt lên -> Giá và bảng Quant Dashboard hiển thị gọn cả khi Overlay ON lẫn OFF.`
8. **Sửa lỗi chỉ báo The Free Chart cũ không làm mất tính năng cũ:**
   > `/build-the-free-chart-js Sửa phẫu thuật lỗi [mô tả lỗi] trong script The Free Chart mình dán dưới đây, giữ nguyên 100% các input và tính năng đang chạy tốt.`
9. **Viết chỉ báo Pine Script v5/v6 chống timeout:**
   > `/build-pine-v5-indicator Viết Pine Script v5 cho setup [tên setup] có Calculated bars, quản lý FIFO đối tượng và đồng nhất công thức để sau này port sang MQL5 1:1.`

---

### Nhóm 4: Quản lý Danh mục Quỹ & Cập nhật Dự án
10. **Gộp thêm bot mới vào gói Trade Quỹ & kiểm tra trùng lệnh:**
    > `/separate-prop-vs-personal Kiểm tra tương quan PnL ngày của bot mới này với 34 bot trong bots/PropFirm_ONLY/, nếu không trùng (Corr < 0.60) thì cập nhật vào danh mục All-Star và xuất lại HTML Dashboard.`
11. **Tính lại phân bổ Risk% cho tài khoản Quỹ cụ thể (vd $10k, $50k, $100k):**
    > `Mình chuẩn bị thi tài khoản FTMO $100,000 với danh mục ALL-STAR 16 bot (hoặc Sniper 6 bot). Tính giúp bảng Risk%, USD/lệnh, giới hạn lỗ ngày $ và cách chỉnh InpUseCustomCapital / InpEnablePortGuard an toàn nhất.`
12. **Lưu cập nhật vào bộ nhớ Workspace:**
    > `Cập nhật bot mới vừa chốt (Magic 92001) vào docs/06_COMPLETE_BOT_SUITES_AND_MAGIC_REGISTRY.md và catalogs/ để đồng bộ sổ cái dự án.`
