//+------------------------------------------------------------------+
//| 5C_ELITE_M02_XAUUSD_M10_S20_HYB_EW2_x_ICT_FVG.mq5                |
//| Master Multi-Methodology 12M Prop Suite — Parity 1:1 MQL5 EA     |
//| Bot ID  : M02 | Tier: 5C_ELITE_PROP   | School: Hybrid_EW_ICT    |
//| Target  : XAUUSD M10 | Setup #20 S20_HYB_EW2_x_ICT_FVG        |
//| 12M M1  : 29T | WR 62.1% | PF 4.14 (IS 2.89 / OOS 5.65) |
//| Prop    : SoloRisk 1.00% -> +39.3% DD -3.8% | PortRisk 0.45% |
//| AutoOFF : Sessions[Asia,London] | Days[T2,T4] | VolRatio[0.55..2.50] |
//| Parity  : Wilder RMA ATR(14) + SMA-EMA + Closed HTF H4/D1 + DST  |
//+------------------------------------------------------------------+
#property copyright "Master Multi-Method 12M Prop Suite (Parity 1:1)"
#property version   "5.00"
#property strict

#include <Trade\Trade.mqh>
#include <Trade\PositionInfo.mqh>

//--- Enums
enum ENUM_EXIT_MODE
{
   EXIT_FULL_25R    = 0, // Full TP 2.5R / SL 1.0R
   EXIT_AUTOBE_30R  = 1, // Auto BE (+0.05R) at 1.5R -> TP 3.0R
   EXIT_PART50_25R  = 2, // Partial 50% at 1.25R + BE (MinLot Fallback) -> TP 2.5R
   EXIT_TRAIL_EMA20 = 3, // BE Lock at 1.2R + Closed-Bar EMA20 Trail (Cap 10R)
   EXIT_FIB_1618    = 4  // Fib Ext 1.618 [1.8R..4.5R] + Auto BE at 1.0R
};

enum ENUM_SIZING_MODE
{
   SIZING_RISK_PCT  = 0, // % Risk per Trade (Auto Lot)
   SIZING_FIXED_LOT = 1  // Fixed Lot Size
};

enum ENUM_BASE_CAP_SRC
{
   CAP_EQUITY  = 0, // Account Equity
   CAP_BALANCE = 1  // Account Balance
};

enum ENUM_CUSTOM_CAP_MODE
{
   ALLOC_FIXED_USD      = 0, // Fixed USD Capital (e.g. $2,000 or $20,000)
   ALLOC_PCT_OF_ACCOUNT = 1  // % of Account (e.g. 20% -> $10k=$2k, $100k=$20k)
};

#define BOT_ID_STR          "M02_S20_HYB_EW2_x_ICT_FVG"
#define BOT_SETUP_ID        20
#define BOT_PARITY_CSV_NAME "5C_ELITE_M02_XAUUSD_M10_S20_HYB_EW2_x_ICT_FVG_ParityLog.csv"

//===================================================================
// 1. CAU HINH BOT & CHOT LOI (KHOP 1:1 BAO CAO 12M M1-EXACT)
//===================================================================
input string               Grp1_Title          = "=== 1. BOT & EXIT CONFIG ===";  // ----------------------------
input ulong                InpMagicNumber      = 91002;                         // Magic Number (Doc lap tung bot)
input ENUM_EXIT_MODE       InpExitMode         = EXIT_TRAIL_EMA20;                       // Che do chot loi toi uu (TRAIL_EMA20)
input int                  InpCooldownBars     = 4;                               // Gian cach toi thieu giua 2 tin hieu (nen)
input int                  InpMaxHoldBars      = 160;                             // Dong lenh neu giu qua so nen nay (0=Tat)
input int                  InpPivotLen         = 5;                               // Causal Swing Pivot Length (Left>= / Right>)

//===================================================================
// 2. QUAN LY VON, CAP VON RIENG & TINH LOT
//    (Solo Risk = 1.00% | Chay chung 14 Bot tren 1 TK Quy = 0.45%)
//===================================================================
input string               Grp2_Title          = "=== 2. CAPITAL & LOT SIZING ==="; // ----------------------------
input ENUM_SIZING_MODE     InpSizingMode       = SIZING_RISK_PCT;                 // Che do tinh Lot
input double               InpRiskPercent      = 0.45;                    // % Risk/lenh (Mac dinh Port=0.45%, Solo=1.00%)
input double               InpFixedLot         = 0.01;                            // Lot co dinh (neu chon Fixed Lot)
input ENUM_BASE_CAP_SRC    InpBaseCapitalSrc   = CAP_EQUITY;                      // Nguon von goc (khi tat Cap Von Rieng)
input bool                 InpUseCustomCapital = false;                           // [MAC DINH TAT] Cap Von Rieng tinh Lot
input ENUM_CUSTOM_CAP_MODE InpCustomCapMode    = ALLOC_FIXED_USD;                 // Kieu cap von rieng
input double               InpAllocatedCapUSD  = 2000.0;                          // Von USD cap rieng (vd 2000 hoac 20000)
input double               InpAllocatedCapPct  = 20.0;                            // % Von TK cap rieng
input double               InpMaxAllocatedUSD  = 0.0;                             // Tran von tinh Lot toi da USD (0=Khong gioi han)
input bool                 InpDdOnAllocatedCap = false;                           // Tinh % DD tren von cap rieng (false=Toan TK)

//===================================================================
// 3. AUTO-OFF REGIME GUARD: PHIEN / THU / BIEN DONG / SPREAD / DD
//    (Thiet lap mac dinh khop 100% bao cao IS->OOS de MT5 chay y chang)
//===================================================================
input string               Grp3_Title          = "=== 3. AUTO-OFF REGIME GUARD ==="; // ----------------------------
input bool                 InpEnableSessionFlt = true;                            // [AUTO-OFF] Loc Phien NY (Exact US DST)
input bool                 InpAllow_Asia       = false;           // Phien Asia (20:00-00:00 NY)
input bool                 InpAllow_London     = false;           // Phien London (02:00-05:00 NY)
input bool                 InpAllow_NyAm       = true;           // Phien NY AM (08:30-11:00 NY)
input bool                 InpAllow_NyPm       = true;           // Phien NY PM (13:30-16:00 NY)
input bool                 InpAllow_Off        = true;           // Ngoai Killzone (Off Session)
input bool                 InpEnableWeekdayFlt = true;                            // [AUTO-OFF] Loc Thu trong tuan (NY)
input bool                 InpAllow_Mon_T2     = false;            // Thu 2 (T2)
input bool                 InpAllow_Tue_T3     = true;            // Thu 3 (T3)
input bool                 InpAllow_Wed_T4     = false;            // Thu 4 (T4)
input bool                 InpAllow_Thu_T5     = true;            // Thu 5 (T5)
input bool                 InpAllow_Fri_T6     = true;            // Thu 6 (T6)
input bool                 InpEnableVolRegime  = true;                            // [AUTO-OFF] Tu ngat khi thi truong chet / soc tin
input double               InpMinVolRatio      = 0.55;                            // Min ATR(14)/SMA(ATR,100) (<0.55 = Sideway chet -> OFF)
input double               InpMaxVolRatio      = 2.50;                            // Max ATR(14)/SMA(ATR,100) (>2.50 = Soc tin manh -> OFF)
input bool                 InpEnableSpreadFlt  = true;                            // [AUTO-OFF] Tu ngat khi gian Spread
input double               InpMaxSpreadUnits   = 0.65;                    // Max Spread (Gia vang / Pts NAS / Pips FX)
input bool                 InpAvoidRollover    = true;                            // [AUTO-OFF] Ne Rollover (16:50-18:10 NY)
input int                  InpSlippagePoints   = 30;                              // Max Slippage (Points)

//===================================================================
// 4. KHIEN QUY FTMO: DAILY LOSS / TOTAL DD / LOSS STREAK / PORTFOLIO
//===================================================================
input string               Grp4_Title          = "=== 4. PROP & PORTFOLIO GUARD ==="; // ----------------------------
input bool                 InpEnableDailyGuard = true;                            // [AUTO-OFF] Khoa lo ngay (Daily Loss Limit)
input double               InpMaxDailyLossPct  = 2.80;                            // Max Daily Loss (%) (<5% FTMO)
input bool                 InpEnableTotalDdGrd = true;                            // [AUTO-OFF] Khoa tong DD (Total DD Limit)
input double               InpMaxTotalDdPct    = 6.50;                            // Max Total Drawdown (%) (<10% FTMO)
input bool                 InpEnableLossStreak = false;                           // [AUTO-OFF] Tam nghi sau chuoi thua lien tiep
input int                  InpMaxLossStreak    = 4;                               // So lenh thua lien tiep kich hoat nghi
input int                  InpStreakPauseHrs   = 24;                              // So gio tam nghi (0 = het ngay GMT)
input bool                 InpEnablePortGuard  = false;                           // [MAC DINH TAT] Khien nhieu bot cung TK
input string               InpPortfolioTag     = "PROP_14BOTS";                   // Tag nhom tai khoan
input int                  InpPortMaxTradesSym = 3;                               // Tong lenh mo toi da cung cap tien tren TK
input double               InpPortMaxRiskPct   = 2.50;                            // Tong % Risk mo dong thoi toi da cung cap
input bool                 InpPortBlockSameBar = true;                            // Khoa 2 bot vao cung chieu tren cung 1 nen

//===================================================================
// 5. PARITY BRIDGE: DUAL VERIFICATION + CSV DIFF + DASHBOARD
//===================================================================
input string               Grp5_Title          = "=== 5. PARITY & DASHBOARD ==="; // ----------------------------
input bool                 InpParityCheckMode  = false;                           // true = Bypass Guard + Bar-Boundary Check (Doi chieu Python)
input bool                 InpExportParityCsv  = false;                           // Xuat file CSV doi chieu tung lenh (MQL5/Files/...)
input bool                 InpAutoBrokerGmt    = true;                            // Tu dong do mui gio san (Live/Demo)
input int                  InpManualBrokerGmt  = 2;                               // Mui gio san trong Strategy Tester (Vantage: 2 dong / 3 he)
input bool                 InpShowPanel        = true;                            // Hien Mini Dashboard (tu an khi Tester khong Visual)

//--- Structs (Identical to Python lab)
struct SSwing { int barId; double price; double obTop; double obBot; };
struct SZone  { int kind; bool isBull; int fromBar; double top; double bot; bool used; };
struct SMsnr  { double price; int fromBar; bool isSup; int kind; int touches; bool armed; };
struct SSwap  { double price; bool isSup; int barId; bool armed; bool used; };

//--- Globals
CTrade        g_Trade;
CPositionInfo g_Pos;
datetime      g_LastBarTime       = 0;
double        g_UnitSize          = 1.0;
int           g_BarCounter        = 0;
int           g_LastSigBar        = -999;

