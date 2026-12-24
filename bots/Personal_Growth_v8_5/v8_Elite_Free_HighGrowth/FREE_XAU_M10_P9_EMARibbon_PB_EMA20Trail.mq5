//+------------------------------------------------------------------+
//| FREE_XAU_M10_P9_EMARibbon_PB_EMA20Trail.mq5                      |
//| V8_G01 — XAUUSD M10 P9_EMA_Ribbon_PB (H4+D1 | EMA20_TRAIL_12R)   |
//| Tier: TRADE_TU_DO                                                |
//| 13M M1-Exact: FTMO(0.40%):+49.8% DD-6.3% | Free(0.75%):+108.8% | |
//+------------------------------------------------------------------+
#property copyright "Apex v8 Elite FTMO vs Growth Suite (1:1 Parity Bridge)"
#property version   "8.00"
#property description "V8_G01 — XAUUSD M10 P9_EMA_Ribbon_PB (H4+D1 | EMA20_TRAIL_12R)"
#property description "Tier: TRADE_TU_DO | Magic: 81011"
#property description "13M M1-Exact: FTMO(0.40%):+49.8% DD-6.3% | Free(0.75%):+108.8% | PF:1.86"
#property strict

#include <Trade\Trade.mqh>

#define BOT_ID        "V8_G01"
#define BOT_TIER      "TRADE_TU_DO"
#define BOT_SETUP_TAG "P9_EMA_Ribbon_PB"
#define BOT_MODE_NUM  1
#define BOT_SYM_TAG   "XAUUSD"
#define BOT_REC_TF    PERIOD_M10
#define BOT_TF_TAG    "M10"
#define BOT_BT_REF    "FTMO(0.40%):+49.8% DD-6.3% | Free(0.75%):+108.8% | PF:1.86"

enum ENUM_CAP_SRC     { CAP_BALANCE = 0, CAP_EQUITY = 1 };
enum ENUM_ALLOC_MODE  { ALLOC_FIXED_USD = 0, ALLOC_PCT_ACCOUNT = 1 };
enum ENUM_SIZING_MODE { SIZE_RISK_PCT = 0, SIZE_FIXED_LOT = 1 };
enum ENUM_MAXDD_MODE  { DD_TRAILING_PEAK = 0, DD_STATIC_INIT = 1 };
enum ENUM_EXIT_V8     { EXIT_CHAND_PURE = 0, EXIT_EMA20_TRAIL = 1, EXIT_AUTOBE_RR = 2, EXIT_PART50_CHAND = 3 };

//=== 1. MASTER SWITCH, CAPITAL, RISK & FTMO PROP-FIRM SHIELDS ===
input group "=== 1. BAT/TAT BOT, VON, % RISK (FTMO / TU DO) & KHIEN FTMO ==="
input bool             inpEnableTrading            = true;               // [BAT/TAT] Cho phep mo lenh moi
input bool             inpEnforceTimeframe         = false;              // [BAT/TAT] Khoa dung khung M10
input bool             inpShowPanel                = true;               // [BAT/TAT] Hien Mini Quant Dashboard
input ulong            inpMagicNumber              = 81011;          // Magic Number rieng biet
input ENUM_CAP_SRC     inpCapitalSource            = CAP_BALANCE;        // Nguon von (Balance / Equity)
input bool             inpUseCustomCapital         = false;              // [BAT/TAT] Cap von tinh lot rieng (Mac dinh TAT)
input ENUM_ALLOC_MODE  inpCustomCapitalMode        = ALLOC_FIXED_USD;    //   -> Kieu cap von (USD co dinh | % Tai khoan)
input double           inpCustomCapitalUsd         = 10000.0;            //   -> Von cap rieng USD
input double           inpCapitalAllocPct          = 25.0;               //   -> % Von cap cho bot
input ENUM_SIZING_MODE inpSizingMode               = SIZE_RISK_PCT;      // Che do tinh lot (% Risk / Fixed Lot)
input double           inpRiskPct                  = 0.75;       // Risk mac dinh (%) [FTMO: 0.40% | TuDo: 0.75%]
input double           inpFixedLot                 = 0.10;               // Lot co dinh
input bool             inpEnableMaxDdGuard         = true;               // [BAT/TAT] Khien MaxDD tong (FTMO < 10%, dat 5.5-6%)
input ENUM_MAXDD_MODE  inpMaxDdMode                = DD_TRAILING_PEAK;   //   -> Kieu do MaxDD (Trailing Peak / Static)
input double           inpMaxTotalDdPct            = 12.0;       //   -> Nguong MaxDD toi da (%)
input bool             inpCloseAllOnMaxDd          = true;               //   -> Dong het lenh bot khi cham MaxDD
input bool             inpEnableDailyLossGuard     = true;               // [BAT/TAT] Khien Lo Ngay FTMO (FTMO < 5%, dat 2.5%)
input double           inpDailyLossLimitPct        = 2.5;                //   -> Gioi han Lo Ngay (%)
input bool             inpCloseAllOnDailyLoss      = true;               //   -> Dong het lenh bot khi cham Lo Ngay
input bool             inpEnableLossStreakGuard    = false;              // [BAT/TAT] Tam nghi trong ngay khi dinh chuoi thua
input int              inpMaxConsecLosses          = 4;                  //   -> Chuoi thua lien tiep toi da

//=== 2. HTF TREND ALIGNMENT (ZERO-LOOKAHEAD H1 / H4 / D1) ===
input group "=== 2. DONG BO DA KHUNG ZERO-LOOKAHEAD (H1 / H4 / D1) ==="
input bool             inpUseH1Filter              = false;         // [BAT/TAT] Loc H1 Trend (EMA20/50 + Close)
input bool             inpUseH4Filter              = true;         // [BAT/TAT] Loc H4 Trend (EMA20/50 + Close)
input bool             inpUseD1Filter              = true;         // [BAT/TAT] Loc D1 Macro Trend (EMA10/20 + Close)
input int              inpTodRvolDays              = 12;                 // So ngay tinh TOD-RVOL (chi dung cho bot M1Delta)

