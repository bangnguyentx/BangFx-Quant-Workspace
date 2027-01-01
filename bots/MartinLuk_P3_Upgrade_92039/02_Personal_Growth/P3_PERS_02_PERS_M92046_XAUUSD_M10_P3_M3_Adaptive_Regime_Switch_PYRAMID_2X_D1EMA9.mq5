//+------------------------------------------------------------------+
//| P3_PERS_02_PERS_M92046_XAUUSD_M10_P3_M3_Adaptive_Regime_Switch_PYRAMID_2X_D1EMA9.mq5 |
//| BangFx Martin Luk P3 Quantum Upgrade — Parity 1:1 MQL5 EA (v9.0) |
//| Bot ID  : P3_PERS_02 | Tier: PERSONAL_GROWTH | Re-Entry: OFF
//| Target  : XAUUSD M10 | Setup: P3_M3_Adaptive_Regime_Switch | Exit: PYRAMID_2X_D1EMA9
//| 12M M1  : 104T | WR 25.0% | Avg RR 10.03x | PF 3.48 (IS 3.58/OOS 3.37)
//| Gates   : Stress1.5x 3.39 | Frag+-15% 3.23 (+-35% 3.16) | exTop2 1.59 | OOSx1 1.47
//| Risk/DD : Risk 0.30% | Net +64.6% | DD -5.29% | Calmar 12.21 | R2 65.3% | MC 7.8%
//| Parity  : WilderATR + SMA-EMA + ER20 + Causal AVWAP + Dual-Leg P2|
//+------------------------------------------------------------------+
#property copyright "BangFx Quant Institutional Parity 1:1 Suite (2026)"
#property version   "9.00"
#property strict

#include <Trade\Trade.mqh>
#include <Trade\PositionInfo.mqh>

//--- Enums
enum ENUM_EXIT_MODE
{
   EXIT_FULL_25R       = 0, // Full TP 2.5R / SL 1.0R
   EXIT_AUTOBE_30R     = 1, // Auto BE (+0.05R) at 1.5R -> TP 3.0R
   EXIT_AUTOBE_35R     = 2, // Auto BE (+0.05R) at 1.75R -> TP 3.5R
   EXIT_PART50_25R     = 3, // Partial 50% at 1.25R + BE (MinLot Fallback) -> TP 2.5R
   EXIT_TRAIL_EMA20    = 4, // BE Lock at 1.2R + Closed-Bar EMA20(0.35 ATR) Trail (Cap 10R)
   EXIT_EMA20_TRAIL12R = 5, // BE Lock at 1.0R + Closed-Bar EMA20(0.50 ATR) Trail (Cap 12R)
   EXIT_CHAND_25R      = 6, // BE Lock at 1.0R + Closed-Bar Chandelier 2.5x ATR (Cap 15R)
   EXIT_CHAND_30R      = 7, // BE Lock at 1.0R + Closed-Bar Chandelier 3.0x ATR (Cap 15R)
   EXIT_FIB_1618           = 8,  // Fib Ext 1.618 [1.8R..4.5R] + Auto BE at 1.0R
   EXIT_ML_FIXED_8R        = 9,  // [Martin Luk] Pure -1R SL vs +8.0R TP (NO Early BE!)
   EXIT_SLIDE_RUNNER_EMA20 = 10, // [Martin Luk] Arm +2.0R -> Lock +0.40R + EMA20(0.55 ATR) Uncapped
   EXIT_VID1_TRIM_D1EMA9   = 11, // [Martin Luk] 35% Trim at 3R-5R (H1 Ext) + Closed D1 EMA9 Trail
   EXIT_PYRAMID_2X_8R      = 12, // [P3 Upgrade] Zero-Risk Leg 1 BE(+0.15R) + Leg 2 (+0.80R) -> 8R TP
   EXIT_PYRAMID_2X_D1EMA9  = 13  // [P3 Upgrade] Zero-Risk Dual-Leg Pyramid 2X + 35% Trim + D1 EMA9 Trail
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
   ALLOC_FIXED_USD      = 0, // Fixed USD Capital (e.g. $2,000 on $10k or $20,000 on $100k)
   ALLOC_PCT_OF_ACCOUNT = 1  // % of Account (e.g. 20%)
};

#define BOT_ID_STR          "P3_PERS_02_P3_M3_Adaptive_Regime_Switch"
#define BOT_PARITY_CSV_NAME "P3_PERS_02_PERS_M92046_XAUUSD_M10_P3_M3_Adaptive_Regime_Switch_PYRAMID_2X_D1EMA9_ParityLog.csv"

//===================================================================
// 1. BOT & EXIT CONFIG (KHOP 1:1 BAO CAO 12M M1-EXACT)
//===================================================================
input string               Grp1_Title          = "=== 1. BOT & EXIT CONFIG ===";  // ----------------------------
input ulong                InpMagicNumber      = 92046;                         // Magic Number (92001+ khong trung so cai cu)
input ENUM_EXIT_MODE       InpExitMode         = EXIT_PYRAMID_2X_D1EMA9;
input bool                 InpEnableReEntry    = false;   // [Video 2] Disciplined Re-Entry on quick SL (max 1x)
input bool                 InpEnableDdThrottle = false;   // [P3 Optional] Causal Portfolio DD Throttle (OFF for 1:1 Solo Parity)
input double               InpDdThrottleTrigPct= 2.50;    // [P3 Optional] Account DD% threshold to throttle risk
input double               InpDdThrottleMult   = 0.50;    // [P3 Optional] Risk multiplier when DD >= trigger (0.50 = half risk)                     // Che do chot loi toi uu (TRAIL_EMA20)
input int                  InpCooldownBars     = 3;                      // Gian cach toi thieu giua 2 lenh (nen)
input int                  InpMaxHoldBars      = 720;                      // Dong lenh neu giu qua so nen nay (0=Tat)
input int                  InpPivotLen         = 5;                     // Causal Swing Pivot Length (Left>= / Right>)

//===================================================================
// 2. CAPITAL & LOT SIZING (CAP VON RIENG MAC DINH TAT)
//===================================================================
input string               Grp2_Title          = "=== 2. CAPITAL & LOT SIZING ==="; // ----------------------------
input ENUM_SIZING_MODE     InpSizingMode       = SIZING_RISK_PCT;                 // Che do tinh Lot
input double               InpRiskPercent      = 0.30;                  // % Risk/lenh toi uu Prop (MC Ruin < 0.5%)
input double               InpFixedLot         = 0.01;                            // Lot co dinh (neu chon Fixed Lot)
input ENUM_BASE_CAP_SRC    InpBaseCapitalSrc   = CAP_EQUITY;                      // Nguon von goc (khi tat Cap Von Rieng)
input bool                 InpUseCustomCapital = false;                           // [MAC DINH TAT] Cap Von Rieng tinh Lot
input ENUM_CUSTOM_CAP_MODE InpCustomCapMode    = ALLOC_FIXED_USD;                 // Kieu cap von rieng
input double               InpAllocatedCapUSD  = 2000.0;                          // Von USD cap rieng (vd 2000 / 20000)
input double               InpAllocatedCapPct  = 20.0;                            // % Von TK cap rieng
input double               InpMaxAllocatedUSD  = 0.0;                             // Tran von tinh Lot toi da USD (0=Tat)
input bool                 InpDdOnAllocatedCap = false;                           // Tinh % DD tren von cap rieng (false=Toan TK)

//===================================================================
// 3. AUTO-OFF REGIME GUARD (IS-ONLY VALIDATED — ZERO LEAKAGE)
//===================================================================
input string               Grp3_Title          = "=== 3. AUTO-OFF REGIME GUARD ==="; // ----------------------------
input bool                 InpEnableSessionFlt = true;                            // [AUTO-OFF] Loc Phien NY (Exact US DST)
input bool                 InpAllow_Asia       = true;                       // Phien Asia (20:00-00:00 NY)
input bool                 InpAllow_London     = false;                        // Phien London (02:00-05:00 NY)
input bool                 InpAllow_NyAm       = false;                       // Phien NY AM (08:30-11:00 NY)
input bool                 InpAllow_NyPm       = true;                       // Phien NY PM (13:30-16:00 NY)
input bool                 InpAllow_Off        = true;                        // Ngoai Killzone (Off Session)
input bool                 InpEnableWeekdayFlt = true;                            // [AUTO-OFF] Loc Thu trong tuan (NY)
input bool                 InpAllow_Mon_T2     = false;                        // Thu 2 (T2)
input bool                 InpAllow_Tue_T3     = true;                        // Thu 3 (T3)
input bool                 InpAllow_Wed_T4     = false;                        // Thu 4 (T4)
input bool                 InpAllow_Thu_T5     = true;                        // Thu 5 (T5)
input bool                 InpAllow_Fri_T6     = true;                        // Thu 6 (T6)
input bool                 InpEnableVolRegime  = true;                            // [AUTO-OFF] Loc Wilder_ATR(14)/SMA(ATR,100)
input double               InpMinVolRatio      = 0.55;                 // Min VolRatio (<0.55 = Sideway chet -> OFF)
input double               InpMaxVolRatio      = 2.50;                 // Max VolRatio (>2.50 = Soc tin manh -> OFF)
input bool                 InpEnableAdrGuard   = false;                       // [AUTO-OFF] Chan kiet suc ADR(14) ngay
input double               InpMaxAdrUsed       = 1.35;                   // Nguong ADR toi da (DayRange / ADR14)
input bool                 InpEnableSpreadFlt  = true;                            // [AUTO-OFF] Tu ngat khi gian Spread
input double               InpMaxSpreadUnits   = 0.65;                  // Max Spread (Gia vang / Pts NAS / Pips FX)
input bool                 InpAvoidRollover    = true;                            // [AUTO-OFF] Ne Rollover (16:50-18:10 NY)
input int                  InpSlippagePoints   = 30;                              // Max Slippage (Points)