// Position Management State (for active ticket)
ulong         g_ActiveTicket      = 0;
double        g_OrigRiskPx        = 0.0;
double        g_Tp1Px             = 0.0;
bool          g_Tp1Done           = false;
int           g_EntryBarCounter   = 0;

// Equity / DD / Streak / Parity CSV
int           g_TrackGmtDay       = -1;
double        g_DayStartEquity    = 0.0;
double        g_PeakEquity        = 0.0;
double        g_BotStartAlloc     = 0.0;
double        g_BotRealizedPnl    = 0.0;
double        g_BotDayStartEq     = 0.0;
double        g_BotPeakEq         = 0.0;
int           g_CurLossStreak     = 0;
datetime      g_StreakPausedUntil = 0;
int           g_ParityTradeSeq    = 0;
string        g_PanelPrefix       = "";
datetime      g_LastPanelDraw     = 0;
double        g_LastAtr           = 0.0;
double        g_LastEma20         = 0.0;
double        g_LastVolRatio      = 1.0;
int           g_LastHtfBias       = 0;

// Causal Rolling State (Updated strictly on closed bar shift=1)
int           g_CurNyDay = -1;
double        g_CurDayHi = -1e18, g_CurDayLo = 1e18, g_Pdh = 0.0, g_Pdl = 0.0;
bool          g_HasPd = false;
double        g_VwapCumPV = 0.0, g_VwapCumV = 0.0, g_PrevVwap = 0.0;

SSwing        g_SwingsH[];
SSwing        g_SwingsL[];
SZone         g_Zones[];
SMsnr         g_Msnr[];
SSwap         g_Swaps[];

int           g_SwTrend = 0;
bool          g_HasBos = false, g_BosHasOb = false, g_BosUsed = false, g_BosIdmSwept = false;
int           g_BosDir = 0, g_BosBar = -1;
double        g_BosOrig = 0.0, g_BosExt = 0.0, g_BosObTop = 0.0, g_BosObBot = 0.0, g_BosIdmLvl = 0.0;

bool          g_EwActive = false, g_EwUsed = false;
int           g_EwDir = 0, g_EwBar = -1;
double        g_EwW0 = 0.0, g_EwW1 = 0.0;

bool          g_WkSosActive = false, g_WkSosUsed = false;
int           g_WkSosDir = 0, g_WkSosBar = -1;
double        g_WkSosEdge = 0.0;

int           g_RecSwpDir = 0, g_RecSwpBar = -999;
double        g_RecSwpPx = 0.0;
bool          g_IctFvgActive = false, g_IctFvgUsed = false;
int           g_IctFvgDir = 0, g_IctFvgBar = -1;
double        g_IctFvgTop = 0.0, g_IctFvgBot = 0.0;

bool          g_SmcChochActive = false, g_SmcChochUsed = false;
int           g_SmcChochDir = 0, g_SmcChochBar = -1;
double        g_SmcChochLo = 0.0, g_SmcChochHi = 0.0;

//+------------------------------------------------------------------+
//| 1. Asset Unit, Exact US DST & NY Session via TimeGMT()           |
//+------------------------------------------------------------------+
double DetectUnitSize(string sym)
{
   string u = sym;
   StringToUpper(u);
   if(StringFind(u, "XAU") >= 0 || StringFind(u, "GOLD") >= 0) return 1.0;
   if(StringFind(u, "NAS") >= 0 || StringFind(u, "US100") >= 0 || StringFind(u, "USTEC") >= 0 ||
      StringFind(u, "SPX") >= 0 || StringFind(u, "US30") >= 0 || StringFind(u, "BTC") >= 0) return 1.0;
   if(StringFind(u, "JPY") >= 0) return 0.01;
   if(_Digits == 5 || _Digits == 4) return 0.0001;
   return 1.0;
}

bool IsUsDstUtc(datetime utcTime)
{
   MqlDateTime dt;
   TimeToStruct(utcTime, dt);
   if(dt.mon < 3 || dt.mon > 11) return false;
   if(dt.mon > 3 && dt.mon < 11) return true;
   int prevSun = dt.day - dt.day_of_week;
   if(dt.mon == 3)
   {
      if(prevSun > 7) return true;
      if(prevSun < 7) return false;
      return (dt.day_of_week == 0) ? (dt.hour >= 7) : true;
   }
   if(prevSun < 1) return true;
   if(prevSun > 1) return false;
   return (dt.day_of_week == 0) ? (dt.hour < 6) : false;
}

int GetBrokerGmtOffsetSec(datetime barServerTime)
{
   if(!InpAutoBrokerGmt || MQLInfoInteger(MQL_TESTER))
   {
      // For NY-Close brokers (Vantage/ICMarkets/FTMO), auto-adjust +2 winter / +3 summer if InpManualBrokerGmt is 2 or 3
      if(InpManualBrokerGmt == 2 || InpManualBrokerGmt == 3)
      {
         datetime estUtc = barServerTime - InpManualBrokerGmt * 3600;
         return IsUsDstUtc(estUtc) ? (3 * 3600) : (2 * 3600);
      }
      return InpManualBrokerGmt * 3600;
   }
   double diff = (double)(TimeCurrent() - TimeGMT());
   return (int)(MathRound(diff / 900.0) * 900.0);
}

void GetNyFullParts(datetime barTimeUtc, int &nyDayKey, int &nyMod, int &nyDow, int &nySessCode)
{
   int offsetSec = IsUsDstUtc(barTimeUtc) ? (-4 * 3600) : (-5 * 3600);
   MqlDateTime ny;
   TimeToStruct(barTimeUtc + offsetSec, ny);
   nyDayKey = ny.year * 10000 + ny.mon * 100 + ny.day;
   nyMod    = ny.hour * 60 + ny.min;
   nyDow    = ny.day_of_week; // 0=Sun, 1=Mon(T2)..5=Fri(T6), 6=Sat

   if(nyMod >= 510 && nyMod < 660)      nySessCode = 3; // NY AM
   else if(nyMod >= 120 && nyMod < 300) nySessCode = 2; // London
   else if(nyMod >= 810 && nyMod < 960) nySessCode = 4; // NY PM
   else if(nyMod >= 1200)               nySessCode = 1; // Asia
   else                                 nySessCode = 0; // Off
}

string SessionName(int code)
{
   if(code == 1) return "Asia";
   if(code == 2) return "London";
   if(code == 3) return "NY AM";
   if(code == 4) return "NY PM";
   return "Off";
}

//+------------------------------------------------------------------+
//| 2. Parity-Exact Math: Wilder ATR, SMA-EMA, Wilder RSI, Pivots    |
//+------------------------------------------------------------------+
bool ComputeWilderATR(const MqlRates &rates[], int count, int len, double &atrOut[])
{
   if(count < len + 2 || len < 1) return false;
   ArrayResize(atrOut, count);
   double trSum = 0.0;
   for(int i = 0; i < count; i++)
   {
      double prevClose = (i > 0) ? rates[i - 1].close : rates[i].open;
      double tr = MathMax(rates[i].high - rates[i].low,
                  MathMax(MathAbs(rates[i].high - prevClose), MathAbs(rates[i].low - prevClose)));
      if(i < len)
      {
         trSum += tr;
         if(i == len - 1) atrOut[i] = trSum / len;
      }
      else
      {
         atrOut[i] = (atrOut[i - 1] * (len - 1) + tr) / len;
      }
   }
   for(int i = 0; i < len - 1; i++) atrOut[i] = atrOut[len - 1];
   return true;
}

bool ComputeEMA(const MqlRates &rates[], int count, int len, double &emaOut[])
{
   if(count < len + 2 || len < 1) return false;
   ArrayResize(emaOut, count);
   double s = 0.0;
   for(int i = 0; i < len; i++) s += rates[i].close;
   emaOut[len - 1] = s / len;
   double k = 2.0 / (len + 1.0);
   double omk = 1.0 - k;
   for(int i = len; i < count; i++) emaOut[i] = rates[i].close * k + emaOut[i - 1] * omk;
   for(int i = 0; i < len - 1; i++) emaOut[i] = emaOut[len - 1];
   return true;
}

bool ComputeWilderRSI(const MqlRates &rates[], int count, int len, double &rsiOut[])
{
   if(count < len + 3) return false;
   ArrayResize(rsiOut, count);
   ArrayInitialize(rsiOut, 50.0);
   double sg = 0.0, sl = 0.0;
   for(int i = 1; i <= len; i++)
   {
      double d = rates[i].close - rates[i - 1].close;
      if(d > 0.0) sg += d; else sl += (-d);
   }
   double ag = sg / len, al = sl / len;
   for(int i = len + 1; i < count; i++)
   {
      double d = rates[i].close - rates[i - 1].close;
      double g = (d > 0.0) ? d : 0.0;
      double l = (d < 0.0) ? (-d) : 0.0;
      ag = (ag * (len - 1) + g) / len;
      al = (al * (len - 1) + l) / len;
      rsiOut[i] = (al <= 1e-12) ? 100.0 : (100.0 - 100.0 / (1.0 + ag / al));
   }
   return true;
}

void CheckCausalPivot(const MqlRates &rates[], int confirmIdx, int plen, bool &isPh, bool &isPl)
{
   isPh = true; isPl = true;
   int p = confirmIdx - plen;
   if(p < plen) { isPh = false; isPl = false; return; }
   double tH = rates[p].high, tL = rates[p].low;
   for(int k = p - plen; k <= confirmIdx; k++)
   {
      if(k == p) continue;
      if(isPh && (k < p ? (rates[k].high >= tH) : (rates[k].high > tH))) isPh = false;
      if(isPl && (k < p ? (rates[k].low  <= tL) : (rates[k].low  < tL))) isPl = false;
      if(!isPh && !isPl) break;
   }
}

// Zero-Lookahead HTF Bias: reads ONLY newest HTF bar strictly closed at or before chartCloseTime
int GetClosedHtfTrend(ENUM_TIMEFRAMES htfTf, datetime chartBarOpenTime)
{
   int chSec  = PeriodSeconds(_Period);
   int htfSec = PeriodSeconds(htfTf);
   if(chSec <= 0 || htfSec <= chSec) return 0;
   datetime chartClose = chartBarOpenTime + chSec;

   MqlRates hr[];
   ArraySetAsSeries(hr, false);
   int got = CopyRates(_Symbol, htfTf, 0, 140, hr);
   if(got < 60) return 0;

   int lo = 0, hi = got - 1, ans = -1;
   while(lo <= hi)
   {
      int mid = (lo + hi) >> 1;
      if(hr[mid].time + htfSec <= chartClose) { ans = mid; lo = mid + 1; }
      else hi = mid - 1;
   }
   if(ans < 50) return 0;

   double e20[], e50[];
   if(!ComputeEMA(hr, ans + 1, 20, e20)) return 0;
   if(!ComputeEMA(hr, ans + 1, 50, e50)) return 0;
   double cc = hr[ans].close;
   if(cc > e50[ans] && e20[ans] > e50[ans]) return 1;
   if(cc < e50[ans] && e20[ans] < e50[ans]) return -1;
   return 0;
}