//=== 3. EXIT ENGINE (EMA20 TRAIL / CHANDELIER 15R / AUTO BE 4.0) ===
input group "=== 3. QUAN LY LENH (EMA20 TRAIL / CHANDELIER 15R / AUTO BE) ==="
input ENUM_EXIT_V8     inpExitMode                 = EXIT_EMA20_TRAIL;      // Che do thoat lenh toi uu (EMA20_TRAIL_12R)
input double           inpTargetRr                 = 4.0;      // Fixed R:R (cho AutoBE 2.5 / 3.5 / 4.0)
input double           inpBeTriggerR               = 1.0;      // Moc keo hoa von BE (x R)
input double           inpTrailAtrMult             = 0.5;     // He so Trail (Chandelier 2.5/3.0x hoac EMA20 0.5x ATR)
input double           inpHardCapR                 = 12.0;     // Tran TP toi da khi tha song (12.0R / 15.0R)
input double           inpSlAtrPad                 = 0.35;               // Dem SL sau rau (x ATR14)
input double           inpMinSlAtr                 = 0.75;               // San SL toi thieu (x ATR14)
input int              inpCooldownBars             = 2;                  // Cooldown toi thieu giua 2 lenh (nen)
input int              inpMaxHoldBars              = 280;                // Dong Mark-to-Market sau N nen (0 = Tat)

//=== 4. REAL-MARKET FILTERS, SESSIONS, WEEKDAYS & PORTFOLIO GUARD ===
input group "=== 4. BO LOC THUC CHIEN, PHIEN NY, THU T2-T6 & PORTFOLIO GUARD ==="
input bool             inpAllowBuy                 = true;               // [BAT/TAT] Cho phep BUY
input bool             inpAllowSell                = true;               // [BAT/TAT] Cho phep SELL
input bool             inpTradeAsia                = true;               // [BAT/TAT] Phien Asia (20:00-00:00 NY)
input bool             inpTradeLondon              = true;               // [BAT/TAT] Phien London (02:00-05:00 NY)
input bool             inpTradeNyAm                = true;               // [BAT/TAT] Phien NY AM (08:30-11:00 NY)
input bool             inpTradeNyPm                = true;               // [BAT/TAT] Phien NY PM (13:30-16:00 NY)
input bool             inpTradeOffHours            = true;               // [BAT/TAT] Gio Ngoai Phien
input bool             inpTradeMon                 = true;               // [BAT/TAT] Thu 2 (Mon)
input bool             inpTradeTue                 = true;               // [BAT/TAT] Thu 3 (Tue)
input bool             inpTradeWed                 = true;               // [BAT/TAT] Thu 4 (Wed)
input bool             inpTradeThu                 = true;               // [BAT/TAT] Thu 5 (Thu)
input bool             inpTradeFri                 = true;               // [BAT/TAT] Thu 6 (Fri)
input bool             inpEnableSpreadToSlFilter   = true;               // [BAT/TAT] Loc ty le Spread / SL
input double           inpMaxSpreadToSlRatio       = 0.12;      //   -> Spread toi da (% cua SL)
input int              inpMaxSpreadPoints          = 60;     //   -> Tran Spread tuyet doi (points, 0 = Tat)
input int              inpSlippagePoints           = 20;                 //   -> Truot gia toi da (points)
input bool             inpEnableRolloverLock       = true;               // [BAT/TAT] Khoa gio giao ngay UTC 21:55-22:15
input bool             inpEnablePortfolioGuard     = false;              // [BAT/TAT] Chong trung lenh nhieu bot (GlobalVariable)
input string           inpPortfolioGroupTag        = "V8_XAUUSD";   //   -> Nhom tai khoan
input int              inpPortfolioMaxOpenTrades   = 4;                  //   -> Max lenh dong thoi ca nhom
input double           inpPortfolioMaxRiskPct      = 2.5;                //   -> Max % rui ro dang mo ca nhom

//=== 5. PARITY BRIDGE (DUAL VERIFICATION MODE) ===
input group "=== 5. PARITY BRIDGE (DOI CHIEU 1:1 PYTHON M1-EXACT / JS) ==="
input bool             inpParityCheckMode          = false;              // [BAT/TAT] Dual Verification Mode (bo qua loc san)
input bool             inpExportParityCsv          = false;              // [BAT/TAT] Xuat CSV doi chieu vao MQL5/Files/
input int              inpBacktestGmtOffset        = 2;                  // Mui gio server san (GMT+2/+3) cho Strategy Tester

struct SPosV8 {
   ulong    ticket;
   bool     isBull;
   double   entry;
   double   origSl;
   double   beTrig;
   double   hardTp;
   double   bestExt;
   bool     hitS1;
   datetime openBarT;
};

CTrade   g_trade;
SPosV8   g_pos[];
datetime g_lastBarTime = 0;
int      g_barCount = 0, g_lastEntryBar = -999, g_tradeSeq = 0, g_lastNyDay = -1;
double   g_initCap = 0.0, g_peakEq = 0.0, g_dayStartEq = 0.0, g_maxDdSeen = 0.0;
bool     g_maxDdLock = false, g_dailyLock = false, g_streakLock = false;
datetime g_lastHudT = 0;
string   g_csvName = "";

datetime BarTimeToUtc(datetime barT)
{
   if(MQLInfoInteger(MQL_TESTER)) return barT - inpBacktestGmtOffset * 3600;
   long diff = (long)TimeCurrent() - (long)TimeGMT();
   return barT - (datetime)((long)MathRound((double)diff / 900.0) * 900);
}

bool IsUsDstUtc(datetime utcT)
{
   MqlDateTime dt; TimeToStruct(utcT, dt);
   if(dt.mon < 3 || dt.mon > 11) return false;
   if(dt.mon > 3 && dt.mon < 11) return true;
   int prevSun = dt.day - dt.day_of_week;
   if(dt.mon == 3) { if(prevSun > 7) return true; if(prevSun < 7) return false; return (dt.day_of_week == 0) ? (dt.hour >= 7) : true; }
   if(prevSun < 1) return true; if(prevSun > 1) return false; return (dt.day_of_week == 0) ? (dt.hour < 6) : false;
}

void GetNyParts(datetime utcT, int &nyMod, int &nyDay, int &nyDow)
{
   int off = IsUsDstUtc(utcT) ? -4 : -5;
   MqlDateTime dt; TimeToStruct(utcT + off * 3600, dt);
   nyMod = dt.hour * 60 + dt.min; nyDay = dt.year * 10000 + dt.mon * 100 + dt.day; nyDow = dt.day_of_week;
}

bool InRangeMod(int m, int s, int e) { return (s < e) ? (m >= s && m < e) : (m >= s || m < e); }
bool IsSessionOk(int m) { if(InRangeMod(m,510,660)) return inpTradeNyAm; if(InRangeMod(m,120,300)) return inpTradeLondon; if(InRangeMod(m,810,960)) return inpTradeNyPm; if(InRangeMod(m,1200,0)) return inpTradeAsia; return inpTradeOffHours; }
bool IsDowOk(int d) { if(d==1) return inpTradeMon; if(d==2) return inpTradeTue; if(d==3) return inpTradeWed; if(d==4) return inpTradeThu; if(d==5) return inpTradeFri; return true; }

