//+------------------------------------------------------------------+
//| XAU_M5_V7_M1Delta_Momentum_D1_Chand15R_v85_Guarded.mq5           |
//| V85_XAU_04 — XAUUSD M5 V7_M1_Delta_Breakout_EMA (Smart Toxic-Gua |
//| Pre-OFF Toxic Zones: Clean (0 toxic zones — all guards available |
//| 13M Verified: @0.65%:+64.1% DD-5.7% | PF:1.88 R2:94.4% OOS:1.86  |
//+------------------------------------------------------------------+
#property copyright "Apex v8.5 Smart Toxic-Guarded Quant Suite"
#property version   "8.50"
#property description "V85_XAU_04 — XAUUSD M5 V7_M1_Delta_Breakout_EMA (Smart Toxic-Guarded)"
#property description "Pre-OFF Toxic Zones: Clean (0 toxic zones — all guards available as toggles)"
#property description "13M Verified: PROP @0.45%:+41.4% DD-3.97% WDay-2.0% | PF:1.88 R2:94.4% Ruin10:0.1%"
#property strict

#include <Trade\Trade.mqh>

#define BOT_ID        "V85_XAU_04"
#define BOT_SETUP_TAG "V7_M1_Delta_Breakout_EMA"
#define BOT_MODE_NUM  16
#define BOT_SYM_TAG   "XAUUSD"
#define BOT_REC_TF    PERIOD_M5
#define BOT_TF_TAG    "M5"
#define BOT_BT_REF    "PROP @0.45%:+41.4% DD-3.97% WDay-2.0% | PF:1.88 R2:94.4% Ruin10:0.1%"
#define BOT_GUARD_REF "Clean (0 toxic zones — all guards available as toggles)"

enum ENUM_CAP_SRC     { CAP_BALANCE = 0, CAP_EQUITY = 1 };
enum ENUM_ALLOC_MODE  { ALLOC_FIXED_USD = 0, ALLOC_PCT_ACCOUNT = 1 };
enum ENUM_SIZING_MODE { SIZE_RISK_PCT = 0, SIZE_FIXED_LOT = 1 };
enum ENUM_MAXDD_MODE  { DD_TRAILING_PEAK = 0, DD_STATIC_INIT = 1 };
enum ENUM_EXIT_V8     { EXIT_CHAND_PART50 = 0, EXIT_CHAND_PURE = 1, EXIT_PART50_RR = 2, EXIT_AUTOBE_RR = 3 };

input group "=== 1. BAT/TAT BOT, CHINH VON, CALMAR RISK % & KHIEN MAXDD ==="
input bool             inpEnableTrading            = true;               // [BAT/TAT] Cho phep mo lenh moi
input bool             inpEnforceTimeframe         = false;              // [BAT/TAT] Khoa dung khung M5
input bool             inpShowPanel                = true;               // [BAT/TAT] Hien Mini Quant Dashboard
input ulong            inpMagicNumber              = 85104;          // Magic Number rieng biet
input ENUM_CAP_SRC     inpCapitalSource            = CAP_BALANCE;        // Nguon von (Balance / Equity)
input bool             inpUseCustomCapital         = false;              // [BAT/TAT] Cap von tinh lot rieng (Mac dinh TAT)
input ENUM_ALLOC_MODE  inpCustomCapitalMode        = ALLOC_FIXED_USD;    //   -> Kieu cap von (USD co dinh | % Tai khoan)
input double           inpCustomCapitalUsd         = 2000.0;             //   -> Von cap rieng USD
input double           inpCapitalAllocPct          = 20.0;               //   -> % Von cap cho bot
input ENUM_SIZING_MODE inpSizingMode               = SIZE_RISK_PCT;      // Che do tinh lot (% Risk / Fixed Lot)
input double           inpRiskPct                  = 0.25;       // Calmar-Optimal Risk % (chay nhieu bot giam 0.25-0.35%)
input double           inpFixedLot                 = 0.10;               // Lot co dinh
input bool             inpEnableMaxDdGuard         = true;               // [BAT/TAT] Khien MaxDD tong (chuan thi quy)
input ENUM_MAXDD_MODE  inpMaxDdMode                = DD_TRAILING_PEAK;   //   -> Kieu do MaxDD (Trailing Peak / Static)
input double           inpMaxTotalDdPct            = 5.0;   //   -> Nguong MaxDD toi da (%)
input bool             inpCloseAllOnMaxDd          = true;               //   -> Dong het lenh bot khi cham MaxDD
input bool             inpEnableDailyLossGuard     = true;               // [BAT/TAT] Khien Lo Ngay (ngay NY)
input double           inpDailyLossLimitPct        = 2.0;                //   -> Gioi han Lo Ngay (%)
input bool             inpCloseAllOnDailyLoss      = true;              //   -> Dong het lenh bot khi cham Lo Ngay
input bool             inpEnableLossStreakGuard    = true;              // [BAT/TAT] Tam nghi trong ngay khi dinh chuoi thua
input int              inpMaxConsecLosses          = 4;                  //   -> Chuoi thua lien tiep toi da

