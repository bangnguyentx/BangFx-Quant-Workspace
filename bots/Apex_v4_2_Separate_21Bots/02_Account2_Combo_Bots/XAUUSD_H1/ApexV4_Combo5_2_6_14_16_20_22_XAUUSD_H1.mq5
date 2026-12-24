//+------------------------------------------------------------------+
//| ApexV4_Combo5_2_6_14_16_20_22_XAUUSD_H1.mq5                      |
//| ICT x MSNR Apex v4.2 — Standalone MT5 Expert Advisor             |
//| Bot     : Combo #5 [2-6-14-16-20-22] (XAUUSD H1)                 |
//| Setups  : #2 BOS+Pin + #6 BOS+2Leg + #14 TurtleSoup + #16 PD-Reclaim + #20 SilverBullet + #22 Breaker |
//| Notes   : GOLD H1 #5 | 288T | PF 1.45 | 6M +1916.7g (+22.9%) | DD -4.67% | R2 88.6% |
//| Report  : Nen tranh Phien:[Khong] | Thu:[T4] | Chieu:[Khong] | MLS:9 |
//| Parity  : Wilder RMA ATR(14) + Exact US DST + Dual Verify + CSV  |
//+------------------------------------------------------------------+
#property copyright "ICT x MSNR Apex v4.2 Parity Bridge Suite"
#property version   "4.20"
#property strict

#include <Trade\Trade.mqh>
#include <Trade\PositionInfo.mqh>

//--- Enums
enum ENUM_EXIT_MODE
{
   EXIT_FULL_TPSL    = 0, // Full TP / Full SL
   EXIT_AUTO_BE      = 1, // Auto BE at 50% TP1
   EXIT_PARTIAL_50   = 2  // Partial 50% TP1 + Trail BE (MinLot Fallback)
};

enum ENUM_SENSITIVITY
{
   SENS_STRICT    = 0, // Strict (Chat)
   SENS_BALANCED  = 1, // Balanced (Can bang)
   SENS_SENSITIVE = 2  // Sensitive (Nhay)
};

enum ENUM_SIZING_MODE
{
   SIZING_RISK_PCT  = 0, // % Risk per Trade (Tinh Lot tu dong)
   SIZING_FIXED_LOT = 1  // Fixed Lot (Lot co dinh)
};

enum ENUM_BASE_CAP_SRC
{
   CAP_EQUITY  = 0, // Account Equity (Thuc te)
   CAP_BALANCE = 1  // Account Balance (So du goc)
};

enum ENUM_CUSTOM_CAP_MODE
{
   ALLOC_FIXED_USD      = 0, // Cap cung USD (vd: 2000 cho TK 10k, 20000 cho TK 100k)
   ALLOC_PCT_OF_ACCOUNT = 1  // Cap theo % TK (vd: 20% -> TK 10k=2k, TK 100k=20k)
};

//--- Report Preset Constants (Extracted 1:1 from apex_v4_report.html)
#define BOT_TITLE_STR       "Combo #5 [2-6-14-16-20-22] (XAUUSD H1)"
#define BOT_PARITY_CSV_NAME "ApexV4_Combo5_2_6_14_16_20_22_XAUUSD_H1_ParityLog.csv"
#define PRESET_SESS_ASIA    true
#define PRESET_SESS_LONDON  true
#define PRESET_SESS_NYAM    true
#define PRESET_SESS_NYPM    true
#define PRESET_SESS_OFF     true
#define PRESET_WD_T2        true
#define PRESET_WD_T3        true
#define PRESET_WD_T4        false
#define PRESET_WD_T5        true
#define PRESET_WD_T6        true
#define PRESET_ALLOW_BUY    true
#define PRESET_ALLOW_SELL   true

//===================================================================
// 1. CAU HINH BOT & CHOT LOI (EXIT / R:R)
//===================================================================
input string               Grp1_Title         = "=== 1. BOT & EXIT CONFIG ===";  // ----------------------------
input ulong                InpMagicNumber     = 266095;                    // Magic Number (Rieng biet tung bot)
input bool             InpUseSetup02_BosPinbar    = true;              // 02. [BOS] BOS + Pullback Pinbar
input bool             InpUseSetup06_Bos2ndLeg    = true;              // 06. [BOS] BOS + 2nd Leg Pullback
input bool             InpUseSetup14_TurtleSoup   = true;              // 14. [SWP] Turtle Soup
input bool             InpUseSetup16_PdReclaim    = true;              // 16. [SWP] PDH / PDL Sweep + Reclaim
input bool             InpUseSetup20_SilverBullet = true;              // 20. [ICT] Silver Bullet (NY)
input bool             InpUseSetup22_Breaker      = true;              // 22. [ICT] Breaker Block Retest
input ENUM_EXIT_MODE       InpExitMode        = EXIT_PARTIAL_50;      // Che do chot loi (Partial 50%+BE)
input double               InpTargetRR        = 3.00;                   // Ty le R:R muc tieu (1 : X)
input int                  InpMaxOpenTrades   = 4;                 // So lenh mo toi da cua rieng bot nay
input int                  InpAntiOverlapBars = 2;                               // Gian cach cung chieu (so nen)
input double               InpBeBufferPoints  = 5.0;                             // Dem lai khi keo BE (Points)

//===================================================================
// 2. QUAN LY VON, CAP VON RIENG & TINH LOT (3C)
//===================================================================
input string               Grp2_Title         = "=== 2. CAPITAL & LOT SIZING ==="; // ----------------------------
input ENUM_SIZING_MODE     InpSizingMode      = SIZING_RISK_PCT;                 // Che do tinh Lot (% Risk / Fixed Lot)
input double               InpRiskPercent     = 0.50;                 // % Rui ro moi lenh (Chinh sua tuy y)
input double               InpFixedLot        = 0.01;                            // Lot co dinh (neu chon Fixed Lot)
input ENUM_BASE_CAP_SRC    InpBaseCapitalSrc  = CAP_EQUITY;                      // Nguon von goc (khi tat Cap Von Rieng)
input bool                 InpUseCustomCapital = false;                          // [MAC DINH TAT] Bat co che Cap Von Rieng tinh Lot
input ENUM_CUSTOM_CAP_MODE InpCustomCapMode   = ALLOC_FIXED_USD;                 // Kieu cap von rieng (USD cung / % Tai khoan)
input double               InpAllocatedCapUSD = 2000.0;                          // Von USD cap rieng (vd: 2000 cho TK 10k; 20000 cho TK 100k)
input double               InpAllocatedCapPct = 20.0;                            // % Von TK cap rieng (vd: 20% -> 10k=2k, 100k=20k)
input double               InpMaxAllocatedUSD = 0.0;                             // Tran von tinh Lot toi da USD (0 = Khong gioi han)
input bool                 InpDdOnAllocatedCap = false;                          // Tinh % MaxDD tren von cap rieng (false = Equity toan TK)

//===================================================================
// 3. KHIEN BAO VE QUY: MAX DD / DAILY LOSS / CHUOI THUA / SPREAD
//===================================================================
input string               Grp3_Title         = "=== 3. RISK GUARDS (ON/OFF) ==="; // ----------------------------
input bool                 InpEnableDailyGuard = true;                           // [Bat/Tat] Khoa lo ngay (Daily Loss Limit)
input double               InpMaxDailyLossPct = 2.50;                            // Max Daily Loss (%)
input bool                 InpEnableTotalDdGuard = true;                         // [Bat/Tat] Khoa tong sut giam (Max Total DD)
input double               InpMaxTotalDdPct   = 8.00;                            // Max Total Drawdown (%)
input bool                 InpEnableLossStreak = false;                          // [Bat/Tat] Tam nghi khi cham chuoi thua lien tiep
input int                  InpMaxLossStreak   = 9;               // So lenh thua lien tiep toi da (Goc bao cao: 9)
input int                  InpStreakPauseHrs  = 24;                              // So gio tam nghi sau chuoi thua (0 = het ngay GMT)
input bool                 InpEnableSpreadFlt = true;                            // [Bat/Tat] Loc gian Spread
input double               InpMaxSpreadUnits  = 0.60;           // Max Spread (Gia vang / Pips FX)
input bool                 InpAvoidRollover   = true;                            // [Bat/Tat] Ne gio Rollover (16:50-18:10 NY)
input int                  InpSlippagePoints  = 30;                              // Max Slippage (Points)

//===================================================================
// 4. BO LOC ANH 2: PHIEN NY / THU T2-T6 / CHIEU BUY-SELL (ON/OFF)
//    Goi y tu Bao cao: Nen tranh Phien:[Khong] | Thu:[T4] | Chieu:[Khong] | MLS:9
//===================================================================
input string               Grp4_Title         = "=== 4. SESSION / DAY / SIDE ==="; // ----------------------------
input bool                 InpUseReportFilterPreset = false;                     // [false=Full Parity goc | true=Tu loc theo Bao cao]
input bool                 InpEnableSessionFilter   = true;                      // [Bat/Tat] Bo loc Phien NY
input bool                 InpAllowSession_Asia     = true;                      // Phien Asia (20:00-00:00 NY)
input bool                 InpAllowSession_London   = true;                      // Phien London (02:00-05:00 NY)
input bool                 InpAllowSession_NyAm     = true;                      // Phien NY AM (08:30-11:00 NY)
input bool                 InpAllowSession_NyPm     = true;                      // Phien NY PM (13:30-16:00 NY)
input bool                 InpAllowSession_Off      = true;                      // Ngoai Killzone (Off Session)
input bool                 InpEnableWeekdayFilter   = true;                      // [Bat/Tat] Bo loc Thu trong tuan (NY)
input bool                 InpAllowMon_T2           = true;                      // Cho phep Thu 2 (T2)
input bool                 InpAllowTue_T3           = true;                      // Cho phep Thu 3 (T3)
input bool                 InpAllowWed_T4           = true;                      // Cho phep Thu 4 (T4)
input bool                 InpAllowThu_T5           = true;                      // Cho phep Thu 5 (T5)
input bool                 InpAllowFri_T6           = true;                      // Cho phep Thu 6 (T6)
input bool                 InpAllowBuy              = true;                      // Cho phep vao lenh BUY
input bool                 InpAllowSell             = true;                      // Cho phep vao lenh SELL

//===================================================================
// 5. KHIEN PORTFOLIO NHIEU BOT TREN CUNG 1 TAI KHOAN (5C)
//    (TK 1 = SOLO_ACC | TK 2 = COMBO_ACC | Mac dinh tat khi backtest don)
//===================================================================
input string               Grp5_Title         = "=== 5. PORTFOLIO GUARD (MULTI-BOT) ==="; // ----------------------------
input bool                 InpEnablePortfolioGuard  = false;                     // [Bat/Tat] Chong trung lenh & gioi han risk toan TK
input string               InpPortfolioGroupTag     = "COMBO_ACC";        // Nhom Tai khoan (SOLO_ACC / COMBO_ACC)
input int                  InpPortfolioMaxTradesSym = 2;                         // Tong so lenh mo toi da toan TK tren cung cap tien
input double               InpPortfolioMaxRiskPct   = 2.50;                      // Tong % Risk mo dong thoi toi da tren cung cap tien
input bool                 InpPortfolioBlockSameBar = true;                      // Khoa 2 bot vao cung chieu tren cung 1 nen dong cua

//===================================================================
// 6. THONG SO LOI APEX v4 (KHOP 1:1 VOI PYTHON QUANT LAB)
//===================================================================
input string               Grp6_Title         = "=== 6. CORE ENGINE PARAMS ==="; // ----------------------------
input int                  InpPivotLen        = 5;                               // Swing Pivot Length
input double               InpDispMult        = 1.15;                            // Displacement Body Mult
input double               InpFvgMinAtr       = 0.20;                            // FVG Min Size (x Wilder ATR)
input double               InpDojiMaxRatio    = 0.34;                            // Doji Max Body/Range
input double               InpPinWickMin      = 0.50;                            // Pinbar Min Wick Ratio
input double               InpPullbackPct     = 0.25;                            // BOS Pullback Min Retrace
input double               InpSlPadAtr        = 0.40;                            // SL Buffer Padding (x Wilder ATR)
input double               InpMinSlAtr        = 0.65;                            // Min SL Floor (x Wilder ATR)
input ENUM_SENSITIVITY     InpSensitivity     = SENS_BALANCED;                   // Multi-Stage Sensitivity

//===================================================================
// 7. PARITY BRIDGE (DUAL VERIFICATION + CSV LOG + DASHBOARD)
//===================================================================
input string               Grp7_Title         = "=== 7. PARITY & DASHBOARD ==="; // ----------------------------
input bool                 InpParityCheckMode = false;                           // Dual Verification Mode (true = Bo qua Guards + Bar-Close Exit)
input bool                 InpExportParityCsv = false;                           // Xuat CSV doi chieu lenh (MQL5/Files/...)
input bool                 InpAutoBrokerGmt   = true;                            // Tu dong do lech mui gio san (Live/Demo)
input int                  InpManualBrokerGmt = 0;                               // Mui gio san thu cong khi backtest Tester (vd: 2 hoac 3)
input bool                 InpShowPanel       = true;                            // Hien Mini Dashboard goc trai Chart (Tu an trong Tester khong visual)