//===================================================================
// 4. PROP FIRM & PORTFOLIO GUARD (FTMO SAFETY SHIELD)
//===================================================================
input string               Grp4_Title          = "=== 4. PROP & PORTFOLIO GUARD ==="; // ----------------------------
input bool                 InpEnableDailyGuard = true;                            // [AUTO-OFF] Khoa lo ngay (Daily Loss Limit)
input double               InpMaxDailyLossPct  = 2.40;                            // Max Daily Loss (%) (<5% FTMO)
input bool                 InpEnableTotalDdGrd = true;                            // [AUTO-OFF] Khoa tong DD (Total DD Limit)
input double               InpMaxTotalDdPct    = 5.00;                            // Max Total Drawdown (%) (<10% FTMO)
input bool                 InpEnableLossStreak = false;                           // [AUTO-OFF] Tam nghi sau chuoi thua lien tiep
input int                  InpMaxLossStreak    = 4;                               // So lenh thua lien tiep kich hoat nghi
input int                  InpStreakPauseHrs   = 24;                              // So gio tam nghi (0 = het ngay GMT)
input bool                 InpEnablePortGuard  = false;                           // [MAC DINH TAT] Khien nhieu bot cung TK
input string               InpPortfolioTag     = "BANGFX_ML_P3";                    // Tag nhom tai khoan
input int                  InpPortMaxTradesSym = 3;                               // Tong lenh mo toi da cung cap tien tren TK
input double               InpPortMaxRiskPct   = 2.50;                            // Tong % Risk mo dong thoi toi da cung cap
input bool                 InpPortBlockSameBar = true;                            // Khoa 2 bot vao cung chieu tren cung 1 nen

//===================================================================
// 5. PARITY BRIDGE & MINI DASHBOARD
//===================================================================
input string               Grp5_Title          = "=== 5. PARITY & DASHBOARD ==="; // ----------------------------
input bool                 InpParityCheckMode  = false;                           // true = Bypass Live Guard (Doi chieu Python 1:1)
input bool                 InpExportParityCsv  = false;                           // Xuat file CSV doi chieu tung lenh (MQL5/Files/)
input bool                 InpAutoBrokerGmt    = true;                            // Tu dong do mui gio san qua TimeGMT()
input int                  InpManualBrokerGmt  = 2;                               // Mui gio san trong Strategy Tester (Vantage: 2/3 DST)
input bool                 InpShowPanel        = true;                            // Hien Mini Dashboard (tu an khi Tester khong Visual)

//--- Globals
CTrade        g_Trade;
CPositionInfo g_Pos;
datetime      g_LastBarTime       = 0;
double        g_UnitSize          = 1.0;
int           g_BarCounter        = 0;
int           g_LastSigBar        = -999;

// Position Management State
ulong         g_ActiveTicket      = 0;
double        g_OrigRiskPx        = 0.0;
double        g_Tp1Px             = 0.0;
double        g_BestExt           = 0.0;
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
double        g_LastAdrUsed       = 0.5;
int           g_LastHtfBias       = 0;

// Causal Daily/Session State
int           g_CurNyDay          = -1;
double        g_CurDayHi          = -1e18;
double        g_CurDayLo          = 1e18;
double        g_Pdh               = 0.0;
double        g_Pdl               = 0.0;
bool          g_HasPd             = false;
double        g_VwapCumPV         = 0.0;
double        g_VwapCumV          = 0.0;
double        g_PrevVwap          = 0.0;
int           g_CurUtcDay         = -1;
double        g_UtcVwapCumPV      = 0.0;
double        g_UtcVwapCumV       = 0.0;
double        g_PrevUtcVwap       = 0.0;


//+------------------------------------------------------------------+
//| 1. Asset Unit, Exact US DST & NY Sessions via TimeGMT()          |
//+------------------------------------------------------------------+
ENUM_ORDER_TYPE_FILLING ResolveFillingMode(string sym)
{
   long fill = SymbolInfoInteger(sym, SYMBOL_FILLING_MODE);
   if((fill & SYMBOL_FILLING_FOK) != 0) return ORDER_FILLING_FOK;
   if((fill & SYMBOL_FILLING_IOC) != 0) return ORDER_FILLING_IOC;
   return ORDER_FILLING_RETURN;
}