void CalcWilderRMA(const double &in[], int n, int len, double &out[])
{
   ArrayResize(out, n); double s = 0.0;
   for(int i = 0; i < n; i++) { if(i < len) { s += in[i]; out[i] = s / (i + 1); } else out[i] = (out[i - 1] * (len - 1) + in[i]) / len; }
}

void CalcEMA(const double &in[], int n, int len, double &out[])
{
   ArrayResize(out, n); if(n <= 0) return;
   double k = 2.0 / (len + 1.0); out[0] = in[0];
   for(int i = 1; i < n; i++) out[i] = in[i] * k + out[i - 1] * (1.0 - k);
}

void CalcSMA(const double &in[], int n, int len, double &out[])
{
   ArrayResize(out, n); double s = 0.0;
   for(int i = 0; i < n; i++) { s += in[i]; if(i >= len) s -= in[i - len]; out[i] = s / MathMin(i + 1, len); }
}

void CalcWilderATR(const MqlRates &r[], int n, int len, double &atr[])
{
   double tr[]; ArrayResize(tr, n); tr[0] = r[0].high - r[0].low;
   for(int i = 1; i < n; i++)
      tr[i] = MathMax(r[i].high - r[i].low, MathMax(MathAbs(r[i].high - r[i - 1].close), MathAbs(r[i].low - r[i - 1].close)));
   CalcWilderRMA(tr, n, len, atr);
}

void CalcWilderRSI(const double &cl[], int n, int len, double &rsi[])
{
   double g[], l[], ag[], al[]; ArrayResize(g, n); ArrayResize(l, n); ArrayResize(rsi, n);
   g[0] = 0.0; l[0] = 0.0;
   for(int i = 1; i < n; i++) { double d = cl[i] - cl[i - 1]; g[i] = (d > 0) ? d : 0.0; l[i] = (d < 0) ? -d : 0.0; }
   CalcWilderRMA(g, n, len, ag); CalcWilderRMA(l, n, len, al);
   for(int i = 0; i < n; i++)
   {
      if(al[i] <= 1e-12) rsi[i] = (ag[i] > 1e-12) ? 100.0 : 50.0;
      else rsi[i] = 100.0 - 100.0 / (1.0 + ag[i] / al[i]);
   }
}

void CalcSuperTrend(const MqlRates &r[], int n, const double &atr10[], double mult, int &stDir[])
{
   ArrayResize(stDir, n); double fu[], fl[]; ArrayResize(fu, n); ArrayResize(fl, n);
   fu[0] = (r[0].high + r[0].low) * 0.5 + mult * atr10[0];
   fl[0] = (r[0].high + r[0].low) * 0.5 - mult * atr10[0];
   stDir[0] = 1;
   for(int i = 1; i < n; i++)
   {
      double hl2 = (r[i].high + r[i].low) * 0.5;
      double ub = hl2 + mult * atr10[i], lb = hl2 - mult * atr10[i];
      fu[i] = (ub < fu[i - 1] || r[i - 1].close > fu[i - 1]) ? ub : fu[i - 1];
      fl[i] = (lb > fl[i - 1] || r[i - 1].close < fl[i - 1]) ? lb : fl[i - 1];
      if(stDir[i - 1] == 1) stDir[i] = (r[i].close < fl[i]) ? -1 : 1;
      else                  stDir[i] = (r[i].close > fu[i]) ?  1 : -1;
   }
}

void CalcUtcDailyVwap(const MqlRates &r[], int n, double &vwap[])
{
   ArrayResize(vwap, n); double cpv = 0.0, cv = 0.0; long ld = -1;
   for(int i = 0; i < n; i++)
   {
      long dk = (long)(BarTimeToUtc(r[i].time) / 86400);
      if(dk != ld) { ld = dk; cpv = 0.0; cv = 0.0; }
      double tp = (r[i].high + r[i].low + r[i].close) / 3.0, vl = MathMax(1.0, (double)r[i].tick_volume);
      cpv += tp * vl; cv += vl; vwap[i] = cpv / cv;
   }
}

double CalcTodRvolAtLast(const MqlRates &r[], int n, int lbDays)
{
   if(n < 20) return 1.0;
   int last = n - 1, slot = (int)((BarTimeToUtc(r[last].time) % 86400) / 60);
   double sv = 0.0; int cnt = 0;
   for(int k = last - 1; k >= 0 && cnt < lbDays; k--)
      if((int)((BarTimeToUtc(r[k].time) % 86400) / 60) == slot) { sv += MathMax(1.0, (double)r[k].tick_volume); cnt++; }
   return (cnt >= 3 && sv > 1e-6) ? (MathMax(1.0, (double)r[last].tick_volume) / (sv / (double)cnt)) : 1.0;
}

double GetClosedBarM1Delta(datetime barOpen, int pSec)
{
   MqlRates m1[]; ArraySetAsSeries(m1, false);
   int cnt = CopyRates(_Symbol, PERIOD_M1, barOpen, barOpen + pSec - 1, m1);
   if(cnt <= 0) return 0.0;
   double sdv = 0.0, sv = 0.0;
   for(int k = 0; k < cnt; k++) { double v = MathMax(1.0, (double)m1[k].tick_volume); sv += v; if(m1[k].close > m1[k].open) sdv += v; else if(m1[k].close < m1[k].open) sdv -= v; }
   return (sv > 0.0) ? (sdv / sv) : 0.0;
}

bool GetClosedEmaBias(ENUM_TIMEFRAMES tf, int fastLen, int slowLen, int minIdx, datetime cClose, int &bias)
{
   bias = 0; MqlRates hr[]; ArraySetAsSeries(hr, false);
   int m = CopyRates(_Symbol, tf, 0, MathMax(120, slowLen + 70), hr);
   if(m < minIdx + 5) return false;
   int pSec = PeriodSeconds(tf), idx = -1;
   for(int i = m - 1; i >= 0; i--) if(hr[i].time + pSec <= cClose) { idx = i; break; }
   if(idx < minIdx) return false;
   double cl[], ef[], es[]; ArrayResize(cl, m); for(int i = 0; i < m; i++) cl[i] = hr[i].close;
   CalcEMA(cl, m, fastLen, ef); CalcEMA(cl, m, slowLen, es);
   if(ef[idx] > es[idx] && cl[idx] > es[idx]) bias = 1;
   else if(ef[idx] < es[idx] && cl[idx] < es[idx]) bias = -1;
   return true;
}