//--- Structures for Rolling Causal Market State (Zero Lookahead)
struct SSwing { int barId; double price; };
struct SZone
{
   int    kind;      // 0=FVG, 1=IFVG, 2=BB, 3=UNICORN
   bool   isBull;
   int    fromBar;
   double top;
   double bot;
   double ce;
   bool   isSb;
   bool   usedSb;
   bool   usedPin;
   bool   usedCe50;
   bool   usedTrade;
};
struct SMsnr
{
   double price;
   int    fromBar;
   bool   isSup;
   int    kind;      // 0=SNR, 1=QML, 2=OCL
   bool   isMajor;
   int    touches;
   bool   armed;
   bool   usedQmlBody;
};
struct SSwap
{
   double price;
   bool   isSup;
   int    barId;
   bool   armed;
   bool   used;
};
struct SSignalOut
{
   bool     valid;
   bool     isBull;
   int      setupId;
   string   setupName;
   double   entryRef;
   double   slPrice;
   datetime barTimeUtc;
   double   barOpen;
   double   wilderAtr;
   double   avgBody;
   int      nySessCode;
   int      nyDow;
};

//--- Globals
CTrade        g_Trade;
CPositionInfo g_Pos;
datetime      g_LastBarTime       = 0;
int           g_BarCounter        = 0;
double        g_UnitSize          = 1.0;

// Wilder's RMA ATR(14) causal state (1:1 parity with Python calc_rma(tr, 14))
bool          g_AtrInit           = false;
double        g_WilderAtr         = 0.0;
double        g_LastAvgBody       = 0.0;

// Equity, DD, Loss Streak & Parity CSV Tracking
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

// Partial TP1 Ticket Memory
ulong         g_ManagedTickets[];
int           g_LastBarBySetup[31];
int           g_LastTradeDir      = 0;
int           g_LastTradeBarId    = -999;

// Market State Variables (strictly updated on closed bar shift = 1)
int           g_CurNyDay          = -1;
double        g_CurDayHi          = -1e18;
double        g_CurDayLo          = 1e18;
double        g_Pdh               = 0.0;
double        g_Pdl               = 0.0;
bool          g_HasPd             = false;
double        g_MidnightOpen      = 0.0;
bool          g_HasMOpen          = false;

SSwing        g_SwingsH[];
SSwing        g_SwingsL[];
SZone         g_Zones[];
SMsnr         g_Msnr[];
SSwap         g_Swaps[];

bool          g_HasPh = false, g_PhBroken = false;
int           g_PhBar = -1; double g_PhPrice = 0, g_PhObTop = 0, g_PhObBot = 0;
bool          g_HasPrevPh = false; double g_PrevPhPrice = 0;
bool          g_HasPl = false, g_PlBroken = false;
int           g_PlBar = -1; double g_PlPrice = 0, g_PlObTop = 0, g_PlObBot = 0;
bool          g_HasPrevPl = false; double g_PrevPlPrice = 0;

// ZigZag 3-swing memory for QML
bool          g_HasS1 = false, g_HasS2 = false, g_HasS3 = false;
bool          g_S1Hi = false, g_S2Hi = false, g_S3Hi = false;
double        g_S1Px = 0, g_S2Px = 0, g_S3Px = 0, g_S1Body = 0;
int           g_S1Bar = -1, g_S2Bar = -1, g_S3Bar = -1;
int           g_MktTrend = 0;

// Pending BOS State
bool          g_HasBos = false;
int           g_BosDir = 0, g_BosBar = -1, g_BosLegPhase = 0;
double        g_BosLvl = 0, g_BosLegHi = 0, g_BosLegLo = 0, g_BosObTop = 0, g_BosObBot = 0;
bool          g_BosPb = false, g_BosFromSwp = false, g_BosHasOb = false;
bool          g_BosUsed[20];

// Multi-stage Trackers
bool          g_HasM1 = false, g_M1Used = false; int g_M1Dir = 0, g_M1ShiftBar = -1, g_M1FvgBar = -1; double g_M1Top = 0, g_M1Bot = 0;
bool          g_HasAcc = false; double g_AccHi = 0, g_AccLo = 0; int g_AccEndBar = -1, g_AccOutDir = 0, g_AccOutBar = -999;
bool          g_HasPo3M = false; int g_Po3MDir = 0, g_Po3MBar = -999;
bool          g_HasPo3F = false, g_Po3FUsed = false; int g_Po3FDir = 0, g_Po3FBar = -1; double g_Po3FTop = 0, g_Po3FBot = 0;
bool          g_HasIfvgR = false, g_IfvgRUsed = false; int g_IfvgRDir = 0, g_IfvgRBar = -1; double g_IfvgRTop = 0, g_IfvgRBot = 0;
bool          g_HasObSt = false, g_ObStUsed = false; int g_ObStDir = 0, g_ObStBar = -1; double g_ObStTop = 0, g_ObStBot = 0;
bool          g_HasMit = false, g_MitUsed = false; int g_MitDir = 0, g_MitBar = -1; double g_MitTop = 0, g_MitBot = 0;
bool          g_HasQmlFvg = false, g_QmlFvgUsed = false; int g_QmlDir = 0, g_QmlTouchBar = -1, g_QmlFvgBar = -1;
double        g_QmlPx = 0, g_QmlTouchExt = 0, g_QmlFvgTop = 0, g_QmlFvgBot = 0;
bool          g_HasCisdFvg = false, g_CisdFvgUsed = false; int g_CisdDir = 0, g_CisdBar = -1; double g_CisdTop = 0, g_CisdBot = 0;

int           g_RecSwpDir = 0, g_RecSwpBar = -999; double g_RecSwpPx = 0;
int           g_RecCisdDir = 0, g_RecCisdBar = -999;

//+------------------------------------------------------------------+
//| Helper: Setup Membership & Short Name                            |
//+------------------------------------------------------------------+
bool IsSetupEnabled(int id)
{
   switch(id)
   {
      case  2: return InpUseSetup02_BosPinbar;
      case  6: return InpUseSetup06_Bos2ndLeg;
      case 14: return InpUseSetup14_TurtleSoup;
      case 16: return InpUseSetup16_PdReclaim;
      case 20: return InpUseSetup20_SilverBullet;
      case 22: return InpUseSetup22_Breaker;
   }
   return false;
}

string SetupShortName(int id)
{
   string names[31] = {
      "", "BOS+Doji", "BOS+Pin", "BOS+Eng", "BOS+FVG", "BOS+Inside", "BOS+2Leg", "BOS+DblRej", "BOS+Maru", "BOS+OBFVG", "BOS+MOpen",
      "M1-SwpFVG", "M4-IFVG", "Swp+OB", "TurtleSoup", "Swp+Eng", "PD-Reclaim", "Swp+Doji", "Swp+Pin", "M2-PO3", "SilverBullet",
      "Unicorn", "Breaker", "CISD+FVG", "Mitigation", "FVG+Pin", "FVG+CE50", "QML+FVG", "MSNR-1st", "QML-Body", "SwapFlip"
   };
   if(id >= 1 && id <= 30) return names[id];
   return "UNK";
}

//+------------------------------------------------------------------+
//| Helper: Asset Unit Detection (XAU=1.0, FX=0.0001/0.01, IDX=1.0)  |
//+------------------------------------------------------------------+
double DetectUnitSize(string sym)
{
   string u = sym;
   StringToUpper(u);
   if(StringFind(u, "XAU") >= 0 || StringFind(u, "GOLD") >= 0) return 1.0;
   if(StringFind(u, "US100") >= 0 || StringFind(u, "USTEC") >= 0 || StringFind(u, "NAS") >= 0 ||
      StringFind(u, "SPX") >= 0 || StringFind(u, "US30") >= 0 || StringFind(u, "BTC") >= 0) return 1.0;
   if(StringFind(u, "JPY") >= 0) return 0.01;
   if(_Digits == 5 || _Digits == 4) return 0.0001;
   if(_Digits == 3 || _Digits == 2) return (_Point * 10.0 > 0 ? 1.0 : 0.01);
   return 1.0;
}

//+------------------------------------------------------------------+
//| Helper: Exact US DST & New York Session / Weekday via TimeGMT()  |
//+------------------------------------------------------------------+
int GetBrokerGmtOffsetSec()
{
   if(!InpAutoBrokerGmt || MQLInfoInteger(MQL_TESTER))
      return InpManualBrokerGmt * 3600;
   double diff = (double)(TimeCurrent() - TimeGMT());
   return (int)(MathRound(diff / 900.0) * 900.0);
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
   // November: 1st Sunday 06:00 UTC
   if(prevSun < 1) return true;
   if(prevSun > 1) return false;
   return (dt.day_of_week == 0) ? (dt.hour < 6) : false;
}

void GetNyFullParts(datetime barTimeUtc, int &nyDayKey, int &nyMod, int &nyDow, int &nySessCode)
{
   int offsetSec = IsUsDstUtc(barTimeUtc) ? (-4 * 3600) : (-5 * 3600);
   MqlDateTime ny;
   TimeToStruct(barTimeUtc + offsetSec, ny);
   nyDayKey = ny.year * 10000 + ny.mon * 100 + ny.day;
   nyMod    = ny.hour * 60 + ny.min;
   nyDow    = ny.day_of_week; // 0=Sun, 1=Mon(T2)..5=Fri(T6), 6=Sat

   if(nyMod >= 510 && nyMod < 660)      nySessCode = 3; // NY AM 08:30-11:00
   else if(nyMod >= 120 && nyMod < 300) nySessCode = 2; // London 02:00-05:00
   else if(nyMod >= 810 && nyMod < 960) nySessCode = 4; // NY PM 13:30-16:00
   else if(nyMod >= 1200)               nySessCode = 1; // Asia 20:00-00:00
   else                                 nySessCode = 0; // Off
}

string SessionName(int code)
{
   switch(code)
   {
      case 1: return "Asia";
      case 2: return "London";
      case 3: return "NY AM";
      case 4: return "NY PM";
      default: return "Off";
   }
}

string WeekdayNameVN(int nyDow)
{
   switch(nyDow)
   {
      case 0: return "T2(SunNY)";
      case 1: return "T2";
      case 2: return "T3";
      case 3: return "T4";
      case 4: return "T5";
      case 5: return "T6";
      default: return "T6(Sat)";
   }
}

bool IsRolloverWindow()
{
   if(!InpAvoidRollover || InpParityCheckMode) return false;
   int dk = 0, mod = 0, dow = 0, sc = 0;
   datetime nowUtc = MQLInfoInteger(MQL_TESTER) ? (TimeCurrent() - GetBrokerGmtOffsetSec()) : TimeGMT();
   GetNyFullParts(nowUtc, dk, mod, dow, sc);
   return (mod >= 1010 && mod <= 1090); // 16:50 - 18:10 NY
}

//+------------------------------------------------------------------+
//| Image 2 Filters: Session / Weekday (T2-T6) / BUY-SELL            |
//+------------------------------------------------------------------+
bool IsImage2FilterAllowed(int sessCode, int nyDow, bool isBull)
{
   bool okAsia   = InpAllowSession_Asia   && (!InpUseReportFilterPreset || PRESET_SESS_ASIA);
   bool okLondon = InpAllowSession_London && (!InpUseReportFilterPreset || PRESET_SESS_LONDON);
   bool okNyAm   = InpAllowSession_NyAm   && (!InpUseReportFilterPreset || PRESET_SESS_NYAM);
   bool okNyPm   = InpAllowSession_NyPm   && (!InpUseReportFilterPreset || PRESET_SESS_NYPM);
   bool okOff    = InpAllowSession_Off    && (!InpUseReportFilterPreset || PRESET_SESS_OFF);

   if(InpEnableSessionFilter)
   {
      if(sessCode == 1 && !okAsia)   return false;
      if(sessCode == 2 && !okLondon) return false;
      if(sessCode == 3 && !okNyAm)   return false;
      if(sessCode == 4 && !okNyPm)   return false;
      if(sessCode == 0 && !okOff)    return false;
   }

   bool okT2 = InpAllowMon_T2 && (!InpUseReportFilterPreset || PRESET_WD_T2);
   bool okT3 = InpAllowTue_T3 && (!InpUseReportFilterPreset || PRESET_WD_T3);
   bool okT4 = InpAllowWed_T4 && (!InpUseReportFilterPreset || PRESET_WD_T4);
   bool okT5 = InpAllowThu_T5 && (!InpUseReportFilterPreset || PRESET_WD_T5);
   bool okT6 = InpAllowFri_T6 && (!InpUseReportFilterPreset || PRESET_WD_T6);

   if(InpEnableWeekdayFilter)
   {
      if((nyDow == 1 || nyDow == 0) && !okT2) return false;
      if(nyDow == 2 && !okT3) return false;
      if(nyDow == 3 && !okT4) return false;
      if(nyDow == 4 && !okT5) return false;
      if((nyDow == 5 || nyDow == 6) && !okT6) return false;
   }

   bool okBuy  = InpAllowBuy  && (!InpUseReportFilterPreset || PRESET_ALLOW_BUY);
   bool okSell = InpAllowSell && (!InpUseReportFilterPreset || PRESET_ALLOW_SELL);
   if(isBull && !okBuy)   return false;
   if(!isBull && !okSell) return false;

   return true;
}