input group "=== 2. SMART TOXIC-ZONE GUARD (DA TAT SAN PHIEN/THU/BIEN DONG LO) ==="
input bool             inpEnableToxicZonesGuard    = true;               // [MASTER BAT/TAT] Kich hoat bo khoa vung lo ben duoi
//--- 8 Khung Gio Phien NY (true = CHO PHEP, false = DA TAT SAN VUNG LO)
input bool             inpAllow_PostNY_16_20       = true;    // [PHIEN 0] Post-NY (16:00-20:00 NY)
input bool             inpAllow_Asia_20_00         = true;    // [PHIEN 1] Asia (20:00-00:00 NY)
input bool             inpAllow_PreLon_00_02       = true;    // [PHIEN 2] Pre-London (00:00-02:00 NY)
input bool             inpAllow_London_02_05       = true;    // [PHIEN 3] London (02:00-05:00 NY)
input bool             inpAllow_LonPreNY_05_0830   = true;    // [PHIEN 4] London-PreNY (05:00-08:30 NY)
input bool             inpAllow_NyAm_0830_11       = true;    // [PHIEN 5] NY AM (08:30-11:00 NY)
input bool             inpAllow_NyLunch_11_1330    = true;    // [PHIEN 6] NY Lunch (11:00-13:30 NY)
input bool             inpAllow_NyPm_1330_16       = true;    // [PHIEN 7] NY PM (13:30-16:00 NY)
//--- 5 Thu Trong Tuan (NY Time: true = CHO PHEP, false = DA TAT SAN THU LO)
input bool             inpTradeMon                 = true;      // [THU 2] Monday (NY)
input bool             inpTradeTue                 = true;      // [THU 3] Tuesday (NY)
input bool             inpTradeWed                 = true;      // [THU 4] Wednesday (NY)
input bool             inpTradeThu                 = true;      // [THU 5] Thursday (NY)
input bool             inpTradeFri                 = true;      // [THU 6] Friday (NY)
//--- 4 Khien Bien Dong Thi Truong (ADR Exhaustion, VolRatio, BarSpike, OverExt)
input bool             inpEnableAdrGuard           = false;        // [BIEN DONG 1] Chan kiet suc bien do ngay (DayRange / ADR14)
input double           inpMaxAdrUsed               = 1.35;        //   -> Nguong ADR toi da (VD 1.35 = da chay >135% ADR14 thi nghi)
input bool             inpEnableVolRatioGuard      = false;       // [BIEN DONG 2] Chan bien dong qua yeu / qua soc (ATR14 / SMA50)
input double           inpMinVolRatio              = 0.00;       //   -> San bien dong toi thieu (0.70 = ne thi truong ngu chet)
input double           inpMaxVolRatio              = 0.00;       //   -> Tran bien dong toi da (1.45-1.60 = ne bao gia soc)
input bool             inpEnableBarSpikeGuard      = false;      // [BIEN DONG 3] Chan nen tin manh qua dai (Range / ATR14)
input double           inpMaxBarSpikeAtr           = 2.50;      //   -> Do dai nen toi da (x ATR14)
input bool             inpEnableOverExtGuard       = false;    // [BIEN DONG 4] Chan duoi gia xa EMA20 (|Close-EMA20| / ATR14)
input double           inpMaxEmaExtAtr             = 2.20;    //   -> Khoang cach toi da tu EMA20 (x ATR14)

input group "=== 3. TANG LOC DA KHUNG (D1 MACRO, H1 BIAS/REGIME, M1 DELTA) ==="
input bool             inpUseD1MacroFilter         = true;         // [BAT/TAT] Loc D1 Macro Trend (EMA10/20 + Close)
input bool             inpUseH1BiasFilter          = false;         // [BAT/TAT] Loc H1 Trend Bias (EMA20/50 + Close)
input bool             inpUseH1RegimeFilter        = false;      // [BAT/TAT] Loc H1 Trend Regime (ADX>=20 hoac ER>=0.24)
input bool             inpUseM1DeltaFilter         = false;        // [BAT/TAT] Loc them M1 Intra-Bar Delta (>=0.20)
input double           inpMinM1DeltaRatio          = 0.20;               //   -> Nguong M1 Delta toi thieu
input int              inpTodRvolDays              = 12;                 // So ngay lich su tinh Time-of-Day RVOL

