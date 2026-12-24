# 00. HỒ SƠ TRADER, TƯ DUY QUẢN TRỊ VỐN & QUY TẮC LÀM VIỆC

Tài liệu này giúp AI hiểu ngay phong cách làm việc, hạ tầng và các nguyên tắc sống còn của **Nguyễn Lương Bằng (BangFx)** để phối hợp ăn ý ngay từ tin nhắn đầu tiên.

---

## 1. Môi Trường Giao Dịch Thực Tế
- **Tài sản ưu tiên:**
  - Nhóm chủ lực: `XAUUSD` (Vàng), `NAS100` (`US100`), `EURUSD`.
  - Nhóm mở rộng đa dạng hóa: `GBPUSD`, `USDJPY` (và `BTCUSDT` khi nghiên cứu thêm).
- **Sàn giao dịch & Nền tảng:**
  - **MetaTrader 5 (MT5):** Sàn chính **Vantage Markets** (Standard STP & Cent — giờ server NY-Close `GMT+2` mùa đông / `GMT+3` mùa hè theo US DST), kèm tài khoản test Pepperstone Demo, FTMO Free Trial / Đánh giá Quỹ, EZ2Hub.
  - **TradingView bản thường (Free):** Bị giới hạn lịch sử (`M1` chỉ ~2 tuần, `M5` ~1 tháng) -> **KHÔNG dùng TradingView để backtest dài hạn**; luôn dùng dữ liệu 12–13 tháng thật trong `data/csv_12m/` để kiểm định định lượng.
  - **The Free Chart (KlineCharts v10+):** Chạy chỉ báo JavaScript 60fps, hiển thị bảng Quant Dashboard và bắn Alert `Cắt lên -> Giá` sang Telegram / MT5.

---

## 2. Tư Duy Định Lượng & Nguyên Tắc Tương Tác
1. **Không tạo ảo, không tô hồng:** Kết quả backtest phải chạy 100% bằng Python thật trên dữ liệu CSV thật. Setup nào lỗ hoặc không qua kiểm định OOS thì nói thẳng là **LOẠI**, không cố chỉnh thông số cho đẹp trên quá khứ.
2. **Chế độ 2 tốc độ (2-Speed Router):**
   - **Chạy thẳng 1 lèo (Auto-Execute):** Khi người dùng gửi kèm nguồn chiến lược (video, PDF, ảnh, code, file bot) hoặc gõ lệnh `/` -> tự đọc `data/csv_12m/`, chạy kiểm định, tạo file `.zip` và mở đầu bằng **Kết luận thẳng**.
   - **Hỏi nhanh 3–5 câu (gợi ý A/B/C):** Chỉ dùng khi người dùng đưa một ý tưởng rất rộng và chưa rõ phạm vi.

---

## 3. Giải Thích Dễ Hiểu 4 Cơ Chế Quản Trị Vốn Bắt Buộc Trong Mọi Bot

### A. Tách Bạch Tuyệt Đối Tài Khoản Quỹ vs Tài Khoản Tự Do
- **Tài khoản Quỹ (`bots/PropFirm_ONLY/`):** Kỷ luật sống còn là **không bao giờ vi phạm `-5%` lỗ ngày và `-10%` tổng DD**. Mục tiêu: `WorstDay < 2.5–3%`, `MaxDD < 5–6%`, `MC 1,000 Ruin < 1.0%`, `Rolling Pass >= 90–100%`.
- **Tài khoản Cá Nhân (`bots/Personal_Growth_v8_5/`):** Chấp nhận `MaxDD 8–15%` để tận dụng lãi kép tối đa (Calmar & tốc độ nhân tài khoản cao).
- **Tách TK Solo vs TK Combo (khi test Apex v4.2):** TK 1 chạy các bot Setup độc lập (`SOLO_ACC`), TK 2 chuyên chạy các bot Combo (`COMBO_ACC`).

