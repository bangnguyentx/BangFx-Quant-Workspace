# Archive Manifest — Các File Cũ / Trùng Lặp Đã Dọn Khỏi Root

Các file dưới đây đã được di chuyển khỏi thư mục gốc để tránh người dùng giải nén nhầm phiên bản lỗi thời.

| File Trong `archive/` | Lý Do Lưu Trữ / Thay Thế |
| :--- | :--- |
| `Evening_VN_MultiAsset_Pro_Indicator_And_Playbook_v2.zip` | Bản chỉ báo phiên tối v2 cũ — FAIL validate_tfc_schema.mjs (lỗi schema cũ) và đã bị thay thế hoàn toàn bởi `Evening_VN_MultiAsset_Pro_Indicator_And_Playbook_v3.zip`. |
| `NAS100_Evening_Zones_Indicator_And_Playbook.zip` | Bản chỉ báo vùng NAS100 v1 cũ — file MQL5 còn sót hàm `iATR()` (vi phạm chuẩn Wilder RMA) và đã được tích hợp + nâng cấp hoàn toàn trong `Evening_VN_MultiAsset_Pro_Indicator_And_Playbook_v3.zip`. |
| `Audit_Upgrade_And_NewAlpha_Report.html` | File báo cáo HTML lẻ nằm thừa ngoài root từ 24/12/2026 — bản chính thức đã được đóng gói gọn bên trong `V6_PropFirm_ZeroLeak_Suite_MT5.zip` (`03_Report_And_Parity_Logs/`). |