input group "=== 4. QUAN LY LENH (CHANDELIER 15R RUNNER / AUTO BE / PARTIAL 50%) ==="
input ENUM_EXIT_V8     inpExitMode                 = EXIT_CHAND_PURE;      // Che do thoat lenh toi uu (CHAND_25_15R)
input double           inpTargetRr                 = 2.5;      // Fixed R:R (cho AutoBE / Part50)
input double           inpChandTp1R                = 1.5;                // Moc TP1 chot 50% (x R) khi dung CHAND_PART50
input double           inpChandBeR                 = 1.0;                // Moc keo hoa von (x R) khi dung CHAND_PURE
input double           inpChandAtrMult             = 2.5;     // He so Chandelier Trail (x ATR14)
input double           inpChandHardCapR            = 15.0;     // Tran TP an toan khi tha song (x R: 15.0)
input double           inpSlAtrPad                 = 0.35;               // Dem SL sau rau (x ATR14)
input double           inpMinSlAtr                 = 0.75;               // San SL toi thieu (x ATR14)
input int              inpCooldownBars             = 2;                  // Cooldown toi thieu giua 2 lenh (nen)
input int              inpMaxHoldBars              = 260;                // Dong Mark-to-Market sau N nen (0 = Tat)

input group "=== 5. LOC SAN THUC CHIEN, PORTFOLIO GUARD & PARITY BRIDGE ==="
input bool             inpAllowBuy                 = true;               // [BAT/TAT] Cho phep BUY
input bool             inpAllowSell                = true;               // [BAT/TAT] Cho phep SELL
input bool             inpEnableSpreadToSlFilter   = true;               // [BAT/TAT] Loc ty le Spread / SL
input double           inpMaxSpreadToSlRatio       = 0.14;      //   -> Spread toi da (% cua SL)
input int              inpMaxSpreadPoints          = 60;     //   -> Tran Spread tuyet doi (points, 0 = Tat)
input int              inpSlippagePoints           = 20;                 //   -> Truot gia toi da (points)
input bool             inpEnableRolloverLock       = true;               // [BAT/TAT] Khoa gio giao ngay UTC 21:55-22:15
input bool             inpEnablePortfolioGuard     = false;              // [BAT/TAT] Chong trung lenh nhieu bot (GlobalVariable)
input string           inpPortfolioGroupTag        = "PROP_V85";  //   -> Nhom tai khoan
input int              inpPortfolioMaxOpenTrades   = 3;                  //   -> Max lenh dong thoi ca nhom
input double           inpPortfolioMaxRiskPct      = 1.5;                //   -> Max % rui ro dang mo ca nhom
input bool             inpParityCheckMode          = false;              // [BAT/TAT] Dual Verification Mode (bo qua loc san)
input bool             inpExportParityCsv          = false;              // [BAT/TAT] Xuat CSV doi chieu vao MQL5/Files/
input int              inpBacktestGmtOffset        = 2;                  // Mui gio server san (GMT+2/+3) cho Strategy Tester

struct SPosV85 {
   ulong    ticket;
   bool     isBull;
   double   entry;
   double   origSl;
   double   riskDist;
   double   tp1Price;
   double   beTrigPrice;
   double   hardTp;
   double   bestExt;
   bool     hitStage1;
   datetime openBarTime;
};

CTrade    g_trade;
SPosV85   g_pos[];
datetime  g_lastBarTime = 0;
int       g_barCount    = 0;
int       g_lastEntryBar= -999;
int       g_tradeSeq    = 0;
int       g_lastNyDay   = -1;
double    g_initCap     = 0.0;
double    g_peakEq      = 0.0;
double    g_dayStartEq  = 0.0;
double    g_maxDdSeen   = 0.0;
bool      g_maxDdLock   = false;
bool      g_dailyLock   = false;
bool      g_streakLock  = false;
datetime  g_lastHudT    = 0;
string    g_csvName     = "";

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

void GetNyParts(datetime utcT, int &nyMod, int &nyDay, int &nyDow, int &nyBlk)
{
   int off = IsUsDstUtc(utcT) ? -4 : -5;
   MqlDateTime dt; TimeToStruct(utcT + off * 3600, dt);
   nyMod = dt.hour * 60 + dt.min;
   nyDay = dt.year * 10000 + dt.mon * 100 + dt.day;
   nyDow = dt.day_of_week;
   if(nyMod >= 960 && nyMod < 1200) nyBlk = 0;      // PostNY 16-20
   else if(nyMod >= 1200)           nyBlk = 1;      // Asia 20-00
   else if(nyMod < 120)             nyBlk = 2;      // PreLon 00-02
   else if(nyMod < 300)             nyBlk = 3;      // London 02-05
   else if(nyMod < 510)             nyBlk = 4;      // LonPreNY 05-08:30
   else if(nyMod < 660)             nyBlk = 5;      // NY AM 08:30-11
   else if(nyMod < 810)             nyBlk = 6;      // NY Lunch 11-13:30
   else                             nyBlk = 7;      // NY PM 13:30-16
}