double DetectUnitSize(string sym)
{
   string u = sym;
   StringToUpper(u);
   if(StringFind(u, "XAU") >= 0 || StringFind(u, "GOLD") >= 0) return 1.0;
   if(StringFind(u, "NAS") >= 0 || StringFind(u, "US100") >= 0 || StringFind(u, "USTEC") >= 0 || StringFind(u, "NDX") >= 0 || StringFind(u, "TECH100") >= 0 || StringFind(u, "NQ") >= 0 ||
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
   // Red-Team Patch v2: Safe against weekend frozen TimeCurrent() & per-bar US-DST transitions!
   if(!InpAutoBrokerGmt || MQLInfoInteger(MQL_TESTER))
   {
      if(InpManualBrokerGmt == 2 || InpManualBrokerGmt == 3)
      {
         datetime estUtc = barServerTime - 2 * 3600;
         return IsUsDstUtc(estUtc) ? (3 * 3600) : (2 * 3600);
      }
      return InpManualBrokerGmt * 3600;
   }
   double diff = (double)(TimeCurrent() - TimeGMT());
   // Guard against weekend market-closed freeze (|diff| > 14h -> fallback to per-bar US-DST!)
   if(MathAbs(diff) > 14.0 * 3600.0)
   {
      if(InpManualBrokerGmt == 2 || InpManualBrokerGmt == 3)
         return IsUsDstUtc(barServerTime - 2 * 3600) ? (3 * 3600) : (2 * 3600);
      return InpManualBrokerGmt * 3600;
   }
   int curOff = (int)(MathRound(diff / 900.0) * 900.0);
   // For standard GMT+2/+3 US-DST brokers (Vantage/FTMO/IC), evaluate per-bar DST so historical bars never shift 60m!
   if(curOff == 2 * 3600 || curOff == 3 * 3600)
      return IsUsDstUtc(barServerTime - 2 * 3600) ? (3 * 3600) : (2 * 3600);
   return curOff;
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

bool ComputeEMAArray(const double &src[], int count, int len, double &emaOut[])
{
   if(count < len + 2 || len < 1) return false;
   ArrayResize(emaOut, count);
   double s = 0.0;
   for(int i = 0; i < len; i++) s += src[i];
   emaOut[len - 1] = s / len;
   double k = 2.0 / (len + 1.0);
   double omk = 1.0 - k;
   for(int i = len; i < count; i++) emaOut[i] = src[i] * k + emaOut[i - 1] * omk;
   for(int i = 0; i < len - 1; i++) emaOut[i] = emaOut[len - 1];
   return true;
}

bool ComputeWilderRSI(const MqlRates &rates[], int count, int len, double &rsiOut[])
{
   if(count < len + 3 || len < 1) return false;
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
      rsiOut[i] = (al <= 1e-12) ? ((ag > 1e-12) ? 100.0 : 50.0) : (100.0 - 100.0 / (1.0 + ag / al));
   }
   return true;
}

void ComputeADX_ER(const MqlRates &rates[], int count, int len, const double &atr[], double &adxOut[], double &erOut[])
{
   ArrayResize(adxOut, count); ArrayInitialize(adxOut, 20.0);
   ArrayResize(erOut, count);  ArrayInitialize(erOut, 0.25);
   if(count < len + 4) return;
   double pdm[], mdm[], pR[], mR[], dx[];
   ArrayResize(pdm, count); ArrayResize(mdm, count); ArrayResize(pR, count); ArrayResize(mR, count); ArrayResize(dx, count);
   pdm[0] = 0.0; mdm[0] = 0.0;
   for(int i = 1; i < count; i++)
   {
      double up = rates[i].high - rates[i - 1].high;
      double dn = rates[i - 1].low - rates[i].low;
      pdm[i] = (up > dn && up > 0.0) ? up : 0.0;
      mdm[i] = (dn > up && dn > 0.0) ? dn : 0.0;
   }
   double sp = 0.0, sm = 0.0;
   for(int i = 0; i < count; i++)
   {
      if(i < len) { sp += pdm[i]; sm += mdm[i]; if(i == len - 1) { pR[i] = sp / len; mR[i] = sm / len; } }
      else { pR[i] = (pR[i - 1] * (len - 1) + pdm[i]) / len; mR[i] = (mR[i - 1] * (len - 1) + mdm[i]) / len; }
   }
   for(int i = 0; i < len - 1; i++) { pR[i] = pR[len - 1]; mR[i] = mR[len - 1]; }
   for(int i = 0; i < count; i++)
   {
      double pdi = (atr[i] > 1e-12) ? (100.0 * pR[i] / atr[i]) : 0.0;
      double mdi = (atr[i] > 1e-12) ? (100.0 * mR[i] / atr[i]) : 0.0;
      dx[i] = ((pdi + mdi) > 1e-12) ? (100.0 * MathAbs(pdi - mdi) / (pdi + mdi)) : 0.0;
      if(i >= len)
      {
         double vs = 0.0;
         for(int k = i - len + 1; k <= i; k++) vs += MathAbs(rates[k].close - rates[k - 1].close);
         erOut[i] = (vs > 1e-12) ? (MathAbs(rates[i].close - rates[i - len].close) / vs) : 0.0;
      }
   }
   double sdx = 0.0;
   for(int i = 0; i < count; i++)
   {
      if(i < len) { sdx += dx[i]; if(i == len - 1) adxOut[i] = sdx / len; }
      else adxOut[i] = (adxOut[i - 1] * (len - 1) + dx[i]) / len;
   }
   for(int i = 0; i < len - 1; i++) adxOut[i] = adxOut[len - 1];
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

int FindClosedHtfIndex(const MqlRates &htfRates[], int htfCount, ENUM_TIMEFRAMES htfTf,
                       datetime chartBarOpenTime, ENUM_TIMEFRAMES chartTf)
{
   int chSec  = PeriodSeconds(chartTf);
   int htfSec = PeriodSeconds(htfTf);
   if(chSec <= 0 || htfSec <= chSec) return -1;
   datetime chartClose = chartBarOpenTime + chSec;
   int lo = 0, hi = htfCount - 1, ans = -1;
   while(lo <= hi)
   {
      int mid = (lo + hi) >> 1;
      if(htfRates[mid].time + htfSec <= chartClose) { ans = mid; lo = mid + 1; }
      else hi = mid - 1;
   }
   return ans;
}

int GetClosedHtfTrendCustom(ENUM_TIMEFRAMES htfTf, datetime chartBarOpenTime, int fastLen, int slowLen, int minIdx)
{
   MqlRates hr[];
   ArraySetAsSeries(hr, false);
   int got = CopyRates(_Symbol, htfTf, 0, MathMax(140, slowLen + 90), hr);
   if(got < minIdx + 5) return 0;
   int ans = FindClosedHtfIndex(hr, got, htfTf, chartBarOpenTime, _Period);
   if(ans < minIdx) return 0;
   double ef[], es[];
   if(!ComputeEMA(hr, ans + 1, fastLen, ef)) return 0;
   if(!ComputeEMA(hr, ans + 1, slowLen, es)) return 0;
   double cc = hr[ans].close;
   if(cc > es[ans] && ef[ans] > es[ans]) return 1;
   if(cc < es[ans] && ef[ans] < es[ans]) return -1;
   return 0;
}

double CalcCausalAdrUsed(datetime chartBarOpenTime, double curDayHi, double curDayLo)
{
   MqlRates d1[];
   ArraySetAsSeries(d1, false);
   int got = CopyRates(_Symbol, PERIOD_D1, 0, 30, d1);
   if(got < 8) return 0.5;
   int ans = FindClosedHtfIndex(d1, got, PERIOD_D1, chartBarOpenTime, _Period);
   if(ans < 5) return 0.5;
   int useN = MathMin(14, ans + 1);
   double sRng = 0.0;
   for(int k = ans - useN + 1; k <= ans; k++) sRng += (d1[k].high - d1[k].low);
   double adr14 = sRng / (double)useN;
   if(adr14 <= 1e-9 || curDayHi <= curDayLo) return 0.5;
   return (curDayHi - curDayLo) / adr14;
}

double GetClosedBarM1Delta(datetime barServerOpen, int pSec)
{
   MqlRates m1[];
   ArraySetAsSeries(m1, false);
   int cnt = CopyRates(_Symbol, PERIOD_M1, barServerOpen, barServerOpen + pSec - 1, m1);
   if(cnt <= 0) return 0.0;
   double sdv = 0.0, sv = 0.0;
   for(int k = 0; k < cnt; k++)
   {
      double vol = MathMax(1.0, (double)m1[k].tick_volume);
      sv += vol;
      if(m1[k].close > m1[k].open) sdv += vol;
      else if(m1[k].close < m1[k].open) sdv -= vol;
   }
   return (sv > 0.0) ? (sdv / sv) : 0.0;
}


// ─── Martin Luk P3 Causal State (AVWAP, Dual-Leg Pyramiding 2X, Video 1 Trim, Video 2 Re-Entry, DD Throttle) ───
double   g_AvBullPV = 0.0, g_AvBullV = 0.0; bool g_HasAvBull = false;
double   g_AvBearPV = 0.0, g_AvBearV = 0.0; bool g_HasAvBear = false;

bool     g_Vid1TrimDone  = false;
int      g_LastTradeDir  = 0;
datetime g_LastEntrySrv  = 0;
int      g_ReEntryUsed   = 0;
bool     g_ReEntryArmed  = false;
int      g_ReEntryExpBar = -1;
bool     g_WasOpenPos    = false;
datetime g_LastClosedBarSrv = 0;

ulong    g_Leg1Ticket    = 0;
ulong    g_Leg2Ticket    = 0;
bool     g_Leg2Done      = false;
double   g_EquityHwm     = 0.0;

int GetClosedWeeklyTrend(datetime chartBarOpenTime)
{
   MqlRates wr[];
   ArraySetAsSeries(wr, false);
   int got = CopyRates(_Symbol, PERIOD_W1, 0, 40, wr);
   if(got < 12) return 0;
   int ans = FindClosedHtfIndex(wr, got, PERIOD_W1, chartBarOpenTime, _Period);
   if(ans < 8) return 0;
   double e4[], e8[];
   if(!ComputeEMA(wr, ans + 1, 4, e4)) return 0;
   if(!ComputeEMA(wr, ans + 1, 8, e8)) return 0;
   if(wr[ans].close > e8[ans] && e4[ans] > e8[ans]) return 1;
   if(wr[ans].close < e8[ans] && e4[ans] < e8[ans]) return -1;
   return 0;
}

double GetClosedH1ExtAtr(datetime chartBarOpenTime)
{
   MqlRates h1[];
   ArraySetAsSeries(h1, false);
   int got = CopyRates(_Symbol, PERIOD_H1, 0, 120, h1);
   if(got < 30) return 0.0;
   int ans = FindClosedHtfIndex(h1, got, PERIOD_H1, chartBarOpenTime, _Period);
   if(ans < 22) return 0.0;
   double e21[], a14[];
   if(!ComputeEMA(h1, ans + 1, 21, e21)) return 0.0;
   if(!ComputeWilderATR(h1, ans + 1, 14, a14)) return 0.0;
   if(a14[ans] <= 1e-10) return 0.0;
   return (h1[ans].close - e21[ans]) / a14[ans];
}

bool GetClosedD1Ema9Atr(datetime chartBarOpenTime, double &ema9Out, double &atrOut)
{
   ema9Out = 0.0; atrOut = 0.0;
   MqlRates d1[];
   ArraySetAsSeries(d1, false);
   int got = CopyRates(_Symbol, PERIOD_D1, 0, 80, d1);
   if(got < 20) return false;
   int ans = FindClosedHtfIndex(d1, got, PERIOD_D1, chartBarOpenTime, _Period);
   if(ans < 15) return false;
   double e9[], a14[];
   if(!ComputeEMA(d1, ans + 1, 9, e9)) return false;
   if(!ComputeWilderATR(d1, ans + 1, 14, a14)) return false;
   ema9Out = e9[ans];
   atrOut  = a14[ans];
   return (ema9Out > 0.0);
}

double ComputeCausalEfficiencyRatio(const MqlRates &rates[], int idx, int len)
{
   if(idx < len + 1) return 0.25;
   double tot = 0.0;
   for(int k = idx - len + 1; k <= idx; k++)
      tot += MathAbs(rates[k].close - rates[k - 1].close);
   if(tot <= 1e-12) return 0.0;
   return MathAbs(rates[idx].close - rates[idx - len].close) / tot;
}

bool CheckLastClosedDealWasSL()
{
   if(g_LastEntrySrv <= 0) return false;
   if(!HistorySelect(g_LastEntrySrv - 60, TimeCurrent() + 60)) return false;
   int total = HistoryDealsTotal();
   for(int d = total - 1; d >= 0; d--)
   {
      ulong tk = HistoryDealGetTicket(d);
      if(tk == 0) continue;
      if((ulong)HistoryDealGetInteger(tk, DEAL_MAGIC) != InpMagicNumber) continue;
      if(HistoryDealGetString(tk, DEAL_SYMBOL) != _Symbol) continue;
      long en = HistoryDealGetInteger(tk, DEAL_ENTRY);
      if(en == DEAL_ENTRY_OUT || en == DEAL_ENTRY_OUT_BY)
      {
         long rsn = HistoryDealGetInteger(tk, DEAL_REASON);
         return (rsn == DEAL_REASON_SL);
      }
   }
   return false;
}

double GetDdThrottleMult()
{
   double bal = AccountInfoDouble(ACCOUNT_BALANCE);
   if(bal > g_EquityHwm) g_EquityHwm = bal;
   if(!InpEnableDdThrottle || g_EquityHwm <= 0.0) return 1.0;
   double ddPct = (g_EquityHwm - bal) / g_EquityHwm * 100.0;
   if(ddPct >= InpDdThrottleTrigPct) return MathMax(0.25, MathMin(1.0, InpDdThrottleMult));
   return 1.0;
}

//+------------------------------------------------------------------+
//| 3. Capital Allocation, Volume Normalization & Prop Guards        |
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
   double riskUsd  = effCap * (InpRiskPercent * GetDdThrottleMult() / 100.0);
   double tickVal  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE_LOSS);
   if(tickVal <= 0.0) tickVal = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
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

   // [P3 Dual-Leg Sync]: If Leg 1 closed at SL/TP while Leg 2 is still open, close Leg 2 cleanly (1:1 Parity!)
   if(InpExitMode == EXIT_PYRAMID_2X_8R || InpExitMode == EXIT_PYRAMID_2X_D1EMA9)
   {
      ulong l1 = 0, l2 = 0;
      FindBotLegs(l1, l2);
      if(l1 == 0 && l2 > 0)
      {
         g_Trade.PositionClose(l2);
         g_Leg1Ticket = 0; g_Leg2Ticket = 0; g_Leg2Done = false;
         return;
      }
   }
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!g_Pos.SelectByIndex(i)) continue;
      if(g_Pos.Symbol() != _Symbol || g_Pos.Magic() != InpMagicNumber) continue;
      if(StringFind(g_Pos.Comment(), "_L2") >= 0) continue;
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
   if(eq > 0.0 && (g_PeakEquity <= 0.0 || eq > g_PeakEquity))
   {
      g_PeakEquity = eq;
      if(!MQLInfoInteger(MQL_TESTER))
         GlobalVariableSet(StringFormat("BFX_EQPK_%I64d_%I64u", AccountInfoInteger(ACCOUNT_LOGIN), InpMagicNumber), g_PeakEquity);
   }
   if(g_BotPeakEq <= 0.0 || botEq > g_BotPeakEq) g_BotPeakEq = botEq;
   if(dayKey != g_TrackGmtDay && eq > 0.0)
   {
      g_TrackGmtDay    = dayKey;
      g_DayStartEquity = eq;
      g_BotDayStartEq  = botEq;
      if(!MQLInfoInteger(MQL_TESTER))
      {
         long _lg = AccountInfoInteger(ACCOUNT_LOGIN);
         GlobalVariableSet(StringFormat("BFX_EQDY_%I64d_%I64u", _lg, InpMagicNumber), g_DayStartEquity);
         GlobalVariableSet(StringFormat("BFX_EQDK_%I64d_%I64u", _lg, InpMagicNumber), (double)dayKey);
      }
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

bool IsAutoOffBlocked(int sessCode, int nyDow, int nyMod, double volRatio, double adrUsed, string &reasonOut)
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
   if(InpEnableAdrGuard && adrUsed > InpMaxAdrUsed)
   { reasonOut = StringFormat("OFF:ADR_EXH(%.2f)", adrUsed); return true; }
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
   double tickVal  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE_LOSS);
   if(tickVal <= 0.0) tickVal = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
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
      string key = StringFormat("BFXP3_%I64d_%s_%s_%d", AccountInfoInteger(ACCOUNT_LOGIN), InpPortfolioTag, _Symbol, dirNum);
      if(GlobalVariableCheck(key) && (long)GlobalVariableGet(key) == (long)barTime) return true;
   }
   return false;
}

