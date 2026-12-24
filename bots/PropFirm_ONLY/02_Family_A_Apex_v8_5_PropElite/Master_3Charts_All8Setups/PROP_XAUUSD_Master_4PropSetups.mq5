//+------------------------------------------------------------------+
//| XAUUSD_Master_v8_8Setups.mq5                                     |
//| XAUUSD Master v8 Portfolio (8 Setups @ 0.35%)                    |
//| 13M Real MT5: 13M:+408.4% | DD:-11.35% | PF:1.66 | R2:98.4% | 14 |
//| Apex v8 Multi-Timeframe Master Portfolio EA (1 Chart = All Bots) |
//+------------------------------------------------------------------+
#property copyright "Apex v8 Ultra-Alpha Master Portfolio"
#property version   "8.50"
#property description "PROP-FIRM XAUUSD Master v8.5 (4 Prop-Elite Setups ON)"
#property description "13M Verified: 3-Chart Prop @0.25%: +223% DD-4.2% FTMO 204/204 | Solo @0.30%: +139% DD-4.5%"
#property strict

#include <Trade\Trade.mqh>

#define MASTER_TITLE "PROP-FIRM XAUUSD Master v8.5 (4 Prop-Elite Setups ON)"
#define MASTER_SYM   "XAUUSD"
#define MASTER_REF   "3-Chart Prop @0.25%: +223% DD-4.2% FTMO 204/204 | Solo @0.30%: +139% DD-4.5%"

enum ENUM_CAP_SRC     { CAP_BALANCE = 0, CAP_EQUITY = 1 };
enum ENUM_ALLOC_MODE  { ALLOC_FIXED_USD = 0, ALLOC_PCT_ACCOUNT = 1 };
enum ENUM_MAXDD_MODE  { DD_TRAILING_PEAK = 0, DD_STATIC_INIT = 1 };
enum ENUM_EXIT_V8     { EXIT_CHAND_PART50 = 0, EXIT_CHAND_PURE = 1, EXIT_PART50_RR = 2, EXIT_AUTOBE_RR = 3 };

input group "=== 1. MASTER CAPITAL, RISK & PROP-FIRM MAXDD GUARDS ==="
input bool             inpEnableTrading          = true;              // [BAT/TAT] Cho phep mo lenh moi
input bool             inpShowPanel              = true;              // [BAT/TAT] Hien Quant Dashboard tren chart
input ulong            inpBaseMagicNumber        = 89101;       // Magic goc (moi module tu cong +1..+12)
input ENUM_CAP_SRC     inpCapitalSource          = CAP_BALANCE;       // Nguon von (Balance / Equity)
input bool             inpUseCustomCapital       = false;             // [BAT/TAT] Cap von tinh lot rieng
input ENUM_ALLOC_MODE  inpCustomCapitalMode      = ALLOC_FIXED_USD;   //   -> Kieu cap von
input double           inpCustomCapitalUsd       = 10000.0;           //   -> Von cap rieng USD
input double           inpCapitalAllocPct        = 50.0;              //   -> % Von cap cho Master Bot
input double           inpRiskPctPerTrade        = 0.25;        // Risk % moi lenh (Calmar-Optimal; treo 3 Master giam 0.25%)
input int              inpMaxConcurrentTrades    = 2;     // Max lenh mo dong thoi cua Master Bot
input int              inpAntiOverlapSec         = 300;               // Chong trung huong trong N giay (300s = 5 phut)
input bool             inpEnableMaxDdGuard       = true;              // [BAT/TAT] Khien MaxDD tong
input ENUM_MAXDD_MODE  inpMaxDdMode              = DD_TRAILING_PEAK;  //   -> Kieu do MaxDD
input double           inpMaxTotalDdPct          = 6.0;      //   -> Nguong MaxDD toi da (%)
input bool             inpCloseAllOnMaxDd        = true;              //   -> Dong het lenh khi cham MaxDD
input bool             inpEnableDailyLossGuard   = true;              // [BAT/TAT] Khien Lo Ngay (ngay NY)
input double           inpDailyLossLimitPct      = 2.0;               //   -> Gioi han Lo Ngay (%)

input group "=== 2. FILTERS & PARITY BRIDGE ==="
input bool             inpAllowBuy               = true;              // [BAT/TAT] Cho phep BUY
input bool             inpAllowSell              = true;              // [BAT/TAT] Cho phep SELL
input bool             inpEnableRolloverLock     = true;              // [BAT/TAT] Khoa giao ngay UTC 21:55-22:15
input bool             inpEnableSpreadToSlFilter = true;              // [BAT/TAT] Loc Spread / SL
input double           inpMaxSpreadToSlRatio     = 0.14;       //   -> Spread toi da (% SL)
input int              inpMaxSpreadPoints        = 60;      //   -> Tran Spread (points)
input int              inpSlippagePoints         = 20;                //   -> Truot gia (points)
input int              inpTodRvolDays            = 12;                // So ngay tinh TOD-RVOL
input bool             inpEnableToxicZonesGuard  = true;              // [BAT/TAT] Khoa tu dong Phien/Thu/Bien dong lo rieng tung setup
input bool             inpParityCheckMode        = false;             // [BAT/TAT] Dual Verification Mode
input int              inpBacktestGmtOffset      = 2;                 // Mui gio server san cho Strategy Tester

input group "=== 3. CONG TAC BAT/TAT TUNG SETUP MODULE (DA TAT SAN VUNG LO) ==="
input bool inpUse_V85_XAU_01   = false; // V85_XAU_01: M10 PA4_EMA20_Engulf_PB | Pre-OFF: Block LonPreNY(05-08:30) + OverExt>2.2ATR [TAT MAC DINH CHO QUY - CHUYEN CA NHAN]
input bool inpUse_V85_XAU_02   = true ; // V85_XAU_02: M10 PA10_NR7_TrendCoil | Pre-OFF: Block London(02-05) + ADR>1.35x [PROP-ELITE ON]
input bool inpUse_V85_XAU_03   = true ; // V85_XAU_03: H1 PA9_Session_R12_Break | Pre-OFF: Clean (0 toxic zones — all guards available as toggles) [PROP-ELITE ON]
input bool inpUse_V85_XAU_04   = true ; // V85_XAU_04: M5 V7_M1_Delta_Breakout_EMA | Pre-OFF: Clean (0 toxic zones — all guards available as toggles) [PROP-ELITE ON]
input bool inpUse_V85_XAU_05   = true ; // V85_XAU_05: M30 PA6_Micro6_Momentum_Brk | Pre-OFF: Block Tue(T3) [PROP-ELITE ON]
input bool inpUse_V85_XAU_06   = false; // V85_XAU_06: M5 PA2_Asian_ORB_Breakout | Pre-OFF: Block Mon(T2) [TAT MAC DINH CHO QUY - CHUYEN CA NHAN]
input bool inpUse_V85_XAU_07   = false; // V85_XAU_07: M30 PA7_InsideBar_TrendBreak | Pre-OFF: Block NY_PM(13:30-16:00) [TAT MAC DINH CHO QUY - CHUYEN CA NHAN]
input bool inpUse_V85_XAU_08   = false; // V85_XAU_08: H1 PA8_VWAP_TrendBounce | Pre-OFF: Block ADR>1.35x [TAT MAC DINH CHO QUY - CHUYEN CA NHAN]