//+------------------------------------------------------------------+
//| Helper: Custom Capital Allocation & Volume Normalization (3C)    |
//+------------------------------------------------------------------+
double GetEffectiveCapitalUSD()
{
   double baseAcc = (InpBaseCapitalSrc == CAP_BALANCE)
                    ? AccountInfoDouble(ACCOUNT_BALANCE)
                    : AccountInfoDouble(ACCOUNT_EQUITY);
   if(!InpUseCustomCapital) return MathMax(1.0, baseAcc);

   double alloc = baseAcc;
   if(InpCustomCapMode == ALLOC_FIXED_USD)
      alloc = InpAllocatedCapUSD;
   else
      alloc = baseAcc * (InpAllocatedCapPct / 100.0);

   if(InpMaxAllocatedUSD > 0.0 && alloc > InpMaxAllocatedUSD)
      alloc = InpMaxAllocatedUSD;

   // Clamp to real account base so bot never oversizes if account equity drops
   if(baseAcc > 0.0 && alloc > baseAcc) alloc = baseAcc;
   return MathMax(1.0, alloc);
}

double NormalizeVolume(string sym, double vol)
{
   double minVol  = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   double maxVol  = SymbolInfoDouble(sym, SYMBOL_VOLUME_MAX);
   double stepVol = SymbolInfoDouble(sym, SYMBOL_VOLUME_STEP);
   if(stepVol <= 0.0) stepVol = 0.01;
   double steps = MathFloor(vol / stepVol + 1e-9);
   double norm  = NormalizeDouble(steps * stepVol, 8);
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
      return NormalizeVolume(_Symbol, SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN));
   double lossPerLot = (slDist / tickSize) * tickVal;
   if(lossPerLot <= 0.0) return 0.0;
   double rawLot = riskUsd / lossPerLot;
   double lot = NormalizeVolume(_Symbol, rawLot);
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

//+------------------------------------------------------------------+
//| Helper: Prop-Firm DD Guards + Loss Streak Guard                  |
//+------------------------------------------------------------------+
void UpdateEquityMetrics(double &curDailyDd, double &curTotalDd)
{
   datetime nowUtc = MQLInfoInteger(MQL_TESTER) ? (TimeCurrent() - GetBrokerGmtOffsetSec()) : TimeGMT();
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

bool IsPropGuardBlocked(string &reasonOut)
{
   reasonOut = "OK";
   if(InpParityCheckMode) return false;

   double dDd = 0.0, tDd = 0.0;
   UpdateEquityMetrics(dDd, tDd);

   if(InpEnableDailyGuard && dDd >= InpMaxDailyLossPct)
   {
      reasonOut = StringFormat("DAILY_DD %.2f%%", dDd);
      return true;
   }
   if(InpEnableTotalDdGuard && tDd >= InpMaxTotalDdPct)
   {
      reasonOut = StringFormat("TOTAL_DD %.2f%%", tDd);
      return true;
   }

   if(InpEnableLossStreak && InpMaxLossStreak > 0)
   {
      datetime nowUtc = MQLInfoInteger(MQL_TESTER) ? (TimeCurrent() - GetBrokerGmtOffsetSec()) : TimeGMT();
      if(g_StreakPausedUntil > 0)
      {
         if(nowUtc < g_StreakPausedUntil)
         {
            reasonOut = StringFormat("STREAK(%d) PAUSED", g_CurLossStreak);
            return true;
         }
         else
         {
            g_StreakPausedUntil = 0;
            g_CurLossStreak     = 0;
         }
      }
   }
   return false;
}

//+------------------------------------------------------------------+
//| Helper: Multi-Bot Portfolio Risk Guard (Account-Scoped, 5C)      |
//+------------------------------------------------------------------+
bool IsPortfolioGuardBlocked(int dirNum, datetime barTime, double newTradeRiskUsd, string &reasonOut)
{
   if(!InpEnablePortfolioGuard || InpParityCheckMode) return false;

   int    totalOpenSym = 0;
   double openRiskUsd  = 0.0;
   double tickVal      = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize     = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double accEq        = MathMax(1.0, AccountInfoDouble(ACCOUNT_EQUITY));

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!g_Pos.SelectByIndex(i)) continue;
      if(g_Pos.Symbol() != _Symbol) continue;
      totalOpenSym++;
      double sl = g_Pos.StopLoss();
      double op = g_Pos.PriceOpen();
      if(sl > 0.0 && tickVal > 0.0 && tickSize > 0.0)
      {
         bool isB = (g_Pos.PositionType() == POSITION_TYPE_BUY);
         double riskDist = isB ? MathMax(0.0, op - sl) : MathMax(0.0, sl - op);
         openRiskUsd += (riskDist / tickSize) * tickVal * g_Pos.Volume();
      }
   }

   if(InpPortfolioMaxTradesSym > 0 && totalOpenSym >= InpPortfolioMaxTradesSym)
   {
      reasonOut = StringFormat("PORT_MAX_T(%d)", totalOpenSym);
      return true;
   }

   double projRiskPct = ((openRiskUsd + newTradeRiskUsd) / accEq) * 100.0;
   if(InpPortfolioMaxRiskPct > 0.0 && projRiskPct > InpPortfolioMaxRiskPct)
   {
      reasonOut = StringFormat("PORT_RISK(%.2f%%)", projRiskPct);
      return true;
   }

   if(InpPortfolioBlockSameBar)
   {
      string gvKey = StringFormat("APX_%I64d_%s_%s_BAR_%d", AccountInfoInteger(ACCOUNT_LOGIN), InpPortfolioGroupTag, _Symbol, dirNum);
      if(GlobalVariableCheck(gvKey) && (long)GlobalVariableGet(gvKey) == (long)barTime)
      {
         reasonOut = "PORT_SAME_BAR";
         return true;
      }
   }
   return false;
}

void MarkPortfolioBarEntry(int dirNum, datetime barTime)
{
   if(!InpEnablePortfolioGuard || !InpPortfolioBlockSameBar || InpParityCheckMode) return;
   string gvKey = StringFormat("APX_%I64d_%s_%s_BAR_%d", AccountInfoInteger(ACCOUNT_LOGIN), InpPortfolioGroupTag, _Symbol, dirNum);
   GlobalVariableSet(gvKey, (double)barTime);
}

//+------------------------------------------------------------------+
//| Helper: Parity CSV Trade-Log Diff Exporter                       |
//+------------------------------------------------------------------+
void AppendParityCsv(int seq, datetime barTimeUtc, double barOpen, string dirStr, string setupTag,
                     double sigBid, double fillPrice, double origSl, double tp1, double tp,
                     double ind1, double ind2, string exitReason)
{
   if(!InpExportParityCsv) return;
   bool exists = FileIsExist(BOT_PARITY_CSV_NAME);
   int h = FileOpen(BOT_PARITY_CSV_NAME, FILE_READ | FILE_WRITE | FILE_CSV | FILE_ANSI, ',');
   if(h == INVALID_HANDLE) return;
   if(!exists)
   {
      FileWrite(h, "TradeSeq", "BarTimeGMT", "BarOpen", "Direction", "SetupID",
                "SignalBid", "FillPrice", "OrigSL", "TP1", "TP", "IndVal1", "IndVal2", "ExitReason");
   }
   else
   {
      FileSeek(h, 0, SEEK_END);
   }
   FileWrite(h, seq, TimeToString(barTimeUtc, TIME_DATE | TIME_MINUTES),
             DoubleToString(barOpen, _Digits), dirStr, setupTag,
             DoubleToString(sigBid, _Digits), DoubleToString(fillPrice, _Digits),
             DoubleToString(origSl, _Digits), DoubleToString(tp1, _Digits), DoubleToString(tp, _Digits),
             DoubleToString(ind1, 5), DoubleToString(ind2, 5), exitReason);
   FileClose(h);
}

//+------------------------------------------------------------------+
//| Position Count & Partial Tracking                                |
//+------------------------------------------------------------------+
int CountOpenByMagic(int setupIdFilter = 0)
{
   int cnt = 0;
   string prefix = (setupIdFilter > 0) ? StringFormat("S%02d:", setupIdFilter) : "";
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!g_Pos.SelectByIndex(i)) continue;
      if(g_Pos.Symbol() != _Symbol || g_Pos.Magic() != InpMagicNumber) continue;
      if(setupIdFilter > 0 && StringFind(g_Pos.Comment(), prefix) != 0) continue;
      cnt++;
   }
   return cnt;
}

bool IsTicketPartialDone(ulong ticket)
{
   int sz = ArraySize(g_ManagedTickets);
   for(int i = 0; i < sz; i++) if(g_ManagedTickets[i] == ticket) return true;
   return false;
}

void MarkTicketPartialDone(ulong ticket)
{
   if(IsTicketPartialDone(ticket)) return;
   int sz = ArraySize(g_ManagedTickets);
   if(sz > 200) { ArrayRemove(g_ManagedTickets, 0, 100); sz = ArraySize(g_ManagedTickets); }
   ArrayResize(g_ManagedTickets, sz + 1);
   g_ManagedTickets[sz] = ticket;
}

//+------------------------------------------------------------------+
//| Active Position Management: Partial 50% TP1 + MinLot Fallback BE |
//+------------------------------------------------------------------+
void ManageOpenPositions(bool barBoundaryMode)
{
   if(InpExitMode == EXIT_FULL_TPSL) return;
   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double stopsDist = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   double minVol = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double beBuf  = barBoundaryMode ? 0.0 : (InpBeBufferPoints * _Point);

   double prevHigh = 0.0, prevLow = 0.0;
   if(barBoundaryMode)
   {
      prevHigh = iHigh(_Symbol, _Period, 1);
      prevLow  = iLow(_Symbol, _Period, 1);
   }

   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      if(!g_Pos.SelectByIndex(i)) continue;
      if(g_Pos.Symbol() != _Symbol || g_Pos.Magic() != InpMagicNumber) continue;

      ulong ticket = g_Pos.Ticket();
      if(IsTicketPartialDone(ticket)) continue;

      double entry = g_Pos.PriceOpen();
      double sl    = g_Pos.StopLoss();
      double tp    = g_Pos.TakeProfit();
      double vol   = g_Pos.Volume();
      if(tp <= 0.0 || entry <= 0.0) continue;

      bool   isBuy  = (g_Pos.PositionType() == POSITION_TYPE_BUY);
      double midTp1 = (entry + tp) * 0.5;
      bool   hitTp1 = false;
      if(barBoundaryMode)
         hitTp1 = isBuy ? (prevHigh >= midTp1) : (prevLow <= midTp1);
      else
         hitTp1 = isBuy ? (bid >= midTp1) : (ask <= midTp1);

      if(!hitTp1) continue;

      // Step 1: Partial 50% Close with MinLot Fallback -> Auto BE
      if(InpExitMode == EXIT_PARTIAL_50)
      {
         double halfVol = NormalizeVolume(_Symbol, vol * 0.5);
         double remVol  = NormalizeVolume(_Symbol, vol - halfVol);
         if(halfVol >= minVol && remVol >= minVol)
         {
            g_Trade.PositionClosePartial(ticket, halfVol);
         }
      }

      // Step 2: Trail SL to Breakeven
      double newSl = NormalizeDouble(isBuy ? (entry + beBuf) : (entry - beBuf), _Digits);
      bool   needMod = isBuy ? (sl < newSl - _Point && (bid - newSl) > stopsDist)
                             : ((sl == 0.0 || sl > newSl + _Point) && (newSl - ask) > stopsDist);
      if(needMod)
      {
         g_Trade.PositionModify(ticket, newSl, tp);
      }
      MarkTicketPartialDone(ticket);
   }
}

//+------------------------------------------------------------------+
//| Safe Order Execution (Normalize + StopsLevel + OrderCheck)       |
//+------------------------------------------------------------------+
bool ExecuteSignal(const SSignalOut &sig, datetime barServerTime)
{
   if(!sig.valid || !IsSetupEnabled(sig.setupId)) return false;

   // Image 2 Filters (Sessions, Weekdays T2-T6, BUY/SELL)
   if(!IsImage2FilterAllowed(sig.nySessCode, sig.nyDow, sig.isBull)) return false;

   string guardReason = "";
   if(IsPropGuardBlocked(guardReason) || IsRolloverWindow()) return false;

   double bid = SymbolInfoDouble(_Symbol, SYMBOL_BID);
   double ask = SymbolInfoDouble(_Symbol, SYMBOL_ASK);
   double curSpreadUnits = (ask - bid) / MathMax(1e-8, g_UnitSize);
   if(!InpParityCheckMode && InpEnableSpreadFlt && InpMaxSpreadUnits > 0.0 && curSpreadUnits > InpMaxSpreadUnits)
      return false;

   if(CountOpenByMagic(sig.setupId) >= 1) return false;
   if(CountOpenByMagic(0) >= InpMaxOpenTrades) return false;
   if(g_BarCounter - g_LastBarBySetup[sig.setupId] < 4) return false;

   int dirNum = sig.isBull ? 1 : -1;
   if(InpAntiOverlapBars > 0 && dirNum == g_LastTradeDir && (g_BarCounter - g_LastTradeBarId) <= InpAntiOverlapBars)
      return false;

   double price = NormalizeDouble(sig.isBull ? ask : bid, _Digits);
   double sl    = NormalizeDouble(sig.slPrice, _Digits);
   double risk  = MathAbs(price - sl);
   double stopsDist = (double)SymbolInfoInteger(_Symbol, SYMBOL_TRADE_STOPS_LEVEL) * _Point;
   if(risk <= stopsDist + _Point * 5.0) return false;
   if(sig.isBull && sl >= price) return false;
   if(!sig.isBull && sl <= price) return false;

   double tp  = NormalizeDouble(sig.isBull ? (price + risk * InpTargetRR) : (price - risk * InpTargetRR), _Digits);
   double tp1 = NormalizeDouble((price + tp) * 0.5, _Digits);
   double lot = CalcRiskLot(price, sl);
   if(lot <= 0.0) return false;

   // Portfolio Guard Check (Multi-Bot Same Account)
   double tickVal  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   double newRiskUsd = (tickSize > 0.0 && tickVal > 0.0) ? ((risk / tickSize) * tickVal * lot) : 0.0;
   string portReason = "";
   if(IsPortfolioGuardBlocked(dirNum, barServerTime, newRiskUsd, portReason)) return false;

   // Pre-flight OrderCheck
   MqlTradeRequest req;
   MqlTradeCheckResult chk;
   ZeroMemory(req);
   ZeroMemory(chk);
   req.action    = TRADE_ACTION_DEAL;
   req.symbol    = _Symbol;
   req.volume    = lot;
   req.type      = sig.isBull ? ORDER_TYPE_BUY : ORDER_TYPE_SELL;
   req.price     = price;
   req.sl        = sl;
   req.tp        = tp;
   req.deviation = InpSlippagePoints;
   req.magic     = InpMagicNumber;
   req.comment   = StringFormat("S%02d:%s", sig.setupId, sig.setupName);

   if(!OrderCheck(req, chk))
   {
      PrintFormat("[%s] OrderCheck failed for %s: retcode=%u (%s)", BOT_TITLE_STR, req.comment, chk.retcode, chk.comment);
      return false;
   }

   bool ok = sig.isBull ? g_Trade.Buy(lot, _Symbol, price, sl, tp, req.comment)
                        : g_Trade.Sell(lot, _Symbol, price, sl, tp, req.comment);
   if(ok && (g_Trade.ResultRetcode() == TRADE_RETCODE_DONE || g_Trade.ResultRetcode() == TRADE_RETCODE_PLACED))
   {
      g_LastBarBySetup[sig.setupId] = g_BarCounter;
      g_LastTradeDir   = dirNum;
      g_LastTradeBarId = g_BarCounter;
      MarkPortfolioBarEntry(dirNum, barServerTime);

      g_ParityTradeSeq++;
      double fillPx = (g_Trade.ResultPrice() > 0.0) ? g_Trade.ResultPrice() : price;
      AppendParityCsv(g_ParityTradeSeq, sig.barTimeUtc, sig.barOpen,
                      sig.isBull ? "BUY" : "SELL", req.comment,
                      sig.entryRef, fillPx, sl, tp1, tp,
                      sig.wilderAtr, sig.avgBody, "ENTRY");
      return true;
   }
   return false;
}