### B. Cơ Chế Cấp Vốn Riêng Tính Lot (`InpUseCustomCapital` — MẶC ĐỊNH TẮT `false`)
- **Khi tắt (`false` — mặc định):** Bot tính lot trực tiếp trên `Account Equity` (hoặc `Balance`) thực tế của tài khoản MT5. Lý do mặc định tắt: khi bạn tạo đủ tài khoản riêng để test thì không cần chia vốn ảo.
- **Khi bật (`true`):** Dùng khi bạn chạy nhiều bot chung trên 1 tài khoản lớn (ví dụ TK `$10,000` hoặc `$100,000`) nhưng chỉ muốn cấp riêng một phần vốn cho từng bot tính lot:
  - **`ALLOC_FIXED_USD`:** Nhập cứng số tiền USD cấp cho bot (ví dụ: TK `$10,000` cấp `$2,000`/bot; TK `$100,000` cấp `$20,000`/bot).
  - **`ALLOC_PCT_OF_ACCOUNT`:** Nhập `%` tài khoản (ví dụ `20%` -> TK `$10k` tự ra `$2,000`, TK `$100k` tự ra `$20,000` mà không cần sửa lại tay).
  - **`InpMaxAllocatedUSD`:** Khóa trần số vốn tính lot tối đa (0 = không giới hạn).
  - **`InpDdOnAllocatedCap`:** `false` = đo `% MaxDD` trên toàn tài khoản (khuyên dùng cho Quỹ); `true` = đo `% MaxDD` trên riêng phần vốn cấp cho bot đó.

### C. Khiên Bảo Vệ Nhiều Bot Cùng Tài Khoản (`InpEnablePortGuard` — MẶC ĐỊNH TẮT `false`)
- Khi backtest 1 bot đơn lẻ trong Strategy Tester: giữ `false` để không bị can thiệp.
- Khi gắn nhiều bot chạy song song trên 1 tài khoản Quỹ: bật `true` để:
  1. Giới hạn tổng số lệnh mở cùng lúc trên 1 cặp tiền (`InpPortMaxTradesSym`, vd `2–3` lệnh).
  2. Giới hạn tổng `% Risk` đang mở đồng thời trên cùng 1 cặp (`InpPortMaxRiskPct`, vd `2.5%`).
  3. Khóa 2 bot không vào trùng chiều trên cùng 1 cây nến đóng cửa (`InpPortBlockSameBar = true`).

### D. Luật DCA Độc Lập (Áp Dụng Cho Mọi Chiến Lược Có DCA)
- Lệnh gốc gắn nhãn `ROOT|<setup>`, lệnh DCA gắn nhãn `DCA|<setup>`.
- Khi giá hồi về điểm entry/hòa vốn của lệnh DCA: **CHỈ chốt đóng riêng ticket DCA đó**, còn **lệnh gốc vẫn chạy tiếp cho đến khi chạm TP hoặc SL của chính nó**. Tuyệt đối không đóng gộp cả 2 lệnh.

---

## 4. Bảng Cấu Hình Windows VPS Chạy MT5 Live (Tối Ưu Chi Phí)
Yếu tố ăn RAM chính trên VPS là **số phần mềm MT5 mở song song** (~250–300 MB/MT5), còn mỗi chart gắn bot nhẹ chỉ tốn ~20–25 MB:

| Kịch bản chạy live | Số MT5 mở | Số Chart/Bot | RAM thực + 30% dự phòng | Cấu hình VPS khuyên dùng | Ghi chú bắt buộc |
| :--- | :---: | :---: | :---: | :--- | :--- |
| **1. 1 TK chạy 1 bot mạnh nhất** | 1 | 1 | ~1.9 GB | **1–2 vCPU / 2 GB RAM** | Ví dụ chạy lẻ `V8_F01` |
| **2. 1 TK chạy bộ Sniper 6 Bot** | 1 | 6 | ~2.1 GB | **2 vCPU / 2–4 GB RAM** | 6 chart, 4 cặp, PF 2.64, Ruin 0% |
| **3. TỐI ƯU NHẤT: 1 TK Tự Do + 1 TK Quỹ (all bot)** | 2 | 20–27 | ~3.1 GB | **2 vCPU / 4 GB RAM** | Tiết kiệm nhất; tách bot bằng Magic Number |
| **4. 5 TK Tự Do + 1 TK Quỹ** | 6 | 7–10 | ~3.9 GB | **2–4 vCPU / 4–6 GB RAM** | Dùng khi muốn tách riêng 5 TK nhỏ |
| **5. Mỗi bot 1 TK (15 TK) + 1 TK Quỹ** | 16 | 17 | ~7.8 GB | **4 vCPU / 8 GB RAM** (SSD ≥ 50GB) | Đắt gấp đôi TH3, chỉ dùng nếu bắt buộc |

> **Cảnh báo Quỹ FTMO:** Tài khoản Quỹ **BẮT BUỘC** thuê VPS có **IP riêng (Dedicated IP)** — tuyệt đối không dùng VPS NAT dùng chung IP. Trên MT5 live luôn hạ `Max bars in chart = 5000`, `Hide All` mã thừa và tắt `Enable news`.