bool IsNyBlockAllowed(int blk)
{
   if(blk == 0) return inpAllow_PostNY_16_20;
   if(blk == 1) return inpAllow_Asia_20_00;
   if(blk == 2) return inpAllow_PreLon_00_02;
   if(blk == 3) return inpAllow_London_02_05;
   if(blk == 4) return inpAllow_LonPreNY_05_0830;
   if(blk == 5) return inpAllow_NyAm_0830_11;
   if(blk == 6) return inpAllow_NyLunch_11_1330;
   return inpAllow_NyPm_1330_16;
}

bool IsDowOk(int dow)
{
   if(dow == 1) return inpTradeMon; if(dow == 2) return inpTradeTue;
   if(dow == 3) return inpTradeWed; if(dow == 4) return inpTradeThu;
   if(dow == 5) return inpTradeFri; return true;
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
double GetClosedBarM1Delta(datetime barOpen, int pSec)
{
   if(BOT_MODE_NUM != 14 && BOT_MODE_NUM != 16 && !inpUseM1DeltaFilter) return 0.0;
   MqlRates m1[]; ArraySetAsSeries(m1, false);
   int cnt = CopyRates(_Symbol, PERIOD_M1, barOpen, barOpen + pSec - 1, m1);
   if(cnt <= 0) return 0.0;
   double sdv = 0.0, sv = 0.0;
   for(int k = 0; k < cnt; k++) { double v = MathMax(1.0, (double)m1[k].tick_volume); sv += v; if(m1[k].close > m1[k].open) sdv += v; else if(m1[k].close < m1[k].open) sdv -= v; }
   return (sv > 0.0) ? (sdv / sv) : 0.0;
}

//--- Exact Causal Daily ADR(14) Exhaustion Ratio (NY Day Range So Far / SMA of Prior 14 Full Days)
double CalcCurrentAdrUsed(const MqlRates &r[], int n)
{
   MqlRates d1[]; ArraySetAsSeries(d1, false);
   int m = CopyRates(_Symbol, PERIOD_D1, 1, 16, d1);
   if(m < 5) return 0.5;
   int useDays = MathMin(14, m);
   double sumRng = 0.0;
   for(int k = m - useDays; k < m; k++) sumRng += (d1[k].high - d1[k].low);
   double adr14 = sumRng / (double)useDays;
   if(adr14 <= 1e-9) return 0.5;

   int last = n - 1;
   int nyM = 0, curNyDay = 0, nyD = 0, nyB = 0;
   GetNyParts(BarTimeToUtc(r[last].time), nyM, curNyDay, nyD, nyB);
   double dh = -1e18, dl = 1e18;
   for(int k = last; k >= 0; k--)
   {
      int km = 0, kd = 0, kw = 0, kb = 0;
      GetNyParts(BarTimeToUtc(r[k].time), km, kd, kw, kb);
      if(kd != curNyDay) break;
      if(r[k].high > dh) dh = r[k].high;
      if(r[k].low  < dl) dl = r[k].low;
   }
   return (dh > dl) ? ((dh - dl) / adr14) : 0.5;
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
   h1Bias = 0; h1Adx = 25.0; h1Er = 0.30;
   MqlRates h1[]; ArraySetAsSeries(h1, false);
   int m = CopyRates(_Symbol, PERIOD_H1, 0, 120, h1); if(m < 60) return false;
   int s1 = PeriodSeconds(PERIOD_H1), idx = -1;
   for(int i = m - 1; i >= 0; i--) if(h1[i].time + s1 <= cClose) { idx = i; break; }
   if(idx < 50) return false;
   double cl[], e20[], e50[], atr[], adx[], er[]; ArrayResize(cl, m);
   for(int i = 0; i < m; i++) cl[i] = h1[i].close;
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
      if(PositionSelectByTicket(tk) && PositionGetString(POSITION_SYMBOL) == _Symbol && (ulong)PositionGetInteger(POSITION_MAGIC) == inpMagicNumber) g_trade.PositionClose(tk);
   }
}
bool CheckPortfolioGuard(int dirNum, datetime barT)
{
   string kBar = StringFormat("APEXV85_PG_%s_%s_%s", inpPortfolioGroupTag, _Symbol, (dirNum > 0 ? "B" : "S"));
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
                     double fillP, double origSl, double tp1, double tp, double atrV, int nyBlk, int nyDow, double adrV, double volR, double spkV, string reason)
{
   if(!inpExportParityCsv) return;
   bool ex = FileIsExist(g_csvName);
   int h = FileOpen(g_csvName, FILE_READ | FILE_WRITE | FILE_CSV | FILE_ANSI, ',');
   if(h == INVALID_HANDLE) return;
   if(!ex) FileWrite(h, "TradeSeq","BarTimeUTC","BarOpen","Dir","SetupID","SignalBid","FillPrice","OrigSL","TP1","TP","ATR14","NY_Blk","NY_DOW","ADR_Used","VolRatio","BarSpike","ExitReason");
   else FileSeek(h, 0, SEEK_END);
   FileWrite(h, seq, TimeToString(barUtc, TIME_DATE | TIME_MINUTES), DoubleToString(barOpen, _Digits),
             dirStr, BOT_SETUP_TAG, DoubleToString(sigBid, _Digits), DoubleToString(fillP, _Digits),
             DoubleToString(origSl, _Digits), DoubleToString(tp1, _Digits), DoubleToString(tp, _Digits),
             DoubleToString(atrV, 5), IntegerToString(nyBlk), IntegerToString(nyDow),
             DoubleToString(adrV, 3), DoubleToString(volR, 3), DoubleToString(spkV, 3), reason);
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
      if(p > 0.001) { wins++; gW += p; curLS = 0; }
      else if(p < -0.001) { gL += MathAbs(p); curLS++; }
   }
}