double GetEffCap()
{
   double b = (inpCapitalSource == CAP_EQUITY) ? MathMax(1.0, AccountInfoDouble(ACCOUNT_EQUITY)) : MathMax(1.0, AccountInfoDouble(ACCOUNT_BALANCE));
   if(!inpUseCustomCapital) return b;
   if(inpCustomCapitalMode == ALLOC_PCT_ACCOUNT) return MathMax(1.0, b * (MathMax(1.0, MathMin(100.0, inpCapitalAllocPct)) / 100.0));
   return (inpCustomCapitalUsd > 0.0) ? inpCustomCapitalUsd : b;
}

double NormLot(double raw)
{
   double mn = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN), mx = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX), st = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(st <= 0.0) st = 0.01;
   return NormalizeDouble(MathMax(mn, MathMin(mx, MathFloor(raw / st + 1e-9) * st)), 2);
}

bool CanPartialHalf(double v, double &hv)
{
   double mn = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN), st = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(st <= 0.0) st = 0.01;
   double h = MathFloor((v * 0.5) / st + 1e-9) * st;
   if(h >= mn - 1e-9 && (v - h) >= mn - 1e-9) { hv = NormalizeDouble(h, 2); return true; }
   hv = 0.0; return false;
}

double CalcLot(double entryP, double slP)
{
   if(inpSizingMode == SIZE_FIXED_LOT) return NormLot(inpFixedLot);
   double dist = MathAbs(entryP - slP), tv = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE), ts = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(dist <= 0.0 || tv <= 0.0 || ts <= 0.0) return NormLot(inpFixedLot);
   return NormLot((GetEffCap() * (inpRiskPct / 100.0)) / ((dist / ts) * tv));
}

int CountMyOpen()
{
   int c = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(PositionSelectByTicket(tk) && PositionGetString(POSITION_SYMBOL) == _Symbol && (ulong)PositionGetInteger(POSITION_MAGIC) == inpMagicNumber) c++;
   }
   return c;
}

void CloseAllMyPositions()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(PositionSelectByTicket(tk) && PositionGetString(POSITION_SYMBOL) == _Symbol && (ulong)PositionGetInteger(POSITION_MAGIC) == inpMagicNumber)
         g_trade.PositionClose(tk);
   }
}

bool CheckPortfolioGuard(int dirNum, datetime barT)
{
   string kBar = StringFormat("APEXV8_PG_%s_%s_%s", inpPortfolioGroupTag, _Symbol, (dirNum > 0 ? "B" : "S"));
   if(GlobalVariableCheck(kBar) && MathAbs((double)barT - GlobalVariableGet(kBar)) < 300.0) return false;
   int totOpen = 0; double totRiskUsd = 0.0;
   double tv = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE), ts = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(!PositionSelectByTicket(tk) || PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      ulong mg = (ulong)PositionGetInteger(POSITION_MAGIC);
      if(mg < 80000 || mg > 89999) continue;
      totOpen++;
      double pSl = PositionGetDouble(POSITION_SL);
      if(pSl > 0.0 && tv > 0.0 && ts > 0.0)
      {
         double d = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? MathMax(0.0, PositionGetDouble(POSITION_PRICE_OPEN) - pSl) : MathMax(0.0, pSl - PositionGetDouble(POSITION_PRICE_OPEN));
         totRiskUsd += (d / ts) * tv * PositionGetDouble(POSITION_VOLUME);
      }
   }
   if(inpPortfolioMaxOpenTrades > 0 && totOpen >= inpPortfolioMaxOpenTrades) return false;
   if(inpPortfolioMaxRiskPct > 0.0)
   {
      double ab = MathMax(1.0, AccountInfoDouble(ACCOUNT_BALANCE));
      if(((totRiskUsd + GetEffCap() * (inpRiskPct / 100.0)) / ab) * 100.0 > inpPortfolioMaxRiskPct + 0.01) return false;
   }
   return true;
}

void AppendParityCsv(int seq, datetime barUtc, double barOpen, string dirStr, double sigBid,
                     double fillP, double origSl, double tp1, double tp, double atrV, double rvolV, double deltaV, string reason)
{
   if(!inpExportParityCsv) return;
   bool ex = FileIsExist(g_csvName);
   int h = FileOpen(g_csvName, FILE_READ | FILE_WRITE | FILE_CSV | FILE_ANSI, ',');
   if(h == INVALID_HANDLE) return;
   if(!ex) FileWrite(h, "TradeSeq","BarTimeUTC","BarOpen","Dir","SetupID","SignalBid","FillPrice","OrigSL","TP1","TP","ATR14","TOD_RVOL","M1_Delta","ExitReason");
   else FileSeek(h, 0, SEEK_END);
   FileWrite(h, seq, TimeToString(barUtc, TIME_DATE | TIME_MINUTES), DoubleToString(barOpen, _Digits),
             dirStr, BOT_SETUP_TAG, DoubleToString(sigBid, _Digits), DoubleToString(fillP, _Digits),
             DoubleToString(origSl, _Digits), DoubleToString(tp1, _Digits), DoubleToString(tp, _Digits),
             DoubleToString(atrV, 5), DoubleToString(rvolV, 3), DoubleToString(deltaV, 3), reason);
   FileClose(h);
}

void CollectHistoryStats(int &tot, int &wins, int &curLS, double &netU, double &gW, double &gL)
{
   tot = 0; wins = 0; curLS = 0; netU = 0.0; gW = 0.0; gL = 0.0;
   if(!HistorySelect(0, TimeCurrent())) return;
   for(int i = 0; i < HistoryDealsTotal(); i++)
   {
      ulong dt = HistoryDealGetTicket(i);
      if(dt == 0 || HistoryDealGetString(dt, DEAL_SYMBOL) != _Symbol || (ulong)HistoryDealGetInteger(dt, DEAL_MAGIC) != inpMagicNumber) continue;
      long et = HistoryDealGetInteger(dt, DEAL_ENTRY);
      if(et != DEAL_ENTRY_OUT && et != DEAL_ENTRY_OUT_BY) continue;
      double p = HistoryDealGetDouble(dt, DEAL_PROFIT) + HistoryDealGetDouble(dt, DEAL_SWAP) + HistoryDealGetDouble(dt, DEAL_COMMISSION);
      tot++; netU += p;
      if(p > 0.001) { wins++; gW += p; curLS = 0; } else if(p < -0.001) { gL += MathAbs(p); curLS++; }
   }
}