//+------------------------------------------------------------------+
//| OnTradeTransaction: Track Loss Streak, Bot PnL & Parity Exit CSV |
//+------------------------------------------------------------------+
void OnTradeTransaction(const MqlTradeTransaction &trans,
                        const MqlTradeRequest &request,
                        const MqlTradeResult &result)
{
   if(trans.type != TRADE_TRANSACTION_DEAL_ADD) return;
   if(trans.deal == 0) return;
   if(!HistoryDealSelect(trans.deal)) return;
   if(HistoryDealGetString(trans.deal, DEAL_SYMBOL) != _Symbol) return;
   if((ulong)HistoryDealGetInteger(trans.deal, DEAL_MAGIC) != InpMagicNumber) return;

   long entryType = HistoryDealGetInteger(trans.deal, DEAL_ENTRY);
   if(entryType != DEAL_ENTRY_OUT && entryType != DEAL_ENTRY_INOUT) return;

   double profit = HistoryDealGetDouble(trans.deal, DEAL_PROFIT);
   double comm   = HistoryDealGetDouble(trans.deal, DEAL_COMMISSION);
   double swap   = HistoryDealGetDouble(trans.deal, DEAL_SWAP);
   double netPnl = profit + comm + swap;
   g_BotRealizedPnl += netPnl;

   if(netPnl < -0.01)
   {
      g_CurLossStreak++;
      if(InpEnableLossStreak && InpMaxLossStreak > 0 && g_CurLossStreak >= InpMaxLossStreak)
      {
         datetime nowUtc = MQLInfoInteger(MQL_TESTER) ? (TimeCurrent() - GetBrokerGmtOffsetSec()) : TimeGMT();
         if(InpStreakPauseHrs > 0)
            g_StreakPausedUntil = nowUtc + InpStreakPauseHrs * 3600;
         else
         {
            MqlDateTime dt;
            TimeToStruct(nowUtc, dt);
            dt.hour = 23; dt.min = 59; dt.sec = 59;
            g_StreakPausedUntil = StructToTime(dt) + 1;
         }
      }
   }
   else if(netPnl >= 0.0)
   {
      g_CurLossStreak = 0;
   }

   if(InpExportParityCsv)
   {
      long dReason = HistoryDealGetInteger(trans.deal, DEAL_REASON);
      string rStr = "CLOSE";
      if(dReason == DEAL_REASON_TP)          rStr = "TP";
      else if(dReason == DEAL_REASON_SL)     rStr = (netPnl >= -0.01) ? "BE" : "SL";
      else if(dReason == DEAL_REASON_EXPERT) rStr = "PARTIAL_OR_EA";

      datetime dTimeUtc = (datetime)HistoryDealGetInteger(trans.deal, DEAL_TIME) - GetBrokerGmtOffsetSec();
      double   dPrice   = HistoryDealGetDouble(trans.deal, DEAL_PRICE);
      string   dCmt     = HistoryDealGetString(trans.deal, DEAL_COMMENT);
      AppendParityCsv(g_ParityTradeSeq, dTimeUtc, 0.0, "EXIT", dCmt,
                      dPrice, dPrice, 0.0, 0.0, 0.0, g_WilderAtr, netPnl, rStr);
   }
}

//+------------------------------------------------------------------+
//| Helper: Structural SL Builder & Zones/MSNR                       |
//+------------------------------------------------------------------+
double BuildSafeSl(bool isBull, double entryP, double candleExt, double swingExt, bool hasSwing, double a)
{
   double anchor = candleExt;
   if(hasSwing)
   {
      double dist = isBull ? (entryP - swingExt) : (swingExt - entryP);
      if(dist > 0.0 && dist <= a * 2.4)
         anchor = isBull ? MathMin(candleExt, swingExt) : MathMax(candleExt, swingExt);
   }
   double slP = isBull ? (anchor - a * InpSlPadAtr) : (anchor + a * InpSlPadAtr);
   double floorD = a * InpMinSlAtr;
   if(isBull && (entryP - slP) < floorD) slP = entryP - floorD;
   if(!isBull && (slP - entryP) < floorD) slP = entryP + floorD;
   return slP;
}

void AddMsnrLevel(double price, int barId, int kind, bool isMajor, double curClose, double curHigh, double curLow, double a)
{
   if(MathAbs(price - curClose) <= _Point) return;
   bool isSup = (price < curClose);
   double tol = a * 0.24;
   int sz = ArraySize(g_Msnr);
   for(int k = 0; k < sz; k++)
   {
      if(g_Msnr[k].isSup == isSup && MathAbs(g_Msnr[k].price - price) <= tol)
      {
         if(isMajor) g_Msnr[k].isMajor = true;
         if(kind == 1) g_Msnr[k].kind = 1;
         return;
      }
   }
   if(sz >= 45) { ArrayRemove(g_Msnr, 0, 1); sz--; }
   ArrayResize(g_Msnr, sz + 1);
   double armD = a * (kind == 2 ? 0.45 : 0.15);
   g_Msnr[sz].price       = price;
   g_Msnr[sz].fromBar     = barId;
   g_Msnr[sz].isSup       = isSup;
   g_Msnr[sz].kind        = kind;
   g_Msnr[sz].isMajor     = isMajor;
   g_Msnr[sz].touches     = 0;
   g_Msnr[sz].armed       = isSup ? (curLow > price + armD) : (curHigh < price - armD);
   g_Msnr[sz].usedQmlBody = false;
}

void AddZone(int kind, bool isBull, int fromBar, double top, double bot, bool isSb)
{
   int sz = ArraySize(g_Zones);
   if(sz >= 48) { ArrayRemove(g_Zones, 0, 1); sz--; }
   ArrayResize(g_Zones, sz + 1);
   g_Zones[sz].kind      = kind;
   g_Zones[sz].isBull    = isBull;
   g_Zones[sz].fromBar   = fromBar;
   g_Zones[sz].top       = top;
   g_Zones[sz].bot       = bot;
   g_Zones[sz].ce        = (top + bot) * 0.5;
   g_Zones[sz].isSb      = isSb;
   g_Zones[sz].usedSb    = false;
   g_Zones[sz].usedPin   = false;
   g_Zones[sz].usedCe50  = false;
   g_Zones[sz].usedTrade = false;
}