//+------------------------------------------------------------------+
//| 3. Capital Allocation, Volume Normalization & Guards             |
//+------------------------------------------------------------------+
double GetEffectiveCapitalUSD()
{
   double baseAcc = (InpBaseCapitalSrc == CAP_BALANCE)
                    ? AccountInfoDouble(ACCOUNT_BALANCE)
                    : AccountInfoDouble(ACCOUNT_EQUITY);
   if(!InpUseCustomCapital) return MathMax(1.0, baseAcc);
   double alloc = (InpCustomCapMode == ALLOC_FIXED_USD)
                  ? InpAllocatedCapUSD
                  : baseAcc * (InpAllocatedCapPct / 100.0);
   if(InpMaxAllocatedUSD > 0.0 && alloc > InpMaxAllocatedUSD) alloc = InpMaxAllocatedUSD;
   if(baseAcc > 0.0 && alloc > baseAcc) alloc = baseAcc;
   return MathMax(1.0, alloc);
}

double NormalizeVolume(string sym, double vol)
{
   double minVol  = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   double maxVol  = SymbolInfoDouble(sym, SYMBOL_VOLUME_MAX);
   double stepVol = SymbolInfoDouble(sym, SYMBOL_VOLUME_STEP);
   if(stepVol <= 0.0) stepVol = 0.01;
   double norm = NormalizeDouble(MathFloor(vol / stepVol + 1e-9) * stepVol, 8);
   if(norm < minVol) return 0.0;
   if(norm > maxVol) norm = maxVol;
   return norm;
}

double CalcRiskLot(double entryPrice, double slPrice)
{
   if(InpSizingMode == SIZING_FIXED_LOT)
   {
      double fl = NormalizeVolume(_Symbol, InpFixedLot);
      return (fl > 0.0) ? fl : SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   }
   double effCap   = GetEffectiveCapitalUSD();
   double riskUsd  = effCap * (InpRiskPercent / 100.0);
   double tickVal  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double slDist   = MathAbs(entryPrice - slPrice);
   if(tickVal <= 0.0 || tickSize <= 0.0 || slDist <= 0.0)
      return SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double lossPerLot = (slDist / tickSize) * tickVal;
   if(lossPerLot <= 0.0) return 0.0;
   double lot = NormalizeVolume(_Symbol, riskUsd / lossPerLot);
   if(lot <= 0.0) lot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   return lot;
}

double CalcBotFloatingPnl()
{
   double pnl = 0.0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!g_Pos.SelectByIndex(i)) continue;
      if(g_Pos.Symbol() != _Symbol || g_Pos.Magic() != InpMagicNumber) continue;
      pnl += g_Pos.Profit() + g_Pos.Swap();
   }
   return pnl;
}

void UpdateEquityMetrics(double &curDailyDd, double &curTotalDd)
{
   datetime nowUtc = MQLInfoInteger(MQL_TESTER) ? (TimeCurrent() - GetBrokerGmtOffsetSec(TimeCurrent())) : TimeGMT();
   MqlDateTime gmt;
   TimeToStruct(nowUtc, gmt);
   int dayKey = gmt.year * 10000 + gmt.mon * 100 + gmt.day;

   double eq = AccountInfoDouble(ACCOUNT_EQUITY);
   double botEq = MathMax(1.0, g_BotStartAlloc + g_BotRealizedPnl + CalcBotFloatingPnl());
   if(g_PeakEquity <= 0.0 || eq > g_PeakEquity) g_PeakEquity = eq;
   if(g_BotPeakEq <= 0.0 || botEq > g_BotPeakEq) g_BotPeakEq = botEq;
   if(dayKey != g_TrackGmtDay)
   {
      g_TrackGmtDay    = dayKey;
      g_DayStartEquity = eq;
      g_BotDayStartEq  = botEq;
   }
   if(InpUseCustomCapital && InpDdOnAllocatedCap)
   {
      curDailyDd = (g_BotDayStartEq > 0.0) ? MathMax(0.0, (g_BotDayStartEq - botEq) / g_BotDayStartEq * 100.0) : 0.0;
      curTotalDd = (g_BotPeakEq > 0.0)     ? MathMax(0.0, (g_BotPeakEq - botEq) / g_BotPeakEq * 100.0) : 0.0;
   }
   else
   {
      curDailyDd = (g_DayStartEquity > 0.0) ? MathMax(0.0, (g_DayStartEquity - eq) / g_DayStartEquity * 100.0) : 0.0;
      curTotalDd = (g_PeakEquity > 0.0)     ? MathMax(0.0, (g_PeakEquity - eq) / g_PeakEquity * 100.0) : 0.0;
   }
}

bool IsAutoOffBlocked(int sessCode, int nyDow, int nyMod, double volRatio, string &reasonOut)
{
   reasonOut = "READY";
   if(InpAvoidRollover && nyMod >= 1010 && nyMod <= 1090) { reasonOut = "OFF:ROLLOVER"; return true; }
   if(InpEnableSessionFlt)
   {
      if(sessCode == 1 && !InpAllow_Asia)   { reasonOut = "OFF:ASIA"; return true; }
      if(sessCode == 2 && !InpAllow_London) { reasonOut = "OFF:LONDON"; return true; }
      if(sessCode == 3 && !InpAllow_NyAm)   { reasonOut = "OFF:NY_AM"; return true; }
      if(sessCode == 4 && !InpAllow_NyPm)   { reasonOut = "OFF:NY_PM"; return true; }
      if(sessCode == 0 && !InpAllow_Off)    { reasonOut = "OFF:NON_KZ"; return true; }
   }
   if(InpEnableWeekdayFlt)
   {
      if((nyDow == 1 || nyDow == 0) && !InpAllow_Mon_T2) { reasonOut = "OFF:T2"; return true; }
      if(nyDow == 2 && !InpAllow_Tue_T3)                 { reasonOut = "OFF:T3"; return true; }
      if(nyDow == 3 && !InpAllow_Wed_T4)                 { reasonOut = "OFF:T4"; return true; }
      if(nyDow == 4 && !InpAllow_Thu_T5)                 { reasonOut = "OFF:T5"; return true; }
      if((nyDow == 5 || nyDow == 6) && !InpAllow_Fri_T6) { reasonOut = "OFF:T6"; return true; }
   }
   if(InpEnableVolRegime)
   {
      if(volRatio < InpMinVolRatio) { reasonOut = StringFormat("OFF:DEAD_VOL(%.2f)", volRatio); return true; }
      if(volRatio > InpMaxVolRatio) { reasonOut = StringFormat("OFF:SHOCK_VOL(%.2f)", volRatio); return true; }
   }
   if(InpParityCheckMode) return false;

   double spU = (SymbolInfoDouble(_Symbol, SYMBOL_ASK) - SymbolInfoDouble(_Symbol, SYMBOL_BID)) / MathMax(1e-8, g_UnitSize);
   if(InpEnableSpreadFlt && InpMaxSpreadUnits > 0.0 && spU > InpMaxSpreadUnits)
   { reasonOut = StringFormat("OFF:SPREAD(%.2f)", spU); return true; }

   double dDd = 0.0, tDd = 0.0;
   UpdateEquityMetrics(dDd, tDd);
   if(InpEnableDailyGuard && dDd >= InpMaxDailyLossPct) { reasonOut = StringFormat("OFF:DAILY_DD(%.2f%%)", dDd); return true; }
   if(InpEnableTotalDdGrd && tDd >= InpMaxTotalDdPct)   { reasonOut = StringFormat("OFF:TOTAL_DD(%.2f%%)", tDd); return true; }

   if(InpEnableLossStreak && InpMaxLossStreak > 0 && g_StreakPausedUntil > 0)
   {
      datetime nowUtc = MQLInfoInteger(MQL_TESTER) ? (TimeCurrent() - GetBrokerGmtOffsetSec(TimeCurrent())) : TimeGMT();
      if(nowUtc < g_StreakPausedUntil) { reasonOut = StringFormat("OFF:STREAK(%d)", g_CurLossStreak); return true; }
      g_StreakPausedUntil = 0; g_CurLossStreak = 0;
   }
   return false;
}

bool IsPortfolioGuardBlocked(int dirNum, datetime barTime, double newRiskUsd)
{
   if(!InpEnablePortGuard || InpParityCheckMode) return false;
   int totalSym = 0; double openRiskUsd = 0.0;
   double tickVal  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double accEq    = MathMax(1.0, AccountInfoDouble(ACCOUNT_EQUITY));
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!g_Pos.SelectByIndex(i)) continue;
      if(g_Pos.Symbol() != _Symbol) continue;
      totalSym++;
      double sl = g_Pos.StopLoss(), op = g_Pos.PriceOpen();
      if(sl > 0.0 && tickVal > 0.0 && tickSize > 0.0)
      {
         double rd = (g_Pos.PositionType() == POSITION_TYPE_BUY) ? MathMax(0.0, op - sl) : MathMax(0.0, sl - op);
         openRiskUsd += (rd / tickSize) * tickVal * g_Pos.Volume();
      }
   }
   if(InpPortMaxTradesSym > 0 && totalSym >= InpPortMaxTradesSym) return true;
   if(InpPortMaxRiskPct > 0.0 && ((openRiskUsd + newRiskUsd) / accEq * 100.0) > InpPortMaxRiskPct) return true;
   if(InpPortBlockSameBar)
   {
      string key = StringFormat("MM5_%I64d_%s_%s_%d", AccountInfoInteger(ACCOUNT_LOGIN), InpPortfolioTag, _Symbol, dirNum);
      if(GlobalVariableCheck(key) && (long)GlobalVariableGet(key) == (long)barTime) return true;
   }
   return false;
}

void MarkPortfolioBar(int dirNum, datetime barTime)
{
   if(!InpEnablePortGuard || !InpPortBlockSameBar || InpParityCheckMode) return;
   string key = StringFormat("MM5_%I64d_%s_%s_%d", AccountInfoInteger(ACCOUNT_LOGIN), InpPortfolioTag, _Symbol, dirNum);
   GlobalVariableSet(key, (double)barTime);
}