void ManagePositions(bool isNewBar, double closedAtr1, double closedEma20_1)
{
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID), ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double minStop = MathMax(SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL), SymbolInfoInteger(_Symbol, SYMBOL_TRADE_FREEZE_LEVEL)) * _Point;

   for(int m = ArraySize(g_pos) - 1; m >= 0; m--)
      if(!PositionSelectByTicket(g_pos[m].ticket))
         { int l = ArraySize(g_pos) - 1; if(m < l) g_pos[m] = g_pos[l]; ArrayResize(g_pos, l); }

   for(int m = 0; m < ArraySize(g_pos); m++)
   {
      ulong tk = g_pos[m].ticket;
      if(!PositionSelectByTicket(tk)) continue;
      bool isB = g_pos[m].isBull;
      double curSl = PositionGetDouble(POSITION_SL), curTp = PositionGetDouble(POSITION_TP), vol = PositionGetDouble(POSITION_VOLUME);

      if(isNewBar && inpMaxHoldBars > 0 && iBarShift(_Symbol, _Period, g_pos[m].openBarT, false) >= inpMaxHoldBars)
         { g_trade.PositionClose(tk); continue; }

      if(!g_pos[m].hitS1)
      {
         bool hit = inpParityCheckMode
                    ? (isNewBar && (isB ? (iHigh(_Symbol, _Period, 1) >= g_pos[m].beTrig) : (iLow(_Symbol, _Period, 1) <= g_pos[m].beTrig)))
                    : (isB ? (bid >= g_pos[m].beTrig) : (ask <= g_pos[m].beTrig));
         if(hit)
         {
            if(inpExitMode == EXIT_PART50_CHAND) { double hv = 0.0; if(CanPartialHalf(vol, hv)) g_trade.PositionClosePartial(tk, hv); }
            double nsl = NormalizeDouble(g_pos[m].entry, _Digits);
            bool safe = isB ? ((bid - nsl) > minStop) : ((nsl - ask) > minStop);
            bool imp  = isB ? (curSl < nsl - _Point) : (curSl > nsl + _Point || curSl == 0.0);
            if(safe && imp) g_trade.PositionModify(tk, nsl, curTp);
            g_pos[m].hitS1 = true;
            g_pos[m].bestExt = isB ? MathMax(g_pos[m].entry, bid) : MathMin(g_pos[m].entry, ask);
         }
      }
      else if(isNewBar && closedAtr1 > 0.0 && (inpExitMode == EXIT_CHAND_PURE || inpExitMode == EXIT_PART50_CHAND || inpExitMode == EXIT_EMA20_TRAIL))
      {
         double cand = curSl;
         if(inpExitMode == EXIT_EMA20_TRAIL && closedEma20_1 > 0.0)
            cand = NormalizeDouble(isB ? (closedEma20_1 - closedAtr1 * inpTrailAtrMult) : (closedEma20_1 + closedAtr1 * inpTrailAtrMult), _Digits);
         else
         {
            double h1 = iHigh(_Symbol, _Period, 1), l1 = iLow(_Symbol, _Period, 1);
            if(isB) { if(h1 > g_pos[m].bestExt) g_pos[m].bestExt = h1; cand = NormalizeDouble(g_pos[m].bestExt - closedAtr1 * inpTrailAtrMult, _Digits); }
            else    { if(l1 < g_pos[m].bestExt) g_pos[m].bestExt = l1; cand = NormalizeDouble(g_pos[m].bestExt + closedAtr1 * inpTrailAtrMult, _Digits); }
         }
         if(isB && cand > curSl + _Point && cand >= g_pos[m].entry && (bid - cand) > minStop) g_trade.PositionModify(tk, cand, curTp);
         else if(!isB && (cand < curSl - _Point || curSl == 0.0) && cand <= g_pos[m].entry && (cand - ask) > minStop) g_trade.PositionModify(tk, cand, curTp);
      }
   }
}