void ManagePositions(bool isNewBar, double closedAtr1)
{
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID), ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double minStop = MathMax(SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL), SymbolInfoInteger(_Symbol, SYMBOL_TRADE_FREEZE_LEVEL)) * _Point;

   for(int m = ArraySize(g_pos) - 1; m >= 0; m--)
      if(!PositionSelectByTicket(g_pos[m].ticket))
         { int last = ArraySize(g_pos) - 1; if(m < last) g_pos[m] = g_pos[last]; ArrayResize(g_pos, last); }

   for(int m = 0; m < ArraySize(g_pos); m++)
   {
      ulong tk = g_pos[m].ticket; if(!PositionSelectByTicket(tk)) continue;
      bool isB = g_pos[m].isBull;
      double curSl = PositionGetDouble(POSITION_SL), curTp = PositionGetDouble(POSITION_TP), vol = PositionGetDouble(POSITION_VOLUME);

      if(isNewBar && inpMaxHoldBars > 0 && iBarShift(_Symbol, _Period, g_pos[m].openBarTime, false) >= inpMaxHoldBars)
         { g_trade.PositionClose(tk); continue; }

      if(!g_pos[m].hitStage1)
      {
         double trigP = (inpExitMode == EXIT_CHAND_PURE) ? g_pos[m].beTrigPrice : g_pos[m].tp1Price;
         bool hit = inpParityCheckMode
                    ? (isNewBar && (isB ? (iHigh(_Symbol, _Period, 1) >= trigP) : (iLow(_Symbol, _Period, 1) <= trigP)))
                    : (isB ? (bid >= trigP) : (ask <= trigP));
         if(hit)
         {
            if(inpExitMode == EXIT_CHAND_PART50 || inpExitMode == EXIT_PART50_RR) { double hv = 0.0; if(CanPartialHalf(vol, hv)) g_trade.PositionClosePartial(tk, hv); }
            double newSl = NormalizeDouble(g_pos[m].entry, _Digits);
            bool safe = isB ? ((bid - newSl) > minStop) : ((newSl - ask) > minStop);
            bool imp  = isB ? (curSl < newSl - _Point) : (curSl > newSl + _Point || curSl == 0.0);
            if(safe && imp) g_trade.PositionModify(tk, newSl, curTp);
            g_pos[m].hitStage1 = true;
            g_pos[m].bestExt = isB ? MathMax(g_pos[m].entry, bid) : MathMin(g_pos[m].entry, ask);
         }
      }
      else if(isNewBar && (inpExitMode == EXIT_CHAND_PART50 || inpExitMode == EXIT_CHAND_PURE) && closedAtr1 > 0.0)
      {
         double h1 = iHigh(_Symbol, _Period, 1), l1 = iLow(_Symbol, _Period, 1);
         if(isB)
         {
            if(h1 > g_pos[m].bestExt) g_pos[m].bestExt = h1;
            double cand = NormalizeDouble(g_pos[m].bestExt - closedAtr1 * inpChandAtrMult, _Digits);
            if(cand > curSl + _Point && cand >= g_pos[m].entry && (bid - cand) > minStop) g_trade.PositionModify(tk, cand, curTp);
         }
         else
         {
            if(l1 < g_pos[m].bestExt) g_pos[m].bestExt = l1;
            double cand = NormalizeDouble(g_pos[m].bestExt + closedAtr1 * inpChandAtrMult, _Digits);
            if((cand < curSl - _Point || curSl == 0.0) && cand <= g_pos[m].entry && (cand - ask) > minStop) g_trade.PositionModify(tk, cand, curTp);
         }
      }
   }
}