void AppendParityCsv(int seq, datetime barUtc, double barOpen, string dirStr, string setupStr,
                     double sigBid, double fillPx, double origSl, double tp1, double tp,
                     double ind1, double ind2, string exitReason)
{
   if(!InpExportParityCsv) return;
   bool exists = FileIsExist(BOT_PARITY_CSV_NAME);
   int h = FileOpen(BOT_PARITY_CSV_NAME, FILE_READ | FILE_WRITE | FILE_CSV | FILE_ANSI, ',');
   if(h == INVALID_HANDLE) return;
   if(!exists)
      FileWrite(h, "TradeSeq", "BarTimeUTC", "BarOpen", "Dir", "SetupID",
                "SignalBid", "FillPrice", "OrigSL", "TP1", "TP", "IndVal1", "IndVal2", "ExitReason");
   else
      FileSeek(h, 0, SEEK_END);
   FileWrite(h, seq, TimeToString(barUtc, TIME_DATE | TIME_MINUTES),
             DoubleToString(barOpen, _Digits), dirStr, setupStr,
             DoubleToString(sigBid, _Digits), DoubleToString(fillPx, _Digits),
             DoubleToString(origSl, _Digits), DoubleToString(tp1, _Digits), DoubleToString(tp, _Digits),
             DoubleToString(ind1, 5), DoubleToString(ind2, 5), exitReason);
   FileClose(h);
}

bool HasOpenBotPosition()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!g_Pos.SelectByIndex(i)) continue;
      if(g_Pos.Symbol() == _Symbol && g_Pos.Magic() == InpMagicNumber) return true;
   }
   return false;
}

//+------------------------------------------------------------------+
//| 4. Active Trade Management (Matches Python 5 Exit Modes 1:1)     |
//+------------------------------------------------------------------+
void ManageOpenPosition(bool isNewClosedBar, double closedClose, double closedEma20, double closedAtr)
{
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double stopsDist = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   double minVol = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!g_Pos.SelectByIndex(i)) continue;
      if(g_Pos.Symbol() != _Symbol || g_Pos.Magic() != InpMagicNumber) continue;

      ulong  ticket = g_Pos.Ticket();
      double entry  = g_Pos.PriceOpen();
      double sl     = g_Pos.StopLoss();
      double tp     = g_Pos.TakeProfit();
      double vol    = g_Pos.Volume();
      bool   isBuy  = (g_Pos.PositionType() == POSITION_TYPE_BUY);

      if(ticket != g_ActiveTicket)
      {
         g_ActiveTicket = ticket;
         g_OrigRiskPx   = MathAbs(entry - sl);
         g_Tp1Done      = false;
         if(InpExitMode == EXIT_AUTOBE_30R)       g_Tp1Px = isBuy ? (entry + 1.50 * g_OrigRiskPx) : (entry - 1.50 * g_OrigRiskPx);
         else if(InpExitMode == EXIT_PART50_25R)  g_Tp1Px = isBuy ? (entry + 1.25 * g_OrigRiskPx) : (entry - 1.25 * g_OrigRiskPx);
         else if(InpExitMode == EXIT_TRAIL_EMA20) g_Tp1Px = isBuy ? (entry + 1.20 * g_OrigRiskPx) : (entry - 1.20 * g_OrigRiskPx);
         else if(InpExitMode == EXIT_FIB_1618)    g_Tp1Px = isBuy ? (entry + 1.00 * g_OrigRiskPx) : (entry - 1.00 * g_OrigRiskPx);
         else                                     g_Tp1Px = 0.0;
      }

      // Max Hold Bars Timeout (on closed bar boundary)
      if(isNewClosedBar && InpMaxHoldBars > 0 && (g_BarCounter - g_EntryBarCounter) >= InpMaxHoldBars)
      {
         g_Trade.PositionClose(ticket);
         continue;
      }

      if(InpExitMode == EXIT_FULL_25R) continue;

      // Check TP1 trigger (Real-tick or Bar-boundary in ParityCheckMode)
      if(!g_Tp1Done && g_Tp1Px > 0.0)
      {
         bool hitTp1 = false;
         if(InpParityCheckMode)
         {
            if(isNewClosedBar)
               hitTp1 = isBuy ? (iHigh(_Symbol, _Period, 1) >= g_Tp1Px) : (iLow(_Symbol, _Period, 1) <= g_Tp1Px);
         }
         else
         {
            hitTp1 = isBuy ? (bid >= g_Tp1Px) : (ask <= g_Tp1Px);
         }

         if(hitTp1)
         {
            // Partial 50% Close with MinLot Fallback -> Auto BE
            if(InpExitMode == EXIT_PART50_25R)
            {
               double halfVol = NormalizeVolume(_Symbol, vol * 0.5);
               double remVol  = NormalizeVolume(_Symbol, vol - halfVol);
               if(halfVol >= minVol && remVol >= minVol)
                  g_Trade.PositionClosePartial(ticket, halfVol);
            }
            double bePx = NormalizeDouble(isBuy ? (entry + 0.05 * g_OrigRiskPx) : (entry - 0.05 * g_OrigRiskPx), _Digits);
            bool okMod = isBuy ? (sl < bePx - _Point && (bid - bePx) > stopsDist)
                               : ((sl == 0.0 || sl > bePx + _Point) && (bePx - ask) > stopsDist);
            if(okMod) g_Trade.PositionModify(ticket, bePx, tp);
            g_Tp1Done = true;
         }
      }

      // Closed-bar EMA20 Trailing Stop (identical to Python TRAIL_EMA20)
      if(InpExitMode == EXIT_TRAIL_EMA20 && g_Tp1Done && isNewClosedBar && closedAtr > 0.0)
      {
         double bePx  = isBuy ? (entry + 0.05 * g_OrigRiskPx) : (entry - 0.05 * g_OrigRiskPx);
         double trLvl = isBuy ? (closedEma20 - 0.35 * closedAtr) : (closedEma20 + 0.35 * closedAtr);
         double newSl = isBuy ? MathMax(sl, MathMax(bePx, MathMin(trLvl, closedClose - 0.20 * closedAtr)))
                              : MathMin((sl > 0.0 ? sl : 1e18), MathMin(bePx, MathMax(trLvl, closedClose + 0.20 * closedAtr)));
         newSl = NormalizeDouble(newSl, _Digits);
         bool needMod = isBuy ? (newSl > sl + _Point && (bid - newSl) > stopsDist)
                              : ((sl == 0.0 || newSl < sl - _Point) && (newSl - ask) > stopsDist);
         if(needMod) g_Trade.PositionModify(ticket, newSl, tp);
      }
   }
}

//+------------------------------------------------------------------+
//| 5. Safe Order Execution (OrderCheck + StopsLevel + Parity CSV)   |
//+------------------------------------------------------------------+
bool ExecuteEntry(bool isBull, double slRaw, double fibTp, datetime barServerTime, datetime barUtc,
                  double barOpen, double barClose, double a, double volR, int sessCode, int nyDow, int nyMod)
{
   if(HasOpenBotPosition()) return false;
   if(g_BarCounter - g_LastSigBar < InpCooldownBars) return false;

   string offReason = "";
   if(IsAutoOffBlocked(sessCode, nyDow, nyMod, volR, offReason)) return false;

   // Clamp structural SL identically to Python [0.65 ATR .. 3.20 ATR]
   double slP = isBull ? MathMin(slRaw, barClose - 0.65 * a) : MathMax(slRaw, barClose + 0.65 * a);
   if(isBull && (barClose - slP) > 3.20 * a)  slP = barClose - 3.20 * a;
   if(!isBull && (slP - barClose) > 3.20 * a) slP = barClose + 3.20 * a;

   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double price = NormalizeDouble(isBull ? ask : bid, _Digits);
   double sl    = NormalizeDouble(slP, _Digits);
   double risk  = MathAbs(price - sl);
   double stopsDist = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   if(risk <= stopsDist + _Point * 10.0) return false;
   if(isBull && sl >= price) return false;
   if(!isBull && sl <= price) return false;

   double rrTarget = 2.50, rrTp1 = 0.0;
   if(InpExitMode == EXIT_FULL_25R)       { rrTarget = 2.50; rrTp1 = 0.0; }
   else if(InpExitMode == EXIT_AUTOBE_30R){ rrTarget = 3.00; rrTp1 = 1.50; }
   else if(InpExitMode == EXIT_PART50_25R){ rrTarget = 2.50; rrTp1 = 1.25; }
   else if(InpExitMode == EXIT_TRAIL_EMA20){ rrTarget = 10.0; rrTp1 = 1.20; }
   else if(InpExitMode == EXIT_FIB_1618)
   {
      rrTarget = (fibTp > 0.0) ? MathMax(1.80, MathMin(4.50, MathAbs(fibTp - price) / risk)) : 2.618;
      rrTp1 = 1.00;
   }

   double tp  = NormalizeDouble(isBull ? (price + risk * rrTarget) : (price - risk * rrTarget), _Digits);
   double tp1 = (rrTp1 > 0.0) ? NormalizeDouble(isBull ? (price + risk * rrTp1) : (price - risk * rrTp1), _Digits) : 0.0;
   double lot = CalcRiskLot(price, sl);
   if(lot <= 0.0) return false;

   double tickVal  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double newRiskUsd = (tickSize > 0.0 && tickVal > 0.0) ? ((risk / tickSize) * tickVal * lot) : 0.0;
   if(IsPortfolioGuardBlocked(isBull ? 1 : -1, barServerTime, newRiskUsd)) return false;

   MqlTradeRequest req; MqlTradeCheckResult chk;
   ZeroMemory(req); ZeroMemory(chk);
   req.action    = TRADE_ACTION_DEAL;
   req.symbol    = _Symbol;
   req.volume    = lot;
   req.type      = isBull ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   req.price     = price;
   req.sl        = sl;
   req.tp        = tp;
   req.deviation = InpSlippagePoints;
   req.magic     = InpMagicNumber;
   req.comment   = BOT_ID_STR;

   if(!OrderCheck(req, chk))
   {
      PrintFormat("[%s] OrderCheck fail: ret=%u (%s)", BOT_ID_STR, chk.retcode, chk.comment);
      return false;
   }

   bool ok = isBull ? g_Trade.Buy(lot, _Symbol, price, sl, tp, req.comment)
                    : g_Trade.Sell(lot, _Symbol, price, sl, tp, req.comment);
   if(ok && (g_Trade.ResultRetcode() == TRADE_RETCODE_DONE || g_Trade.ResultRetcode() == TRADE_RETCODE_PLACED))
   {
      g_LastSigBar      = g_BarCounter;
      g_EntryBarCounter = g_BarCounter;
      g_ActiveTicket    = 0;
      g_OrigRiskPx      = risk;
      g_Tp1Px           = tp1;
      g_Tp1Done         = false;
      MarkPortfolioBar(isBull ? 1 : -1, barServerTime);

      g_ParityTradeSeq++;
      double fillPx = (g_Trade.ResultPrice() > 0.0) ? g_Trade.ResultPrice() : price;
      AppendParityCsv(g_ParityTradeSeq, barUtc, barOpen, isBull ? "BUY" : "SELL", BOT_ID_STR,
                      barClose, fillPx, sl, tp1, tp, a, volR, "ENTRY");
      return true;
   }
   return false;
}