void EvaluateAndExecute(double &outAtr1, double &outEma20_1)
{
   outAtr1 = 0.0; outEma20_1 = 0.0;
   int need = (BOT_MODE_NUM == 5) ? MathMin(4500, MathMax(260, (inpTodRvolDays + 3) * (86400 / MathMax(60, PeriodSeconds(_Period))))) : 240;

   MqlRates r[]; ArraySetAsSeries(r, false);
   int n = CopyRates(_Symbol, _Period, 1, need, r);
   if(n < 80) return;

   double cl[], bd[], rng[], atr[], atr10[], e9[], e20[], e21[], e50[], ab[], rsi4[], vwap[];
   int stDir[];
   ArrayResize(cl, n); ArrayResize(bd, n); ArrayResize(rng, n);
   for(int i = 0; i < n; i++) { cl[i] = r[i].close; bd[i] = MathAbs(r[i].close - r[i].open); rng[i] = MathMax(_Point, r[i].high - r[i].low); }
   CalcWilderATR(r, n, 14, atr);
   CalcEMA(cl, n, 9, e9); CalcEMA(cl, n, 20, e20); CalcEMA(cl, n, 21, e21); CalcEMA(cl, n, 50, e50);
   CalcSMA(bd, n, 14, ab);
   if(BOT_MODE_NUM == 2) CalcWilderRSI(cl, n, 4, rsi4);
   if(BOT_MODE_NUM == 6 || BOT_MODE_NUM == 11) CalcUtcDailyVwap(r, n, vwap);
   if(BOT_MODE_NUM == 9) { CalcWilderATR(r, n, 10, atr10); CalcSuperTrend(r, n, atr10, 2.5, stDir); }

   int i = n - 1; double a = atr[i];
   outAtr1 = a; outEma20_1 = e20[i];
   if(a <= 1e-9 || !inpEnableTrading) return;
   if(inpEnforceTimeframe && _Period != BOT_REC_TF) return;
   if(CountMyOpen() >= 1) return;
   if(g_barCount - g_lastEntryBar < inpCooldownBars) return;

   datetime utcT = BarTimeToUtc(r[i].time); MqlDateTime udt; TimeToStruct(utcT, udt);
   if(!inpParityCheckMode && inpEnableRolloverLock && ((udt.hour == 21 && udt.min >= 55) || (udt.hour == 22 && udt.min <= 15))) return;

   datetime barClose = r[i].time + PeriodSeconds(_Period);
   int h1B = 0, h4B = 0, d1B = 0;
   if(inpUseH1Filter && !GetClosedEmaBias(PERIOD_H1, 20, 50, 50, barClose, h1B)) return;
   if(inpUseH4Filter && !GetClosedEmaBias(PERIOD_H4, 20, 50, 50, barClose, h4B)) return;
   if(inpUseD1Filter && !GetClosedEmaBias(PERIOD_D1, 10, 20, 22, barClose, d1B)) return;

   bool bullB = (r[i].close > r[i].open), bearB = (r[i].close < r[i].open);
   double br = bd[i] / rng[i], clv = (r[i].close - r[i].low) / rng[i];
   double todRvol = (BOT_MODE_NUM == 5) ? CalcTodRvolAtLast(r, n, inpTodRvolDays) : 1.0;
   double m1Delta = (BOT_MODE_NUM == 5 || BOT_MODE_NUM == 11) ? GetClosedBarM1Delta(r[i].time, PeriodSeconds(_Period)) : 0.0;

   int sigDir = 0; double slAnc = 0.0;

   if(BOT_MODE_NUM == 1) // P9_EMA_Ribbon_PB (PURE PRICE ACTION)
   {
      if(e9[i]>e21[i] && e21[i]>e50[i] && r[i-1].close<r[i-1].open && r[i-1].low<=e9[i-1]+a*0.15 && r[i-1].low>=e50[i] && bullB && r[i].close>r[i-1].high && br>=0.50)
         { sigDir = 1; slAnc = MathMin(r[i].low, r[i-1].low); }
      else if(e9[i]<e21[i] && e21[i]<e50[i] && r[i-1].close>r[i-1].open && r[i-1].high>=e9[i-1]-a*0.15 && r[i-1].high<=e50[i] && bearB && r[i].close<r[i-1].low && br>=0.50)
         { sigDir = -1; slAnc = MathMax(r[i].high, r[i-1].high); }
   }
   else if(BOT_MODE_NUM == 2) // P8_RSI4_TrendSnap (PURE CONNORS RSI4)
   {
      if(r[i].close>e50[i] && rsi4[i-1]<=30.0 && rsi4[i]>rsi4[i-1] && bullB && r[i].close>r[i-1].high && br>=0.45)
         { sigDir = 1; slAnc = MathMin(r[i].low, r[i-1].low); }
      else if(r[i].close<e50[i] && rsi4[i-1]>=70.0 && rsi4[i]<rsi4[i-1] && bearB && r[i].close<r[i-1].low && br>=0.45)
         { sigDir = -1; slAnc = MathMax(r[i].high, r[i-1].high); }
   }
   else if(BOT_MODE_NUM == 3) // P7_NR7_CoilBreak (PURE VOLATILITY COIL)
   {
      double m6 = 1e18; for(int k=i-7; k<=i-2; k++) if(rng[k]<m6) m6=rng[k];
      if(rng[i-1]<=m6 && br>=0.60 && bd[i]>=ab[i]*1.05)
      {
         if(r[i].close>r[i-1].high && bullB && r[i].close>e20[i]) { sigDir = 1; slAnc = MathMin(r[i].low, r[i-1].low); }
         else if(r[i].close<r[i-1].low && bearB && r[i].close<e20[i]) { sigDir = -1; slAnc = MathMax(r[i].high, r[i-1].high); }
      }
   }
   else if(BOT_MODE_NUM == 4) // P4_Donchian10_Fast (PURE BREAKOUT)
   {
      double r10h=-1e18, r10l=1e18; for(int k=i-10; k<=i-1; k++) { if(r[k].high>r10h) r10h=r[k].high; if(r[k].low<r10l) r10l=r[k].low; }
      if(r[i].close>r10h && r[i-1].close<=r10h && bullB && br>=0.55 && clv>=0.70) { sigDir=1; slAnc=MathMin(r[i].low, r[i-1].low); }
      else if(r[i].close<r10l && r[i-1].close>=r10l && bearB && br>=0.55 && clv<=0.30) { sigDir=-1; slAnc=MathMax(r[i].high, r[i-1].high); }
   }
   else if(BOT_MODE_NUM == 5) // O1_M1Delta_R6_Break (ORDERFLOW M1 DELTA + RVOL)
   {
      double r6h=-1e18, r6l=1e18; for(int k=i-6; k<=i-1; k++) { if(r[k].high>r6h) r6h=r[k].high; if(r[k].low<r6l) r6l=r[k].low; }
      if(r[i].close>e20[i] && e9[i]>e20[i] && r[i].close>r6h && r[i-1].close<=r6h && bullB && clv>=0.72 && todRvol>=1.25 && m1Delta>=0.35) { sigDir=1; slAnc=MathMin(r[i].low, r[i-1].low); }
      else if(r[i].close<e20[i] && e9[i]<e20[i] && r[i].close<r6l && r[i-1].close>=r6l && bearB && clv<=0.28 && todRvol>=1.25 && m1Delta<=-0.35) { sigDir=-1; slAnc=MathMax(r[i].high, r[i-1].high); }
   }
   else if(BOT_MODE_NUM == 6) // P12_VWAP_Bounce (UTC DAILY VWAP)
   {
      if(udt.hour>=1 && udt.hour<=19)
      {
         if(r[i-1].close>vwap[i-1] && r[i].low<=vwap[i]+a*0.15 && r[i].close>vwap[i] && bullB && br>=0.45) { sigDir=1; slAnc=MathMin(r[i].low, vwap[i]-a*0.20); }
         else if(r[i-1].close<vwap[i-1] && r[i].high>=vwap[i]-a*0.15 && r[i].close<vwap[i] && bearB && br>=0.45) { sigDir=-1; slAnc=MathMax(r[i].high, vwap[i]+a*0.20); }
      }
   }
   else if(BOT_MODE_NUM == 7) // P6_NR4_CoilBreak (PURE NR4 VOLATILITY)
   {
      double m3 = 1e18; for(int k=i-4; k<=i-2; k++) if(rng[k]<m3) m3=rng[k];
      if(rng[i-1]<=m3 && br>=0.58 && bd[i]>=ab[i]*1.05)
      {
         if(r[i].close>r[i-1].high && bullB && r[i].close>e20[i]) { sigDir=1; slAnc=MathMin(r[i].low, r[i-1].low); }
         else if(r[i].close<r[i-1].low && bearB && r[i].close<e20[i]) { sigDir=-1; slAnc=MathMax(r[i].high, r[i-1].high); }
      }
   }
   else if(BOT_MODE_NUM == 8) // P16_R6_EMA_Momentum (PURE MOMENTUM, NO VSA)
   {
      double r6h=-1e18, r6l=1e18; for(int k=i-6; k<=i-1; k++) { if(r[k].high>r6h) r6h=r[k].high; if(r[k].low<r6l) r6l=r[k].low; }
      if(r[i].close>e20[i] && e9[i]>e20[i] && r[i].close>r6h && r[i-1].close<=r6h && bullB && clv>=0.72 && bd[i]>=ab[i]*1.05) { sigDir=1; slAnc=MathMin(r[i].low, r[i-1].low); }
      else if(r[i].close<e20[i] && e9[i]<e20[i] && r[i].close<r6l && r[i-1].close>=r6l && bearB && clv<=0.28 && bd[i]>=ab[i]*1.05) { sigDir=-1; slAnc=MathMax(r[i].high, r[i-1].high); }
   }
   else if(BOT_MODE_NUM == 9) // P2_SuperTrend_PB (PURE SUPERTREND PULLBACK)
   {
      if(stDir[i]==1 && r[i-1].close<r[i-1].open && r[i-1].low<=e20[i]+a*0.30 && bullB && r[i].close>r[i-1].high && br>=0.50) { sigDir=1; slAnc=MathMin(r[i].low, r[i-1].low); }
      else if(stDir[i]==-1 && r[i-1].close>r[i-1].open && r[i-1].high>=e20[i]-a*0.30 && bearB && r[i].close<r[i-1].low && br>=0.50) { sigDir=-1; slAnc=MathMax(r[i].high, r[i-1].high); }
   }
   else if(BOT_MODE_NUM == 10) // P13_Session_R12 (PURE LONDON/NY BREAKOUT)
   {
      if(udt.hour>=6 && udt.hour<=16)
      {
         double r12h=-1e18, r12l=1e18; for(int k=i-12; k<=i-1; k++) { if(r[k].high>r12h) r12h=r[k].high; if(r[k].low<r12l) r12l=r[k].low; }
         if(r[i].close>r12h && r[i-1].close<=r12h && bullB && br>=0.58 && bd[i]>=ab[i]*1.05) { sigDir=1; slAnc=MathMin(r[i].low, r[i-1].low); }
         else if(r[i].close<r12l && r[i-1].close>=r12l && bearB && br>=0.58 && bd[i]>=ab[i]*1.05) { sigDir=-1; slAnc=MathMax(r[i].high, r[i-1].high); }
      }
   }
   else if(BOT_MODE_NUM == 11) // O2_M1Delta_Absorb_PB (M1 DELTA ABSORPTION)
   {
      bool ivB = (r[i].low<=MathMax(e20[i], vwap[i])+a*0.25) && (r[i].close>e50[i]);
      bool ivS = (r[i].high>=MathMin(e20[i], vwap[i])-a*0.25) && (r[i].close<e50[i]);
      if(r[i].low<r[i-1].low && ivB && bullB && m1Delta>=0.30 && br>=0.45) { sigDir=1; slAnc=MathMin(r[i].low, r[i-1].low); }
      else if(r[i].high>r[i-1].high && ivS && bearB && m1Delta<=-0.30 && br>=0.45) { sigDir=-1; slAnc=MathMax(r[i].high, r[i-1].high); }
   }

   if(sigDir == 0) return;
   if(inpUseH1Filter && sigDir != h1B) return;
   if(inpUseH4Filter && sigDir != h4B) return;
   if(inpUseD1Filter && sigDir != d1B) return;
   if(sigDir == 1 && !inpAllowBuy) return;
   if(sigDir == -1 && !inpAllowSell) return;

   int nyMod = 0, nyDay = 0, nyDow = 0; GetNyParts(utcT, nyMod, nyDay, nyDow);
   if(!inpParityCheckMode)
   {
      if(g_maxDdLock || g_dailyLock || g_streakLock) return;
      if(!IsDowOk(nyDow) || !IsSessionOk(nyMod)) return;
      if(inpMaxSpreadPoints > 0 && SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) > inpMaxSpreadPoints) return;
      if(inpEnablePortfolioGuard && !CheckPortfolioGuard(sigDir, iTime(_Symbol, _Period, 0))) return;
   }

   bool isB = (sigDir == 1);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK), bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double entryP = NormalizeDouble(isB ? ask : bid, _Digits);
   if((isB && entryP <= slAnc) || (!isB && entryP >= slAnc)) return;

   double slP = isB ? (slAnc - a * inpSlAtrPad) : (slAnc + a * inpSlAtrPad);
   if(MathAbs(entryP - slP) < a * inpMinSlAtr) slP = isB ? (entryP - a * inpMinSlAtr) : (entryP + a * inpMinSlAtr);
   slP = NormalizeDouble(slP, _Digits);
   double risk = MathAbs(entryP - slP);
   if(risk <= a * 0.25 || (isB && slP >= entryP) || (!isB && slP <= entryP)) return;
   if(!inpParityCheckMode && inpEnableSpreadToSlFilter && inpMaxSpreadToSlRatio > 0.0 && ((ask - bid) / risk) > inpMaxSpreadToSlRatio) return;

   double hMult = (inpExitMode == EXIT_AUTOBE_RR) ? inpTargetRr : inpHardCapR;
   double tpP   = NormalizeDouble(isB ? (entryP + risk * hMult) : (entryP - risk * hMult), _Digits);
   double beP   = NormalizeDouble(isB ? (entryP + risk * inpBeTriggerR) : (entryP - risk * inpBeTriggerR), _Digits);
   double stopDist = SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   if(MathAbs(entryP - slP) <= stopDist || MathAbs(tpP - entryP) <= stopDist) return;

   double lot = CalcLot(entryP, slP);
   string cmt = StringFormat("V8|%s", BOT_ID);

   MqlTradeRequest req; MqlTradeCheckResult chk; ZeroMemory(req); ZeroMemory(chk);
   req.action = TRADE_ACTION_DEAL; req.symbol = _Symbol; req.volume = lot;
   req.type = isB ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   req.price = entryP; req.sl = slP; req.tp = tpP; req.deviation = inpSlippagePoints; req.magic = inpMagicNumber; req.comment = cmt;
   if(!OrderCheck(req, chk)) return;

   bool ok = isB ? g_trade.Buy(lot, _Symbol, entryP, slP, tpP, cmt) : g_trade.Sell(lot, _Symbol, entryP, slP, tpP, cmt);
   if(ok && (g_trade.ResultRetcode() == TRADE_RETCODE_DONE || g_trade.ResultRetcode() == TRADE_RETCODE_PLACED))
   {
      g_lastEntryBar = g_barCount; g_tradeSeq++;
      ulong posTk = g_trade.ResultOrder();
      if(!PositionSelectByTicket(posTk))
         for(int k = PositionsTotal() - 1; k >= 0; k--) { ulong t0 = PositionGetTicket(k); if(PositionSelectByTicket(t0) && PositionGetString(POSITION_SYMBOL) == _Symbol && (ulong)PositionGetInteger(POSITION_MAGIC) == inpMagicNumber) { posTk = t0; break; } }
      if(posTk > 0)
      {
         int sz = ArraySize(g_pos); ArrayResize(g_pos, sz + 1);
         double fp = (g_trade.ResultPrice() > 0) ? g_trade.ResultPrice() : entryP;
         g_pos[sz].ticket = posTk; g_pos[sz].isBull = isB; g_pos[sz].entry = fp; g_pos[sz].origSl = slP;
         g_pos[sz].beTrig = beP; g_pos[sz].hardTp = tpP; g_pos[sz].bestExt = fp; g_pos[sz].hitS1 = false; g_pos[sz].openBarT = iTime(_Symbol, _Period, 0);
         if(inpEnablePortfolioGuard && !inpParityCheckMode)
            GlobalVariableSet(StringFormat("APEXV8_PG_%s_%s_%s", inpPortfolioGroupTag, _Symbol, (isB ? "B" : "S")), (double)iTime(_Symbol, _Period, 0));
         AppendParityCsv(g_tradeSeq, utcT, iOpen(_Symbol, _Period, 0), (isB ? "BUY" : "SELL"), r[i].close, fp, slP, beP, tpP, a, todRvol, m1Delta, "OPEN");
      }
   }
}