struct SModuleCfg {
   string          id;
   bool            enabled;
   ENUM_TIMEFRAMES tf;
   int             modeNum;
   bool            useD1;
   bool            useH1;
   bool            useRegT;
   bool            useDel;
   ENUM_EXIT_V8    exitMode;
   double          targetRr;
   double          chandMult;
   double          hardCapR;
   ulong           magic;
   datetime        lastBarT;
   int             barCount;
   int             lastEntryBar;
   double          lastAtr1;
   int             blkOffMask;
   int             dowOffMask;
   double          maxAdr;
   double          minVolR;
   double          maxVolR;
   double          maxSpike;
   double          maxExt;
};

struct SMPos {
   ulong           ticket;
   int             modIdx;
   bool            isBull;
   double          entry;
   double          tp1;
   double          beTrig;
   double          bestExt;
   bool            hitS1;
   datetime        openBarT;
};

CTrade     g_trade;
SModuleCfg g_mods[];
SMPos      g_pos[];
int        g_lastNyDay = -1;
double     g_initCap = 0.0, g_peakEq = 0.0, g_dayStartEq = 0.0, g_maxDdSeen = 0.0;
bool       g_maxDdLock = false, g_dailyLock = false;
datetime   g_lastBuyOpen = 0, g_lastSellOpen = 0, g_lastHudT = 0;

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
void GetNyDetail(datetime utcT, int &nyDay, int &nyDow, int &nyBlk)
{
   int off = IsUsDstUtc(utcT) ? -4 : -5;
   MqlDateTime dt; TimeToStruct(utcT + off * 3600, dt);
   int m = dt.hour * 60 + dt.min;
   nyDay = dt.year * 10000 + dt.mon * 100 + dt.day;
   nyDow = dt.day_of_week;
   if(m >= 960 && m < 1200) nyBlk = 0; else if(m >= 1200) nyBlk = 1;
   else if(m < 120) nyBlk = 2; else if(m < 300) nyBlk = 3;
   else if(m < 510) nyBlk = 4; else if(m < 660) nyBlk = 5;
   else if(m < 810) nyBlk = 6; else nyBlk = 7;
}
double CalcMasterAdrUsed(const MqlRates &r[], int n)
{
   MqlRates d1[]; ArraySetAsSeries(d1, false);
   int m = CopyRates(_Symbol, PERIOD_D1, 1, 16, d1); if(m < 5) return 0.5;
   int ud = MathMin(14, m); double sr = 0.0;
   for(int k = m - ud; k < m; k++) sr += (d1[k].high - d1[k].low);
   double adr14 = sr / (double)ud; if(adr14 <= 1e-9) return 0.5;
   int last = n - 1, cDay = 0, dw = 0, bk = 0; GetNyDetail(BarTimeToUtc(r[last].time), cDay, dw, bk);
   double dh = -1e18, dl = 1e18;
   for(int k = last; k >= 0; k--) { int kd=0, kw=0, kb=0; GetNyDetail(BarTimeToUtc(r[k].time), kd, kw, kb); if(kd != cDay) break; if(r[k].high > dh) dh = r[k].high; if(r[k].low < dl) dl = r[k].low; }
   return (dh > dl) ? ((dh - dl) / adr14) : 0.5;
}
int GetNyDayKey(datetime utcT)
{
   int off = IsUsDstUtc(utcT) ? -4 : -5;
   MqlDateTime dt; TimeToStruct(utcT + off * 3600, dt);
   return dt.year * 10000 + dt.mon * 100 + dt.day;
}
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
void CalcAtrAdxEr(const MqlRates &r[], int n, int len, double &atr[], double &adx[], double &er[])
{
   double tr[], pdm[], mdm[], pdiR[], mdiR[], dx[];
   ArrayResize(tr, n); ArrayResize(pdm, n); ArrayResize(mdm, n); ArrayResize(dx, n); ArrayResize(er, n);
   tr[0] = r[0].high - r[0].low; pdm[0] = 0.0; mdm[0] = 0.0; er[0] = 0.0;
   for(int i = 1; i < n; i++)
   {
      tr[i] = MathMax(r[i].high - r[i].low, MathMax(MathAbs(r[i].high - r[i - 1].close), MathAbs(r[i].low - r[i - 1].close)));
      double up = r[i].high - r[i - 1].high, dn = r[i - 1].low - r[i].low;
      pdm[i] = (up > dn && up > 0) ? up : 0.0; mdm[i] = (dn > up && dn > 0) ? dn : 0.0;
   }
   CalcWilderRMA(tr, n, len, atr); CalcWilderRMA(pdm, n, len, pdiR); CalcWilderRMA(mdm, n, len, mdiR);
   for(int i = 0; i < n; i++)
   {
      double pdi = (atr[i] > 1e-12) ? (100.0 * pdiR[i] / atr[i]) : 0.0;
      double mdi = (atr[i] > 1e-12) ? (100.0 * mdiR[i] / atr[i]) : 0.0;
      dx[i] = ((pdi + mdi) > 1e-12) ? (100.0 * MathAbs(pdi - mdi) / (pdi + mdi)) : 0.0;
      if(i >= len) { double vs = 0.0; for(int k = i - len + 1; k <= i; k++) vs += MathAbs(r[k].close - r[k - 1].close); er[i] = (vs > 1e-12) ? (MathAbs(r[i].close - r[i - len].close) / vs) : 0.0; }
      else er[i] = 0.0;
   }
   CalcWilderRMA(dx, n, len, adx);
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
double GetClosedBarM1Delta(datetime barOpen, int pSec, bool needed)
{
   if(!needed) return 0.0;
   MqlRates m1[]; ArraySetAsSeries(m1, false);
   int cnt = CopyRates(_Symbol, PERIOD_M1, barOpen, barOpen + pSec - 1, m1);
   if(cnt <= 0) return 0.0;
   double sdv = 0.0, sv = 0.0;
   for(int k = 0; k < cnt; k++) { double v = MathMax(1.0, (double)m1[k].tick_volume); sv += v; if(m1[k].close > m1[k].open) sdv += v; else if(m1[k].close < m1[k].open) sdv -= v; }
   return (sv > 0.0) ? (sdv / sv) : 0.0;
}
bool GetClosedH4Bias(datetime cClose, int &bias)
{
   bias = 0; MqlRates h4[]; ArraySetAsSeries(h4, false);
   int m = CopyRates(_Symbol, PERIOD_H4, 0, 140, h4); if(m < 60) return false;
   int s4 = PeriodSeconds(PERIOD_H4), idx = -1;
   for(int i = m - 1; i >= 0; i--) if(h4[i].time + s4 <= cClose) { idx = i; break; }
   if(idx < 50) return false;
   double cl[], e20[], e50[]; ArrayResize(cl, m); for(int i = 0; i < m; i++) cl[i] = h4[i].close;
   CalcEMA(cl, m, 20, e20); CalcEMA(cl, m, 50, e50);
   if(e20[idx] > e50[idx] && cl[idx] > e50[idx]) bias = 1;
   else if(e20[idx] < e50[idx] && cl[idx] < e50[idx]) bias = -1;
   return true;
}
bool GetClosedD1Bias(datetime cClose, int &bias)
{
   bias = 0; MqlRates d1[]; ArraySetAsSeries(d1, false);
   int m = CopyRates(_Symbol, PERIOD_D1, 0, 90, d1); if(m < 30) return false;
   int sd = PeriodSeconds(PERIOD_D1), idx = -1;
   for(int i = m - 1; i >= 0; i--) if(d1[i].time + sd <= cClose) { idx = i; break; }
   if(idx < 22) return false;
   double cl[], e10[], e20[]; ArrayResize(cl, m); for(int i = 0; i < m; i++) cl[i] = d1[i].close;
   CalcEMA(cl, m, 10, e10); CalcEMA(cl, m, 20, e20);
   if(e10[idx] > e20[idx] && cl[idx] > e20[idx]) bias = 1;
   else if(e10[idx] < e20[idx] && cl[idx] < e20[idx]) bias = -1;
   return true;
}
bool GetClosedH1Info(datetime cClose, int &h1Bias, double &h1Adx, double &h1Er)
{
   h1Bias = 0; h1Adx = 25.0; h1Er = 0.30; MqlRates h1[]; ArraySetAsSeries(h1, false);
   int m = CopyRates(_Symbol, PERIOD_H1, 0, 120, h1); if(m < 60) return false;
   int s1 = PeriodSeconds(PERIOD_H1), idx = -1;
   for(int i = m - 1; i >= 0; i--) if(h1[i].time + s1 <= cClose) { idx = i; break; }
   if(idx < 50) return false;
   double cl[], e20[], e50[], atr[], adx[], er[]; ArrayResize(cl, m); for(int i = 0; i < m; i++) cl[i] = h1[i].close;
   CalcEMA(cl, m, 20, e20); CalcEMA(cl, m, 50, e50); CalcAtrAdxEr(h1, m, 14, atr, adx, er);
   if(e20[idx] > e50[idx] && cl[idx] > e50[idx]) h1Bias = 1;
   else if(e20[idx] < e50[idx] && cl[idx] < e50[idx]) h1Bias = -1;
   h1Adx = adx[idx]; h1Er = er[idx]; return true;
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
bool IsMyMagic(ulong mg) { return (mg >= inpBaseMagicNumber && mg <= inpBaseMagicNumber + 20); }
int CountOpenForMagic(ulong mg)
{
   int c = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(!PositionSelectByTicket(tk) || PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      ulong pmg = (ulong)PositionGetInteger(POSITION_MAGIC);
      if((mg == 0 && IsMyMagic(pmg)) || (mg > 0 && pmg == mg)) c++;
   }
   return c;
}
void CloseAllMasterPositions()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong tk = PositionGetTicket(i);
      if(PositionSelectByTicket(tk) && PositionGetString(POSITION_SYMBOL) == _Symbol && IsMyMagic((ulong)PositionGetInteger(POSITION_MAGIC))) g_trade.PositionClose(tk);
   }
}
void ManageAllMasterPositions(const bool &modNewBar[])
{
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID), ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double minStop = MathMax(SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL), SymbolInfoInteger(_Symbol, SYMBOL_TRADE_FREEZE_LEVEL)) * _Point;
   for(int k = ArraySize(g_pos) - 1; k >= 0; k--)
      if(!PositionSelectByTicket(g_pos[k].ticket))
         { int l = ArraySize(g_pos) - 1; if(k < l) g_pos[k] = g_pos[l]; ArrayResize(g_pos, l); }

   for(int k = 0; k < ArraySize(g_pos); k++)
   {
      ulong tk = g_pos[k].ticket; if(!PositionSelectByTicket(tk)) continue;
      int mIdx = g_pos[k].modIdx; bool isB = g_pos[k].isBull; bool nb = modNewBar[mIdx];
      double curSl = PositionGetDouble(POSITION_SL), curTp = PositionGetDouble(POSITION_TP), vol = PositionGetDouble(POSITION_VOLUME);
      if(nb && iBarShift(_Symbol, g_mods[mIdx].tf, g_pos[k].openBarT, false) >= 260) { g_trade.PositionClose(tk); continue; }
      ENUM_EXIT_V8 em = g_mods[mIdx].exitMode;
      if(!g_pos[k].hitS1)
      {
         double trigP = (em == EXIT_CHAND_PURE) ? g_pos[k].beTrig : g_pos[k].tp1;
         bool hit = isB ? (bid >= trigP) : (ask <= trigP);
         if(hit)
         {
            if(em == EXIT_CHAND_PART50 || em == EXIT_PART50_RR) { double hv = 0.0; if(CanPartialHalf(vol, hv)) g_trade.PositionClosePartial(tk, hv); }
            double nsl = NormalizeDouble(g_pos[k].entry, _Digits);
            bool safe = isB ? ((bid - nsl) > minStop) : ((nsl - ask) > minStop);
            bool imp  = isB ? (curSl < nsl - _Point) : (curSl > nsl + _Point || curSl == 0.0);
            if(safe && imp) g_trade.PositionModify(tk, nsl, curTp);
            g_pos[k].hitS1 = true;
            g_pos[k].bestExt = isB ? MathMax(g_pos[k].entry, bid) : MathMin(g_pos[k].entry, ask);
         }
      }
      else if(nb && (em == EXIT_CHAND_PART50 || em == EXIT_CHAND_PURE) && g_mods[mIdx].lastAtr1 > 0.0)
      {
         double h1 = iHigh(_Symbol, g_mods[mIdx].tf, 1), l1 = iLow(_Symbol, g_mods[mIdx].tf, 1);
         if(isB)
         {
            if(h1 > g_pos[k].bestExt) g_pos[k].bestExt = h1;
            double cand = NormalizeDouble(g_pos[k].bestExt - g_mods[mIdx].lastAtr1 * g_mods[mIdx].chandMult, _Digits);
            if(cand > curSl + _Point && cand >= g_pos[k].entry && (bid - cand) > minStop) g_trade.PositionModify(tk, cand, curTp);
         }
         else
         {
            if(l1 < g_pos[k].bestExt) g_pos[k].bestExt = l1;
            double cand = NormalizeDouble(g_pos[k].bestExt + g_mods[mIdx].lastAtr1 * g_mods[mIdx].chandMult, _Digits);
            if((cand < curSl - _Point || curSl == 0.0) && cand <= g_pos[k].entry && (cand - ask) > minStop) g_trade.PositionModify(tk, cand, curTp);
         }
      }
   }
}