//+------------------------------------------------------------------+
//| 6. Chronological Closed-Bar Causal Engine (Setup #20)            |
//+------------------------------------------------------------------+
bool HasActiveFvgNear(bool isBull, double loP, double hiP, double a, int iBar)
{
   for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
      if((g_Zones[z].kind == 0 || g_Zones[z].kind == 3) && g_Zones[z].isBull == isBull && (iBar - g_Zones[z].fromBar) <= 40)
         if(g_Zones[z].top >= loP - 0.15 * a && g_Zones[z].bot <= hiP + 0.15 * a)
            return true;
   return false;
}

void ProcessClosedBarAt(const MqlRates &rates[], const double &atrArr[], const double &atrSmaArr[],
                        const double &ema20Arr[], const double &ema50Arr[], const double &rsi4Arr[],
                        int i, bool allowTrade)
{
   g_BarCounter++;
   int iBar = g_BarCounter;
   if(i < 25) return;

   double o0 = rates[i].open,     h0 = rates[i].high,     l0 = rates[i].low,     c0 = rates[i].close;
   double o1 = rates[i - 1].open, h1 = rates[i - 1].high, l1 = rates[i - 1].low, c1 = rates[i - 1].close;
   double h2 = rates[i - 2].high, l2 = rates[i - 2].low;
   double a  = atrArr[i];
   if(a <= 0.0) return;

   double volR = (atrSmaArr[i] > 1e-12) ? (a / atrSmaArr[i]) : 1.0;
   double b0   = MathAbs(c0 - o0);
   double b1   = MathAbs(c1 - o1);
   double r0   = MathMax(_Point, h0 - l0);
   double uw   = h0 - MathMax(o0, c0);
   double lw   = MathMin(o0, c0) - l0;
   bool isBullBar = (c0 > o0);
   bool isBearBar = (c0 < o0);

   double sumB = 0.0, sumV = 0.0;
   for(int k = 0; k < 14; k++) sumB += MathAbs(rates[i - k].close - rates[i - k].open);
   for(int k = 0; k < 20; k++) sumV += (double)rates[i - k].tick_volume;
   double ab0 = MathMax(_Point, sumB / 14.0);
   double av0 = MathMax(1.0, sumV / 20.0);
   double v0  = (double)rates[i].tick_volume;

   bool isDisp    = (b0 >= ab0 * 1.15) && (b0 / r0 >= 0.55);
   bool isBullPin = (r0 >= 0.35 * a) && (lw / r0 >= 0.50) && (c0 >= o0 || lw / r0 >= 0.58);
   bool isBearPin = (r0 >= 0.35 * a) && (uw / r0 >= 0.50) && (c0 <= o0 || uw / r0 >= 0.58);
   bool isBullEng = isBullBar && (c1 < o1) && (c0 >= o1) && (b0 >= b1 * 0.90);
   bool isBearEng = isBearBar && (c1 > o1) && (c0 <= o1) && (b0 >= b1 * 0.90);
   bool bullConf  = isBullPin || isBullEng || (isBullBar && (b0 / r0 >= 0.48));
   bool bearConf  = isBearPin || isBearEng || (isBearBar && (b0 / r0 >= 0.48));

   datetime barUtc = rates[i].time - GetBrokerGmtOffsetSec(rates[i].time);
   int nyDay = 0, nyMod = 0, nyDow = 0, nySess = 0;
   GetNyFullParts(barUtc, nyDay, nyMod, nyDow, nySess);

   // NY Day Rollover (PDH/PDL + Daily VWAP + Daily OCL MSNR)
   if(nyDay != g_CurNyDay)
   {
      if(g_CurNyDay != -1 && g_CurDayHi > -1e17)
      {
         g_Pdh = g_CurDayHi; g_Pdl = g_CurDayLo; g_HasPd = true;
         if(MathAbs(c1 - c0) > _Point)
         {
            int msz = ArraySize(g_Msnr);
            if(msz >= 35) { ArrayRemove(g_Msnr, 0, 1); msz--; }
            ArrayResize(g_Msnr, msz + 1);
            bool sup = (c1 < c0);
            g_Msnr[msz].price = c1; g_Msnr[msz].fromBar = iBar - 1; g_Msnr[msz].isSup = sup;
            g_Msnr[msz].kind = 2; g_Msnr[msz].touches = 0;
            g_Msnr[msz].armed = sup ? (l0 > c1 + 0.35 * a) : (h0 < c1 - 0.35 * a);
         }
      }
      g_CurNyDay = nyDay; g_CurDayHi = h0; g_CurDayLo = l0;
      g_VwapCumPV = 0.0; g_VwapCumV = 0.0;
   }
   else
   {
      if(h0 > g_CurDayHi) g_CurDayHi = h0;
      if(l0 < g_CurDayLo) g_CurDayLo = l0;
   }
   double tpBar = (h0 + l0 + c0) / 3.0;
   double vvBar = MathMax(1.0, v0);
   g_VwapCumPV += tpBar * vvBar;
   g_VwapCumV  += vvBar;
   double vwapNow = g_VwapCumPV / g_VwapCumV;

   int htf = 0;
   if(allowTrade)
   {
      int h4t = GetClosedHtfTrend(PERIOD_H4, rates[i].time);
      int d1t = GetClosedHtfTrend(PERIOD_D1, rates[i].time);
      htf = (h4t == 1 && d1t == 1) ? 1 : ((h4t == -1 && d1t == -1) ? -1 : 0);
      g_LastHtfBias  = htf;
      g_LastAtr      = a;
      g_LastEma20    = ema20Arr[i];
      g_LastVolRatio = volR;
   }

   // Causal Confirmed Pivots (Left >= / Right >)
   bool isPh = false, isPl = false;
   CheckCausalPivot(rates, i, InpPivotLen, isPh, isPl);
   int pIdx = i - InpPivotLen;
   if(isPh)
   {
      int sh = ArraySize(g_SwingsH);
      if(sh >= 16) { ArrayRemove(g_SwingsH, 0, 1); sh--; }
      ArrayResize(g_SwingsH, sh + 1);
      g_SwingsH[sh].barId = iBar - InpPivotLen;
      g_SwingsH[sh].price = rates[pIdx].high;
      g_SwingsH[sh].obTop = rates[pIdx].high;
      g_SwingsH[sh].obBot = MathMin(rates[pIdx].open, rates[pIdx].close);
      double avR = (rates[pIdx].close > rates[pIdx].open && rates[pIdx + 1].close < rates[pIdx + 1].open)
                   ? rates[pIdx].close : MathMax(rates[pIdx].close, MathMax(rates[pIdx - 1].close, rates[pIdx + 1].close));
      if(avR > c0 + 0.1 * a)
      {
         int msz = ArraySize(g_Msnr);
         if(msz >= 35) { ArrayRemove(g_Msnr, 0, 1); msz--; }
         ArrayResize(g_Msnr, msz + 1);
         g_Msnr[msz].price = avR; g_Msnr[msz].fromBar = iBar - InpPivotLen; g_Msnr[msz].isSup = false;
         g_Msnr[msz].kind = 0; g_Msnr[msz].touches = 0; g_Msnr[msz].armed = (h0 < avR - 0.15 * a);
      }
      if(g_HasBos && g_BosDir == -1 && iBar > g_BosBar) g_BosIdmLvl = rates[pIdx].high;
   }
   if(isPl)
   {
      int sls = ArraySize(g_SwingsL);
      if(sls >= 16) { ArrayRemove(g_SwingsL, 0, 1); sls--; }
      ArrayResize(g_SwingsL, sls + 1);
      g_SwingsL[sls].barId = iBar - InpPivotLen;
      g_SwingsL[sls].price = rates[pIdx].low;
      g_SwingsL[sls].obTop = MathMax(rates[pIdx].open, rates[pIdx].close);
      g_SwingsL[sls].obBot = rates[pIdx].low;
      double avS = (rates[pIdx].close < rates[pIdx].open && rates[pIdx + 1].close > rates[pIdx + 1].open)
                   ? rates[pIdx].close : MathMin(rates[pIdx].close, MathMin(rates[pIdx - 1].close, rates[pIdx + 1].close));
      if(avS < c0 - 0.1 * a)
      {
         int msz = ArraySize(g_Msnr);
         if(msz >= 35) { ArrayRemove(g_Msnr, 0, 1); msz--; }
         ArrayResize(g_Msnr, msz + 1);
         g_Msnr[msz].price = avS; g_Msnr[msz].fromBar = iBar - InpPivotLen; g_Msnr[msz].isSup = true;
         g_Msnr[msz].kind = 0; g_Msnr[msz].touches = 0; g_Msnr[msz].armed = (l0 > avS + 0.15 * a);
      }
      if(g_HasBos && g_BosDir == 1 && iBar > g_BosBar) g_BosIdmLvl = rates[pIdx].low;
   }

   // Sweeps & Structural Breaks
   bool sweptBullNow = false, sweptBearNow = false;
   for(int k = ArraySize(g_SwingsH) - 1; k >= 0; k--)
   {
      if(iBar <= g_SwingsH[k].barId + InpPivotLen) continue;
      if(h0 > g_SwingsH[k].price && c0 < g_SwingsH[k].price)
      {
         g_RecSwpDir = -1; g_RecSwpBar = iBar; g_RecSwpPx = h0; sweptBearNow = true;
         ArrayRemove(g_SwingsH, k, 1);
      }
      else if(c0 > g_SwingsH[k].price)
      {
         int prevTr = g_SwTrend; g_SwTrend = 1;
         int slCnt = ArraySize(g_SwingsL);
         double origL = (slCnt > 0) ? g_SwingsL[slCnt - 1].price : (l0 - 2.0 * a);
         int obK = -1; for(int bk = 1; bk < 12; bk++) if(rates[i - bk].close < rates[i - bk].open) { obK = i - bk; break; }
         g_HasBos = true; g_BosDir = 1; g_BosBar = iBar; g_BosOrig = origL; g_BosExt = h0;
         g_BosHasOb = (obK >= 0); g_BosObTop = g_BosHasOb ? rates[obK].high : 0.0; g_BosObBot = g_BosHasOb ? rates[obK].low : 0.0;
         g_BosUsed = false; g_BosIdmSwept = false; g_BosIdmLvl = 0.0;
         if(isDisp && g_RecSwpDir == 1 && (iBar - g_RecSwpBar) <= 18)
         {
            int zs = ArraySize(g_Zones); if(zs >= 36) { ArrayRemove(g_Zones, 0, 1); zs--; }
            ArrayResize(g_Zones, zs + 1);
            g_Zones[zs].kind = 2; g_Zones[zs].isBull = true; g_Zones[zs].fromBar = g_SwingsH[k].barId;
            g_Zones[zs].top = g_SwingsH[k].obTop; g_Zones[zs].bot = g_SwingsH[k].obBot; g_Zones[zs].used = false;
         }
         if((h0 - origL) >= 2.2 * a) { g_EwActive = true; g_EwDir = 1; g_EwBar = iBar; g_EwW0 = origL; g_EwW1 = h0; g_EwUsed = false; }
         if(prevTr <= 0 && htf == 1) { g_SmcChochActive = true; g_SmcChochDir = 1; g_SmcChochBar = iBar; g_SmcChochLo = origL; g_SmcChochHi = h0; g_SmcChochUsed = false; }
         ArrayRemove(g_SwingsH, k, 1);
         break;
      }
   }
   for(int k = ArraySize(g_SwingsL) - 1; k >= 0; k--)
   {
      if(iBar <= g_SwingsL[k].barId + InpPivotLen) continue;
      if(l0 < g_SwingsL[k].price && c0 > g_SwingsL[k].price)
      {
         g_RecSwpDir = 1; g_RecSwpBar = iBar; g_RecSwpPx = l0; sweptBullNow = true;
         ArrayRemove(g_SwingsL, k, 1);
      }
      else if(c0 < g_SwingsL[k].price)
      {
         int prevTr = g_SwTrend; g_SwTrend = -1;
         int shCnt = ArraySize(g_SwingsH);
         double origH = (shCnt > 0) ? g_SwingsH[shCnt - 1].price : (h0 + 2.0 * a);
         int obK = -1; for(int bk = 1; bk < 12; bk++) if(rates[i - bk].close > rates[i - bk].open) { obK = i - bk; break; }
         g_HasBos = true; g_BosDir = -1; g_BosBar = iBar; g_BosOrig = origH; g_BosExt = l0;
         g_BosHasOb = (obK >= 0); g_BosObTop = g_BosHasOb ? rates[obK].high : 0.0; g_BosObBot = g_BosHasOb ? rates[obK].low : 0.0;
         g_BosUsed = false; g_BosIdmSwept = false; g_BosIdmLvl = 0.0;
         if(isDisp && g_RecSwpDir == -1 && (iBar - g_RecSwpBar) <= 18)
         {
            int zs = ArraySize(g_Zones); if(zs >= 36) { ArrayRemove(g_Zones, 0, 1); zs--; }
            ArrayResize(g_Zones, zs + 1);
            g_Zones[zs].kind = 2; g_Zones[zs].isBull = false; g_Zones[zs].fromBar = g_SwingsL[k].barId;
            g_Zones[zs].top = g_SwingsL[k].obTop; g_Zones[zs].bot = g_SwingsL[k].obBot; g_Zones[zs].used = false;
         }
         if((origH - l0) >= 2.2 * a) { g_EwActive = true; g_EwDir = -1; g_EwBar = iBar; g_EwW0 = origH; g_EwW1 = l0; g_EwUsed = false; }
         if(prevTr >= 0 && htf == -1) { g_SmcChochActive = true; g_SmcChochDir = -1; g_SmcChochBar = iBar; g_SmcChochHi = origH; g_SmcChochLo = l0; g_SmcChochUsed = false; }
         ArrayRemove(g_SwingsL, k, 1);
         break;
      }
   }

   // FVG & Unicorn Registration
   if(l0 > h2 && (l0 - h2) >= 0.22 * a)
   {
      int zk = 0;
      for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
         if(g_Zones[z].kind == 2 && g_Zones[z].isBull && h2 <= g_Zones[z].top && l0 >= g_Zones[z].bot) { zk = 3; break; }
      int zs = ArraySize(g_Zones); if(zs >= 36) { ArrayRemove(g_Zones, 0, 1); zs--; }
      ArrayResize(g_Zones, zs + 1);
      g_Zones[zs].kind = zk; g_Zones[zs].isBull = true; g_Zones[zs].fromBar = iBar - 2; g_Zones[zs].top = l0; g_Zones[zs].bot = h2; g_Zones[zs].used = false;
      if(g_RecSwpDir == 1 && (iBar - g_RecSwpBar) <= 14)
      { g_IctFvgActive = true; g_IctFvgDir = 1; g_IctFvgBar = iBar; g_IctFvgTop = l0; g_IctFvgBot = h2; g_IctFvgUsed = false; }
   }
   else if(h0 < l2 && (l2 - h0) >= 0.22 * a)
   {
      int zk = 0;
      for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
         if(g_Zones[z].kind == 2 && !g_Zones[z].isBull && h0 <= g_Zones[z].top && l2 >= g_Zones[z].bot) { zk = 3; break; }
      int zs = ArraySize(g_Zones); if(zs >= 36) { ArrayRemove(g_Zones, 0, 1); zs--; }
      ArrayResize(g_Zones, zs + 1);
      g_Zones[zs].kind = zk; g_Zones[zs].isBull = false; g_Zones[zs].fromBar = iBar - 2; g_Zones[zs].top = l2; g_Zones[zs].bot = h0; g_Zones[zs].used = false;
      if(g_RecSwpDir == -1 && (iBar - g_RecSwpBar) <= 14)
      { g_IctFvgActive = true; g_IctFvgDir = -1; g_IctFvgBar = iBar; g_IctFvgTop = l2; g_IctFvgBot = h0; g_IctFvgUsed = false; }
   }

   // Cleanup expired/broken zones
   for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
   {
      if(iBar <= g_Zones[z].fromBar + 2) continue;
      if((iBar - g_Zones[z].fromBar) > 36 ||
         (g_Zones[z].isBull && c0 < g_Zones[z].bot - 0.15 * a) ||
         (!g_Zones[z].isBull && c0 > g_Zones[z].top + 0.15 * a))
         ArrayRemove(g_Zones, z, 1);
   }

   // Track Signal Output for THIS bot's exact Setup ID (20)
   bool sigFire = false, sigBull = false;
   double sigSl = 0.0, sigFibTp = 0.0;

   // --- BOS / SwingWave / SMC / EW State Maintenance + Trigger ---
   if(g_HasBos)
   {
      int age = iBar - g_BosBar;
      if(age > 35) g_HasBos = false;
      else if(g_BosDir == 1)
      {
         if(h0 > g_BosExt) g_BosExt = h0;
         if(c0 < g_BosOrig) g_HasBos = false;
         else if(age >= 2)
         {
            double leg = g_BosExt - g_BosOrig;
            if(g_BosIdmLvl > 0.0 && l0 < g_BosIdmLvl) g_BosIdmSwept = true;
            if(leg >= 1.2 * a && !g_BosUsed)
            {
               double f50 = g_BosExt - 0.50 * leg, f618 = g_BosExt - 0.618 * leg, f786 = g_BosExt - 0.786 * leg;
               double fibTp = g_BosOrig + 1.618 * leg;
               if(BOT_SETUP_ID == 3 && htf == 1 && l0 <= f50 && c0 >= f786 && bullConf &&
                  ((g_RecSwpDir == 1 && iBar - g_RecSwpBar <= 5) || sweptBullNow) && HasActiveFvgNear(true, f786, f50, a, iBar))
               { g_BosUsed = true; sigFire = true; sigBull = true; sigSl = MathMin(l0, l1) - 0.35 * a; sigFibTp = fibTp; }
               if(BOT_SETUP_ID == 12 && htf == 1 && g_BosHasOb && (g_BosIdmSwept || l0 <= f618) &&
                  l0 <= g_BosObTop + 0.10 * a && c0 >= g_BosObBot - 0.15 * a && bullConf)
               { g_BosUsed = true; sigFire = true; sigBull = true; sigSl = MathMin(l0, g_BosObBot) - 0.35 * a; sigFibTp = fibTp; }
            }
         }
      }
      else
      {
         if(l0 < g_BosExt) g_BosExt = l0;
         if(c0 > g_BosOrig) g_HasBos = false;
         else if(age >= 2)
         {
            double leg = g_BosOrig - g_BosExt;
            if(g_BosIdmLvl > 0.0 && h0 > g_BosIdmLvl) g_BosIdmSwept = true;
            if(leg >= 1.2 * a && !g_BosUsed)
            {
               double f50 = g_BosExt + 0.50 * leg, f618 = g_BosExt + 0.618 * leg, f786 = g_BosExt + 0.786 * leg;
               double fibTp = g_BosOrig - 1.618 * leg;
               if(BOT_SETUP_ID == 3 && htf == -1 && h0 >= f50 && c0 <= f786 && bearConf &&
                  ((g_RecSwpDir == -1 && iBar - g_RecSwpBar <= 5) || sweptBearNow) && HasActiveFvgNear(false, f50, f786, a, iBar))
               { g_BosUsed = true; sigFire = true; sigBull = false; sigSl = MathMax(h0, h1) + 0.35 * a; sigFibTp = fibTp; }
               if(BOT_SETUP_ID == 12 && htf == -1 && g_BosHasOb && (g_BosIdmSwept || h0 >= f618) &&
                  h0 >= g_BosObBot - 0.10 * a && c0 <= g_BosObTop + 0.15 * a && bearConf)
               { g_BosUsed = true; sigFire = true; sigBull = false; sigSl = MathMax(h0, g_BosObTop) + 0.35 * a; sigFibTp = fibTp; }
            }
         }
      }
   }

   // --- Elliott Wave 2 x ICT FVG (S20) ---
   if(g_EwActive)
   {
      if(iBar - g_EwBar > 32) g_EwActive = false;
      else if(g_EwDir == 1)
      {
         if(h0 > g_EwW1) g_EwW1 = h0;
         if(l0 <= g_EwW0) g_EwActive = false;
         else if(iBar >= g_EwBar + 2 && !g_EwUsed)
         {
            double w1 = g_EwW1 - g_EwW0;
            if(BOT_SETUP_ID == 20 && htf == 1 && l0 <= g_EwW1 - 0.50 * w1 && c0 >= g_EwW1 - 0.786 * w1 && bullConf && HasActiveFvgNear(true, l0, h0, a, iBar))
            { g_EwUsed = true; sigFire = true; sigBull = true; sigSl = MathMin(l0, l1) - 0.35 * a; sigFibTp = g_EwW1 + 1.618 * w1; }
         }
      }
      else
      {
         if(l0 < g_EwW1) g_EwW1 = l0;
         if(h0 >= g_EwW0) g_EwActive = false;
         else if(iBar >= g_EwBar + 2 && !g_EwUsed)
         {
            double w1 = g_EwW0 - g_EwW1;
            if(BOT_SETUP_ID == 20 && htf == -1 && h0 >= g_EwW1 + 0.50 * w1 && c0 <= g_EwW1 + 0.786 * w1 && bearConf && HasActiveFvgNear(false, l0, h0, a, iBar))
            { g_EwUsed = true; sigFire = true; sigBull = false; sigSl = MathMax(h0, h1) + 0.35 * a; sigFibTp = g_EwW1 - 1.618 * w1; }
         }
      }
   }

   // --- ICT Sweep + CISD FVG Retest (S08) ---
   if(g_IctFvgActive && !g_IctFvgUsed)
   {
      if(iBar - g_IctFvgBar > 18) g_IctFvgActive = false;
      else if(iBar > g_IctFvgBar)
      {
         if(g_IctFvgDir == 1)
         {
            if(c0 < g_IctFvgBot - 0.25 * a) g_IctFvgActive = false;
            else if(BOT_SETUP_ID == 8 && htf == 1 && l0 <= g_IctFvgTop && c0 >= g_IctFvgBot && bullConf)
            { g_IctFvgUsed = true; sigFire = true; sigBull = true; sigSl = MathMin(l0, g_IctFvgBot) - 0.35 * a; }
         }
         else
         {
            if(c0 > g_IctFvgTop + 0.25 * a) g_IctFvgActive = false;
            else if(BOT_SETUP_ID == 8 && htf == -1 && h0 >= g_IctFvgBot && c0 <= g_IctFvgTop && bearConf)
            { g_IctFvgUsed = true; sigFire = true; sigBull = false; sigSl = MathMax(h0, g_IctFvgTop) + 0.35 * a; }
         }
      }
   }

   // --- ICT Session 12-Bar Range Breakout (S11) ---
   if(BOT_SETUP_ID == 11 && (nySess == 2 || nySess == 3 || nySess == 4))
   {
      double r12H = rates[i - 1].high, r12L = rates[i - 1].low;
      for(int k = 2; k <= 12; k++) { if(rates[i - k].high > r12H) r12H = rates[i - k].high; if(rates[i - k].low < r12L) r12L = rates[i - k].low; }
      if(htf == 1 && c0 > r12H && c1 <= r12H && isDisp)
      { sigFire = true; sigBull = true; sigSl = MathMax(l0, r12H - 1.5 * a) - 0.30 * a; }
      else if(htf == -1 && c0 < r12L && c1 >= r12L && isDisp)
      { sigFire = true; sigBull = false; sigSl = MathMin(h0, r12L + 1.5 * a) + 0.30 * a; }
   }

   // --- MSNR Fresh + SwapFlip (S15) & Hybrid MSNR x ICT Sweep (S22) ---
   double tBuf = 0.20 * a, bBuf = 0.35 * a;
   for(int k = ArraySize(g_Msnr) - 1; k >= 0; k--)
   {
      if(iBar <= g_Msnr[k].fromBar + 1) continue;
      bool broken = g_Msnr[k].isSup ? (c0 < g_Msnr[k].price - bBuf) : (c0 > g_Msnr[k].price + bBuf);
      if(broken)
      {
         if(g_Msnr[k].touches == 0 && (b0 / r0 >= 0.52))
         {
            int sws = ArraySize(g_Swaps); if(sws >= 16) { ArrayRemove(g_Swaps, 0, 1); sws--; }
            ArrayResize(g_Swaps, sws + 1);
            g_Swaps[sws].price = g_Msnr[k].price; g_Swaps[sws].isSup = !g_Msnr[k].isSup;
            g_Swaps[sws].barId = iBar; g_Swaps[sws].armed = false; g_Swaps[sws].used = false;
         }
         ArrayRemove(g_Msnr, k, 1);
         continue;
      }
      if(!g_Msnr[k].armed)
      {
         double armD = (g_Msnr[k].kind == 2) ? 0.35 * a : tBuf;
         if((g_Msnr[k].isSup && l0 > g_Msnr[k].price + armD) || (!g_Msnr[k].isSup && h0 < g_Msnr[k].price - armD)) g_Msnr[k].armed = true;
      }
      else
      {
         bool touched = g_Msnr[k].isSup ? (l0 <= g_Msnr[k].price + tBuf) : (h0 >= g_Msnr[k].price - tBuf);
         if(touched)
         {
            if(BOT_SETUP_ID == 22 && g_Msnr[k].touches == 0)
            {
               if(g_Msnr[k].isSup && htf == 1 && c0 >= g_Msnr[k].price && bullConf && (sweptBullNow || (g_RecSwpDir == 1 && iBar - g_RecSwpBar <= 3)))
               { sigFire = true; sigBull = true; sigSl = MathMin(l0, g_Msnr[k].price) - 0.35 * a; }
               else if(!g_Msnr[k].isSup && htf == -1 && c0 <= g_Msnr[k].price && bearConf && (sweptBearNow || (g_RecSwpDir == -1 && iBar - g_RecSwpBar <= 3)))
               { sigFire = true; sigBull = false; sigSl = MathMax(h0, g_Msnr[k].price) + 0.35 * a; }
            }
            ArrayRemove(g_Msnr, k, 1);
         }
      }
   }
   for(int k = ArraySize(g_Swaps) - 1; k >= 0; k--)
   {
      if(g_Swaps[k].used || iBar - g_Swaps[k].barId > 36) { ArrayRemove(g_Swaps, k, 1); continue; }
      if(!g_Swaps[k].armed)
      {
         if((g_Swaps[k].isSup && l0 > g_Swaps[k].price + 0.22 * a) || (!g_Swaps[k].isSup && h0 < g_Swaps[k].price - 0.22 * a)) g_Swaps[k].armed = true;
      }
      else
      {
         if((g_Swaps[k].isSup && c0 < g_Swaps[k].price - bBuf) || (!g_Swaps[k].isSup && c0 > g_Swaps[k].price + bBuf)) { ArrayRemove(g_Swaps, k, 1); continue; }
         if(g_Swaps[k].isSup && htf == 1 && l0 <= g_Swaps[k].price + tBuf && c0 >= g_Swaps[k].price && bullConf)
         {
            g_Swaps[k].used = true;
            if(BOT_SETUP_ID == 15 || (BOT_SETUP_ID == 22 && (sweptBullNow || (g_RecSwpDir == 1 && iBar - g_RecSwpBar <= 3))))
            { sigFire = true; sigBull = true; sigSl = MathMin(l0, g_Swaps[k].price) - 0.35 * a; }
         }
         else if(!g_Swaps[k].isSup && htf == -1 && h0 >= g_Swaps[k].price - tBuf && c0 <= g_Swaps[k].price && bearConf)
         {
            g_Swaps[k].used = true;
            if(BOT_SETUP_ID == 15 || (BOT_SETUP_ID == 22 && (sweptBearNow || (g_RecSwpDir == -1 && iBar - g_RecSwpBar <= 3))))
            { sigFire = true; sigBull = false; sigSl = MathMax(h0, g_Swaps[k].price) + 0.35 * a; }
         }
      }
   }

   // --- Wyckoff Spring/UTAD x SMC OB (S21) ---
   if(BOT_SETUP_ID == 21)
   {
      double trH = rates[i - 1].high, trL = rates[i - 1].low;
      for(int k = 2; k <= 20; k++) { if(rates[i - k].high > trH) trH = rates[i - k].high; if(rates[i - k].low < trL) trL = rates[i - k].low; }
      double trW = trH - trL;
      if(trW >= 1.2 * a && trW <= 5.5 * a)
      {
         int slCnt = ArraySize(g_SwingsL), shCnt = ArraySize(g_SwingsH);
         if(htf == 1 && l0 < trL && c0 > trL && v0 >= 1.25 * av0 && (isBullBar || lw / r0 >= 0.40))
         {
            if(g_BosHasOb && g_BosDir == 1 && l0 <= g_BosObTop + 0.25 * a) { sigFire = true; sigBull = true; sigSl = MathMin(l0, g_BosObBot) - 0.35 * a; }
            else if(slCnt > 0 && MathAbs(l0 - g_SwingsL[slCnt - 1].price) <= 0.60 * a) { sigFire = true; sigBull = true; sigSl = l0 - 0.35 * a; }
         }
         else if(htf == -1 && h0 > trH && c0 < trH && v0 >= 1.25 * av0 && (isBearBar || uw / r0 >= 0.40))
         {
            if(g_BosHasOb && g_BosDir == -1 && h0 >= g_BosObBot - 0.25 * a) { sigFire = true; sigBull = false; sigSl = MathMax(h0, g_BosObTop) + 0.35 * a; }
            else if(shCnt > 0 && MathAbs(h0 - g_SwingsH[shCnt - 1].price) <= 0.60 * a) { sigFire = true; sigBull = false; sigSl = h0 + 0.35 * a; }
         }
      }
   }

   // --- PA Donchian-10 Breakout (S18) ---
   if(BOT_SETUP_ID == 18)
   {
      double d10H = rates[i - 1].high, d10L = rates[i - 1].low;
      for(int k = 2; k <= 10; k++) { if(rates[i - k].high > d10H) d10H = rates[i - k].high; if(rates[i - k].low < d10L) d10L = rates[i - k].low; }
      if(htf == 1 && c0 > d10H && c1 <= d10H && isBullBar && (b0 / r0 >= 0.52))
      { sigFire = true; sigBull = true; sigSl = MathMin(l0, l1) - 0.45 * a; }
      else if(htf == -1 && c0 < d10L && c1 >= d10L && isBearBar && (b0 / r0 >= 0.52))
      { sigFire = true; sigBull = false; sigSl = MathMax(h0, h1) + 0.45 * a; }
   }

   // --- PA RSI(4) Trend Snapback (S19) ---
   if(BOT_SETUP_ID == 19)
   {
      if(htf == 1 && ema20Arr[i] > ema50Arr[i] && rsi4Arr[i - 1] <= 25.0 && c0 > h1 && isBullBar)
      { sigFire = true; sigBull = true; sigSl = MathMin(l0, l1) - 0.40 * a; }
      else if(htf == -1 && ema20Arr[i] < ema50Arr[i] && rsi4Arr[i - 1] >= 75.0 && c0 < l1 && isBearBar)
      { sigFire = true; sigBull = false; sigSl = MathMax(h0, h1) + 0.40 * a; }
   }

   // --- Hybrid PA NR7 Coil Break x Wyckoff Volume Surge (S23) ---
   if(BOT_SETUP_ID == 23)
   {
      double minR7 = 1e18;
      for(int k = 1; k <= 7; k++) { double rk = MathMax(_Point, rates[i - k].high - rates[i - k].low); if(rk < minR7) minR7 = rk; }
      double rPrev = MathMax(_Point, h1 - l1);
      if(rPrev <= minR7 + 1e-12 && v0 >= 1.25 * av0)
      {
         if(htf == 1 && c0 > h1 && isBullBar && (b0 / r0 >= 0.50))
         { sigFire = true; sigBull = true; sigSl = MathMin(l0, l1) - 0.35 * a; }
         else if(htf == -1 && c0 < l1 && isBearBar && (b0 / r0 >= 0.50))
         { sigFire = true; sigBull = false; sigSl = MathMax(h0, h1) + 0.35 * a; }
      }
   }

   g_PrevVwap = vwapNow;

   if(allowTrade && sigFire)
   {
      ExecuteEntry(sigBull, sigSl, sigFibTp, rates[i].time, barUtc, o0, c0, a, volR, nySess, nyDow, nyMod);
   }
}