void UpdateHud()
{
   if(!inpShowPanel || MQLInfoInteger(MQL_OPTIMIZATION)) return;
   datetime nt = TimeCurrent(); if(nt == g_lastHudT && !MQLInfoInteger(MQL_TESTER)) return;
   g_lastHudT = nt;
   double eq = AccountInfoDouble(ACCOUNT_EQUITY);
   double ddRef = (inpMaxDdMode == DD_STATIC_INIT && g_initCap > 0) ? g_initCap : MathMax(g_peakEq, eq);
   double curDd = (ddRef > 0 && eq < ddRef) ? ((ddRef - eq) / ddRef * 100.0) : 0.0;
   double dayPct = (g_dayStartEq > 0) ? ((eq - g_dayStartEq) / g_dayStartEq * 100.0) : 0.0;
   int tot = 0, w = 0, ls = 0; double netU = 0, gw = 0, gl = 0; CollectHistoryStats(tot, w, ls, netU, gw, gl);
   double wr = (tot > 0) ? (w * 100.0 / tot) : 0.0;
   double pf = (gl > 0.001) ? MathMin(9.99, gw / gl) : (gw > 0.001 ? 9.99 : 0.0);
   string st = !inpEnableTrading ? "PAUSED" : (g_maxDdLock ? "LOCKED:MAXDD" : (g_dailyLock ? "LOCKED:DAILY" : (g_streakLock ? "LOCKED:STREAK" : "ACTIVE")));
   Comment("======================================================\n" +
           " APEX v8 ELITE [" + BOT_TIER + "] | " + BOT_ID + " — " + BOT_SETUP_TAG + " (" + BOT_SYM_TAG + " " + BOT_TF_TAG + ")\n" +
           " Status: [" + st + "] | Magic: " + IntegerToString((long)inpMagicNumber) + " | Risk: " + DoubleToString(inpRiskPct, 2) + "%\n" +
           " MaxDD : -" + DoubleToString(curDd, 2) + "% (Peak -" + DoubleToString(g_maxDdSeen, 2) + "% / -" + DoubleToString(inpMaxTotalDdPct, 1) + "%) | Day: " + DoubleToString(dayPct, 2) + "%\n" +
           " Live  : " + IntegerToString(tot) + "T | WR " + DoubleToString(wr, 1) + "% | PF " + DoubleToString(pf, 2) + " | Net $" + DoubleToString(netU, 2) + " | Open: " + IntegerToString(CountMyOpen()) + "\n" +
           " 13M   : " + BOT_BT_REF + "\n" +
           "======================================================");
}