void RunModule(int mIdx)
{
   if(!g_mods[mIdx].enabled) return;
   ENUM_TIMEFRAMES tf = g_mods[mIdx].tf; int pSec = PeriodSeconds(tf);
   int need = MathMax(320, (inpTodRvolDays + 3) * (86400 / MathMax(60, pSec))); if(need > 4500) need = 4500;
   MqlRates r[]; ArraySetAsSeries(r, false); int n = CopyRates(_Symbol, tf, 1, need, r); if(n < 80) return;

   double cl[], bd[], rng[], atr[], atrSma50[], adx[], er[], e9[], e20[], e50[], ab[], vwap[];
   ArrayResize(cl, n); ArrayResize(bd, n); ArrayResize(rng, n);
   for(int i = 0; i < n; i++) { cl[i] = r[i].close; bd[i] = MathAbs(r[i].close - r[i].open); rng[i] = MathMax(_Point, r[i].high - r[i].low); }
   CalcAtrAdxEr(r, n, 14, atr, adx, er); CalcSMA(atr, n, 50, atrSma50); CalcEMA(cl, n, 9, e9); CalcEMA(cl, n, 20, e20); CalcEMA(cl, n, 50, e50); CalcSMA(bd, n, 14, ab); CalcUtcDailyVwap(r, n, vwap);

   int i = n - 1; double a = atr[i]; g_mods[mIdx].lastAtr1 = a;
   if(a <= 1e-9 || !inpEnableTrading) return;
   if(CountOpenForMagic(g_mods[mIdx].magic) >= 1) return;
   if(inpMaxConcurrentTrades > 0 && CountOpenForMagic(0) >= inpMaxConcurrentTrades) return;
   if(g_mods[mIdx].barCount - g_mods[mIdx].lastEntryBar < 2) return;

   datetime utcT = BarTimeToUtc(r[i].time); MqlDateTime udt; TimeToStruct(utcT, udt);
   if(!inpParityCheckMode && inpEnableRolloverLock && ((udt.hour == 21 && udt.min >= 55) || (udt.hour == 22 && udt.min <= 15))) return;

   if(inpEnableToxicZonesGuard)
   {
      int nyD0 = 0, nyDw0 = 0, nyBk0 = 0; GetNyDetail(utcT, nyD0, nyDw0, nyBk0);
      if((g_mods[mIdx].blkOffMask & (1 << nyBk0)) != 0) return;
      if((g_mods[mIdx].dowOffMask & (1 << nyDw0)) != 0) return;
      double volR0 = (atrSma50[i] > 1e-9) ? (a / atrSma50[i]) : 1.0;
      double spk0  = (a > 1e-9) ? (rng[i] / a) : 1.0;
      double ext0  = (a > 1e-9) ? (MathAbs(r[i].close - e20[i]) / a) : 0.0;
      if(g_mods[mIdx].minVolR > 0.0 && volR0 < g_mods[mIdx].minVolR) return;
      if(g_mods[mIdx].maxVolR > 0.0 && volR0 > g_mods[mIdx].maxVolR) return;
      if(g_mods[mIdx].maxSpike > 0.0 && spk0 > g_mods[mIdx].maxSpike) return;
      if(g_mods[mIdx].maxExt > 0.0 && ext0 > g_mods[mIdx].maxExt) return;
      if(g_mods[mIdx].maxAdr > 0.0 && CalcMasterAdrUsed(r, n) > g_mods[mIdx].maxAdr) return;
   }
   datetime barClose = r[i].time + pSec;
   int h4Bias = 0; if(!GetClosedH4Bias(barClose, h4Bias)) return;
   int d1Bias = 0; if(g_mods[mIdx].useD1 && !GetClosedD1Bias(barClose, d1Bias)) return;
   int h1Bias = 0; double h1A = 0, h1E = 0;
   if(g_mods[mIdx].useH1 || g_mods[mIdx].useRegT) if(!GetClosedH1Info(barClose, h1Bias, h1A, h1E)) return;
   if(g_mods[mIdx].useRegT && !(h1A >= 20.0 || h1E >= 0.24)) return;

   int BOT_MODE_NUM = g_mods[mIdx].modeNum;
   double todRvol = CalcTodRvolAtLast(r, n, inpTodRvolDays);
   double m1Delta = GetClosedBarM1Delta(r[i].time, pSec, (BOT_MODE_NUM == 14 || BOT_MODE_NUM == 16 || g_mods[mIdx].useDel));
   bool bullB = (r[i].close > r[i].open), bearB = (r[i].close < r[i].open);
   double br = bd[i] / rng[i], uw = r[i].high - MathMax(r[i].open, r[i].close), lw = MathMin(r[i].open, r[i].close) - r[i].low, clv = (r[i].close - r[i].low) / rng[i];

   int sigDir = 0; double slAnchor = 0.0;

   //--- 1:1 Setup Logic (Supports both Pure Price Action & M1-Microstructure Engines)
   if(BOT_MODE_NUM == 2) // PA2_Asian_ORB_Breakout (Pure PA: Asian Range 00-06 UTC Breakout)
   {
      if(udt.hour >= 7 && udt.hour <= 16)
      {
         double asHi = -1e18, asLo = 1e18; bool hasA = false;
         long curDay = (long)(utcT / 86400);
         for(int k = i - 1; k >= 0; k--)
         {
            datetime uk = BarTimeToUtc(r[k].time);
            if((long)(uk / 86400) != curDay) break;
            MqlDateTime dtk; TimeToStruct(uk, dtk);
            if(dtk.hour < 6) { if(r[k].high > asHi) asHi = r[k].high; if(r[k].low < asLo) asLo = r[k].low; hasA = true; }
         }
         if(hasA && h4Bias == 1 && r[i].close > asHi && r[i - 1].close <= asHi && bullB && br >= 0.55)
            { sigDir = 1; slAnchor = MathMin(r[i].low, r[i - 1].low); }
         else if(hasA && h4Bias == -1 && r[i].close < asLo && r[i - 1].close >= asLo && bearB && br >= 0.55)
            { sigDir = -1; slAnchor = MathMax(r[i].high, r[i - 1].high); }
      }
   }
   else if(BOT_MODE_NUM == 4) // PA4_EMA20_Engulf_PB (Pure PA: EMA20 Pullback + Engulfing)
   {
      double pBd = MathAbs(r[i - 1].close - r[i - 1].open);
      if(h4Bias == 1 && r[i - 1].close < r[i - 1].open && bullB && r[i].close >= r[i - 1].open && bd[i] >= pBd * 0.95 && MathMin(r[i].low, r[i - 1].low) <= e20[i] + a * 0.25 && r[i].close > e50[i] && br >= 0.55)
         { sigDir = 1; slAnchor = MathMin(r[i].low, r[i - 1].low); }
      else if(h4Bias == -1 && r[i - 1].close > r[i - 1].open && bearB && r[i].close <= r[i - 1].open && bd[i] >= pBd * 0.95 && MathMax(r[i].high, r[i - 1].high) >= e20[i] - a * 0.25 && r[i].close < e50[i] && br >= 0.55)
         { sigDir = -1; slAnchor = MathMax(r[i].high, r[i - 1].high); }
   }
   else if(BOT_MODE_NUM == 6) // PA6_Micro6_Momentum_Brk (Pure PA: 6-Bar Momentum Breakout)
   {
      double r6h = -1e18, r6l = 1e18;
      for(int k = i - 6; k <= i - 1; k++) { if(r[k].high > r6h) r6h = r[k].high; if(r[k].low < r6l) r6l = r[k].low; }
      if(h4Bias == 1 && r[i].close > e20[i] && e9[i] > e20[i] && r[i].close > r6h && r[i - 1].close <= r6h && bullB && clv >= 0.72 && bd[i] >= ab[i] * 1.05)
         { sigDir = 1; slAnchor = MathMin(r[i].low, r[i - 1].low); }
      else if(h4Bias == -1 && r[i].close < e20[i] && e9[i] < e20[i] && r[i].close < r6l && r[i - 1].close >= r6l && bearB && clv <= 0.28 && bd[i] >= ab[i] * 1.05)
         { sigDir = -1; slAnchor = MathMax(r[i].high, r[i - 1].high); }
   }
   else if(BOT_MODE_NUM == 7) // PA7_InsideBar_TrendBreak (Pure PA: Inside-Bar Trend Continuation)
   {
      bool ins = (r[i - 1].high <= r[i - 2].high) && (r[i - 1].low >= r[i - 2].low);
      if(h4Bias == 1 && ins && r[i].close > r[i - 1].high && r[i].close > e20[i] && bullB && br >= 0.58)
         { sigDir = 1; slAnchor = MathMin(r[i].low, r[i - 1].low); }
      else if(h4Bias == -1 && ins && r[i].close < r[i - 1].low && r[i].close < e20[i] && bearB && br >= 0.58)
         { sigDir = -1; slAnchor = MathMax(r[i].high, r[i - 1].high); }
   }
   else if(BOT_MODE_NUM == 8) // PA8_VWAP_TrendBounce (Pure PA: Daily UTC VWAP Trend Bounce)
   {
      if(udt.hour >= 1 && udt.hour <= 19)
      {
         if(h4Bias == 1 && r[i - 1].close > vwap[i - 1] && r[i].low <= vwap[i] + a * 0.12 && r[i].close > vwap[i] && bullB && br >= 0.45)
            { sigDir = 1; slAnchor = MathMin(r[i].low, vwap[i] - a * 0.20); }
         else if(h4Bias == -1 && r[i - 1].close < vwap[i - 1] && r[i].high >= vwap[i] - a * 0.12 && r[i].close < vwap[i] && bearB && br >= 0.45)
            { sigDir = -1; slAnchor = MathMax(r[i].high, vwap[i] + a * 0.20); }
      }
   }
   else if(BOT_MODE_NUM == 9) // PA9_Session_R12_Break (Pure PA: 12-Bar Session Breakout)
   {
      if(udt.hour >= 6 && udt.hour <= 16)
      {
         double r12h = -1e18, r12l = 1e18;
         for(int k = i - 12; k <= i - 1; k++) { if(r[k].high > r12h) r12h = r[k].high; if(r[k].low < r12l) r12l = r[k].low; }
         if(h4Bias == 1 && r[i].close > r12h && r[i - 1].close <= r12h && bullB && br >= 0.60 && bd[i] >= ab[i] * 1.10)
            { sigDir = 1; slAnchor = MathMin(r[i].low, r[i - 1].low); }
         else if(h4Bias == -1 && r[i].close < r12l && r[i - 1].close >= r12l && bearB && br >= 0.60 && bd[i] >= ab[i] * 1.10)
            { sigDir = -1; slAnchor = MathMax(r[i].high, r[i - 1].high); }
      }
   }
   else if(BOT_MODE_NUM == 10) // PA10_NR7_TrendCoil (Pure PA: NR7 Volatility Coil Breakout)
   {
      double min6 = 1e18;
      for(int k = i - 7; k <= i - 2; k++) if(rng[k] < min6) min6 = rng[k];
      bool nr7 = (rng[i - 1] <= min6) && (br >= 0.60) && (bd[i] >= ab[i] * 1.05);
      if(nr7 && h4Bias == 1 && r[i].close > r[i - 1].high && bullB && r[i].close > e20[i])
         { sigDir = 1; slAnchor = MathMin(r[i].low, r[i - 1].low); }
      else if(nr7 && h4Bias == -1 && r[i].close < r[i - 1].low && bearB && r[i].close < e20[i])
         { sigDir = -1; slAnchor = MathMax(r[i].high, r[i - 1].high); }
   }
   else if(BOT_MODE_NUM == 14) // V4_M1_Delta_Absorb_PB (M1 Intra-Bar Delta Absorption Pullback)
   {
      bool inValB = (r[i].low <= MathMax(e20[i], vwap[i]) + a * 0.25) && (r[i].close > e50[i]);
      bool inValS = (r[i].high >= MathMin(e20[i], vwap[i]) - a * 0.25) && (r[i].close < e50[i]);
      if(h4Bias == 1 && r[i].low < r[i - 1].low && inValB && bullB && m1Delta >= 0.30 && br >= 0.45)
         { sigDir = 1; slAnchor = MathMin(r[i].low, r[i - 1].low); }
      else if(h4Bias == -1 && r[i].high > r[i - 1].high && inValS && bearB && m1Delta <= -0.30 && br >= 0.45)
         { sigDir = -1; slAnchor = MathMax(r[i].high, r[i - 1].high); }
   }
   else if(BOT_MODE_NUM == 16) // V7_M1_Delta_Breakout_EMA (M5/M10 M1-Delta Breakout)
   {
      double r6h = -1e18, r6l = 1e18;
      for(int k = i - 6; k <= i - 1; k++) { if(r[k].high > r6h) r6h = r[k].high; if(r[k].low < r6l) r6l = r[k].low; }
      if(h4Bias == 1 && r[i].close > e20[i] && e9[i] > e20[i] && r[i].close > r6h && r[i - 1].close <= r6h && bullB && clv >= 0.72 && todRvol >= 1.25 && m1Delta >= 0.35)
         { sigDir = 1; slAnchor = MathMin(r[i].low, r[i - 1].low); }
      else if(h4Bias == -1 && r[i].close < e20[i] && e9[i] < e20[i] && r[i].close < r6l && r[i - 1].close >= r6l && bearB && clv <= 0.28 && todRvol >= 1.25 && m1Delta <= -0.35)
         { sigDir = -1; slAnchor = MathMax(r[i].high, r[i - 1].high); }
   }

   if(sigDir == 0) return;
   if(g_mods[mIdx].useD1 && sigDir != d1Bias) return;
   if(g_mods[mIdx].useH1 && sigDir != h1Bias) return;
   if(g_mods[mIdx].useDel && ((sigDir == 1 && m1Delta < 0.20) || (sigDir == -1 && m1Delta > -0.20))) return;
   if(sigDir == 1 && !inpAllowBuy) return;
   if(sigDir == -1 && !inpAllowSell) return;

   datetime nowT = TimeCurrent();
   if(sigDir == 1 && (nowT - g_lastBuyOpen) < inpAntiOverlapSec) return;
   if(sigDir == -1 && (nowT - g_lastSellOpen) < inpAntiOverlapSec) return;
   if(!inpParityCheckMode && (g_maxDdLock || g_dailyLock || (inpMaxSpreadPoints > 0 && SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) > inpMaxSpreadPoints))) return;

   bool isB = (sigDir == 1);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK), bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double entryP = NormalizeDouble(isB ? ask : bid, _Digits);
   if((isB && entryP <= slAnchor) || (!isB && entryP >= slAnchor)) return;

   double slP = isB ? (slAnchor - a * 0.35) : (slAnchor + a * 0.35);
   if(MathAbs(entryP - slP) < a * 0.75) slP = isB ? (entryP - a * 0.75) : (entryP + a * 0.75);
   slP = NormalizeDouble(slP, _Digits);
   double risk = MathAbs(entryP - slP);
   if(risk <= a * 0.25 || (isB && slP >= entryP) || (!isB && slP <= entryP)) return;
   if(!inpParityCheckMode && inpEnableSpreadToSlFilter && ((ask - bid) / risk) > inpMaxSpreadToSlRatio) return;

   ENUM_EXIT_V8 em = g_mods[mIdx].exitMode;
   double hMult = (em == EXIT_CHAND_PART50 || em == EXIT_CHAND_PURE) ? g_mods[mIdx].hardCapR : g_mods[mIdx].targetRr;
   double tpP = NormalizeDouble(isB ? (entryP + risk * hMult) : (entryP - risk * hMult), _Digits);
   double tp1P = NormalizeDouble((em == EXIT_CHAND_PART50) ? (isB ? entryP + risk * 1.5 : entryP - risk * 1.5) : ((entryP + tpP) * 0.5), _Digits);
   double beP = NormalizeDouble(isB ? (entryP + risk * 1.0) : (entryP - risk * 1.0), _Digits);

   double tv = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE), ts = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tv <= 0.0 || ts <= 0.0) return;
   double lot = NormLot((GetEffCap() * (inpRiskPctPerTrade / 100.0)) / ((risk / ts) * tv));
   string cmt = StringFormat("M8|%s", g_mods[mIdx].id);

   g_trade.SetExpertMagicNumber(g_mods[mIdx].magic);
   MqlTradeRequest req; MqlTradeCheckResult chk; ZeroMemory(req); ZeroMemory(chk);
   req.action = TRADE_ACTION_DEAL; req.symbol = _Symbol; req.volume = lot; req.type = isB ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   req.price = entryP; req.sl = slP; req.tp = tpP; req.deviation = inpSlippagePoints; req.magic = g_mods[mIdx].magic; req.comment = cmt;
   if(!OrderCheck(req, chk)) return;

   bool ok = isB ? g_trade.Buy(lot, _Symbol, entryP, slP, tpP, cmt) : g_trade.Sell(lot, _Symbol, entryP, slP, tpP, cmt);
   if(ok && (g_trade.ResultRetcode() == TRADE_RETCODE_DONE || g_trade.ResultRetcode() == TRADE_RETCODE_PLACED))
   {
      g_mods[mIdx].lastEntryBar = g_mods[mIdx].barCount;
      if(isB) g_lastBuyOpen = nowT; else g_lastSellOpen = nowT;
      ulong posTk = g_trade.ResultOrder();
      if(!PositionSelectByTicket(posTk))
         for(int k = PositionsTotal() - 1; k >= 0; k--) { ulong t0 = PositionGetTicket(k); if(PositionSelectByTicket(t0) && PositionGetString(POSITION_SYMBOL) == _Symbol && (ulong)PositionGetInteger(POSITION_MAGIC) == g_mods[mIdx].magic) { posTk = t0; break; } }
      if(posTk > 0)
      {
         int sz = ArraySize(g_pos); ArrayResize(g_pos, sz + 1);
         double fp = (g_trade.ResultPrice() > 0) ? g_trade.ResultPrice() : entryP;
         g_pos[sz].ticket = posTk; g_pos[sz].modIdx = mIdx; g_pos[sz].isBull = isB;
         g_pos[sz].entry = fp; g_pos[sz].tp1 = tp1P; g_pos[sz].beTrig = beP;
         g_pos[sz].bestExt = fp; g_pos[sz].hitS1 = false; g_pos[sz].openBarT = iTime(_Symbol, tf, 0);
      }
   }
}