void MarkPortfolioBar(int dirNum, datetime barTime)
{
   if(!InpEnablePortGuard || !InpPortBlockSameBar || InpParityCheckMode) return;
   string key = StringFormat("BFXP3_%I64d_%s_%s_%d", AccountInfoInteger(ACCOUNT_LOGIN), InpPortfolioTag, _Symbol, dirNum);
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


bool FindBotLegs(ulong &leg1Tk, ulong &leg2Tk)
{
   leg1Tk = 0; leg2Tk = 0;
   int tot = PositionsTotal();
   for(int p = 0; p < tot; p++)
   {
      ulong tk = PositionGetTicket(p);
      if(tk == 0) continue;
      if((ulong)PositionGetInteger(POSITION_MAGIC) != InpMagicNumber) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      string cm = PositionGetString(POSITION_COMMENT);
      if(StringFind(cm, "_L2") >= 0) leg2Tk = tk;
      else                           leg1Tk = tk;
   }
   return (leg1Tk > 0 || leg2Tk > 0);
}

bool ExecutePyramidLeg2(bool isBull, double l2SlPx, double l2TpPx)
{
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double price = isBull ? ask : bid;
   double riskPx = MathAbs(price - l2SlPx);
   if(riskPx <= _Point * 10.0) return false;
   if(isBull && l2SlPx >= price) return false;
   if(!isBull && l2SlPx <= price) return false;

   double tickSize = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double tickVal  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE_LOSS);
   if(tickVal <= 0.0) tickVal = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   if(tickSize <= 0.0 || tickVal <= 0.0) return false;

   double baseCap = GetEffectiveCapitalUSD();
   double effRiskPct = InpRiskPercent * 0.80 * GetDdThrottleMult();
   double riskMoney = baseCap * (effRiskPct / 100.0);
   double riskPerLot = (riskPx / tickSize) * tickVal;
   if(riskPerLot <= 0.0) return false;
   double vol = NormalizeVolume(_Symbol, riskMoney / riskPerLot);
   if(vol <= 0.0) return false;

   l2SlPx = NormalizeDouble(l2SlPx, _Digits);
   l2TpPx = NormalizeDouble(l2TpPx, _Digits);
   string l2Comment = BOT_ID_STR + "_L2";

   MqlTradeRequest req; MqlTradeCheckResult chk;
   ZeroMemory(req); ZeroMemory(chk);
   req.action    = TRADE_ACTION_DEAL;
   req.symbol    = _Symbol;
   req.volume    = vol;
   req.type      = isBull ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   req.price     = price;
   req.sl        = l2SlPx;
   req.tp        = l2TpPx;
   req.magic     = InpMagicNumber;
   req.deviation = InpSlippagePoints;
   req.comment   = l2Comment;
   req.type_filling = ResolveFillingMode(_Symbol);


   if(!OrderCheck(req, chk))
   {
      PrintFormat("[%s] Pyramid L2 OrderCheck fail: ret=%u (%s)", BOT_ID_STR, chk.retcode, chk.comment);
      return false;
   }

   bool ok = isBull ? g_Trade.Buy(vol, _Symbol, price, l2SlPx, l2TpPx, l2Comment)
                    : g_Trade.Sell(vol, _Symbol, price, l2SlPx, l2TpPx, l2Comment);
   if(ok && (g_Trade.ResultRetcode() == TRADE_RETCODE_DONE || g_Trade.ResultRetcode() == TRADE_RETCODE_PLACED))
   {
      g_Leg2Done = true;
      ulong t1 = 0, t2 = 0;
      FindBotLegs(t1, t2);
      g_Leg2Ticket = t2;
      return true;
   }
   return false;
}

