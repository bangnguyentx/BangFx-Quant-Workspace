---
description: Tách sạch bot Trade Quỹ riêng biệt, lọc trùng tương quan chéo, xếp hạng Pass nhanh nhất/nhiều lần nhất và xuất ZIP + HTML tương tác
---
# Workflow: /separate-prop-vs-personal

1. Đọc `docs/05_QUANT_LAB_M1_EXACT_AND_PROP_FIRM_METHODOLOGY.md` và `docs/06_COMPLETE_BOT_SUITES_AND_MAGIC_REGISTRY.md`.
2. Quét toàn bộ thư mục/ZIP bot đầu vào + nhật ký lệnh Parity tương ứng.
3. Loại bỏ hoàn toàn bot Personal / Turbo / HighFreq / Collector / JS khỏi gói Quỹ.
4. Tính thống kê chuẩn FTMO trên từng bot & từng danh mục: `Seq Pass +10%`, `Seq Full 2-Step (+10% -> +5%)`, `Rolling Pass %`, `Min/Med/Max Days`, `MC 1000 Ruin & MC95 DD`, và ma trận tương quan ngày (cảnh báo đỏ cặp `Corr >= 0.90`).
5. Đóng gói danh mục tinh tuyển đã lọc trùng và chỉnh sẵn Portfolio Risk% vào `.mq5` (đảm bảo Magic không trùng, cú pháp nguyên vẹn).
6. Xuất ZIP Blueprint B + `00_PROP_FIRM_DASHBOARD_REPORT.html` có nút bấm 1 chạm sắp xếp Pass nhanh nhất / nhiều lần nhất / an toàn nhất / PF / OOS.
