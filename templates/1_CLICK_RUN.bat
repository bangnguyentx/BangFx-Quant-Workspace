@echo off
chcp 65001 >nul
title MT5 12-Month Quant Data Collector (1-Click)
echo =========================================================================
echo   MT5 12-MONTH QUANT DATA COLLECTOR (EUR, XAU, NAS100, USDJPY, GBPUSD)
echo   8 Khung: M1, M5, M10, M15, M30, H1, H4, D1 (12 Thang + 30 Ngay Warmup)
echo =========================================================================
echo.
echo [QUAN TRONG TRUOC KHI CHAY]:
echo   1. Mo phan mem MT5 va dang nhap san tai khoan san cua ban.
echo   2. Vao MT5 -^> Tools -^> Options -^> Charts -^> Max bars in chart: Unlimited.
echo      (Neu vua sua dong nay, hay tat MT5 mo lai 1 lan de M1 keo du 12 thang!)
echo   3. Khong chay song song cung luc voi bot backtest khac.
echo.
python --version >nul 2>&1
if errorlevel 1 (
    echo [LOI] May chua cai Python hoac chua tick 'Add Python to PATH'!
    echo Hay tai Python 3.11+ tu python.org va tick 'Add Python to PATH' khi cai.
    pause
    exit /b 1
)
echo [*] Kiem tra va cai thu vien MetaTrader5, pandas, numpy (neu thieu)...
python -c "import MetaTrader5, pandas, numpy" >nul 2>&1
if errorlevel 1 (
    pip install --upgrade MetaTrader5 pandas numpy
)
echo.
echo [*] Bat dau thu thap du lieu 12 thang (Che do Resume: BAT)...
python mt5_data_collector_12m.py --months 12 --warmup-days 30
echo.
if exist "MT5_Data_12M\data_audit_report.html" (
    echo [*] Dang mo bao cao kiem dinh data_audit_report.html...
    start "" "MT5_Data_12M\data_audit_report.html"
)
echo.
echo [XONG] Hay lay 2 file .zip sau ve may / Google Drive roi huy VPS:
echo   - MT5_Data_12M_M5_to_D1_Light.zip
echo   - MT5_Data_12M_M1_Full.zip
echo.
pause