//+------------------------------------------------------------------+
//| 7. OnTradeTransaction: Loss Streak, Bot PnL & Parity Exit CSV    |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans, const MqlTradeRequest &request, const MqlTradeResult &result)
{
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD || trans.deal == 0) return;
   if(!HistoryDealSelect(trans.deal)) return;
   if(HistoryDealGetString(trans.deal, DEAL_SYMBOL) != _Symbol) return;
   if((ulong)HistoryDealGetInteger(trans.deal, DEAL_MAGIC) != InpMagicNumber) return;

   long eType = HistoryDealGetInteger(trans.deal, DEAL_ENTRY);
   if(eType != DEAL_ENTRY_OUT && eType != DEAL_ENTRY_INOUT) return;

   double netPnl = HistoryDealGetDouble(trans.deal, DEAL_PROFIT) +
                   HistoryDealGetDouble(trans.deal, DEAL_COMMISSION) +
                   HistoryDealGetDouble(trans.deal, DEAL_SWAP);
   g_BotRealizedPnl += netPnl;

   if(netPnl < -0.01)
   {
      g_CurLossStreak++;
      if(InpEnableLossStreak && InpMaxLossStreak > 0 && g_CurLossStreak >= InpMaxLossStreak)
      {
         datetime nowUtc = MQLInfoInteger(MQL_TESTER) ? (TimeCurrent() - GetBrokerGmtOffsetSec(TimeCurrent())) : TimeGMT();
         if(InpStreakPauseHrs > 0) g_StreakPausedUntil = nowUtc + InpStreakPauseHrs * 3600;
         else { MqlDateTime dt; TimeToStruct(nowUtc, dt); dt.hour = 23; dt.min = 59; dt.sec = 59; g_StreakPausedUntil = StructToTime(dt) + 1; }
      }
   }
   else if(netPnl >= 0.0) g_CurLossStreak = 0;

   if(InpExportParityCsv)
   {
      long dr = HistoryDealGetInteger(trans.deal, DEAL_REASON);
      string rStr = (dr == DEAL_REASON_TP) ? "TP" : ((dr == DEAL_REASON_SL) ? ((netPnl >= -0.01) ? "BE_OR_TRAIL" : "SL") : "EA_CLOSE");
      datetime dUtc = (datetime)HistoryDealGetInteger(trans.deal, DEAL_TIME) - GetBrokerGmtOffsetSec(TimeCurrent());
      double dPx = HistoryDealGetDouble(trans.deal, DEAL_PRICE);
      AppendParityCsv(g_ParityTradeSeq, dUtc, 0.0, "EXIT", BOT_ID_STR, dPx, dPx, 0.0, 0.0, 0.0, g_LastAtr, netPnl, rStr);
   }
}