int OnInit()
{
   g_trade.SetExpertMagicNumber(inpMagicNumber);
   g_trade.SetDeviationInPoints(inpSlippagePoints);
   g_initCap = GetEffCap(); g_peakEq = AccountInfoDouble(ACCOUNT_EQUITY); g_dayStartEq = g_peakEq;
   g_csvName = StringFormat("Apex_v8_%s_%s_%s_ParityLog.csv", BOT_ID, _Symbol, BOT_TF_TAG);
   if(_Period != BOT_REC_TF) PrintFormat("[APEX v8 WARNING] %s toi uu cho khung %s!", BOT_ID, BOT_TF_TAG);
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason) { if(inpShowPanel) Comment(""); }

void OnTick()
{
   datetime barT = iTime(_Symbol, _Period, 0);
   bool isNewBar = (barT != g_lastBarTime);
   int nyMod = 0, nyDay = 0, nyDow = 0; GetNyParts(BarTimeToUtc(barT), nyMod, nyDay, nyDow);
   double eq = AccountInfoDouble(ACCOUNT_EQUITY); if(eq > g_peakEq) g_peakEq = eq;
   if(nyDay != g_lastNyDay) { g_lastNyDay = nyDay; g_dayStartEq = eq; g_dailyLock = false; g_streakLock = false; }

   if(!inpParityCheckMode)
   {
      double ddRef = (inpMaxDdMode == DD_STATIC_INIT && g_initCap > 0) ? g_initCap : g_peakEq;
      double dd = (ddRef > 0 && eq < ddRef) ? ((ddRef - eq) / ddRef * 100.0) : 0.0;
      if(dd > g_maxDdSeen) g_maxDdSeen = dd;
      if(inpEnableMaxDdGuard && inpMaxTotalDdPct > 0 && dd >= inpMaxTotalDdPct && !g_maxDdLock) { g_maxDdLock = true; if(inpCloseAllOnMaxDd) CloseAllMyPositions(); }
      if(inpEnableDailyLossGuard && inpDailyLossLimitPct > 0 && g_dayStartEq > 0 && ((g_dayStartEq - eq) / g_dayStartEq * 100.0) >= inpDailyLossLimitPct && !g_dailyLock) { g_dailyLock = true; if(inpCloseAllOnDailyLoss) CloseAllMyPositions(); }
      if(isNewBar && inpEnableLossStreakGuard && inpMaxConsecLosses > 0) { int t=0,w=0,ls=0; double n=0,gw=0,gl=0; CollectHistoryStats(t,w,ls,n,gw,gl); if(ls >= inpMaxConsecLosses) g_streakLock = true; }
   }

   static double s_atr1 = 0.0, s_e20_1 = 0.0;
   ManagePositions(isNewBar, s_atr1, s_e20_1);
   if(isNewBar) { g_lastBarTime = barT; g_barCount++; EvaluateAndExecute(s_atr1, s_e20_1); }
   UpdateHud();
}