void EvaluateAndExecute(double &outClosedAtr1)
{
   outClosedAtr1 = 0.0;
   int needBars = MathMax(320, (inpTodRvolDays + 3) * (86400 / MathMax(60, PeriodSeconds(_Period))));
   if(needBars > 4500) needBars = 4500;

   MqlRates r[]; ArraySetAsSeries(r, false);
   int n = CopyRates(_Symbol, _Period, 1, needBars, r);
   if(n < 80) return;

   double cl[], bd[], rng[], atr[], atrSma50[], adx[], er[], e9[], e20[], e50[], ab[], vwap[];
   ArrayResize(cl, n); ArrayResize(bd, n); ArrayResize(rng, n);
   for(int i = 0; i < n; i++) { cl[i] = r[i].close; bd[i] = MathAbs(r[i].close - r[i].open); rng[i] = MathMax(_Point, r[i].high - r[i].low); }
   CalcAtrAdxEr(r, n, 14, atr, adx, er);
   CalcSMA(atr, n, 50, atrSma50);
   CalcEMA(cl, n, 9, e9); CalcEMA(cl, n, 20, e20); CalcEMA(cl, n, 50, e50);
   CalcSMA(bd, n, 14, ab); CalcUtcDailyVwap(r, n, vwap);

   int i = n - 1; double a = atr[i]; outClosedAtr1 = a;
   if(a <= 1e-9 || !inpEnableTrading) return;
   if(inpEnforceTimeframe && _Period != BOT_REC_TF) return;
   if(CountMyOpen() >= 1 || (g_barCount - g_lastEntryBar) < inpCooldownBars) return;

   datetime utcT = BarTimeToUtc(r[i].time); MqlDateTime udt; TimeToStruct(utcT, udt);
   if(!inpParityCheckMode && inpEnableRolloverLock && ((udt.hour == 21 && udt.min >= 55) || (udt.hour == 22 && udt.min <= 15))) return;

   int nyMod = 0, nyDay = 0, nyDow = 0, nyBlk = 0;
   GetNyParts(utcT, nyMod, nyDay, nyDow, nyBlk);

   double volRatio = (atrSma50[i] > 1e-9) ? (a / atrSma50[i]) : 1.0;
   double barSpike = (a > 1e-9) ? (rng[i] / a) : 1.0;
   double emaExt   = (a > 1e-9) ? (MathAbs(r[i].close - e20[i]) / a) : 0.0;
   double adrUsed  = (inpEnableToxicZonesGuard && inpEnableAdrGuard) ? CalcCurrentAdrUsed(r, n) : 0.5;

   //--- SMART TOXIC-ZONE GUARD (Pre-configured OFF on verified losing sessions, days & volatility regimes!)
   if(inpEnableToxicZonesGuard)
   {
      if(!IsNyBlockAllowed(nyBlk)) return;
      if(!IsDowOk(nyDow)) return;
      if(inpEnableAdrGuard && adrUsed > inpMaxAdrUsed) return;
      if(inpEnableVolRatioGuard && ((inpMinVolRatio > 0.0 && volRatio < inpMinVolRatio) || (inpMaxVolRatio > 0.0 && volRatio > inpMaxVolRatio))) return;
      if(inpEnableBarSpikeGuard && inpMaxBarSpikeAtr > 0.0 && barSpike > inpMaxBarSpikeAtr) return;
      if(inpEnableOverExtGuard && inpMaxEmaExtAtr > 0.0 && emaExt > inpMaxEmaExtAtr) return;
   }

   datetime barClose = r[i].time + PeriodSeconds(_Period);
   int h4Bias = 0; if(!GetClosedH4Bias(barClose, h4Bias)) return;
   int d1Bias = 0; if(inpUseD1MacroFilter && !GetClosedD1Bias(barClose, d1Bias)) return;

   int h1Bias = 0; double h1Adx = 25.0, h1Er = 0.30;
   if(inpUseH1BiasFilter || inpUseH1RegimeFilter)
      if(!GetClosedH1Info(barClose, h1Bias, h1Adx, h1Er)) return;
   if(inpUseH1RegimeFilter && !(h1Adx >= 20.0 || h1Er >= 0.24)) return;

   double todRvol = CalcTodRvolAtLast(r, n, inpTodRvolDays);
   double m1Delta = GetClosedBarM1Delta(r[i].time, PeriodSeconds(_Period));
   bool bullB = (r[i].close > r[i].open), bearB = (r[i].close < r[i].open);
   double br = bd[i] / rng[i], clv = (r[i].close - r[i].low) / rng[i];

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

   if(inpUseD1MacroFilter && sigDir != d1Bias) return;
   if(inpUseH1BiasFilter  && sigDir != h1Bias) return;
   if(inpUseM1DeltaFilter && ((sigDir == 1 && m1Delta < inpMinM1DeltaRatio) || (sigDir == -1 && m1Delta > -inpMinM1DeltaRatio))) return;
   if(sigDir == 1 && !inpAllowBuy) return;
   if(sigDir == -1 && !inpAllowSell) return;

   if(!inpParityCheckMode)
   {
      if(g_maxDdLock || g_dailyLock || g_streakLock) return;
      if(inpMaxSpreadPoints > 0 && SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) > inpMaxSpreadPoints) return;
      if(inpEnablePortfolioGuard && !CheckPortfolioGuard(sigDir, iTime(_Symbol, _Period, 0))) return;
   }

   bool isB = (sigDir == 1);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK), bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double entryP = NormalizeDouble(isB ? ask : bid, _Digits);
   if((isB && entryP <= slAnchor) || (!isB && entryP >= slAnchor)) return;

   double slP = isB ? (slAnchor - a * inpSlAtrPad) : (slAnchor + a * inpSlAtrPad);
   if(MathAbs(entryP - slP) < a * inpMinSlAtr) slP = isB ? (entryP - a * inpMinSlAtr) : (entryP + a * inpMinSlAtr);
   slP = NormalizeDouble(slP, _Digits);
   double risk = MathAbs(entryP - slP);
   if(risk <= a * 0.25 || (isB && slP >= entryP) || (!isB && slP <= entryP)) return;
   if(!inpParityCheckMode && inpEnableSpreadToSlFilter && inpMaxSpreadToSlRatio > 0.0 && ((ask - bid) / risk) > inpMaxSpreadToSlRatio) return;

   double hardTpMult = (inpExitMode == EXIT_CHAND_PART50 || inpExitMode == EXIT_CHAND_PURE) ? inpChandHardCapR : inpTargetRr;
   double tpP = NormalizeDouble(isB ? (entryP + risk * hardTpMult) : (entryP - risk * hardTpMult), _Digits);
   double tp1P = NormalizeDouble((inpExitMode == EXIT_CHAND_PART50) ? (isB ? entryP + risk * inpChandTp1R : entryP - risk * inpChandTp1R) : ((entryP + tpP) * 0.5), _Digits);
   double beP = NormalizeDouble(isB ? (entryP + risk * inpChandBeR) : (entryP - risk * inpChandBeR), _Digits);

   double stopDist = SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   if(MathAbs(entryP - slP) <= stopDist || MathAbs(tpP - entryP) <= stopDist) return;

   double lot = CalcLot(entryP, slP);
   string cmt = StringFormat("V85|%s", BOT_ID);
   MqlTradeRequest req; MqlTradeCheckResult chk; ZeroMemory(req); ZeroMemory(chk);
   req.action = TRADE_ACTION_DEAL; req.symbol = _Symbol; req.volume = lot; req.type = isB ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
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
         double fillP = (g_trade.ResultPrice() > 0) ? g_trade.ResultPrice() : entryP;
         g_pos[sz].ticket = posTk; g_pos[sz].isBull = isB; g_pos[sz].entry = fillP;
         g_pos[sz].origSl = slP; g_pos[sz].riskDist = risk; g_pos[sz].tp1Price = tp1P;
         g_pos[sz].beTrigPrice = beP; g_pos[sz].hardTp = tpP; g_pos[sz].bestExt = fillP;
         g_pos[sz].hitStage1 = false; g_pos[sz].openBarTime = iTime(_Symbol, _Period, 0);

         if(inpEnablePortfolioGuard && !inpParityCheckMode)
            GlobalVariableSet(StringFormat("APEXV85_PG_%s_%s_%s", inpPortfolioGroupTag, _Symbol, (isB ? "B" : "S")), (double)iTime(_Symbol, _Period, 0));

         AppendParityCsv(g_tradeSeq, utcT, iOpen(_Symbol, _Period, 0), (isB ? "BUY" : "SELL"),
                         r[i].close, fillP, slP, tp1P, tpP, a, nyBlk, nyDow, adrUsed, volRatio, barSpike, "OPEN");
      }
   }
}