//+------------------------------------------------------------------+
//| 8. Mini Dashboard (Auto-hidden in fast non-visual Tester)        |
//+------------------------------------------------------------------+
void SetPanelLine(int idx, string text, color clr)
{
   string obj = g_PanelPrefix + "L" + IntegerToString(idx);
   if(ObjectFind(0, obj) < 0)
   {
      ObjectCreate(0, obj, OBJ_LABEL, 0, 0, 0);
      ObjectSetInteger(0, obj, OBJPROP_CORNER, CORNER_LEFT_UPPER);
      ObjectSetInteger(0, obj, OBJPROP_XDISTANCE, 12);
      ObjectSetInteger(0, obj, OBJPROP_YDISTANCE, 18 + idx * 16);
      ObjectSetInteger(0, obj, OBJPROP_FONTSIZE, 9);
      ObjectSetString(0, obj, OBJPROP_FONT, "Consolas");
   }
   ObjectSetString(0, obj, OBJPROP_TEXT, text);
   ObjectSetInteger(0, obj, OBJPROP_COLOR, clr);
}

void DrawDashboard()
{
   if(!InpShowPanel) return;
   if(MQLInfoInteger(MQL_TESTER) && !MQLInfoInteger(MQL_VISUAL_MODE)) return;
   datetime now = TimeCurrent();
   if(now == g_LastPanelDraw) return;
   g_LastPanelDraw = now;

   datetime nowUtc = MQLInfoInteger(MQL_TESTER) ? (now - GetBrokerGmtOffsetSec(now)) : TimeGMT();
   int dk = 0, mod = 0, dow = 0, sc = 0;
   GetNyFullParts(nowUtc, dk, mod, dow, sc);
   string status = "READY";
   bool blocked = IsAutoOffBlocked(sc, dow, mod, g_LastVolRatio, status);
   double dDd = 0.0, tDd = 0.0;
   UpdateEquityMetrics(dDd, tDd);
   double spU = (SymbolInfoDouble(_Symbol, SYMBOL_ASK) - SymbolInfoDouble(_Symbol, SYMBOL_BID)) / MathMax(1e-8, g_UnitSize);
   string htfStr = (g_LastHtfBias == 1) ? "BULL(H4+D1)" : ((g_LastHtfBias == -1) ? "BEAR(H4+D1)" : "NEUTRAL");

   SetPanelLine(0, StringFormat("MASTER v5 | %s | Magic:%I64u", BOT_ID_STR, InpMagicNumber), clrGold);
   SetPanelLine(1, StringFormat("HTF:%s | VolR:%.2f [%.2f..%.2f] | NY:%s", htfStr, g_LastVolRatio, InpMinVolRatio, InpMaxVolRatio, SessionName(sc)), clrDeepSkyBlue);
   SetPanelLine(2, StringFormat("Risk:%.2f%% | Cap:$%.0f(%s) | Spread:%.2f/%.2f", InpRiskPercent, GetEffectiveCapitalUSD(), InpUseCustomCapital ? "CUSTOM" : "ACC", spU, InpMaxSpreadUnits), clrWhiteSmoke);
   SetPanelLine(3, StringFormat("DD Day:%.2f%%/%.1f%% | Tot:%.2f%%/%.1f%% | Streak:%d | %s", dDd, InpMaxDailyLossPct, tDd, InpMaxTotalDdPct, g_CurLossStreak, status), blocked ? clrTomato : clrLimeGreen);
}