//+------------------------------------------------------------------+
//| Process One Closed Bar (shift >= 1, chronological, Wilder RMA)   |
//+------------------------------------------------------------------+
void ProcessClosedBar(int shift, bool allowTrade)
{
   MqlRates rates[];
   int need = MathMax(InpPivotLen * 2 + 12, 30);
   ArraySetAsSeries(rates, true);
   if(CopyRates(_Symbol, _Period, shift, need, rates) < need) return;

   g_BarCounter++;
   int iBar = g_BarCounter;

   double o0 = rates[0].open, h0 = rates[0].high, l0 = rates[0].low, c0 = rates[0].close;
   double o1 = rates[1].open, h1 = rates[1].high, l1 = rates[1].low, c1 = rates[1].close;
   double h2 = rates[2].high, l2 = rates[2].low;

   // Wilder's RMA ATR(14) matching Python calc_rma(tr, 14) 1:1
   double tr = MathMax(h0 - l0, MathMax(MathAbs(h0 - c1), MathAbs(l0 - c1)));
   if(!g_AtrInit)
   {
      g_WilderAtr = tr;
      g_AtrInit   = true;
   }
   else
   {
      g_WilderAtr = (g_WilderAtr * 13.0 + tr) / 14.0;
   }
   double a = (g_WilderAtr > 0.0) ? g_WilderAtr : MathMax(_Point, h0 - l0);

   // Avg body (14-bar SMA)
   double sumB = 0.0;
   for(int k = 0; k < 14; k++) sumB += MathAbs(rates[k].close - rates[k].open);
   double avgB = MathMax(_Point, sumB / 14.0);
   g_LastAvgBody = avgB;

   double body   = MathAbs(c0 - o0);
   double rng    = MathMax(_Point, h0 - l0);
   double uw     = h0 - MathMax(o0, c0);
   double lw     = MathMin(o0, c0) - l0;
   bool   isB    = (c0 >= o0);
   bool   isDisp = (body >= avgB * InpDispMult) && (body / rng >= 0.55);

   // Sensitivity calibration
   int    sweepWin   = (InpSensitivity == SENS_STRICT) ? 14 : (InpSensitivity == SENS_SENSITIVE ? 28 : 20);
   int    obScan     = (InpSensitivity == SENS_STRICT) ? 8  : (InpSensitivity == SENS_SENSITIVE ? 15 : 12);
   double qmlWave    = (InpSensitivity == SENS_STRICT) ? 0.65 : (InpSensitivity == SENS_SENSITIVE ? 0.35 : 0.50);
   int    qmlFvgWin  = (InpSensitivity == SENS_STRICT) ? 10 : (InpSensitivity == SENS_SENSITIVE ? 18 : 14);
   double swapBody   = (InpSensitivity == SENS_STRICT) ? 0.58 : (InpSensitivity == SENS_SENSITIVE ? 0.40 : 0.48);
   double tolMul     = (InpSensitivity == SENS_STRICT) ? 0.85 : (InpSensitivity == SENS_SENSITIVE ? 1.35 : 1.10);
   bool   allowLocal = (InpSensitivity != SENS_STRICT);
   double dblWick    = (InpSensitivity == SENS_STRICT) ? 0.36 : (InpSensitivity == SENS_SENSITIVE ? 0.24 : 0.30);

   // Exact NY Clock & Session via UTC/GMT
   datetime barUtc = rates[0].time - GetBrokerGmtOffsetSec();
   int nyDay = 0, nyMod = 0, nyDow = 0, nySess = 0;
   GetNyFullParts(barUtc, nyDay, nyMod, nyDow, nySess);
   bool inSb = ((nyMod >= 180 && nyMod < 240) || (nyMod >= 600 && nyMod < 660) || (nyMod >= 840 && nyMod < 900));

   if(nyDay != g_CurNyDay)
   {
      if(g_CurNyDay != -1 && g_CurDayHi > -1e17)
      {
         g_Pdh = g_CurDayHi; g_Pdl = g_CurDayLo; g_HasPd = true;
         AddMsnrLevel(c1, iBar - 1, 2, true, c0, h0, l0, a);
      }
      g_CurNyDay = nyDay; g_CurDayHi = h0; g_CurDayLo = l0;
      g_MidnightOpen = o0; g_HasMOpen = true;
   }
   else
   {
      if(h0 > g_CurDayHi) g_CurDayHi = h0;
      if(l0 < g_CurDayLo) g_CurDayLo = l0;
   }

   SSignalOut sigs[];
   int sigCount = 0;

   // Confirmed Swing Pivot detection at offset InpPivotLen
   int pIdx = InpPivotLen;
   double tH = rates[pIdx].high, tL = rates[pIdx].low;
   bool isPh = true, isPl = true;
   for(int k = 0; k <= InpPivotLen * 2; k++)
   {
      if(k == pIdx) continue;
      if(rates[k].high > tH) isPh = false;
      if(rates[k].low  < tL) isPl = false;
      if(!isPh && !isPl) break;
   }
   if(isPh)
   {
      double avR = MathMax(rates[pIdx].close, MathMax(rates[pIdx - 1].close, rates[pIdx + 1].close));
      if(rates[pIdx].close > rates[pIdx].open && rates[pIdx - 1].close < rates[pIdx - 1].open)
         avR = rates[pIdx].close;
      else if(rates[pIdx + 1].close > rates[pIdx + 1].open && rates[pIdx].close < rates[pIdx].open)
         avR = rates[pIdx + 1].close;

      double bHi = MathMax(rates[pIdx].open, rates[pIdx].close);
      if(g_HasPh) { g_HasPrevPh = true; g_PrevPhPrice = g_PhPrice; }
      g_HasPh = true; g_PhBroken = false; g_PhBar = iBar - pIdx; g_PhPrice = tH;
      g_PhObTop = rates[pIdx].high; g_PhObBot = MathMin(rates[pIdx].open, rates[pIdx].close);
      int sh = ArraySize(g_SwingsH);
      if(sh >= 18) { ArrayRemove(g_SwingsH, 0, 1); sh--; }
      ArrayResize(g_SwingsH, sh + 1); g_SwingsH[sh].barId = iBar - pIdx; g_SwingsH[sh].price = tH;
      AddMsnrLevel(avR, iBar - pIdx, 0, false, c0, h0, l0, a);
      if(g_HasS1 && g_S1Hi) { if(tH > g_S1Px) { g_S1Px = tH; g_S1Body = MathMax(g_S1Body, bHi); g_S1Bar = iBar - pIdx; } }
      else { g_HasS3 = g_HasS2; g_S3Hi = g_S2Hi; g_S3Px = g_S2Px; g_S3Bar = g_S2Bar;
             g_HasS2 = g_HasS1; g_S2Hi = g_S1Hi; g_S2Px = g_S1Px; g_S2Bar = g_S1Bar;
             g_HasS1 = true; g_S1Hi = true; g_S1Px = tH; g_S1Body = bHi; g_S1Bar = iBar - pIdx; }
   }
   if(isPl)
   {
      double avS = MathMin(rates[pIdx].close, MathMin(rates[pIdx - 1].close, rates[pIdx + 1].close));
      if(rates[pIdx].close < rates[pIdx].open && rates[pIdx - 1].close > rates[pIdx - 1].open)
         avS = rates[pIdx].close;
      else if(rates[pIdx + 1].close < rates[pIdx + 1].open && rates[pIdx].close > rates[pIdx].open)
         avS = rates[pIdx + 1].close;

      double bLo = MathMin(rates[pIdx].open, rates[pIdx].close);
      if(g_HasPl) { g_HasPrevPl = true; g_PrevPlPrice = g_PlPrice; }
      g_HasPl = true; g_PlBroken = false; g_PlBar = iBar - pIdx; g_PlPrice = tL;
      g_PlObTop = MathMax(rates[pIdx].open, rates[pIdx].close); g_PlObBot = rates[pIdx].low;
      int sls = ArraySize(g_SwingsL);
      if(sls >= 18) { ArrayRemove(g_SwingsL, 0, 1); sls--; }
      ArrayResize(g_SwingsL, sls + 1); g_SwingsL[sls].barId = iBar - pIdx; g_SwingsL[sls].price = tL;
      AddMsnrLevel(avS, iBar - pIdx, 0, false, c0, h0, l0, a);
      if(g_HasS1 && !g_S1Hi) { if(tL < g_S1Px) { g_S1Px = tL; g_S1Body = MathMin(g_S1Body, bLo); g_S1Bar = iBar - pIdx; } }
      else { g_HasS3 = g_HasS2; g_S3Hi = g_S2Hi; g_S3Px = g_S2Px; g_S3Bar = g_S2Bar;
             g_HasS2 = g_HasS1; g_S2Hi = g_S1Hi; g_S2Px = g_S1Px; g_S2Bar = g_S1Bar;
             g_HasS1 = true; g_S1Hi = false; g_S1Px = tL; g_S1Body = bLo; g_S1Bar = iBar - pIdx; }
   }

   #define PUSH_SIG(isBullVal, sId, cExtVal, swVal, hasSwVal) \
   if(allowTrade && IsSetupEnabled(sId)) { \
      ArrayResize(sigs, sigCount + 1); \
      sigs[sigCount].valid      = true; \
      sigs[sigCount].isBull     = (isBullVal); \
      sigs[sigCount].setupId    = (sId); \
      sigs[sigCount].setupName  = SetupShortName(sId); \
      sigs[sigCount].entryRef   = c0; \
      sigs[sigCount].slPrice    = BuildSafeSl((isBullVal), c0, (cExtVal), (swVal), (hasSwVal), a); \
      sigs[sigCount].barTimeUtc = barUtc; \
      sigs[sigCount].barOpen    = o0; \
      sigs[sigCount].wilderAtr  = a; \
      sigs[sigCount].avgBody    = avgB; \
      sigs[sigCount].nySessCode = nySess; \
      sigs[sigCount].nyDow      = nyDow; \
      sigCount++; \
   }

   // ERL Sweeps + 14 TurtleSoup + 16 PD-Reclaim
   for(int k = ArraySize(g_SwingsH) - 1; k >= 0; k--)
   {
      if(iBar <= g_SwingsH[k].barId + 1) continue;
      if(h0 > g_SwingsH[k].price && c0 < g_SwingsH[k].price)
      {
         g_RecSwpDir = -1; g_RecSwpBar = iBar; g_RecSwpPx = h0;
         if(!isB || uw / rng >= 0.35) PUSH_SIG(false, 14, h0, g_PhPrice, g_HasPh);
         ArrayRemove(g_SwingsH, k, 1);
      }
      else if(c0 > g_SwingsH[k].price) ArrayRemove(g_SwingsH, k, 1);
   }
   for(int k = ArraySize(g_SwingsL) - 1; k >= 0; k--)
   {
      if(iBar <= g_SwingsL[k].barId + 1) continue;
      if(l0 < g_SwingsL[k].price && c0 > g_SwingsL[k].price)
      {
         g_RecSwpDir = 1; g_RecSwpBar = iBar; g_RecSwpPx = l0;
         if(isB || lw / rng >= 0.35) PUSH_SIG(true, 14, l0, g_PlPrice, g_HasPl);
         ArrayRemove(g_SwingsL, k, 1);
      }
      else if(c0 < g_SwingsL[k].price) ArrayRemove(g_SwingsL, k, 1);
   }
   if(g_HasPd && h0 > g_Pdh && c0 < g_Pdh && (iBar - g_RecSwpBar) > 3)
   {
      g_RecSwpDir = -1; g_RecSwpBar = iBar; g_RecSwpPx = h0;
      if(!isB || uw / rng >= 0.30) PUSH_SIG(false, 16, MathMax(h0, g_Pdh), g_PhPrice, g_HasPh);
   }
   if(g_HasPd && l0 < g_Pdl && c0 > g_Pdl && (iBar - g_RecSwpBar) > 3)
   {
      g_RecSwpDir = 1; g_RecSwpBar = iBar; g_RecSwpPx = l0;
      if(isB || lw / rng >= 0.30) PUSH_SIG(true, 16, MathMin(l0, g_Pdl), g_PlPrice, g_HasPl);
   }

   // 15 Swp+Eng
   double prevBody = MathAbs(c1 - o1);
   double prevRng  = MathMax(_Point, h1 - l1);
   double prevUw   = h1 - MathMax(o1, c1);
   double prevLw   = MathMin(o1, c1) - l1;
   bool isBearEng  = (!isB) && (c1 > o1) && (c0 <= o1) && (body >= prevBody * 0.95);
   bool isBullEng  = (isB)  && (c1 < o1) && (c0 >= o1) && (body >= prevBody * 0.95);
   if(g_RecSwpDir == 1 && (iBar - g_RecSwpBar) <= 3 && isBullEng)
      PUSH_SIG(true, 15, MathMin(l0, MathMin(l1, g_RecSwpPx)), g_PlPrice, g_HasPl);
   else if(g_RecSwpDir == -1 && (iBar - g_RecSwpBar) <= 3 && isBearEng)
      PUSH_SIG(false, 15, MathMax(h0, MathMax(h1, g_RecSwpPx)), g_PhPrice, g_HasPh);

   // BOS Family (01-10, 17, 18)
   if(g_HasBos)
   {
      int age = iBar - g_BosBar;
      if(age > 26) g_HasBos = false;
      else if(age >= 2)
      {
         bool isDoji     = (body / rng <= InpDojiMaxRatio) && (rng >= a * 0.24);
         bool isBearPin  = (rng >= a * 0.34) && (uw / rng >= InpPinWickMin);
         bool isBullPin  = (rng >= a * 0.34) && (lw / rng >= InpPinWickMin);
         bool prevInside = (h1 <= h2) && (l1 >= l2);
         bool isMaru     = (body / rng >= 0.70) && (body >= avgB * 1.12);
         bool isBearDbl  = (uw / rng >= dblWick) && (prevUw / prevRng >= dblWick) && (!isB || uw / rng >= 0.42);
         bool isBullDbl  = (lw / rng >= dblWick) && (prevLw / prevRng >= dblWick) && (isB || lw / rng >= 0.42);

         if(g_BosDir == -1)
         {
            if(l0 < g_BosLegLo) g_BosLegLo = l0;
            if(c0 > g_BosLegHi) g_HasBos = false;
            else
            {
               double retL = g_BosLegLo + MathMax(a * 0.32, (g_BosLvl - g_BosLegLo) * InpPullbackPct);
               if(h0 >= retL) { if(!g_BosPb) g_BosLegPhase = 1; g_BosPb = true; }
               if(g_BosLegPhase == 1 && !isB && c0 < c1) g_BosLegPhase = 2;
               else if(g_BosLegPhase == 2 && (h0 > h1 || isB)) g_BosLegPhase = 3;
               if(g_BosPb)
               {
                  double ce = MathMax(h0, h1);
                  if(!g_BosUsed[1] && isDoji) { g_BosUsed[1] = true; PUSH_SIG(false, 1, ce, g_PhPrice, g_HasPh); }
                  if(!g_BosUsed[2] && isBearPin) { g_BosUsed[2] = true; PUSH_SIG(false, 2, ce, g_PhPrice, g_HasPh); }
                  if(!g_BosUsed[3] && isBearEng) { g_BosUsed[3] = true; PUSH_SIG(false, 3, ce, g_PhPrice, g_HasPh); }
                  if(!g_BosUsed[5] && prevInside && !isB && c0 < l1) { g_BosUsed[5] = true; PUSH_SIG(false, 5, MathMax(h0, h2), g_PhPrice, g_HasPh); }
                  if(!g_BosUsed[6] && g_BosLegPhase == 3 && (!isB || uw / rng >= 0.35)) { g_BosUsed[6] = true; PUSH_SIG(false, 6, ce, g_PhPrice, g_HasPh); }
                  if(!g_BosUsed[7] && isBearDbl) { g_BosUsed[7] = true; PUSH_SIG(false, 7, ce, g_PhPrice, g_HasPh); }
                  if(!g_BosUsed[8] && isMaru && !isB && c0 < l1) { g_BosUsed[8] = true; PUSH_SIG(false, 8, ce, g_PhPrice, g_HasPh); }
                  if(!g_BosUsed[9] && g_BosHasOb && h0 >= g_BosObBot && c0 <= g_BosObTop && (!isB || uw / rng >= 0.32))
                  {
                     for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
                        if(!g_Zones[z].isBull && g_Zones[z].kind == 0 && g_Zones[z].top >= g_BosObBot - a * 0.4 && g_Zones[z].bot <= g_BosObTop + a * 0.4)
                        { g_BosUsed[9] = true; PUSH_SIG(false, 9, MathMax(h0, MathMax(g_BosObTop, g_Zones[z].top)), g_PhPrice, g_HasPh); break; }
                  }
                  if(!g_BosUsed[10] && g_HasMOpen && h0 >= g_MidnightOpen - a * 0.22 * tolMul && c0 <= g_MidnightOpen + a * 0.12 && (!isB || uw / rng >= 0.32))
                  { g_BosUsed[10] = true; PUSH_SIG(false, 10, MathMax(h0, g_MidnightOpen), g_PhPrice, g_HasPh); }
                  if(g_BosFromSwp)
                  {
                     if(!g_BosUsed[17] && isDoji) { g_BosUsed[17] = true; PUSH_SIG(false, 17, ce, g_PhPrice, g_HasPh); }
                     if(!g_BosUsed[18] && isBearPin) { g_BosUsed[18] = true; PUSH_SIG(false, 18, ce, g_PhPrice, g_HasPh); }
                  }
                  if(!g_BosUsed[4] && (!isB || uw / rng >= 0.35))
                  {
                     for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
                        if(!g_Zones[z].isBull && g_Zones[z].kind == 0 && h0 >= g_Zones[z].bot && c0 <= g_Zones[z].top)
                        { g_BosUsed[4] = true; PUSH_SIG(false, 4, MathMax(h0, g_Zones[z].top), g_PhPrice, g_HasPh); break; }
                  }
               }
            }
         }
         else
         {
            if(h0 > g_BosLegHi) g_BosLegHi = h0;
            if(c0 < g_BosLegLo) g_HasBos = false;
            else
            {
               double retL = g_BosLegHi - MathMax(a * 0.32, (g_BosLegHi - g_BosLvl) * InpPullbackPct);
               if(l0 <= retL) { if(!g_BosPb) g_BosLegPhase = 1; g_BosPb = true; }
               if(g_BosLegPhase == 1 && isB && c0 > c1) g_BosLegPhase = 2;
               else if(g_BosLegPhase == 2 && (l0 < l1 || !isB)) g_BosLegPhase = 3;
               if(g_BosPb)
               {
                  double ce = MathMin(l0, l1);
                  if(!g_BosUsed[1] && isDoji) { g_BosUsed[1] = true; PUSH_SIG(true, 1, ce, g_PlPrice, g_HasPl); }
                  if(!g_BosUsed[2] && isBullPin) { g_BosUsed[2] = true; PUSH_SIG(true, 2, ce, g_PlPrice, g_HasPl); }
                  if(!g_BosUsed[3] && isBullEng) { g_BosUsed[3] = true; PUSH_SIG(true, 3, ce, g_PlPrice, g_HasPl); }
                  if(!g_BosUsed[5] && prevInside && isB && c0 > h1) { g_BosUsed[5] = true; PUSH_SIG(true, 5, MathMin(l0, l2), g_PlPrice, g_HasPl); }
                  if(!g_BosUsed[6] && g_BosLegPhase == 3 && (isB || lw / rng >= 0.35)) { g_BosUsed[6] = true; PUSH_SIG(true, 6, ce, g_PlPrice, g_HasPl); }
                  if(!g_BosUsed[7] && isBullDbl) { g_BosUsed[7] = true; PUSH_SIG(true, 7, ce, g_PlPrice, g_HasPl); }
                  if(!g_BosUsed[8] && isMaru && isB && c0 > h1) { g_BosUsed[8] = true; PUSH_SIG(true, 8, ce, g_PlPrice, g_HasPl); }
                  if(!g_BosUsed[9] && g_BosHasOb && l0 <= g_BosObTop && c0 >= g_BosObBot && (isB || lw / rng >= 0.32))
                  {
                     for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
                        if(g_Zones[z].isBull && g_Zones[z].kind == 0 && g_Zones[z].top >= g_BosObBot - a * 0.4 && g_Zones[z].bot <= g_BosObTop + a * 0.4)
                        { g_BosUsed[9] = true; PUSH_SIG(true, 9, MathMin(l0, MathMin(g_BosObBot, g_Zones[z].bot)), g_PlPrice, g_HasPl); break; }
                  }
                  if(!g_BosUsed[10] && g_HasMOpen && l0 <= g_MidnightOpen + a * 0.22 * tolMul && c0 >= g_MidnightOpen - a * 0.12 && (isB || lw / rng >= 0.32))
                  { g_BosUsed[10] = true; PUSH_SIG(true, 10, MathMin(l0, g_MidnightOpen), g_PlPrice, g_HasPl); }
                  if(g_BosFromSwp)
                  {
                     if(!g_BosUsed[17] && isDoji) { g_BosUsed[17] = true; PUSH_SIG(true, 17, ce, g_PlPrice, g_HasPl); }
                     if(!g_BosUsed[18] && isBullPin) { g_BosUsed[18] = true; PUSH_SIG(true, 18, ce, g_PlPrice, g_HasPl); }
                  }
                  if(!g_BosUsed[4] && (isB || lw / rng >= 0.35))
                  {
                     for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
                        if(g_Zones[z].isBull && g_Zones[z].kind == 0 && l0 <= g_Zones[z].top && c0 >= g_Zones[z].bot)
                        { g_BosUsed[4] = true; PUSH_SIG(true, 4, MathMin(l0, g_Zones[z].bot), g_PlPrice, g_HasPl); break; }
                  }
               }
            }
         }
      }
   }

   // 11 M1-SwpFVG
   if(g_HasM1 && !g_M1Used)
   {
      if(iBar - g_M1ShiftBar > 20) g_HasM1 = false;
      else if(g_M1FvgBar > 0 && iBar > g_M1FvgBar)
      {
         if(g_M1Dir == 1)
         {
            if(c0 < g_M1Bot - a * 0.22) g_HasM1 = false;
            else if(l0 <= g_M1Top && c0 >= g_M1Bot && (isB || lw / rng >= 0.35)) { g_M1Used = true; PUSH_SIG(true, 11, MathMin(l0, g_M1Bot), g_PlPrice, g_HasPl); }
         }
         else
         {
            if(c0 > g_M1Top + a * 0.22) g_HasM1 = false;
            else if(h0 >= g_M1Bot && c0 <= g_M1Top && (!isB || uw / rng >= 0.35)) { g_M1Used = true; PUSH_SIG(false, 11, MathMax(h0, g_M1Top), g_PhPrice, g_HasPh); }
         }
      }
   }

   // 19 M2-PO3 (AMD)
   if(!g_HasAcc)
   {
      double rH = rates[0].high, rL = rates[0].low;
      for(int k = 1; k <= 5; k++) { if(rates[k].high > rH) rH = rates[k].high; if(rates[k].low < rL) rL = rates[k].low; }
      if((rH - rL) >= a * 0.45 && (rH - rL) <= a * 2.2) { g_HasAcc = true; g_AccHi = rH; g_AccLo = rL; g_AccEndBar = iBar; g_AccOutDir = 0; }
   }
   else
   {
      if(iBar - g_AccEndBar > 14 && g_AccOutDir == 0) g_HasAcc = false;
      else if(g_AccOutDir == 0)
      {
         if(l0 < g_AccLo - a * 0.12) { g_AccOutDir = -1; g_AccOutBar = iBar; }
         else if(h0 > g_AccHi + a * 0.12) { g_AccOutDir = 1; g_AccOutBar = iBar; }
         else { g_AccEndBar = iBar; if(h0 > g_AccHi) g_AccHi = h0; if(l0 < g_AccLo) g_AccLo = l0; if(g_AccHi - g_AccLo > a * 2.6) g_HasAcc = false; }
      }
      else
      {
         if(iBar - g_AccOutBar > 7) g_HasAcc = false;
         else if(g_AccOutDir == -1 && c0 > g_AccLo && isB) { g_HasPo3M = true; g_Po3MDir = 1; g_Po3MBar = iBar; g_HasAcc = false; }
         else if(g_AccOutDir == 1 && c0 < g_AccHi && !isB) { g_HasPo3M = true; g_Po3MDir = -1; g_Po3MBar = iBar; g_HasAcc = false; }
      }
   }
   if(g_HasPo3M && iBar - g_Po3MBar > 10) g_HasPo3M = false;
   if(g_HasPo3F && !g_Po3FUsed)
   {
      if(iBar - g_Po3FBar > 18) g_HasPo3F = false;
      else if(iBar > g_Po3FBar)
      {
         if(g_Po3FDir == 1)
         {
            if(c0 < g_Po3FBot - a * 0.25) g_HasPo3F = false;
            else if(l0 <= g_Po3FTop && c0 >= g_Po3FBot && (isB || lw / rng >= 0.35)) { g_Po3FUsed = true; PUSH_SIG(true, 19, MathMin(l0, g_Po3FBot), g_PlPrice, g_HasPl); }
         }
         else
         {
            if(c0 > g_Po3FTop + a * 0.25) g_HasPo3F = false;
            else if(h0 >= g_Po3FBot && c0 <= g_Po3FTop && (!isB || uw / rng >= 0.35)) { g_Po3FUsed = true; PUSH_SIG(false, 19, MathMax(h0, g_Po3FTop), g_PhPrice, g_HasPh); }
         }
      }
   }

   // 12 M4-IFVG Retest, 13 Swp+OB, 24 Mitigation, 27 QML+FVG, 23 CISD+FVG (with exact invalidation parity)
   if(g_HasIfvgR && !g_IfvgRUsed)
   {
      if(iBar - g_IfvgRBar > 14) g_HasIfvgR = false;
      else if(iBar > g_IfvgRBar)
      {
         if(g_IfvgRDir == 1)
         {
            if(c0 < g_IfvgRBot - a * 0.22) g_HasIfvgR = false;
            else if(l0 <= g_IfvgRTop && c0 >= g_IfvgRBot && (isB || lw / rng >= 0.35)) { g_IfvgRUsed = true; PUSH_SIG(true, 12, MathMin(l0, g_IfvgRBot), g_PlPrice, g_HasPl); }
         }
         else
         {
            if(c0 > g_IfvgRTop + a * 0.22) g_HasIfvgR = false;
            else if(h0 >= g_IfvgRBot && c0 <= g_IfvgRTop && (!isB || uw / rng >= 0.35)) { g_IfvgRUsed = true; PUSH_SIG(false, 12, MathMax(h0, g_IfvgRTop), g_PhPrice, g_HasPh); }
         }
      }
   }
   if(g_HasObSt && !g_ObStUsed)
   {
      if(iBar - g_ObStBar > 34) g_HasObSt = false;
      else if(iBar >= g_ObStBar + 1)
      {
         if(g_ObStDir == -1)
         {
            if(c0 > g_ObStTop + a * 0.25) g_HasObSt = false;
            else if(h0 >= g_ObStBot - a * 0.1 * tolMul && c0 <= g_ObStTop + a * 0.1 && (!isB || uw / rng >= 0.32)) { g_ObStUsed = true; PUSH_SIG(false, 13, MathMax(h0, g_ObStTop), g_PhPrice, g_HasPh); }
         }
         else
         {
            if(c0 < g_ObStBot - a * 0.25) g_HasObSt = false;
            else if(l0 <= g_ObStTop + a * 0.1 * tolMul && c0 >= g_ObStBot - a * 0.1 && (isB || lw / rng >= 0.32)) { g_ObStUsed = true; PUSH_SIG(true, 13, MathMin(l0, g_ObStBot), g_PlPrice, g_HasPl); }
         }
      }
   }
   if(g_HasMit && !g_MitUsed)
   {
      if(iBar - g_MitBar > 26) g_HasMit = false;
      else if(iBar >= g_MitBar + 2)
      {
         if(g_MitDir == -1)
         {
            if(c0 > g_MitTop + a * 0.22) g_HasMit = false;
            else if(h0 >= g_MitBot && c0 <= g_MitTop && (!isB || uw / rng >= 0.32)) { g_MitUsed = true; PUSH_SIG(false, 24, MathMax(h0, g_MitTop), g_PhPrice, g_HasPh); }
         }
         else
         {
            if(c0 < g_MitBot - a * 0.22) g_HasMit = false;
            else if(l0 <= g_MitTop && c0 >= g_MitBot && (isB || lw / rng >= 0.32)) { g_MitUsed = true; PUSH_SIG(true, 24, MathMin(l0, g_MitBot), g_PlPrice, g_HasPl); }
         }
      }
   }
   if(g_HasQmlFvg && !g_QmlFvgUsed)
   {
      if(g_QmlFvgBar < 0)
      {
         if(iBar - g_QmlTouchBar > qmlFvgWin) g_HasQmlFvg = false;
         else if((g_QmlDir == 1 && c0 < g_QmlPx - a * 0.45) || (g_QmlDir == -1 && c0 > g_QmlPx + a * 0.45)) g_HasQmlFvg = false;
      }
      else if(iBar - g_QmlFvgBar > 22) g_HasQmlFvg = false;
      else if(iBar > g_QmlFvgBar)
      {
         if(g_QmlDir == 1)
         {
            if(c0 < g_QmlFvgBot - a * 0.25) g_HasQmlFvg = false;
            else if(l0 <= g_QmlFvgTop && c0 >= g_QmlFvgBot && (isB || lw / rng >= 0.32)) { g_QmlFvgUsed = true; PUSH_SIG(true, 27, MathMin(l0, MathMin(g_QmlFvgBot, g_QmlTouchExt)), g_PlPrice, g_HasPl); }
         }
         else
         {
            if(c0 > g_QmlFvgTop + a * 0.25) g_HasQmlFvg = false;
            else if(h0 >= g_QmlFvgBot && c0 <= g_QmlFvgTop && (!isB || uw / rng >= 0.32)) { g_QmlFvgUsed = true; PUSH_SIG(false, 27, MathMax(h0, MathMax(g_QmlFvgTop, g_QmlTouchExt)), g_PhPrice, g_HasPh); }
         }
      }
   }
   if(g_HasCisdFvg && !g_CisdFvgUsed)
   {
      if(iBar - g_CisdBar > 16) g_HasCisdFvg = false;
      else if(iBar > g_CisdBar)
      {
         if(g_CisdDir == 1)
         {
            if(c0 < g_CisdBot - a * 0.20) g_HasCisdFvg = false;
            else if(l0 <= g_CisdTop && c0 >= g_CisdBot && (isB || lw / rng >= 0.35)) { g_CisdFvgUsed = true; PUSH_SIG(true, 23, MathMin(l0, g_CisdBot), g_PlPrice, g_HasPl); }
         }
         else
         {
            if(c0 > g_CisdTop + a * 0.20) g_HasCisdFvg = false;
            else if(h0 >= g_CisdBot && c0 <= g_CisdTop && (!isB || uw / rng >= 0.35)) { g_CisdFvgUsed = true; PUSH_SIG(false, 23, MathMax(h0, g_CisdTop), g_PhPrice, g_HasPh); }
         }
      }
   }

   // CISD Detection
   bool hasBullSwp = (g_RecSwpDir == 1 && (iBar - g_RecSwpBar) <= sweepWin);
   bool hasBearSwp = (g_RecSwpDir == -1 && (iBar - g_RecSwpBar) <= sweepWin);
   int cisdFired = 0;
   if(isB && c1 < o1)
   {
      int j = 1; while(j < 8 && rates[j + 1].close < rates[j + 1].open) j++;
      if(c0 > rates[j].open && (hasBullSwp || isDisp) && (iBar - g_RecCisdBar) >= 3)
      {
         cisdFired = 1; g_RecCisdDir = 1; g_RecCisdBar = iBar;
         for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
            if(g_Zones[z].isBull && g_Zones[z].kind == 0 && (iBar - g_Zones[z].fromBar) <= 6)
            { g_HasCisdFvg = true; g_CisdFvgUsed = false; g_CisdDir = 1; g_CisdTop = g_Zones[z].top; g_CisdBot = g_Zones[z].bot; g_CisdBar = iBar; break; }
      }
   }
   else if(!isB && c1 > o1)
   {
      int j = 1; while(j < 8 && rates[j + 1].close > rates[j + 1].open) j++;
      if(c0 < rates[j].open && (hasBearSwp || isDisp) && (iBar - g_RecCisdBar) >= 3)
      {
         cisdFired = -1; g_RecCisdDir = -1; g_RecCisdBar = iBar;
         for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
            if(!g_Zones[z].isBull && g_Zones[z].kind == 0 && (iBar - g_Zones[z].fromBar) <= 6)
            { g_HasCisdFvg = true; g_CisdFvgUsed = false; g_CisdDir = -1; g_CisdTop = g_Zones[z].top; g_CisdBot = g_Zones[z].bot; g_CisdBar = iBar; break; }
      }
   }

   // BOS / MSS + Breaker + Mitigation + Local QML
   if(g_HasPh && !g_PhBroken && c0 > g_PhPrice && c1 <= g_PhPrice)
   {
      g_PhBroken = true; bool isShift = (g_MktTrend <= 0); g_MktTrend = 1;
      int obK = -1; for(int k = 1; k <= obScan; k++) if(rates[k].close < rates[k].open) { obK = k; break; }
      g_HasBos = true; g_BosDir = 1; g_BosBar = iBar; g_BosLvl = g_PhPrice;
      g_BosLegLo = g_HasPl ? g_PlPrice : (l0 - a * 2.0); g_BosLegHi = h0;
      g_BosPb = false; g_BosLegPhase = 0; g_BosFromSwp = hasBullSwp;
      g_BosHasOb = (obK >= 0); g_BosObTop = (obK >= 0) ? rates[obK].high : 0; g_BosObBot = (obK >= 0) ? rates[obK].low : 0;
      ArrayInitialize(g_BosUsed, false);

      if(hasBullSwp)
      {
         g_HasM1 = true; g_M1Used = false; g_M1Dir = 1; g_M1ShiftBar = iBar; g_M1FvgBar = -1;
         for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
            if(g_Zones[z].isBull && g_Zones[z].kind == 0 && (iBar - g_Zones[z].fromBar) <= 6)
            { g_M1Top = g_Zones[z].top; g_M1Bot = g_Zones[z].bot; g_M1FvgBar = g_Zones[z].fromBar + 2; break; }
         if(isShift || isDisp)
         {
            g_HasObSt = true; g_ObStUsed = false; g_ObStDir = 1; g_ObStBar = iBar;
            g_ObStTop = g_BosHasOb ? g_BosObTop : MathMax(o0, h1); g_ObStBot = g_BosHasOb ? g_BosObBot : MathMin(l0, l1);
         }
      }
      if(isShift && !hasBullSwp && g_HasPl && g_HasPrevPl && g_PlPrice > g_PrevPlPrice)
      { g_HasMit = true; g_MitUsed = false; g_MitDir = 1; g_MitBar = iBar; g_MitTop = g_PlObTop; g_MitBot = g_PlObBot; }
      if(isDisp && hasBullSwp) AddZone(2, true, g_PhBar, g_PhObTop, g_PhObBot, false);
      if(g_HasS3 && g_HasS2 && g_HasS1 && !g_S3Hi && g_S2Hi && !g_S1Hi)
         if((g_S3Px - g_S1Px) >= a * 0.22 && g_S1Body < g_S3Px && (g_S2Px - g_S3Px) >= a * qmlWave && (c0 - g_S2Px) >= a * 0.16)
            AddMsnrLevel(g_S3Px, g_S3Bar, 1, true, c0, h0, l0, a);
   }

   if(g_HasPl && !g_PlBroken && c0 < g_PlPrice && c1 >= g_PlPrice)
   {
      g_PlBroken = true; bool isShift = (g_MktTrend >= 0); g_MktTrend = -1;
      int obK = -1; for(int k = 1; k <= obScan; k++) if(rates[k].close > rates[k].open) { obK = k; break; }
      g_HasBos = true; g_BosDir = -1; g_BosBar = iBar; g_BosLvl = g_PlPrice;
      g_BosLegHi = g_HasPh ? g_PhPrice : (h0 + a * 2.0); g_BosLegLo = l0;
      g_BosPb = false; g_BosLegPhase = 0; g_BosFromSwp = hasBearSwp;
      g_BosHasOb = (obK >= 0); g_BosObTop = (obK >= 0) ? rates[obK].high : 0; g_BosObBot = (obK >= 0) ? rates[obK].low : 0;
      ArrayInitialize(g_BosUsed, false);

      if(hasBearSwp)
      {
         g_HasM1 = true; g_M1Used = false; g_M1Dir = -1; g_M1ShiftBar = iBar; g_M1FvgBar = -1;
         for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
            if(!g_Zones[z].isBull && g_Zones[z].kind == 0 && (iBar - g_Zones[z].fromBar) <= 6)
            { g_M1Top = g_Zones[z].top; g_M1Bot = g_Zones[z].bot; g_M1FvgBar = g_Zones[z].fromBar + 2; break; }
         if(isShift || isDisp)
         {
            g_HasObSt = true; g_ObStUsed = false; g_ObStDir = -1; g_ObStBar = iBar;
            g_ObStTop = g_BosHasOb ? g_BosObTop : MathMax(h0, h1); g_ObStBot = g_BosHasOb ? g_BosObBot : MathMin(o0, l1);
         }
      }
      if(isShift && !hasBearSwp && g_HasPh && g_HasPrevPh && g_PhPrice < g_PrevPhPrice)
      { g_HasMit = true; g_MitUsed = false; g_MitDir = -1; g_MitBar = iBar; g_MitTop = g_PhObTop; g_MitBot = g_PhObBot; }
      if(isDisp && hasBearSwp) AddZone(2, false, g_PlBar, g_PlObTop, g_PlObBot, false);
      if(g_HasS3 && g_HasS2 && g_HasS1 && g_S3Hi && !g_S2Hi && g_S1Hi)
         if((g_S1Px - g_S3Px) >= a * 0.22 && g_S1Body > g_S3Px && (g_S3Px - g_S2Px) >= a * qmlWave && (g_S2Px - c0) >= a * 0.16)
            AddMsnrLevel(g_S3Px, g_S3Bar, 1, true, c0, h0, l0, a);
   }

   // FVG Detection + Stage 2 of QML+FVG + M1 + PO3 + Unicorn
   if(l0 > h2 && (l0 - h2) >= a * InpFvgMinAtr)
   {
      int zKind = 0;
      for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
         if(g_Zones[z].kind == 2 && g_Zones[z].isBull && h2 <= g_Zones[z].top && l0 >= g_Zones[z].bot) { zKind = 3; break; }
      AddZone(zKind, true, iBar - 2, l0, h2, inSb);
      if(g_HasM1 && !g_M1Used && g_M1Dir == 1 && g_M1FvgBar < 0) { g_M1Top = l0; g_M1Bot = h2; g_M1FvgBar = iBar; }
      if(g_HasPo3M && g_Po3MDir == 1) { g_HasPo3F = true; g_Po3FUsed = false; g_Po3FDir = 1; g_Po3FTop = l0; g_Po3FBot = h2; g_Po3FBar = iBar; g_HasPo3M = false; }
      if(g_HasQmlFvg && !g_QmlFvgUsed && g_QmlDir == 1 && g_QmlFvgBar < 0 && c0 > g_QmlPx + a * 0.22) { g_QmlFvgTop = l0; g_QmlFvgBot = h2; g_QmlFvgBar = iBar; }
      if(cisdFired == 1) { g_HasCisdFvg = true; g_CisdFvgUsed = false; g_CisdDir = 1; g_CisdTop = l0; g_CisdBot = h2; g_CisdBar = iBar; }
   }
   else if(h0 < l2 && (l2 - h0) >= a * InpFvgMinAtr)
   {
      int zKind = 0;
      for(int z = ArraySize(g_Zones) - 1; z >= 0; z--)
         if(g_Zones[z].kind == 2 && !g_Zones[z].isBull && h0 <= g_Zones[z].top && l2 >= g_Zones[z].bot) { zKind = 3; break; }
      AddZone(zKind, false, iBar - 2, l2, h0, inSb);
      if(g_HasM1 && !g_M1Used && g_M1Dir == -1 && g_M1FvgBar < 0) { g_M1Top = l2; g_M1Bot = h0; g_M1FvgBar = iBar; }
      if(g_HasPo3M && g_Po3MDir == -1) { g_HasPo3F = true; g_Po3FUsed = false; g_Po3FDir = -1; g_Po3FTop = l2; g_Po3FBot = h0; g_Po3FBar = iBar; g_HasPo3M = false; }
      if(g_HasQmlFvg && !g_QmlFvgUsed && g_QmlDir == -1 && g_QmlFvgBar < 0 && c0 < g_QmlPx - a * 0.22) { g_QmlFvgTop = l2; g_QmlFvgBot = h0; g_QmlFvgBar = iBar; }
      if(cisdFired == -1) { g_HasCisdFvg = true; g_CisdFvgUsed = false; g_CisdDir = -1; g_CisdTop = l2; g_CisdBot = h0; g_CisdBar = iBar; }
   }

   // Zone Retests (20 SB, 21 Unicorn, 22 Breaker, 25 FVG+Pin, 26 FVG+CE50) & IFVG Flip (12)
   bool isBPin = (rng >= a * 0.34) && (lw / rng >= InpPinWickMin);
   bool isSPin = (rng >= a * 0.34) && (uw / rng >= InpPinWickMin);
   for(int k = ArraySize(g_Zones) - 1; k >= 0; k--)
   {
      if(iBar <= g_Zones[k].fromBar + 2) continue;
      if(g_Zones[k].kind == 0)
      {
         if(g_Zones[k].isSb && !g_Zones[k].usedSb && inSb && (iBar - g_Zones[k].fromBar) <= 14)
         {
            if(g_Zones[k].isBull && l0 <= g_Zones[k].top && c0 >= g_Zones[k].bot && (isB || lw / rng >= 0.35)) { g_Zones[k].usedSb = true; PUSH_SIG(true, 20, MathMin(l0, g_Zones[k].bot), g_PlPrice, g_HasPl); }
            else if(!g_Zones[k].isBull && h0 >= g_Zones[k].bot && c0 <= g_Zones[k].top && (!isB || uw / rng >= 0.35)) { g_Zones[k].usedSb = true; PUSH_SIG(false, 20, MathMax(h0, g_Zones[k].top), g_PhPrice, g_HasPh); }
         }
         if(!g_Zones[k].usedPin && (iBar - g_Zones[k].fromBar) <= 24)
         {
            if(g_Zones[k].isBull && l0 <= g_Zones[k].top && c0 >= g_Zones[k].bot && isBPin) { g_Zones[k].usedPin = true; PUSH_SIG(true, 25, MathMin(l0, g_Zones[k].bot), g_PlPrice, g_HasPl); }
            else if(!g_Zones[k].isBull && h0 >= g_Zones[k].bot && c0 <= g_Zones[k].top && isSPin) { g_Zones[k].usedPin = true; PUSH_SIG(false, 25, MathMax(h0, g_Zones[k].top), g_PhPrice, g_HasPh); }
         }
         if(!g_Zones[k].usedCe50 && (iBar - g_Zones[k].fromBar) <= 28)
         {
            if(g_Zones[k].isBull && l0 <= g_Zones[k].ce && c0 >= g_Zones[k].ce && (isB || lw / rng >= 0.32)) { g_Zones[k].usedCe50 = true; PUSH_SIG(true, 26, MathMin(l0, g_Zones[k].bot), g_PlPrice, g_HasPl); }
            else if(!g_Zones[k].isBull && h0 >= g_Zones[k].ce && c0 <= g_Zones[k].ce && (!isB || uw / rng >= 0.32)) { g_Zones[k].usedCe50 = true; PUSH_SIG(false, 26, MathMax(h0, g_Zones[k].top), g_PhPrice, g_HasPh); }
         }
         if(g_Zones[k].isBull && c0 < g_Zones[k].bot)
         {
            if(hasBearSwp || g_RecCisdDir == -1 || isDisp)
            {
               g_Zones[k].kind = 1; g_Zones[k].isBull = false; g_Zones[k].fromBar = iBar;
               if(hasBearSwp)
               {
                  if(isDisp && (g_Zones[k].bot - c0) <= a * 1.4) PUSH_SIG(false, 12, MathMax(h0, g_Zones[k].top), g_PhPrice, g_HasPh)
                  else { g_HasIfvgR = true; g_IfvgRUsed = false; g_IfvgRDir = -1; g_IfvgRTop = g_Zones[k].top; g_IfvgRBot = g_Zones[k].bot; g_IfvgRBar = iBar; }
               }
            }
            else ArrayRemove(g_Zones, k, 1);
         }
         else if(!g_Zones[k].isBull && c0 > g_Zones[k].top)
         {
            if(hasBullSwp || g_RecCisdDir == 1 || isDisp)
            {
               g_Zones[k].kind = 1; g_Zones[k].isBull = true; g_Zones[k].fromBar = iBar;
               if(hasBullSwp)
               {
                  if(isDisp && (c0 - g_Zones[k].top) <= a * 1.4) PUSH_SIG(true, 12, MathMin(l0, g_Zones[k].bot), g_PlPrice, g_HasPl)
                  else { g_HasIfvgR = true; g_IfvgRUsed = false; g_IfvgRDir = 1; g_IfvgRTop = g_Zones[k].top; g_IfvgRBot = g_Zones[k].bot; g_IfvgRBar = iBar; }
               }
            }
            else ArrayRemove(g_Zones, k, 1);
         }
      }
      else
      {
         if(!g_Zones[k].usedTrade && (g_Zones[k].kind == 2 || g_Zones[k].kind == 3) && (iBar - g_Zones[k].fromBar) <= 32)
         {
            int sid = (g_Zones[k].kind == 3) ? 21 : 22;
            if(g_Zones[k].isBull && l0 <= g_Zones[k].top && c0 >= g_Zones[k].bot && (isB || lw / rng >= 0.35)) { g_Zones[k].usedTrade = true; PUSH_SIG(true, sid, MathMin(l0, g_Zones[k].bot), g_PlPrice, g_HasPl); }
            else if(!g_Zones[k].isBull && h0 >= g_Zones[k].bot && c0 <= g_Zones[k].top && (!isB || uw / rng >= 0.35)) { g_Zones[k].usedTrade = true; PUSH_SIG(false, sid, MathMax(h0, g_Zones[k].top), g_PhPrice, g_HasPh); }
         }
         if((g_Zones[k].isBull && c0 < g_Zones[k].bot - a * 0.1) || (!g_Zones[k].isBull && c0 > g_Zones[k].top + a * 0.1))
            ArrayRemove(g_Zones, k, 1);
      }
   }

   // MSNR Lifecycle + 27 QML+FVG + 28 MSNR-1st + 29 QML-Body + 30 SwapFlip
   double tBuf = a * 0.18 * tolMul;
   double bBuf = a * 0.35;
   for(int k = ArraySize(g_Msnr) - 1; k >= 0; k--)
   {
      if(iBar <= g_Msnr[k].fromBar + 1) continue;
      bool isElite = (g_Msnr[k].isMajor || g_Msnr[k].kind == 1 || g_Msnr[k].kind == 2);
      bool broken  = g_Msnr[k].isSup ? (c0 < g_Msnr[k].price - bBuf) : (c0 > g_Msnr[k].price + bBuf);
      if(broken)
      {
         if((isElite || allowLocal) && g_Msnr[k].touches == 0 && (body / rng >= swapBody))
         {
            int swSz = ArraySize(g_Swaps);
            if(swSz >= 14) { ArrayRemove(g_Swaps, 0, 1); swSz--; }
            ArrayResize(g_Swaps, swSz + 1);
            g_Swaps[swSz].price = g_Msnr[k].price; g_Swaps[swSz].isSup = !g_Msnr[k].isSup;
            g_Swaps[swSz].barId = iBar; g_Swaps[swSz].armed = false; g_Swaps[swSz].used = false;
         }
         if(isElite && g_Msnr[k].touches == 0) { g_Msnr[k].touches = 1; g_Msnr[k].isSup = !g_Msnr[k].isSup; g_Msnr[k].armed = false; }
         else ArrayRemove(g_Msnr, k, 1);
         continue;
      }
      if(!g_Msnr[k].armed)
      {
         double armD = (g_Msnr[k].kind == 2) ? a * 0.45 : tBuf;
         if((g_Msnr[k].isSup && l0 > g_Msnr[k].price + armD) || (!g_Msnr[k].isSup && h0 < g_Msnr[k].price - armD)) g_Msnr[k].armed = true;
      }
      else
      {
         bool touched = g_Msnr[k].isSup ? (l0 <= g_Msnr[k].price + tBuf) : (h0 >= g_Msnr[k].price - tBuf);
         if(touched)
         {
            bool wasFresh = (g_Msnr[k].touches == 0);
            g_Msnr[k].touches++;
            if(g_Msnr[k].kind == 1 && (wasFresh || InpSensitivity == SENS_SENSITIVE))
            {
               if(g_Msnr[k].isSup && c0 >= g_Msnr[k].price - a * 0.20)
               { g_HasQmlFvg = true; g_QmlFvgUsed = false; g_QmlDir = 1; g_QmlPx = g_Msnr[k].price; g_QmlTouchBar = iBar; g_QmlTouchExt = MathMin(l0, g_Msnr[k].price); g_QmlFvgBar = -1; }
               else if(!g_Msnr[k].isSup && c0 <= g_Msnr[k].price + a * 0.20)
               { g_HasQmlFvg = true; g_QmlFvgUsed = false; g_QmlDir = -1; g_QmlPx = g_Msnr[k].price; g_QmlTouchBar = iBar; g_QmlTouchExt = MathMax(h0, g_Msnr[k].price); g_QmlFvgBar = -1; }
            }
            if(wasFresh && g_Msnr[k].kind == 1 && !g_Msnr[k].usedQmlBody)
            {
               if(g_Msnr[k].isSup && c0 >= g_Msnr[k].price && (isB || lw / rng >= 0.32)) { g_Msnr[k].usedQmlBody = true; PUSH_SIG(true, 29, MathMin(l0, g_Msnr[k].price), g_PlPrice, g_HasPl); }
               else if(!g_Msnr[k].isSup && c0 <= g_Msnr[k].price && (!isB || uw / rng >= 0.32)) { g_Msnr[k].usedQmlBody = true; PUSH_SIG(false, 29, MathMax(h0, g_Msnr[k].price), g_PhPrice, g_HasPh); }
            }
            if(wasFresh && (isElite || allowLocal))
            {
               if(g_Msnr[k].isSup && c0 >= g_Msnr[k].price && (isB || lw / rng >= 0.32)) PUSH_SIG(true, 28, MathMin(l0, g_Msnr[k].price), g_PlPrice, g_HasPl)
               else if(!g_Msnr[k].isSup && c0 <= g_Msnr[k].price && (!isB || uw / rng >= 0.32)) PUSH_SIG(false, 28, MathMax(h0, g_Msnr[k].price), g_PhPrice, g_HasPh);
            }
            if(isElite && g_Msnr[k].touches == 1) g_Msnr[k].armed = false;
            else ArrayRemove(g_Msnr, k, 1);
         }
      }
   }

   for(int k = ArraySize(g_Swaps) - 1; k >= 0; k--)
   {
      if(g_Swaps[k].used || iBar - g_Swaps[k].barId > 40) { ArrayRemove(g_Swaps, k, 1); continue; }
      if(!g_Swaps[k].armed)
      {
         if((g_Swaps[k].isSup && l0 > g_Swaps[k].price + a * 0.20) || (!g_Swaps[k].isSup && h0 < g_Swaps[k].price - a * 0.20)) g_Swaps[k].armed = true;
      }
      else
      {
         if((g_Swaps[k].isSup && c0 < g_Swaps[k].price - bBuf) || (!g_Swaps[k].isSup && c0 > g_Swaps[k].price + bBuf)) { ArrayRemove(g_Swaps, k, 1); continue; }
         if(g_Swaps[k].isSup && l0 <= g_Swaps[k].price + tBuf && c0 >= g_Swaps[k].price && (isB || lw / rng >= 0.32)) { g_Swaps[k].used = true; PUSH_SIG(true, 30, MathMin(l0, g_Swaps[k].price), g_PlPrice, g_HasPl); }
         else if(!g_Swaps[k].isSup && h0 >= g_Swaps[k].price - tBuf && c0 <= g_Swaps[k].price && (!isB || uw / rng >= 0.32)) { g_Swaps[k].used = true; PUSH_SIG(false, 30, MathMax(h0, g_Swaps[k].price), g_PhPrice, g_HasPh); }
      }
   }

   #undef PUSH_SIG

   if(allowTrade)
   {
      for(int s = 0; s < sigCount; s++) ExecuteSignal(sigs[s], rates[0].time);
   }
}