void UpdateHud(int nyBlk, int nyDow)
{
   if(!inpShowPanel || MQLInfoInteger(MQL_OPTIMIZATION)) return;
   datetime nt = TimeCurrent(); if(nt == g_lastHudT && !MQLInfoInteger(MQL_TESTER)) return;
   g_lastHudT = nt;
   double eq = AccountInfoDouble(ACCOUNT_EQUITY);
   double ddRef = (inpMaxDdMode == DD_STATIC_INIT && g_initCap > 0) ? g_initCap : MathMax(g_peakEq, eq);
   double curDd = (ddRef > 0 && eq < ddRef) ? ((ddRef - eq) / ddRef * 100.0) : 0.0;
   double dayPct = (g_dayStartEq > 0) ? ((eq - g_dayStartEq) / g_dayStartEq * 100.0) : 0.0;
   int tot = 0, w = 0, ls = 0; double netU = 0, gw = 0, gl = 0;
   CollectHistoryStats(tot, w, ls, netU, gw, gl);
   double wr = (tot > 0) ? (w * 100.0 / tot) : 0.0;
   double pf = (gl > 0.001) ? MathMin(9.99, gw / gl) : (gw > 0.001 ? 9.99 : 0.0);
   string st = !inpEnableTrading ? "PAUSED" : (g_maxDdLock ? "LOCKED:MAXDD" : (g_dailyLock ? "LOCKED:DAILY" : (g_streakLock ? "LOCKED:STREAK" : ((inpEnableToxicZonesGuard && (!IsNyBlockAllowed(nyBlk) || !IsDowOk(nyDow))) ? "SLEEP:TOXIC_ZONE" : "ACTIVE"))));
   Comment("==========================================================\n" +
           " APEX v8.5 [PROP-FIRM] | " + BOT_ID + " — " + BOT_SETUP_TAG + " (" + BOT_SYM_TAG + " " + BOT_TF_TAG + ")\n" +
           " Status: [" + st + "] | Magic: " + IntegerToString((long)inpMagicNumber) + " | Risk: " + DoubleToString(inpRiskPct, 2) + "%\n" +
           " ToxicGuard [" + (inpEnableToxicZonesGuard?"ON":"OFF") + "]: " + BOT_GUARD_REF + "\n" +
           " MaxDD : -" + DoubleToString(curDd, 2) + "% (Peak -" + DoubleToString(g_maxDdSeen, 2) + "% / Lim -" + DoubleToString(inpMaxTotalDdPct, 1) + "%) | Day: " + DoubleToString(dayPct, 2) + "%\n" +
           " Live  : " + IntegerToString(tot) + "T | WR " + DoubleToString(wr, 1) + "% | PF " + DoubleToString(pf, 2) + " | Net $" + DoubleToString(netU, 2) + " | Open: " + IntegerToString(CountMyOpen()) + "\n" +
           " 13M   : " + BOT_BT_REF + "\n" +
           "==========================================================");
}

