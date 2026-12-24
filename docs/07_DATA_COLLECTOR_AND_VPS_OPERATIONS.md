# 07. SỔ TAY KÉO DATA MT5 12 THÁNG & VẬN HÀNH VPS THỰC CHIẾN

## 1. Khi Nào Cần Kéo Lại Dữ Liệu 12 Tháng Mới?
Kho dữ liệu hiện tại trong `data/csv_12m/` đã đủ tới **07/12/2026**. Sau này (vd 3–6 tháng nữa) nếu bạn muốn cập nhật bộ dữ liệu mới nhất từ sàn MT5 trên Windows VPS, chỉ cần lấy 2 file trong `templates/`:
- `templates/mt5_data_collector_12m.py` *(đã vá lỗi pandas timestamp độ phân giải giây/micro-giây)*
- `templates/1_CLICK_RUN.bat`

### 4 Bước Kéo Đủ 40 File Không Bị Cắt Cụt M1:
1. Mở MT5 trên Windows VPS → đăng nhập đúng tài khoản sàn.
2. Bấm `Ctrl + O` (`Tools → Options → Charts`) → **`Max bars in chart: Unlimited`** → OK → **tắt MT5 mở lại 1 lần**.
3. Bấm `Ctrl + M` (`Market Watch`) → chuột phải → **`Show All`**.
4. Bấm đúp `1_CLICK_RUN.bat` (không chạy song song bot/script Python khác). Chờ 1–3 phút → kiểm tra `data_audit_report.html` báo xanh `OK_12M` → copy đè 40 CSV mới vào `data/csv_12m/`.

## 2. Checklist Cài Bot Lên MT5 VPS Chạy Live / Thi Quỹ
1. Chọn đúng 1 thư mục chiến lược trong `bots/PropFirm_ONLY/` (khuyên dùng `01_ALLSTAR_DEDUP_RECOMMENDED/A_Fastest_Pass_16Bots_AllStar_R0.25/` cho VPS 4GB RAM, hoặc `B_Compact_6Bot_Sniper_2GB_VPS/` cho VPS 2GB RAM).
2. Trong MT5 → `File → Open Data Folder → MQL5 → Experts` → dán toàn bộ file `.mq5` vào 1 thư mục con.
3. Mở MetaEditor (`F4`) → Compile (`F7`) → kiểm tra `0 errors`.
4. Mở đúng cặp tiền & đúng khung thời gian (để mở khung **`M10`** trên MT5: `Charts → Timeframes → Minutes → 10 Minutes`, hoặc chuột phải thanh công cụ → `Customize` thêm nút `M10`).
5. Bật `Algo Trading` (`Ctrl + E`) và tick `Allow Algo Trading` cho từng EA.
6. **Tối ưu RAM & Luật Quỹ:**
   - Hạ `Max bars in chart` xuống **`5000`**.
   - `Market Watch` → `Hide All` các cặp không chạy bot.
   - `Tools → Options → Server` → bỏ tick `Enable news`.
   - Đảm bảo VPS chạy tài khoản Quỹ dùng **IP riêng (Dedicated IP)**.