//+------------------------------------------------------------------+
//| Lightweight On-Chart Mini Dashboard (Auto-hidden in fast Tester) |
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

   double dDd = 0.0, tDd = 0.0;
   UpdateEquityMetrics(dDd, tDd);
   string guardReason = "OK";
   bool blocked = IsPropGuardBlocked(guardReason);

   datetime nowUtc = MQLInfoInteger(MQL_TESTER) ? (now - GetBrokerGmtOffsetSec()) : TimeGMT();
   int dk = 0, mod = 0, dow = 0, sc = 0;
   GetNyFullParts(nowUtc, dk, mod, dow, sc);
   double spU = (SymbolInfoDouble(_Symbol, SYMBOL_ASK) - SymbolInfoDouble(_Symbol, SYMBOL_BID)) / MathMax(1e-8, g_UnitSize);
   double effCap = GetEffectiveCapitalUSD();

   string exitLbl = (InpExitMode == EXIT_FULL_TPSL) ? "Full" : ((InpExitMode == EXIT_AUTO_BE) ? "AutoBE" : "Part50+BE");
   string capLbl  = InpUseCustomCapital ? StringFormat("CUSTOM $%.0f", effCap) : StringFormat("ACC $%.0f", effCap);
   string riskLbl = (InpSizingMode == SIZING_RISK_PCT) ? StringFormat("%.2f%%", InpRiskPercent) : StringFormat("%.2f lot", InpFixedLot);

   SetPanelLine(0, StringFormat("APEX v4.2 | %s | Magic:%I64u", BOT_TITLE_STR, InpMagicNumber), clrGold);
   SetPanelLine(1, StringFormat("Exit:%s 1:%.1f | Cap:%s | Size:%s", exitLbl, InpTargetRR, capLbl, riskLbl), clrWhiteSmoke);
   SetPanelLine(2, StringFormat("NY:%s %s | Preset:%s | B:%s S:%s", SessionName(sc), WeekdayNameVN(dow),
                InpUseReportFilterPreset ? "REPORT" : "FULL", InpAllowBuy ? "ON" : "OFF", InpAllowSell ? "ON" : "OFF"), clrDeepSkyBlue);
   SetPanelLine(3, StringFormat("DD Day:%.2f%%/%.1f%% | Tot:%.2f%%/%.1f%% | Streak:%d | %s",
                dDd, InpMaxDailyLossPct, tDd, InpMaxTotalDdPct, g_CurLossStreak, blocked ? guardReason : "READY"),
                blocked ? clrTomato : clrLimeGreen);
   SetPanelLine(4, StringFormat("Open:%d/%d | Spread:%.2f | PortGuard:%s(%s) | Parity:%s",
                CountOpenByMagic(0), InpMaxOpenTrades, spU,
                InpEnablePortfolioGuard ? "ON" : "OFF", InpPortfolioGroupTag,
                InpParityCheckMode ? "CHECK" : "LIVE"), clrSilver);
}