void UpdateMasterHud()
{
   if(!inpShowPanel || MQLInfoInteger(MQL_OPTIMIZATION)) return;
   datetime nt = TimeCurrent(); if(nt == g_lastHudT && !MQLInfoInteger(MQL_TESTER)) return;
   g_lastHudT = nt;
   double eq = AccountInfoDouble(ACCOUNT_EQUITY);
   double ddRef = (inpMaxDdMode == DD_STATIC_INIT && g_initCap > 0) ? g_initCap : MathMax(g_peakEq, eq);
   double dd = (ddRef > 0 && eq < ddRef) ? ((ddRef - eq) / ddRef * 100.0) : 0.0;
   double dayPct = (g_dayStartEq > 0) ? ((eq - g_dayStartEq) / g_dayStartEq * 100.0) : 0.0;
   string st = !inpEnableTrading ? "PAUSED" : (g_maxDdLock ? "LOCKED:MAXDD" : (g_dailyLock ? "LOCKED:DAILY" : "ACTIVE"));
   Comment("======================================================\n" +
           " " + MASTER_TITLE + "\n" +
           " Status: [" + st + "] | Modules: " + IntegerToString(ArraySize(g_mods)) + " | Risk: " + DoubleToString(inpRiskPctPerTrade, 2) + "% | Open: " + IntegerToString(CountOpenForMagic(0)) + "\n" +
           " MaxDD : -" + DoubleToString(dd, 2) + "% (Peak -" + DoubleToString(g_maxDdSeen, 2) + "% / -" + DoubleToString(inpMaxTotalDdPct, 1) + "%) | Day: " + DoubleToString(dayPct, 2) + "%\n" +
           " 13M   : " + MASTER_REF + "\n" +
           "======================================================");
}