//+------------------------------------------------------------------+
//| 9. OnInit / OnDeinit / OnTick (Closed-Bar Parity + Warmup)       |
//+------------------------------------------------------------------+
bool FetchAndComputeSeries(int barsCount, MqlRates &rates[], double &atrArr[], double &atrSmaArr[],
                           double &ema20Arr[], double &ema50Arr[], double &rsi4Arr[])
{
   ArraySetAsSeries(rates, false);
   int got = CopyRates(_Symbol, _Period, 1, barsCount, rates); // Strictly closed bars shift >= 1
   if(got < 130) return false;
   if(!ComputeWilderATR(rates, got, 14, atrArr)) return false;
   if(!ComputeEMA(rates, got, 20, ema20Arr)) return false;
   if(!ComputeEMA(rates, got, 50, ema50Arr)) return false;
   if(!ComputeWilderRSI(rates, got, 4, rsi4Arr)) return false;
   ArrayResize(atrSmaArr, got);
   for(int i = 0; i < got; i++)
   {
      int st = MathMax(0, i - 99);
      double sm = 0.0;
      for(int k = st; k <= i; k++) sm += atrArr[k];
      atrSmaArr[i] = sm / (i - st + 1);
   }
   return true;
}

int OnInit()
{
   g_Trade.SetExpertMagicNumber(InpMagicNumber);
   g_Trade.SetDeviationInPoints(InpSlippagePoints);
   g_UnitSize    = DetectUnitSize(_Symbol);
   g_PanelPrefix = StringFormat("MM5_%I64u_", InpMagicNumber);

   g_PeakEquity     = AccountInfoDouble(ACCOUNT_EQUITY);
   g_DayStartEquity = g_PeakEquity;
   g_BotStartAlloc  = GetEffectiveCapitalUSD();
   g_BotPeakEq      = g_BotStartAlloc;
   g_BotDayStartEq  = g_BotStartAlloc;
   g_BotRealizedPnl = 0.0;

   // Chronological Warmup over 260 closed bars (zero trade execution)
   MqlRates rates[]; double atrA[], atrSma[], ema20[], ema50[], rsi4[];
   if(FetchAndComputeSeries(280, rates, atrA, atrSma, ema20, ema50, rsi4))
   {
      int cnt = ArraySize(rates);
      for(int i = 25; i < cnt; i++)
         ProcessClosedBarAt(rates, atrA, atrSma, ema20, ema50, rsi4, i, false);
   }

   g_LastBarTime = iTime(_Symbol, _Period, 0);
   DrawDashboard();
   PrintFormat("[%s] Initialized on %s %s | Magic=%I64u | Risk=%.2f%%", BOT_ID_STR, _Symbol, EnumToString(_Period), InpMagicNumber, InpRiskPercent);
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, g_PanelPrefix);
}

void OnTick()
{
   // 1. Real-tick management when live/real-tick mode
   if(!InpParityCheckMode) ManageOpenPosition(false, 0.0, 0.0, 0.0);

   // 2. Closed-bar trigger strictly once per new bar
   datetime curBarTime = iTime(_Symbol, _Period, 0);
   if(curBarTime != g_LastBarTime && curBarTime != 0)
   {
      g_LastBarTime = curBarTime;
      MqlRates rates[]; double atrA[], atrSma[], ema20[], ema50[], rsi4[];
      if(FetchAndComputeSeries(220, rates, atrA, atrSma, ema20, ema50, rsi4))
      {
         int lastIdx = ArraySize(rates) - 1;
         ManageOpenPosition(true, rates[lastIdx].close, ema20[lastIdx], atrA[lastIdx]);
         ProcessClosedBarAt(rates, atrA, atrSma, ema20, ema50, rsi4, lastIdx, true);
      }
   }
   DrawDashboard();
}
//+------------------------------------------------------------------+