//+------------------------------------------------------------------+
//| Expert initialization                                            |
//+------------------------------------------------------------------+
int OnInit()
{
   g_Trade.SetExpertMagicNumber(InpMagicNumber);
   g_Trade.SetDeviationInPoints(InpSlippagePoints);
   g_UnitSize    = DetectUnitSize(_Symbol);
   g_PanelPrefix = StringFormat("APX_%I64u_", InpMagicNumber);

   ArrayInitialize(g_LastBarBySetup, -999);
   g_PeakEquity     = AccountInfoDouble(ACCOUNT_EQUITY);
   g_DayStartEquity = g_PeakEquity;
   g_BotStartAlloc  = GetEffectiveCapitalUSD();
   g_BotPeakEq      = g_BotStartAlloc;
   g_BotDayStartEq  = g_BotStartAlloc;
   g_BotRealizedPnl = 0.0;
   g_CurLossStreak  = 0;
   g_StreakPausedUntil = 0;
   g_AtrInit        = false;
   g_WilderAtr      = 0.0;

   // Warmup historical closed bars chronologically (Wilder RMA ATR + causal swings/zones)
   int avail = Bars(_Symbol, _Period);
   int warm  = MathMin(260, avail - 35);
   for(int sh = warm; sh >= 1; sh--) ProcessClosedBar(sh, false);

   g_LastBarTime = iTime(_Symbol, _Period, 0);
   DrawDashboard();
   PrintFormat("[%s] Initialized on %s %s | Magic=%I64u | Risk=%.2f%% | CustomCap=%s | Warmup=%d bars",
               BOT_TITLE_STR, _Symbol, EnumToString(_Period), InpMagicNumber, InpRiskPercent,
               InpUseCustomCapital ? "ON" : "OFF", MathMax(0, warm));
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, g_PanelPrefix);
}

//+------------------------------------------------------------------+
//| Expert tick function (Closed-Bar Signal + Dual-Mode Mgmt)        |
//+------------------------------------------------------------------+
void OnTick()
{
   // 1. Live / Real-Tick position management
   if(!InpParityCheckMode) ManageOpenPositions(false);

   // 2. Closed-bar trigger strictly once per new bar (shift = 1)
   datetime curBarTime = iTime(_Symbol, _Period, 0);
   if(curBarTime != g_LastBarTime && curBarTime != 0)
   {
      g_LastBarTime = curBarTime;
      if(InpParityCheckMode) ManageOpenPositions(true);
      ProcessClosedBar(1, true);
   }

   // 3. Refresh Mini Dashboard
   DrawDashboard();
}
//+------------------------------------------------------------------+