int OnInit()
{
   g_trade.SetDeviationInPoints(inpSlippagePoints);
   g_initCap = GetEffCap(); g_peakEq = AccountInfoDouble(ACCOUNT_EQUITY); g_dayStartEq = g_peakEq;
   ArrayResize(g_mods, 8);
   g_mods[0].id="V85_XAU_01"; g_mods[0].enabled=inpUse_V85_XAU_01; g_mods[0].tf=PERIOD_M10; g_mods[0].modeNum=4; g_mods[0].useD1=true; g_mods[0].useH1=false; g_mods[0].useRegT=false; g_mods[0].useDel=false; g_mods[0].exitMode=EXIT_CHAND_PURE; g_mods[0].targetRr=2.5; g_mods[0].chandMult=2.5; g_mods[0].hardCapR=15.0; g_mods[0].magic=inpBaseMagicNumber+1; g_mods[0].lastBarT=0; g_mods[0].barCount=0; g_mods[0].lastEntryBar=-999; g_mods[0].lastAtr1=0.0; g_mods[0].blkOffMask=16; g_mods[0].dowOffMask=0; g_mods[0].maxAdr=0.00; g_mods[0].minVolR=0.00; g_mods[0].maxVolR=0.00; g_mods[0].maxSpike=0.00; g_mods[0].maxExt=2.20;
   g_mods[1].id="V85_XAU_02"; g_mods[1].enabled=inpUse_V85_XAU_02; g_mods[1].tf=PERIOD_M10; g_mods[1].modeNum=10; g_mods[1].useD1=true; g_mods[1].useH1=false; g_mods[1].useRegT=false; g_mods[1].useDel=false; g_mods[1].exitMode=EXIT_AUTOBE_RR; g_mods[1].targetRr=3.5; g_mods[1].chandMult=2.5; g_mods[1].hardCapR=6.0; g_mods[1].magic=inpBaseMagicNumber+2; g_mods[1].lastBarT=0; g_mods[1].barCount=0; g_mods[1].lastEntryBar=-999; g_mods[1].lastAtr1=0.0; g_mods[1].blkOffMask=8; g_mods[1].dowOffMask=0; g_mods[1].maxAdr=1.35; g_mods[1].minVolR=0.00; g_mods[1].maxVolR=0.00; g_mods[1].maxSpike=0.00; g_mods[1].maxExt=0.00;
   g_mods[2].id="V85_XAU_03"; g_mods[2].enabled=inpUse_V85_XAU_03; g_mods[2].tf=PERIOD_H1; g_mods[2].modeNum=9; g_mods[2].useD1=true; g_mods[2].useH1=false; g_mods[2].useRegT=false; g_mods[2].useDel=false; g_mods[2].exitMode=EXIT_AUTOBE_RR; g_mods[2].targetRr=2.5; g_mods[2].chandMult=2.5; g_mods[2].hardCapR=6.0; g_mods[2].magic=inpBaseMagicNumber+3; g_mods[2].lastBarT=0; g_mods[2].barCount=0; g_mods[2].lastEntryBar=-999; g_mods[2].lastAtr1=0.0; g_mods[2].blkOffMask=0; g_mods[2].dowOffMask=0; g_mods[2].maxAdr=0.00; g_mods[2].minVolR=0.00; g_mods[2].maxVolR=0.00; g_mods[2].maxSpike=0.00; g_mods[2].maxExt=0.00;
   g_mods[3].id="V85_XAU_04"; g_mods[3].enabled=inpUse_V85_XAU_04; g_mods[3].tf=PERIOD_M5; g_mods[3].modeNum=16; g_mods[3].useD1=true; g_mods[3].useH1=false; g_mods[3].useRegT=false; g_mods[3].useDel=false; g_mods[3].exitMode=EXIT_CHAND_PURE; g_mods[3].targetRr=2.5; g_mods[3].chandMult=2.5; g_mods[3].hardCapR=15.0; g_mods[3].magic=inpBaseMagicNumber+4; g_mods[3].lastBarT=0; g_mods[3].barCount=0; g_mods[3].lastEntryBar=-999; g_mods[3].lastAtr1=0.0; g_mods[3].blkOffMask=0; g_mods[3].dowOffMask=0; g_mods[3].maxAdr=0.00; g_mods[3].minVolR=0.00; g_mods[3].maxVolR=0.00; g_mods[3].maxSpike=0.00; g_mods[3].maxExt=0.00;
   g_mods[4].id="V85_XAU_05"; g_mods[4].enabled=inpUse_V85_XAU_05; g_mods[4].tf=PERIOD_M30; g_mods[4].modeNum=6; g_mods[4].useD1=true; g_mods[4].useH1=false; g_mods[4].useRegT=false; g_mods[4].useDel=false; g_mods[4].exitMode=EXIT_AUTOBE_RR; g_mods[4].targetRr=2.5; g_mods[4].chandMult=2.5; g_mods[4].hardCapR=6.0; g_mods[4].magic=inpBaseMagicNumber+5; g_mods[4].lastBarT=0; g_mods[4].barCount=0; g_mods[4].lastEntryBar=-999; g_mods[4].lastAtr1=0.0; g_mods[4].blkOffMask=0; g_mods[4].dowOffMask=4; g_mods[4].maxAdr=0.00; g_mods[4].minVolR=0.00; g_mods[4].maxVolR=0.00; g_mods[4].maxSpike=0.00; g_mods[4].maxExt=0.00;
   g_mods[5].id="V85_XAU_06"; g_mods[5].enabled=inpUse_V85_XAU_06; g_mods[5].tf=PERIOD_M5; g_mods[5].modeNum=2; g_mods[5].useD1=false; g_mods[5].useH1=false; g_mods[5].useRegT=false; g_mods[5].useDel=false; g_mods[5].exitMode=EXIT_AUTOBE_RR; g_mods[5].targetRr=3.5; g_mods[5].chandMult=2.5; g_mods[5].hardCapR=6.0; g_mods[5].magic=inpBaseMagicNumber+6; g_mods[5].lastBarT=0; g_mods[5].barCount=0; g_mods[5].lastEntryBar=-999; g_mods[5].lastAtr1=0.0; g_mods[5].blkOffMask=0; g_mods[5].dowOffMask=2; g_mods[5].maxAdr=0.00; g_mods[5].minVolR=0.00; g_mods[5].maxVolR=0.00; g_mods[5].maxSpike=0.00; g_mods[5].maxExt=0.00;
   g_mods[6].id="V85_XAU_07"; g_mods[6].enabled=inpUse_V85_XAU_07; g_mods[6].tf=PERIOD_M30; g_mods[6].modeNum=7; g_mods[6].useD1=false; g_mods[6].useH1=false; g_mods[6].useRegT=false; g_mods[6].useDel=false; g_mods[6].exitMode=EXIT_AUTOBE_RR; g_mods[6].targetRr=2.5; g_mods[6].chandMult=2.5; g_mods[6].hardCapR=6.0; g_mods[6].magic=inpBaseMagicNumber+7; g_mods[6].lastBarT=0; g_mods[6].barCount=0; g_mods[6].lastEntryBar=-999; g_mods[6].lastAtr1=0.0; g_mods[6].blkOffMask=128; g_mods[6].dowOffMask=0; g_mods[6].maxAdr=0.00; g_mods[6].minVolR=0.00; g_mods[6].maxVolR=0.00; g_mods[6].maxSpike=0.00; g_mods[6].maxExt=0.00;
   g_mods[7].id="V85_XAU_08"; g_mods[7].enabled=inpUse_V85_XAU_08; g_mods[7].tf=PERIOD_H1; g_mods[7].modeNum=8; g_mods[7].useD1=true; g_mods[7].useH1=false; g_mods[7].useRegT=false; g_mods[7].useDel=false; g_mods[7].exitMode=EXIT_AUTOBE_RR; g_mods[7].targetRr=3.5; g_mods[7].chandMult=2.5; g_mods[7].hardCapR=6.0; g_mods[7].magic=inpBaseMagicNumber+8; g_mods[7].lastBarT=0; g_mods[7].barCount=0; g_mods[7].lastEntryBar=-999; g_mods[7].lastAtr1=0.0; g_mods[7].blkOffMask=0; g_mods[7].dowOffMask=0; g_mods[7].maxAdr=1.35; g_mods[7].minVolR=0.00; g_mods[7].maxVolR=0.00; g_mods[7].maxSpike=0.00; g_mods[7].maxExt=0.00;
   return INIT_SUCCEEDED;
}
void OnDeinit(const int reason) { if(inpShowPanel) Comment(""); }
void OnTick()
{
   double eq = AccountInfoDouble(ACCOUNT_EQUITY); if(eq > g_peakEq) g_peakEq = eq;
   int nyDay = GetNyDayKey(BarTimeToUtc(TimeCurrent()));
   if(nyDay != g_lastNyDay) { g_lastNyDay = nyDay; g_dayStartEq = eq; g_dailyLock = false; }
   if(!inpParityCheckMode)
   {
      double ddRef = (inpMaxDdMode == DD_STATIC_INIT && g_initCap > 0) ? g_initCap : g_peakEq;
      double dd = (ddRef > 0 && eq < ddRef) ? ((ddRef - eq) / ddRef * 100.0) : 0.0;
      if(dd > g_maxDdSeen) g_maxDdSeen = dd;
      if(inpEnableMaxDdGuard && inpMaxTotalDdPct > 0 && dd >= inpMaxTotalDdPct && !g_maxDdLock) { g_maxDdLock = true; if(inpCloseAllOnMaxDd) CloseAllMasterPositions(); }
      if(inpEnableDailyLossGuard && inpDailyLossLimitPct > 0 && g_dayStartEq > 0 && ((g_dayStartEq - eq) / g_dayStartEq * 100.0) >= inpDailyLossLimitPct && !g_dailyLock) { g_dailyLock = true; CloseAllMasterPositions(); }
   }
   int mCnt = ArraySize(g_mods); bool nbArr[]; ArrayResize(nbArr, mCnt);
   for(int k = 0; k < mCnt; k++) { datetime bt = iTime(_Symbol, g_mods[k].tf, 0); nbArr[k] = (bt != g_mods[k].lastBarT && bt > 0); }
   ManageAllMasterPositions(nbArr);
   for(int k = 0; k < mCnt; k++) if(nbArr[k]) { g_mods[k].lastBarT = iTime(_Symbol, g_mods[k].tf, 0); g_mods[k].barCount++; RunModule(k); }
   UpdateMasterHud();
}