//+------------------------------------------------------------------+
//| 4. Active Trade Management (Matches Python 5+ Exit Modes 1:1)    |
//+------------------------------------------------------------------+
void ManageOpenPosition(bool isNewClosedBar, double closedOpen, double closedHigh, double closedLow, double closedClose,
                        double prevHigh, double prevLow, double closedEma20, double closedEma21, double closedAtr)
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
         g_BestExt      = entry;
         if(InpExitMode == EXIT_AUTOBE_30R)          g_Tp1Px = isBuy ? (entry + 1.50 * g_OrigRiskPx) : (entry - 1.50 * g_OrigRiskPx);
         else if(InpExitMode == EXIT_AUTOBE_35R)     g_Tp1Px = isBuy ? (entry + 1.75 * g_OrigRiskPx) : (entry - 1.75 * g_OrigRiskPx);
         else if(InpExitMode == EXIT_PART50_25R)     g_Tp1Px = isBuy ? (entry + 1.25 * g_OrigRiskPx) : (entry - 1.25 * g_OrigRiskPx);
         else if(InpExitMode == EXIT_TRAIL_EMA20)    g_Tp1Px = isBuy ? (entry + 1.20 * g_OrigRiskPx) : (entry - 1.20 * g_OrigRiskPx);
         else if(InpExitMode == EXIT_EMA20_TRAIL12R || InpExitMode == EXIT_CHAND_25R ||
                 InpExitMode == EXIT_CHAND_30R || InpExitMode == EXIT_FIB_1618)
                                                     g_Tp1Px = isBuy ? (entry + 1.00 * g_OrigRiskPx) : (entry - 1.00 * g_OrigRiskPx);
         else if(InpExitMode == EXIT_SLIDE_RUNNER_EMA20) g_Tp1Px = isBuy ? (entry + 2.00 * g_OrigRiskPx) : (entry - 2.00 * g_OrigRiskPx);
         else                                        g_Tp1Px = 0.0;
         g_Vid1TrimDone = false;
      }

      if(isNewClosedBar && InpMaxHoldBars > 0 && (g_BarCounter - g_EntryBarCounter) >= InpMaxHoldBars)
      {
         g_Trade.PositionClose(ticket);
         continue;
      }

      if(InpExitMode == EXIT_FULL_25R || InpExitMode == EXIT_ML_FIXED_8R) continue;

      if(!g_Tp1Done && g_Tp1Px > 0.0)
      {
         bool hitTp1 = false;
         if(InpParityCheckMode)
         {
            if(isNewClosedBar)
               hitTp1 = isBuy ? (closedHigh >= g_Tp1Px) : (closedLow <= g_Tp1Px);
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
            if(InpExitMode != EXIT_SLIDE_RUNNER_EMA20)
            {
               double bePx = NormalizeDouble(isBuy ? (entry + 0.05 * g_OrigRiskPx) : (entry - 0.05 * g_OrigRiskPx), _Digits);
               bool okMod = isBuy ? (sl < bePx - _Point && (bid - bePx) > stopsDist)
                                  : ((sl == 0.0 || sl > bePx + _Point) && (bePx - ask) > stopsDist);
               if(okMod) g_Trade.PositionModify(ticket, bePx, tp);
            }
            g_Tp1Done = true;
            g_BestExt = isBuy ? MathMax(entry, g_Tp1Px) : MathMin(entry, g_Tp1Px);
         }
      }


      // [Martin Luk P3 — Zero-Risk Dual-Leg Winner Pyramiding]: Leg 1 >= +2.0R + Continuation Bar above EMA21
      if(isNewClosedBar && closedAtr > 0.0 && g_OrigRiskPx > 0.0 &&
         (InpExitMode == EXIT_PYRAMID_2X_8R || InpExitMode == EXIT_PYRAMID_2X_D1EMA9) && !g_Leg2Done)
      {
         double curR = isBuy ? ((closedClose - entry) / g_OrigRiskPx) : ((entry - closedClose) / g_OrigRiskPx);
         if(curR >= 2.00)
         {
            bool addTrig = isBuy ? (closedClose > closedOpen && closedClose > prevHigh && closedClose > closedEma21)
                                 : (closedClose < closedOpen && closedClose < prevLow  && closedClose < closedEma21);
            if(addTrig)
            {
               double be1 = NormalizeDouble(isBuy ? (entry + 0.15 * g_OrigRiskPx) : (entry - 0.15 * g_OrigRiskPx), _Digits);
               bool beValid = isBuy ? (be1 < closedClose - 0.05 * closedAtr && (bid - be1) > stopsDist)
                                    : (be1 > closedClose + 0.05 * closedAtr && (be1 - ask) > stopsDist);
               if(beValid)
               {
                  bool leg1Safe = isBuy ? (sl >= be1 - _Point) : (sl > 0.0 && sl <= be1 + _Point);
                  if(!leg1Safe)
                  {
                     double newSl1 = isBuy ? MathMax(sl, be1) : MathMin((sl > 0.0 ? sl : 1e18), be1);
                     leg1Safe = g_Trade.PositionModify(ticket, NormalizeDouble(newSl1, _Digits), tp);
                  }
                  if(leg1Safe)
                  {
                     double l2Sl = isBuy ? (MathMin(closedLow, prevLow) - 0.14 * closedAtr)
                                         : (MathMax(closedHigh, prevHigh) + 0.14 * closedAtr);
                     double refPx = isBuy ? ask : bid;
                     double l2Rk  = isBuy ? (refPx - l2Sl) : (l2Sl - refPx);
                     if(l2Rk >= 0.25 * closedAtr && l2Rk <= 1.80 * closedAtr)
                        ExecutePyramidLeg2(isBuy, l2Sl, tp);
                  }
               }
            }
         }
      }

      // [Martin Luk Video 1 & P3 — 35% Trim at 3R..5R (H1 Ext) + Closed D1 EMA9 Trail (synced to Leg 1 + Leg 2!)]
      if(isNewClosedBar && closedAtr > 0.0 && g_OrigRiskPx > 0.0 &&
         (InpExitMode == EXIT_VID1_TRIM_D1EMA9 || InpExitMode == EXIT_PYRAMID_2X_D1EMA9))
      {
         double curR = isBuy ? ((closedClose - entry) / g_OrigRiskPx) : ((entry - closedClose) / g_OrigRiskPx);
         if(!g_Vid1TrimDone)
         {
            double h1Ext = GetClosedH1ExtAtr(g_LastClosedBarSrv);
            bool extOk   = isBuy ? (h1Ext >= 1.80) : (h1Ext <= -1.80);
            if((curR >= 3.00 && extOk) || curR >= 5.00)
            {
               double trimVol = NormalizeVolume(_Symbol, vol * 0.35);
               double remVol  = NormalizeVolume(_Symbol, vol - trimVol);
               if(trimVol >= minVol && remVol >= minVol)
                  g_Trade.PositionClosePartial(ticket, trimVol);
               g_Vid1TrimDone = true;
            }
         }
         double d1Ema9 = 0.0, d1Atr = 0.0;
         if(GetClosedD1Ema9Atr(g_LastClosedBarSrv, d1Ema9, d1Atr))
         {
            double aHtf = MathMax(closedAtr, d1Atr);
            double cand = 0.0;
            bool okTrail = false;
            if(isBuy && d1Ema9 > entry)
            {
               cand = MathMax(entry + 0.05 * g_OrigRiskPx, d1Ema9 - 0.20 * aHtf);
               okTrail = (cand < closedClose - 0.05 * closedAtr);
            }
            else if(!isBuy && d1Ema9 < entry)
            {
               cand = MathMin(entry - 0.05 * g_OrigRiskPx, d1Ema9 + 0.20 * aHtf);
               okTrail = (cand > closedClose + 0.05 * closedAtr);
            }
            if(okTrail)
            {
               double nsl = NormalizeDouble(isBuy ? MathMax(sl, cand) : MathMin((sl > 0.0 ? sl : 1e18), cand), _Digits);
               bool okL1 = isBuy ? (nsl > sl + _Point && (bid - nsl) > stopsDist)
                                 : ((sl == 0.0 || nsl < sl - _Point) && (nsl - ask) > stopsDist);
               if(okL1) g_Trade.PositionModify(ticket, nsl, tp);

               ulong t1 = 0, t2 = 0;
               FindBotLegs(t1, t2);
               if(t2 > 0 && PositionSelectByTicket(t2))
               {
                  double sl2 = PositionGetDouble(POSITION_SL);
                  double tp2 = PositionGetDouble(POSITION_TP);
                  double nsl2 = NormalizeDouble(isBuy ? MathMax(sl2, cand) : MathMin((sl2 > 0.0 ? sl2 : 1e18), cand), _Digits);
                  bool okL2 = isBuy ? (nsl2 > sl2 + _Point && (bid - nsl2) > stopsDist)
                                    : ((sl2 == 0.0 || nsl2 < sl2 - _Point) && (nsl2 - ask) > stopsDist);
                  if(okL2) g_Trade.PositionModify(t2, nsl2, tp2);
               }
            }
         }
      }

      // Closed-bar Trailing (EMA20 or Chandelier)
      if(g_Tp1Done && isNewClosedBar && closedAtr > 0.0 &&
         (InpExitMode == EXIT_TRAIL_EMA20 || InpExitMode == EXIT_EMA20_TRAIL12R ||
          InpExitMode == EXIT_CHAND_25R   || InpExitMode == EXIT_CHAND_30R ||
          InpExitMode == EXIT_SLIDE_RUNNER_EMA20))
      {
         if(isBuy && closedHigh > g_BestExt) g_BestExt = closedHigh;
         if(!isBuy && closedLow < g_BestExt) g_BestExt = closedLow;
         double lockR = (InpExitMode == EXIT_SLIDE_RUNNER_EMA20) ? 0.40 : 0.05;
         double bePx = isBuy ? (entry + lockR * g_OrigRiskPx) : (entry - lockR * g_OrigRiskPx);
         double cand = bePx;
         if(InpExitMode == EXIT_TRAIL_EMA20)
         {
            double trLvl = isBuy ? (closedEma20 - 0.35 * closedAtr) : (closedEma20 + 0.35 * closedAtr);
            cand = isBuy ? MathMin(trLvl, closedClose - 0.20 * closedAtr) : MathMax(trLvl, closedClose + 0.20 * closedAtr);
         }
         else if(InpExitMode == EXIT_EMA20_TRAIL12R)
         {
            cand = isBuy ? (closedEma20 - 0.50 * closedAtr) : (closedEma20 + 0.50 * closedAtr);
         }
         else if(InpExitMode == EXIT_SLIDE_RUNNER_EMA20)
         {
            cand = isBuy ? (closedEma20 - 0.55 * closedAtr) : (closedEma20 + 0.55 * closedAtr);
         }
         else
         {
            double mult = (InpExitMode == EXIT_CHAND_25R) ? 2.5 : 3.0;
            cand = isBuy ? (g_BestExt - mult * closedAtr) : (g_BestExt + mult * closedAtr);
         }
         double newSl = isBuy ? MathMax(sl, MathMax(bePx, cand))
                              : MathMin((sl > 0.0 ? sl : 1e18), MathMin(bePx, cand));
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
                  double barOpen, double barClose, double a, double volR, double adrU,
                  int sessCode, int nyDow, int nyMod)
{
   if(HasOpenBotPosition()) return false;
   if(g_BarCounter - g_LastSigBar < InpCooldownBars) return false;

   string offReason = "";
   if(IsAutoOffBlocked(sessCode, nyDow, nyMod, volR, adrU, offReason)) return false;

   double slP = isBull ? MathMin(slRaw, barClose - 0.28 * a) : MathMax(slRaw, barClose + 0.28 * a);
   if(isBull && (barClose - slP) > 1.60 * a)  slP = barClose - 1.60 * a;
   if(!isBull && (slP - barClose) > 1.60 * a) slP = barClose + 1.60 * a;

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
   if(InpExitMode == EXIT_FULL_25R)            { rrTarget = 2.50; rrTp1 = 0.0; }
   else if(InpExitMode == EXIT_AUTOBE_30R)     { rrTarget = 3.00; rrTp1 = 1.50; }
   else if(InpExitMode == EXIT_AUTOBE_35R)     { rrTarget = 3.50; rrTp1 = 1.75; }
   else if(InpExitMode == EXIT_PART50_25R)     { rrTarget = 2.50; rrTp1 = 1.25; }
   else if(InpExitMode == EXIT_TRAIL_EMA20)    { rrTarget = 10.0; rrTp1 = 1.20; }
   else if(InpExitMode == EXIT_EMA20_TRAIL12R) { rrTarget = 12.0; rrTp1 = 1.00; }
   else if(InpExitMode == EXIT_CHAND_25R || InpExitMode == EXIT_CHAND_30R) { rrTarget = 15.0; rrTp1 = 1.00; }
   else if(InpExitMode == EXIT_ML_FIXED_8R)        { rrTarget = 8.00; rrTp1 = 0.00; }
   else if(InpExitMode == EXIT_SLIDE_RUNNER_EMA20) { rrTarget = 60.0; rrTp1 = 2.00; }
   else if(InpExitMode == EXIT_VID1_TRIM_D1EMA9)   { rrTarget = 60.0; rrTp1 = 0.00; }
   else if(InpExitMode == EXIT_PYRAMID_2X_8R)      { rrTarget = 8.00; rrTp1 = 0.00; }
   else if(InpExitMode == EXIT_PYRAMID_2X_D1EMA9)  { rrTarget = 60.0; rrTp1 = 0.00; }
   else if(InpExitMode == EXIT_FIB_1618)
   {
      rrTarget = (fibTp > 0.0) ? MathMax(1.80, MathMin(4.50, MathAbs(fibTp - price) / risk)) : 2.618;
      rrTp1 = 1.00;
   }

   double tp  = NormalizeDouble(isBull ? (price + risk * rrTarget) : (price - risk * rrTarget), _Digits);
   double tp1 = (rrTp1 > 0.0) ? NormalizeDouble(isBull ? (price + risk * rrTp1) : (price - risk * rrTp1), _Digits) : 0.0;
   double lot = CalcRiskLot(price, sl);
   if(lot <= 0.0) return false;

   double tickVal  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE_LOSS);
   if(tickVal <= 0.0) tickVal = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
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
   req.type_filling = ResolveFillingMode(_Symbol);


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
      g_BestExt         = price;
      g_Vid1TrimDone    = false;
      g_Leg2Done        = false;
      g_Leg2Ticket      = 0;
      g_LastTradeDir    = isBull ? 1 : -1;
      g_LastEntrySrv    = TimeCurrent();
      g_WasOpenPos      = true;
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
//| 6. Causal Closed-Bar Signal Engine (1:1 Python Parity)           |
//+------------------------------------------------------------------+
void ProcessClosedBarAt(const MqlRates &rates[], const double &atrArr[], const double &atrSmaArr[],
                        const double &ema9Arr[], const double &ema20Arr[], const double &ema21Arr[],
                        const double &ema50Arr[], const double &rsi4Arr[], const double &rsi5Arr[],
                        const double &adxArr[], const double &erArr[], int i, bool allowTrade)
{
   g_BarCounter++;
   int iBar = g_BarCounter;
   if(i < 25) return;

   double o0 = rates[i].open,     h0 = rates[i].high,     l0 = rates[i].low,     c0 = rates[i].close;
   double o1 = rates[i - 1].open, h1 = rates[i - 1].high, l1 = rates[i - 1].low, c1 = rates[i - 1].close;
   double a  = atrArr[i];
   if(a <= 0.0) return;

   double volR = (atrSmaArr[i] > 1e-12) ? (a / atrSmaArr[i]) : 1.0;
   double b0   = MathAbs(c0 - o0);
   double r0   = MathMax(_Point, h0 - l0);
   double br0  = b0 / r0;
   double clv0 = (c0 - l0) / r0;
   double uw0  = h0 - MathMax(o0, c0);
   double lw0  = MathMin(o0, c0) - l0;
   bool isBullBar = (c0 > o0);
   bool isBearBar = (c0 < o0);

   double sumB = 0.0, sumV = 0.0;
   for(int k = 0; k < 14; k++) sumB += MathAbs(rates[i - k].close - rates[i - k].open);
   for(int k = 0; k < 20; k++) sumV += (double)rates[i - k].tick_volume;
   double ab0 = MathMax(_Point, sumB / 14.0);
   double av0 = MathMax(1.0, sumV / 20.0);
   double v0  = (double)rates[i].tick_volume;

   datetime barUtc = rates[i].time - GetBrokerGmtOffsetSec(rates[i].time);
   MqlDateTime utcDt;
   TimeToStruct(barUtc, utcDt);
   int utcDayKey = utcDt.year * 10000 + utcDt.mon * 100 + utcDt.day;
   int utcHour   = utcDt.hour;
   int utcMin    = utcDt.min;
   int nyDay = 0, nyMod = 0, nyDow = 0, nySess = 0;
   GetNyFullParts(barUtc, nyDay, nyMod, nyDow, nySess);

   if(nyDay != g_CurNyDay)
   {
      if(g_CurNyDay != -1 && g_CurDayHi > -1e17)
      { g_Pdh = g_CurDayHi; g_Pdl = g_CurDayLo; g_HasPd = true; }
      g_CurNyDay = nyDay; g_CurDayHi = h0; g_CurDayLo = l0;
      g_VwapCumPV = 0.0; g_VwapCumV = 0.0;
   }
   else
   {
      if(h0 > g_CurDayHi) g_CurDayHi = h0;
      if(l0 < g_CurDayLo) g_CurDayLo = l0;
   }
   if(utcDayKey != g_CurUtcDay)
   {
      g_CurUtcDay = utcDayKey;
      g_UtcVwapCumPV = 0.0; g_UtcVwapCumV = 0.0;
   }
   double tpBar = (h0 + l0 + c0) / 3.0;
   double vvBar = MathMax(1.0, v0);
   g_VwapCumPV    += tpBar * vvBar;
   g_VwapCumV     += vvBar;
   double vwapNow  = g_VwapCumPV / g_VwapCumV;
   g_UtcVwapCumPV += tpBar * vvBar;
   g_UtcVwapCumV  += vvBar;
   double utcVwapNow = g_UtcVwapCumPV / g_UtcVwapCumV;

   double adrU = allowTrade ? CalcCausalAdrUsed(rates[i].time, g_CurDayHi, g_CurDayLo) : 0.5;
   g_LastAtr      = a;
   g_LastEma20    = ema20Arr[i];
   g_LastVolRatio = volR;
   g_LastAdrUsed  = adrU;

   bool sigFire = false, sigBull = false;
   double sigSl = 0.0, sigFibTp = 0.0;

   g_LastClosedBarSrv = rates[i].time;
   if(nyMod >= 1010 && nyMod <= 1090) return;

   // 1. Causal Swing-Anchored VWAP (re-anchors strictly at confirmation bar i = p + 5)
   bool isPh5 = false, isPl5 = false;
   CheckCausalPivot(rates, i, 5, isPh5, isPl5);
   if(isPl5)
   {
      g_AvBullPV = 0.0; g_AvBullV = 0.0;
      for(int k = i - 5; k <= i; k++)
      {
         double tk = (rates[k].high + rates[k].low + rates[k].close) / 3.0;
         double vk = MathMax(1.0, (double)rates[k].tick_volume);
         g_AvBullPV += tk * vk; g_AvBullV += vk;
      }
      g_HasAvBull = true;
   }
   else if(g_HasAvBull) { g_AvBullPV += tpBar * vvBar; g_AvBullV += vvBar; }

   if(isPh5)
   {
      g_AvBearPV = 0.0; g_AvBearV = 0.0;
      for(int k = i - 5; k <= i; k++)
      {
         double tk = (rates[k].high + rates[k].low + rates[k].close) / 3.0;
         double vk = MathMax(1.0, (double)rates[k].tick_volume);
         g_AvBearPV += tk * vk; g_AvBearV += vk;
      }
      g_HasAvBear = true;
   }
   else if(g_HasAvBear) { g_AvBearPV += tpBar * vvBar; g_AvBearV += vvBar; }
   double avBull = (g_HasAvBull && g_AvBullV > 0.0) ? (g_AvBullPV / g_AvBullV) : 0.0;
   double avBear = (g_HasAvBear && g_AvBearV > 0.0) ? (g_AvBearPV / g_AvBearV) : 0.0;

   // 2. Causal Closed Multi-TF Macro (W1 EMA4/8 + D1 EMA10/20 + H4 EMA20/50)
   int w1b = GetClosedWeeklyTrend(rates[i].time);
   int d1b = GetClosedHtfTrendCustom(PERIOD_D1, rates[i].time, 10, 20, 22);
   int h4b = GetClosedHtfTrendCustom(PERIOD_H4, rates[i].time, 20, 50, 50);
   int macroBias = (h4b == 1 && d1b == 1 && w1b >= 0) ? 1 : ((h4b == -1 && d1b == -1 && w1b <= 0) ? -1 : 0);
   g_LastHtfBias = macroBias;

   // 3. Causal EMAs (EMA10, EMA150), 4-bar & 12-bar VCP Contraction, Vol Dry-Up
   double ema10Arr[], ema150Arr[];
   bool   okEma10  = ComputeEMA(rates, i + 1, 10, ema10Arr);
   bool   okEma150 = (i >= 155) ? ComputeEMA(rates, i + 1, 150, ema150Arr) : false;
   double r1 = MathMax(_Point, h1 - l1);

   double hi4 = -1e18, lo4 = 1e18, hi12 = -1e18, lo12 = 1e18;
   for(int k = MathMax(0, i - 4); k < i; k++)  { if(rates[k].high > hi4) hi4 = rates[k].high; if(rates[k].low < lo4) lo4 = rates[k].low; }
   for(int k = MathMax(0, i - 12); k < i; k++) { if(rates[k].high > hi12) hi12 = rates[k].high; if(rates[k].low < lo12) lo12 = rates[k].low; }
   double rng4  = hi4 - lo4;
   double rng12 = MathMax(1e-8, hi12 - lo12);
   bool   isVcp = (rng4 <= 0.68 * rng12) && (rng4 <= 1.95 * a);

   double vol3Sum = 0.0;
   for(int k = MathMax(0, i - 3); k < i; k++) vol3Sum += MathMax(1.0, (double)rates[k].tick_volume);
   bool volDry = (vol3Sum / 3.0) <= (av0 * 1.05);

   // 4. Video 2 Re-Entry Trigger Check (when enabled on single-leg setups)
   if(allowTrade)
   {
      bool openNow = HasOpenBotPosition();
      if(g_WasOpenPos && !openNow)
      {
         if(InpEnableReEntry && g_ReEntryUsed < 1 && g_LastTradeDir != 0 && CheckLastClosedDealWasSL())
         {
            g_ReEntryArmed  = true;
            g_ReEntryExpBar = iBar + 6;
         }
         else { g_ReEntryArmed = false; }
      }
      g_WasOpenPos = openNow;
      if(g_ReEntryArmed && iBar > g_ReEntryExpBar) g_ReEntryArmed = false;
   }

   // [P3_M3] P3 Slide 5/9 — Causal 2-Engine Adaptive Regime Switcher (ER20 >= 0.28 Breakout vs ER20 < 0.28 Pullback/AVWAP)
   double er20 = ComputeCausalEfficiencyRatio(rates, i, 20);
   if(macroBias != 0)
   {
      if(er20 >= 0.28)
      {
         if(isVcp)
         {
            if(macroBias == 1 && ema9Arr[i] > ema21Arr[i] && ema21Arr[i] > ema50Arr[i] && isBullBar && c0 > hi4 && br0 >= 0.40)
            { sigFire = true; sigBull = true; sigSl = MathMin(l0, l1) - 0.14 * a; g_ReEntryUsed = 0; g_ReEntryArmed = false; }
            else if(macroBias == -1 && ema9Arr[i] < ema21Arr[i] && ema21Arr[i] < ema50Arr[i] && isBearBar && c0 < lo4 && br0 >= 0.40)
            { sigFire = true; sigBull = false; sigSl = MathMax(h0, h1) + 0.14 * a; g_ReEntryUsed = 0; g_ReEntryArmed = false; }
         }
      }
      else
      {
         if(macroBias == 1 && ema21Arr[i] > ema50Arr[i] && c1 < o1 &&
            (l1 <= ema21Arr[i] + 0.35 * a || (avBull > 0.0 && l1 <= avBull + 0.45 * a)) &&
            l1 >= ema50Arr[i] - 0.30 * a && isBullBar && c0 > h1 && br0 >= 0.40)
         { sigFire = true; sigBull = true; sigSl = MathMin(l0, l1) - 0.14 * a; g_ReEntryUsed = 0; g_ReEntryArmed = false; }
         else if(macroBias == -1 && ema21Arr[i] < ema50Arr[i] && c1 > o1 &&
                 (h1 >= ema21Arr[i] - 0.35 * a || (avBear > 0.0 && h1 >= avBear - 0.45 * a)) &&
                 h1 <= ema50Arr[i] + 0.30 * a && isBearBar && c0 < l1 && br0 >= 0.40)
         { sigFire = true; sigBull = false; sigSl = MathMax(h0, h1) + 0.14 * a; g_ReEntryUsed = 0; g_ReEntryArmed = false; }
      }
   }

   if(!sigFire && allowTrade && InpEnableReEntry && g_ReEntryArmed && !HasOpenBotPosition())
   {
      int h4Re = GetClosedHtfTrendCustom(PERIOD_H4, rates[i].time, 20, 50, 50);
      if(g_LastTradeDir == 1 && h4Re == 1 && isBullBar && c0 > h1)
      {
         double reSl = MathMin(l0, l1) - 0.14 * a;
         if((c0 - reSl) >= 0.25 * a && (c0 - reSl) <= 1.50 * a)
         { sigFire = true; sigBull = true; sigSl = reSl; g_ReEntryArmed = false; g_ReEntryUsed++; }
      }
      else if(g_LastTradeDir == -1 && h4Re == -1 && isBearBar && c0 < l1)
      {
         double reSl = MathMax(h0, h1) + 0.14 * a;
         if((reSl - c0) >= 0.25 * a && (reSl - c0) <= 1.50 * a)
         { sigFire = true; sigBull = false; sigSl = reSl; g_ReEntryArmed = false; g_ReEntryUsed++; }
      }
   }

   g_PrevVwap    = vwapNow;
   g_PrevUtcVwap = utcVwapNow;

   if(allowTrade && sigFire)
   {
      ExecuteEntry(sigBull, sigSl, sigFibTp, rates[i].time, barUtc, o0, c0, a, volR, adrU, nySess, nyDow, nyMod);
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
   bool blocked = IsAutoOffBlocked(sc, dow, mod, g_LastVolRatio, g_LastAdrUsed, status);
   double dDd = 0.0, tDd = 0.0;
   UpdateEquityMetrics(dDd, tDd);
   double spU = (SymbolInfoDouble(_Symbol, SYMBOL_ASK) - SymbolInfoDouble(_Symbol, SYMBOL_BID)) / MathMax(1e-8, g_UnitSize);
   string htfStr = (g_LastHtfBias == 1) ? "BULL" : ((g_LastHtfBias == -1) ? "BEAR" : "NEUTRAL");

   SetPanelLine(0, StringFormat("ML P3 v9 | %s | Magic:%I64u", BOT_ID_STR, InpMagicNumber), clrGold);
   SetPanelLine(1, StringFormat("HTF:%s | VolR:%.2f | ADR:%.2fx | NY:%s", htfStr, g_LastVolRatio, g_LastAdrUsed, SessionName(sc)), clrDeepSkyBlue);
   SetPanelLine(2, StringFormat("Risk:%.2f%% | Cap:$%.0f(%s) | Spread:%.2f/%.2f", InpRiskPercent, GetEffectiveCapitalUSD(), InpUseCustomCapital ? "CUSTOM" : "ACC", spU, InpMaxSpreadUnits), clrWhiteSmoke);
   SetPanelLine(3, StringFormat("DD Day:%.2f%%/%.1f%% | Tot:%.2f%%/%.1f%% | Streak:%d | %s", dDd, InpMaxDailyLossPct, tDd, InpMaxTotalDdPct, g_CurLossStreak, status), blocked ? clrTomato : clrLimeGreen);
}

//+------------------------------------------------------------------+
//| 9. OnInit / OnDeinit / OnTick (Closed-Bar Parity + Warmup)       |
//+------------------------------------------------------------------+
bool FetchAndComputeSeries(int barsCount, MqlRates &rates[], double &atrArr[], double &atrSmaArr[],
                           double &ema9Arr[], double &ema20Arr[], double &ema21Arr[], double &ema50Arr[],
                           double &rsi4Arr[], double &rsi5Arr[], double &adxArr[], double &erArr[])
{
   ArraySetAsSeries(rates, false);
   int got = CopyRates(_Symbol, _Period, 1, barsCount, rates);
   if(got < 130) return false;
   if(!ComputeWilderATR(rates, got, 14, atrArr)) return false;
   if(!ComputeEMA(rates, got, 9,  ema9Arr))  return false;
   if(!ComputeEMA(rates, got, 20, ema20Arr)) return false;
   if(!ComputeEMA(rates, got, 21, ema21Arr)) return false;
   if(!ComputeEMA(rates, got, 50, ema50Arr)) return false;
   if(!ComputeWilderRSI(rates, got, 4, rsi4Arr)) return false;
   if(!ComputeWilderRSI(rates, got, 5, rsi5Arr)) return false;
   ComputeADX_ER(rates, got, 14, atrArr, adxArr, erArr);
   ArrayResize(atrSmaArr, got);
   for(int i = 0; i < got; i++)
   {
      int st = MathMax(0, i - (100 - 1));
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
   g_Trade.SetTypeFillingBySymbol(_Symbol);
   g_UnitSize    = DetectUnitSize(_Symbol);
   g_PanelPrefix = StringFormat("BFXP3_%I64u_", InpMagicNumber);

   double _curEq    = MathMax(AccountInfoDouble(ACCOUNT_EQUITY), AccountInfoDouble(ACCOUNT_BALANCE));
   long   _accLogin = AccountInfoInteger(ACCOUNT_LOGIN);
   string _gvPk     = StringFormat("BFX_EQPK_%I64d_%I64u", _accLogin, InpMagicNumber);
   string _gvDy     = StringFormat("BFX_EQDY_%I64d_%I64u", _accLogin, InpMagicNumber);
   string _gvDk     = StringFormat("BFX_EQDK_%I64d_%I64u", _accLogin, InpMagicNumber);
   MqlDateTime _gmt0; TimeToStruct(TimeGMT(), _gmt0);
   int _todayKey    = _gmt0.year * 10000 + _gmt0.mon * 100 + _gmt0.day;
   double _savedPk  = (!MQLInfoInteger(MQL_TESTER) && GlobalVariableCheck(_gvPk)) ? GlobalVariableGet(_gvPk) : 0.0;
   g_PeakEquity     = (_savedPk > 0.0) ? MathMax(_curEq, _savedPk) : _curEq;
   double _savedDy  = (!MQLInfoInteger(MQL_TESTER) && GlobalVariableCheck(_gvDk) && (int)GlobalVariableGet(_gvDk) == _todayKey && GlobalVariableCheck(_gvDy)) ? GlobalVariableGet(_gvDy) : 0.0;
   if(_savedDy > 0.0)
   {
      g_DayStartEquity = _savedDy;
      g_TrackGmtDay    = _todayKey;
   }
   else
   {
      g_DayStartEquity = _curEq;
      if(_curEq > 0.0) g_TrackGmtDay = _todayKey;
   }
   if(!MQLInfoInteger(MQL_TESTER))
   {
      if(g_PeakEquity > 0.0)     GlobalVariableSet(_gvPk, g_PeakEquity);
      if(g_DayStartEquity > 0.0) { GlobalVariableSet(_gvDy, g_DayStartEquity); GlobalVariableSet(_gvDk, (double)_todayKey); }
   }
   g_BotStartAlloc  = GetEffectiveCapitalUSD();
   g_BotPeakEq      = g_BotStartAlloc;
   g_BotDayStartEq  = g_BotStartAlloc;
   g_BotRealizedPnl = 0.0;

   MqlRates rates[]; double atrA[], atrSma[], e9[], e20[], e21[], e50[], r4[], r5[], adx[], er[];
   if(FetchAndComputeSeries(280, rates, atrA, atrSma, e9, e20, e21, e50, r4, r5, adx, er))
   {
      int cnt = ArraySize(rates);
      for(int i = 25; i < cnt; i++)
         ProcessClosedBarAt(rates, atrA, atrSma, e9, e20, e21, e50, r4, r5, adx, er, i, false);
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
   if(!InpParityCheckMode) ManageOpenPosition(false, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);

   datetime curBarTime = iTime(_Symbol, _Period, 0);
   if(curBarTime != g_LastBarTime && curBarTime != 0)
   {
      g_LastBarTime = curBarTime;
      MqlRates rates[]; double atrA[], atrSma[], e9[], e20[], e21[], e50[], r4[], r5[], adx[], er[];
      if(FetchAndComputeSeries(240, rates, atrA, atrSma, e9, e20, e21, e50, r4, r5, adx, er))
      {
         int lastIdx = ArraySize(rates) - 1;
         int prevIdx = MathMax(0, lastIdx - 1);
         g_LastClosedBarSrv = rates[lastIdx].time;
         ManageOpenPosition(true, rates[lastIdx].open, rates[lastIdx].high, rates[lastIdx].low, rates[lastIdx].close,
                            rates[prevIdx].high, rates[prevIdx].low, ema20Arr_val(e20, lastIdx), ema20Arr_val(e21, lastIdx), atrA[lastIdx]);
         ProcessClosedBarAt(rates, atrA, atrSma, e9, e20, e21, e50, r4, r5, adx, er, lastIdx, true);
      }
   }
   DrawDashboard();
}

double ema20Arr_val(const double &arr[], int idx) { return (idx >= 0 && idx < ArraySize(arr)) ? arr[idx] : 0.0; }
//+------------------------------------------------------------------+