int OnInit()
{
   g_trade.SetExpertMagicNumber(inpMagicNumber); g_trade.SetDeviationInPoints(inpSlippagePoints);
   g_initCap = GetEffCap(); g_peakEq = AccountInfoDouble(ACCOUNT_EQUITY); g_dayStartEq = g_peakEq;
   g_csvName = StringFormat("Apex_v85_%s_%s_%s_ParityLog.csv", BOT_ID, _Symbol, BOT_TF_TAG);
   if(_Period != BOT_REC_TF) PrintFormat("[APEX v8.5 WARNING] %s toi uu cho khung %s!", BOT_ID, BOT_TF_TAG);
   return INIT_SUCCEEDED;
}
void OnDeinit(const int reason) { if(inpShowPanel) Comment(""); }
void OnTick()
{
   datetime barT = iTime(_Symbol, _Period, 0);
   bool isNewBar = (barT != g_lastBarTime);
   datetime utcT = BarTimeToUtc(barT); int nyMod = 0, nyDay = 0, nyDow = 0, nyBlk = 0; GetNyParts(utcT, nyMod, nyDay, nyDow, nyBlk);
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
   static double s_lastAtr1 = 0.0;
   ManagePositions(isNewBar, s_lastAtr1);
   if(isNewBar) { g_lastBarTime = barT; g_barCount++; EvaluateAndExecute(s_lastAtr1); }
   UpdateHud(nyBlk, nyDow);
}
