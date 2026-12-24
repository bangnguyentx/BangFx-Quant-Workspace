---
description: Kiểm định M1-Exact 2 luồng (Bản Gốc vs Bản Nâng Cấp Quỹ) cho Video, PDF, Ảnh hoặc Bài đăng chiến lược trên data/csv_12m/ và xuất ZIP chuẩn
---
# Workflow: /audit-video-or-pdf

1. Đọc `.agent/skills/quant-indicator-bot-pro/SKILL.md` và `docs/05_QUANT_LAB_M1_EXACT_AND_PROP_FIRM_METHODOLOGY.md`.
2. Bóc tách 100% quy tắc từ video/PDF/ảnh người dùng gửi (nến tín hiệu, múi giờ NY + DST, kiểu vào lệnh Market/Limit/OCO, SL, TP, giờ hủy lệnh, điều kiện lọc). Ghi rõ mọi giả định nếu nguồn nói chưa tường minh.
3. Đọc dữ liệu thật ngay tại `data/csv_12m/<SYMBOL>_<TF>.csv` (ưu tiên kiểm định cặp chính trong nguồn, đồng thời test chéo sang các cặp còn lại trong 5 cặp để kiểm tra tính phổ quát).
4. Chạy **Luồng 1 (Bản Gốc 100% đúng nguồn)** bằng Python M1-Exact (vào ở `M1_Open` + spread thật + comm + slip, chạm cả SL/TP tính thua SL, Warmup 30 ngày đầu).
5. Chạy **Luồng 2 (Bản Nâng Cấp Quỹ)** ghép thêm lọc HTF `H4+D1` (đã đóng), Auto-OFF Regime Guard (rút trên IS 6M đầu, kiểm chứng OOS 6M sau), và đối kháng 5 Exit Mode (`Full`, `AutoBE`, `Partial50+BE`, `EMA20/Chandelier Trail`, `Fib Ext`).
6. Chạy đầy đủ bài test Quỹ FTMO: `PF_IS`, `PF_OOS`, `Stress Spread 1.5x`, `MC 1,000 Ruin & MC95 DD`, `Sequential +10% & Full 2-Step Cycles`, `Rolling Pass % & Min/Med/Max Days`.
7. Xuất file ZIP Blueprint A (`<TenChienLuoc>_Audit_Suite.zip`):
   - `00_<TenChienLuoc>_Audit_Report.html` (Dark-theme, kết luận thẳng, bảng Trước vs Sau, SVG equity curve, bảng từng tháng)
   - `01_MQL5_EA/` (Bot `.mq5` Parity 1:1, Magic mới `92001+`)
   - `02_Chart_Scripts/` (Pine v5 và/hoặc The Free Chart JS nếu phù hợp)
   - `03_Python_Lab_And_Logs/` (Script Python chạy lại được + CSV nhật ký lệnh để diff 1:1 với MT5)
   - `HUONG_DAN_CAI_DAT_VA_PARITY.txt`
8. Trả lời bằng **Kết luận thẳng ở câu đầu**, bảng so sánh Luồng 1 vs Luồng 2, Hợp đồng Parity 1:1 và Checklist 3 bước kiểm chứng MT5.
