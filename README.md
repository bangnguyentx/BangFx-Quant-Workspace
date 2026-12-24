# BangFx Quant & MQL5 Parity — GitHub Master Repository

Kho lưu trữ GitHub siêu nhẹ (~3 MB) tổng hợp **100% toàn bộ hệ thống nghiên cứu trading định lượng**:
- **Não bộ AI tự động nạp:** `GEMINI.md`, `AGENTS.md`, `.agent/rules/quant-master-rules.md`, skill `quant-indicator-bot-pro` (+ 4 file `references/`), và **6 lệnh `/`** (`/audit-video-or-pdf`, `/backtest-new-idea`, `/build-mql5-parity-ea`, `/build-the-free-chart-js`, `/build-pine-v5-indicator`, `/separate-prop-vs-personal`).
- **Toàn bộ Bot MT5 đã phân loại sạch (`bots/`):**
  - `bots/PropFirm_ONLY/` — 100% chỉ Trade Quỹ (16 Bot All-Star, 6 Bot Sniper VPS 2GB, 34 Bot độc lập, 4 Master, HTML Dashboard tương tác).
  - `bots/Apex_v4_2_Separate_21Bots/` — 21 Bot ICT × MSNR Apex v4.2 (11 Solo + 10 Combo).
  - `bots/Personal_Growth_v8_5/` — Tách riêng hoàn toàn bot Cá Nhân / Growth / Turbo.
  - `bots/TheFreeChart_JS_v8_5/` — 6 file JSON/JS chỉ báo The Free Chart 60fps.
- **10 Tài liệu chuyên khảo đầy đủ (`docs/00` → `docs/09`):** Hồ sơ trader, cơ chế Cấp Vốn Riêng / Portfolio Guard / DCA độc lập, Bách khoa 8+ phương pháp & setup, Kinh thánh MQL5 Parity 1:1, The Free Chart JS & Pine v5, Tiêu chuẩn Quỹ FTMO, **Sổ cái đầy đủ 100% Magic Number & 3 cặp cấm chạy chung**, Cấu hình VPS & Cài đặt MT5, và 12 câu lệnh mẫu copy-paste.
- **10 Bảng CSV đối chiếu (`catalogs/`), 6 Template code (`templates/`), và 2 PDF Swing Wave + 4 Báo cáo HTML (`references_library/`).**
- *Lưu ý:* 40 file nến CSV 12M (~160 MB) đã được bỏ ra khỏi repo qua `.gitignore` để nhẹ GitHub; khi cần chạy backtest trong Antigravity Remote chỉ cần bấm `+ -> Files` tải 2 file zip data lên.

---

## Cách Đưa Lên GitHub & Clone Vào Antigravity Remote (3 Bước)

### Bước 1: Tạo Repo trên GitHub (trên điện thoại hoặc PC)
1. Vào [github.com/new](https://github.com/new) → đặt tên repo là **`BangFx-Quant-Workspace`** → chọn **Private** (nên để riêng tư bảo mật bot) → bấm **Create repository**.
2. Giải nén `BangFx_Quant_GitHub_Repo.zip` rồi đẩy toàn bộ file bên trong lên repo (dùng GitHub Desktop / Git CLI / hoặc nút **Upload files** trên web GitHub).
   ```bash
   cd BangFx-Quant-Workspace
   git init
   git add .
   git commit -m "Initial BangFx Quant Master Workspace (No 12M CSVs)"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/BangFx-Quant-Workspace.git
   git push -u origin main
   ```

### Bước 2: Clone thẳng vào Antigravity App (Remote)
1. Mở **Antigravity App** → mục **Project (Remote)** → chọn **`From GitHub repo...`** (*Clone a repo into this environment*).
2. Chọn repo **`BangFx-Quant-Workspace`** → Antigravity tự động clone về và nạp toàn bộ `GEMINI.md`, `.agent/rules/`, `.agent/skills/`, `.agent/workflows/`.

### Bước 3: Sử dụng ngay
- Chọn model **`Orchestrator (Neon)`** (nhanh, chuẩn cho đa bước) hoặc **`Orchestrator (Carbon)`** (suy luận sâu).
- Bấm **`+` → `Actions`** (hoặc gõ `/`) để chạy nhanh 6 workflow, hoặc bấm **`+` → `Files`** để đính kèm 2 file data 12M / video / PDF khi cần chạy backtest M1-Exact.
