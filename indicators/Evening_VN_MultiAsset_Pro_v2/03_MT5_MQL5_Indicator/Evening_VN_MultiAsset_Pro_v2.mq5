//+------------------------------------------------------------------+
//|                                  Evening_VN_MultiAsset_Pro_v2.mq5|
//|    Evening VN Multi-Asset Pro v2.0 (NAS100 & XAUUSD Indicator)   |
//|  - 0% Repaint Closed-Bar Signals + Dynamic Entry / SL(BE-Trail)  |
//|  - Pure Wilder RMA ComputeWilderATR() (1:1 Python Parity)        |
//|  - FIXED Per-Bar Historical US-DST Broker Offset (Vantage/FTMO)  |
//+------------------------------------------------------------------+
#property copyright "BangFx Quant Workspace"
#property version   "2.00"
#property indicator_chart_window
#property indicator_buffers 4
#property indicator_plots   4

#property indicator_label1  "NY 08:30 VWAP"
#property indicator_type1   DRAW_LINE
#property indicator_color1  clrOrange
#property indicator_width1  2

#property indicator_label2  "EMA 20 Trail Axis"
#property indicator_type2   DRAW_LINE
#property indicator_color2  clrDodgerBlue
#property indicator_width2  1

#property indicator_label3  "Evening VN BUY"
#property indicator_type3   DRAW_ARROW
#property indicator_color3  clrMediumSpringGreen
#property indicator_width3  2

#property indicator_label4  "Evening VN SELL"
#property indicator_type4   DRAW_ARROW
#property indicator_color4  clrTomato
#property indicator_width4  2

enum ENUM_EVE_PRESET
{
   EVE_PRESET_AUTO       = 0, // Auto (NAS100 & XAUUSD)
   EVE_PRESET_NAS_BOTH   = 1, // NAS100: VWAP PB + Macro Break (M15)
   EVE_PRESET_NAS_VWAP   = 2, // NAS100: Chi VWAP Trend PB (M15)
   EVE_PRESET_NAS_MACRO  = 3, // NAS100: Chi Macro Box Break (M15)
   EVE_PRESET_XAU_JUDAS  = 4, // XAUUSD: Judas Macro Reclaim (M10/M15)
   EVE_PRESET_ZONES_ONLY = 5  // Chi Ke Vung (Tat Tin Hieu)
};

enum ENUM_BROKER_TZ_MODE
{
   TZ_AUTO_USDST_GMT23 = 0, // Auto Broker US-DST (GMT+2 Dong / GMT+3 He - Vantage/FTMO)
   TZ_PURE_UTC         = 1, // Pure UTC (GMT+0)
   TZ_AUTO_TIMEGMT     = 2, // Auto Current TimeCurrent()-TimeGMT()
   TZ_MANUAL_OFFSET    = 3  // Manual Offset (Gio)
};

input group "=== 1. Tai San & Chien Luoc Phien Toi VN ==="
input ENUM_EVE_PRESET     InpPreset         = EVE_PRESET_AUTO;
input bool                InpGoldMonWedOnly = true;   // XAUUSD: Chi danh T2-T4 (Auto-OFF T5-T6)
input bool                InpCloseAt1230NY  = false;  // Dong lenh 12:30 NY (false = Tha BE/Trail 15:50 NY)
input bool                InpBlockDeadZone  = true;   // Cam tin hieu NAS100 09:15-09:29 NY

input group "=== 2. Dong Bo Mui Gio GMT / US DST (Historical Safe) ==="
input ENUM_BROKER_TZ_MODE InpBrokerTzMode   = TZ_AUTO_USDST_GMT23;
input int                 InpManualGmtOff   = 2;      // Chi dung khi chon TZ_MANUAL_OFFSET

input group "=== 3. Tin Hieu & Hop Entry / SL / TP Dong ==="
input bool                InpShowSignals    = true;
input bool                InpShowTradeBoxes = true;
input double              InpSlPadAtr       = 0.22;   // Dem SL (x Wilder ATR14)
input int                 InpMaxLookback    = 1200;   // So nen tinh toan gan nhat

input group "=== 4. Hien Thi Vung Cau Truc & HUD ==="
input bool                InpShowMacroBox   = true;
input bool                InpShowOnhl       = true;
input bool                InpShowOr5        = true;
input bool                InpShowHud        = true;
input bool                InpEnableAlerts   = false;  // Bat canh bao Popup MT5 khi co tin hieu dong nen

double BufVwap[];
double BufEma20[];
double BufBuy[];
double BufSell[];

string g_pfx = "EVEVN2_";
datetime g_lastAlertBar = 0;

//+------------------------------------------------------------------+
//| Exact US DST check on Pure UTC timestamp (2nd Sun Mar -> 1st Nov)|
//+------------------------------------------------------------------+
bool IsUsDstUtc(datetime utcTime)
{
   MqlDateTime dt;
   TimeToStruct(utcTime, dt);
   if(dt.mon < 3 || dt.mon > 11) return false;
   if(dt.mon > 3 && dt.mon < 11) return true;
   if(dt.mon == 3)
   {
      int dow1 = (dt.day_of_week - ((dt.day - 1) % 7) + 7) % 7;
      int sun2 = 1 + ((7 - dow1) % 7) + 7;
      if(dt.day > sun2) return true;
      if(dt.day < sun2) return false;
      return (dt.hour >= 7);
   }
   int dow1n = (dt.day_of_week - ((dt.day - 1) % 7) + 7) % 7;
   int sun1  = 1 + ((7 - dow1n) % 7);
   if(dt.day < sun1) return true;
   if(dt.day > sun1) return false;
   return (dt.hour < 6);
}

//+------------------------------------------------------------------+
//| FIXED Per-Bar Historical Broker GMT Offset (No 60m Season Shift!)|
//+------------------------------------------------------------------+
int GetBrokerGmtOffsetSec(datetime barServerTime)
{
   if(InpBrokerTzMode == TZ_PURE_UTC) return 0;
   if(InpBrokerTzMode == TZ_MANUAL_OFFSET) return InpManualGmtOff * 3600;
   if(InpBrokerTzMode == TZ_AUTO_TIMEGMT)
   {
      int diff = (int)MathRound((double)(TimeCurrent() - TimeGMT()) / 900.0) * 900;
      return diff;
   }
   // Mode 0: Standard US-DST Broker (Vantage / FTMO / IC Markets: GMT+3 in US DST, GMT+2 in US STD)
   datetime approxUtc = barServerTime - 2 * 3600;
   if(IsUsDstUtc(approxUtc)) return 3 * 3600;
   return 2 * 3600;
}

datetime BarTimeToUtc(datetime barServerTime)
{
   return barServerTime - GetBrokerGmtOffsetSec(barServerTime);
}

void GetNyInfo(datetime utcTime, int &nyDay, int &nyMod, int &nyDow, bool &isDst)
{
   isDst = IsUsDstUtc(utcTime);
   datetime nyTime = utcTime + (isDst ? -4 * 3600 : -5 * 3600);
   MqlDateTime dt;
   TimeToStruct(nyTime, dt);
   nyDay = dt.year * 10000 + dt.mon * 100 + dt.day;
   nyMod = dt.hour * 60 + dt.min;
   nyDow = dt.day_of_week; // 0=Sun, 1=Mon(T2)..5=Fri(T6), 6=Sat
}

//+------------------------------------------------------------------+
//| Strict Wilder RMA ATR(14) — 1:1 Python Parity                    |
//+------------------------------------------------------------------+
void ComputeWilderATR(const double &high[], const double &low[], const double &close[], const double &open[], int n, int period, double &out[])
{
   ArrayResize(out, n);
   double sumTr = 0.0;
   for(int i = 0; i < n; i++)
   {
      double pc = (i > 0) ? close[i - 1] : open[i];
      double tr = MathMax(high[i] - low[i], MathMax(MathAbs(high[i] - pc), MathAbs(low[i] - pc)));
      if(i < period)
      {
         sumTr += tr;
         out[i] = sumTr / (double)(i + 1);
      }
      else
         out[i] = (out[i - 1] * (period - 1) + tr) / (double)period;
   }
}

void ComputeEMA(const double &src[], int n, int period, double &out[])
{
   ArrayResize(out, n);
   double k = 2.0 / (double)(period + 1);
   for(int i = 0; i < n; i++)
      out[i] = (i == 0) ? src[0] : (src[i] * k + out[i - 1] * (1.0 - k));
}

//+------------------------------------------------------------------+
//| Causal Closed-Bar HTF EMA Bias (htfClose <= chartClose)          |
//+------------------------------------------------------------------+
int GetClosedHtfBias(ENUM_TIMEFRAMES tf, datetime barCloseUtc, int fastLen, int slowLen)
{
   MqlRates rates[];
   int copied = CopyRates(_Symbol, tf, 0, slowLen + 40, rates);
   if(copied < slowLen + 5) return 0;
   double cArr[], ef[], es[];
   ArrayResize(cArr, copied);
   for(int j = 0; j < copied; j++) cArr[j] = rates[j].close;
   ComputeEMA(cArr, copied, fastLen, ef);
   ComputeEMA(cArr, copied, slowLen, es);
   int tfSec = PeriodSeconds(tf);
   for(int j = copied - 1; j >= slowLen; j--)
   {
      datetime hCloseUtc = BarTimeToUtc(rates[j].time) + tfSec;
      if(hCloseUtc <= barCloseUtc)
      {
         if(ef[j] > es[j] && cArr[j] > es[j]) return 1;
         if(ef[j] < es[j] && cArr[j] < es[j]) return -1;
         return 0;
      }
   }
   return 0;
}

void DrawRect(string name, datetime t1, double p1, datetime t2, double p2, color clr, bool fill)
{
   if(ObjectFind(0, name) < 0)
      ObjectCreate(0, name, OBJ_RECTANGLE, 0, t1, p1, t2, p2);
   else
   {
      ObjectMove(0, name, 0, t1, p1);
      ObjectMove(0, name, 1, t2, p2);
   }
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_FILL, fill);
   ObjectSetInteger(0, name, OBJPROP_BACK, true);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void DrawTrend(string name, datetime t1, double p1, datetime t2, double p2, color clr, ENUM_LINE_STYLE st, int w)
{
   if(ObjectFind(0, name) < 0)
      ObjectCreate(0, name, OBJ_TREND, 0, t1, p1, t2, p2);
   else
   {
      ObjectMove(0, name, 0, t1, p1);
      ObjectMove(0, name, 1, t2, p2);
   }
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_STYLE, st);
   ObjectSetInteger(0, name, OBJPROP_WIDTH, w);
   ObjectSetInteger(0, name, OBJPROP_RAY_RIGHT, false);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void DrawHudLabel(string name, int x, int y, string text, color clr, int fontSize = 9)
{
   if(ObjectFind(0, name) < 0)
      ObjectCreate(0, name, OBJ_LABEL, 0, 0, 0);
   ObjectSetInteger(0, name, OBJPROP_CORNER, CORNER_RIGHT_UPPER);
   ObjectSetInteger(0, name, OBJPROP_ANCHOR, ANCHOR_RIGHT_UPPER);
   ObjectSetInteger(0, name, OBJPROP_XDISTANCE, x);
   ObjectSetInteger(0, name, OBJPROP_YDISTANCE, y);
   ObjectSetString(0, name, OBJPROP_TEXT, text);
   ObjectSetString(0, name, OBJPROP_FONT, "Consolas");
   ObjectSetInteger(0, name, OBJPROP_FONTSIZE, fontSize);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

int OnInit()
{
   SetIndexBuffer(0, BufVwap,  INDICATOR_DATA);
   SetIndexBuffer(1, BufEma20, INDICATOR_DATA);
   SetIndexBuffer(2, BufBuy,   INDICATOR_DATA);
   SetIndexBuffer(3, BufSell,  INDICATOR_DATA);
   PlotIndexSetDouble(0, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   PlotIndexSetDouble(1, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   PlotIndexSetDouble(2, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   PlotIndexSetDouble(3, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   PlotIndexSetInteger(2, PLOT_ARROW, 233);
   PlotIndexSetInteger(3, PLOT_ARROW, 234);
   IndicatorSetString(INDICATOR_SHORTNAME, "Evening VN Multi-Asset Pro v2.0");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, g_pfx);
}

int OnCalculate(const int rates_total,
                const int prev_calculated,
                const datetime &time[],
                const double &open[],
                const double &high[],
                const double &low[],
                const double &close[],
                const long &tick_volume[],
                const long &volume[],
                const int &spread[])
{
   if(rates_total < 80) return 0;

   // Only recompute heavy objects on initial load or new bar (fast live updates for active trade!)
   static datetime lastBarTime = 0;
   bool isNewBar = (time[rates_total - 1] != lastBarTime);
   if(prev_calculated > 0 && !isNewBar) return rates_total;
   lastBarTime = time[rates_total - 1];

   ObjectsDeleteAll(0, g_pfx);

   int start = MathMax(0, rates_total - MathMax(200, InpMaxLookback));
   int n = rates_total - start;
   double oArr[], hArr[], lArr[], cArr[], atr[], e9[], e20[];
   ArrayResize(oArr, n); ArrayResize(hArr, n); ArrayResize(lArr, n); ArrayResize(cArr, n);
   for(int j = 0; j < n; j++)
   {
      int idx = start + j;
      oArr[j] = open[idx]; hArr[j] = high[idx]; lArr[j] = low[idx]; cArr[j] = close[idx];
      BufVwap[idx] = EMPTY_VALUE; BufEma20[idx] = EMPTY_VALUE;
      BufBuy[idx]  = EMPTY_VALUE; BufSell[idx]  = EMPTY_VALUE;
   }
   ComputeWilderATR(hArr, lArr, cArr, oArr, n, 14, atr);
   ComputeEMA(cArr, n, 9, e9);
   ComputeEMA(cArr, n, 20, e20);

   string symUp = _Symbol;
   StringToUpper(symUp);
   bool isNas  = (StringFind(symUp, "NAS") >= 0 || StringFind(symUp, "US100") >= 0 || StringFind(symUp, "NDX") >= 0 || StringFind(symUp, "USTEC") >= 0);
   bool isGold = (StringFind(symUp, "XAU") >= 0 || StringFind(symUp, "GOLD") >= 0);
   bool isFx   = (!isNas && !isGold && (StringFind(symUp, "EUR") >= 0 || StringFind(symUp, "GBP") >= 0 || StringFind(symUp, "JPY") >= 0));

   int mode = (int)InpPreset;
   if(mode == EVE_PRESET_AUTO)
      mode = isNas ? EVE_PRESET_NAS_BOTH : (isGold ? EVE_PRESET_XAU_JUDAS : EVE_PRESET_ZONES_ONLY);

   int tfSec = PeriodSeconds(_Period);
   int barMin = MathMax(1, tfSec / 60);
   int eodNm = InpCloseAt1230NY ? 750 : 950;

   // Pre-fetch H1, H4, D1 rates ONCE for fast causal lookup
   MqlRates rH1[], rH4[], rD1[];
   int nH1 = CopyRates(_Symbol, PERIOD_H1, 0, 500, rH1);
   int nH4 = CopyRates(_Symbol, PERIOD_H4, 0, 300, rH4);
   int nD1 = CopyRates(_Symbol, PERIOD_D1, 0, 120, rD1);
   double cH1[], efH1[], esH1[], cH4[], efH4[], esH4[], cD1[], efD1[], esD1[];
   if(nH1 > 50) { ArrayResize(cH1, nH1); for(int k=0;k<nH1;k++) cH1[k]=rH1[k].close; ComputeEMA(cH1, nH1, 20, efH1); ComputeEMA(cH1, nH1, 50, esH1); }
   if(nH4 > 50) { ArrayResize(cH4, nH4); for(int k=0;k<nH4;k++) cH4[k]=rH4[k].close; ComputeEMA(cH4, nH4, 20, efH4); ComputeEMA(cH4, nH4, 50, esH4); }
   if(nD1 > 20) { ArrayResize(cD1, nD1); for(int k=0;k<nD1;k++) cD1[k]=rD1[k].close; ComputeEMA(cD1, nD1, 10, efD1); ComputeEMA(cD1, nD1, 20, esD1); }

   int curDk = -1, lastVwapDay = -1, lastMacroDay = -1, lastJudasDay = -1;
   double onh = -1e18, onl = 1e18, onhLock = 0, onlLock = 0;
   double macHi = -1e18, macLo = 1e18, or5Hi = 0, or5Lo = 0;
   bool macLocked = false, swpMacLo = false, swpMacHi = false, vwAct = false;
   double vwPv = 0, vwV = 0;
   datetime macT1 = 0, macT2 = 0, onT1 = 0, or5T1 = 0;

   // Active Trade Tracker (1:1 with Python & TFC JS)
   int trDir = 0, trSigDk = -1, pendDir = 0, pendDk = -1;
   string trSetup = "", pendSetup = "", trExitType = "", pendExit = "";
   double trEntry = 0, trInitSl = 0, trCurSl = 0, trTp1 = 0, trTp = 0, trRisk = 0, trBanked = 0, trRemW = 1.0;
   double pendSl = 0, pendAtr = 0;
   bool trTp1Hit = false;
   datetime trEntryT = 0;
   int trCount = 0, stClosed = 0, stWins = 0;
   double stGrossW = 0, stGrossL = 0, stNetR = 0;

   int ptrH1 = 0, ptrH4 = 0, ptrD1 = 0;

   for(int j = 0; j < n; j++)
   {
      int idx = start + j;
      BufEma20[idx] = e20[j];
      datetime utcT = BarTimeToUtc(time[idx]);
      int dk, nm, dow; bool isDst;
      GetNyInfo(utcT, dk, nm, dow, isDst);
      double a = (atr[j] > 1e-10) ? atr[j] : MathMax(_Point, hArr[j] - lArr[j]);

      // Advance causal HTF pointers (htfClose <= chartClose)
      datetime chCloseUtc = utcT + tfSec;
      while(ptrH1 + 1 < nH1 && (BarTimeToUtc(rH1[ptrH1 + 1].time) + 3600) <= chCloseUtc) ptrH1++;
      while(ptrH4 + 1 < nH4 && (BarTimeToUtc(rH4[ptrH4 + 1].time) + 14400) <= chCloseUtc) ptrH4++;
      while(ptrD1 + 1 < nD1 && (BarTimeToUtc(rD1[ptrD1 + 1].time) + 86400) <= chCloseUtc) ptrD1++;

      int hb1 = (nH1 > 50 && ptrH1 >= 50) ? ((efH1[ptrH1] > esH1[ptrH1] && cH1[ptrH1] > esH1[ptrH1]) ? 1 : ((efH1[ptrH1] < esH1[ptrH1] && cH1[ptrH1] < esH1[ptrH1]) ? -1 : 0)) : 0;
      int hb4 = (nH4 > 50 && ptrH4 >= 50) ? ((efH4[ptrH4] > esH4[ptrH4] && cH4[ptrH4] > esH4[ptrH4]) ? 1 : ((efH4[ptrH4] < esH4[ptrH4] && cH4[ptrH4] < esH4[ptrH4]) ? -1 : 0)) : 0;
      int db1 = (nD1 > 20 && ptrD1 >= 20) ? ((efD1[ptrD1] > esD1[ptrD1] && cD1[ptrD1] > esD1[ptrD1]) ? 1 : ((efD1[ptrD1] < esD1[ptrD1] && cD1[ptrD1] < esD1[ptrD1]) ? -1 : 0)) : 0;

      // Fill pending signal on next bar Open
      if(pendDir != 0 && trDir == 0)
      {
         double enP = oArr[j], slP = pendSl;
         if(pendDir == 1) { slP = MathMin(slP, enP - 0.45 * pendAtr); slP = MathMax(slP, enP - 2.40 * pendAtr); }
         else             { slP = MathMax(slP, enP + 0.45 * pendAtr); slP = MathMin(slP, enP + 2.40 * pendAtr); }
         double rk = MathAbs(enP - slP);
         if(rk > _Point * 10)
         {
            bool isPT = (pendExit == "PART50_TRAIL");
            trDir = pendDir; trSetup = pendSetup; trExitType = pendExit; trSigDk = pendDk;
            trEntry = enP; trInitSl = slP; trCurSl = slP; trRisk = rk;
            trTp1 = isPT ? (enP + (pendDir == 1 ? 1.5 * rk : -1.5 * rk)) : 0.0;
            trTp  = enP + (pendDir == 1 ? (isPT ? 8.0 : 2.0) * rk : -(isPT ? 8.0 : 2.0) * rk);
            trTp1Hit = false; trBanked = 0.0; trRemW = 1.0; trEntryT = time[idx]; trCount++;
         }
         pendDir = 0;
      }

      // Manage active trade (SL-first pessimistic + BE / EMA20 Trail)
      if(trDir != 0)
      {
         bool hitSl = (trDir == 1) ? (lArr[j] <= trCurSl) : (hArr[j] >= trCurSl);
         bool hitTp = (trDir == 1) ? (hArr[j] >= trTp)    : (lArr[j] <= trTp);
         bool hitT1 = (!trTp1Hit && trTp1 > 0) && ((trDir == 1) ? (hArr[j] >= trTp1) : (lArr[j] <= trTp1));
         bool closedNow = false;
         double exP = cArr[j];

         if(hitSl)      { closedNow = true; exP = trCurSl; }
         else if(hitTp) { closedNow = true; exP = trTp; }
         else
         {
            if(hitT1)
            {
               trTp1Hit = true; trBanked = 0.75; trRemW = 0.50;
               double beP = trEntry + (trDir == 1 ? 0.05 * trRisk : -0.05 * trRisk);
               trCurSl = (trDir == 1) ? MathMax(trCurSl, beP) : MathMin(trCurSl, beP);
            }
            if(j < n - 1)
            {
               if(dk != trSigDk || nm >= eodNm) { closedNow = true; exP = cArr[j]; }
               else if(trExitType == "PART50_TRAIL" && trTp1Hit)
               {
                  double cand = (trDir == 1) ? MathMin(e20[j] - 0.40 * a, cArr[j] - 0.15 * a)
                                             : MathMax(e20[j] + 0.40 * a, cArr[j] + 0.15 * a);
                  if((trDir == 1 && cand > trCurSl && cand < cArr[j]) || (trDir == -1 && cand < trCurSl && cand > cArr[j]))
                     trCurSl = cand;
               }
            }
         }

         if(InpShowTradeBoxes && (closedNow || j == n - 1) && j > n - 300)
         {
            string tid = g_pfx + "TR_" + IntegerToString(trCount) + "_";
            double tpVis = (trTp1 > 0) ? trTp1 : trTp;
            DrawRect(tid + "R", trEntryT, trEntry, time[idx], trInitSl, clrMaroon, true);
            DrawRect(tid + "P", trEntryT, trEntry, time[idx], tpVis,    clrDarkGreen, true);
            DrawTrend(tid + "EN", trEntryT, trEntry, time[idx], trEntry, clrSilver, STYLE_DASH, 1);
            DrawTrend(tid + "SL", trEntryT, trCurSl, time[idx], trCurSl, trTp1Hit ? clrGold : clrTomato, STYLE_SOLID, 2);
            DrawTrend(tid + "TP", trEntryT, tpVis,   time[idx], tpVis,   clrMediumSpringGreen, STYLE_DASH, 1);
         }

         if(closedNow)
         {
            double remR = (trDir == 1) ? (exP - trEntry) / trRisk : (trEntry - exP) / trRisk;
            double pnlR = trBanked + trRemW * MathMax(-1.0, remR);
            stClosed++; stNetR += pnlR;
            if(pnlR > 0.05) { stWins++; stGrossW += pnlR; }
            else if(pnlR < -0.05) stGrossL += -pnlR;
            trDir = 0;
         }
      }

      // Update Structural Zones
      if(dk != curDk)
      {
         curDk = dk;
         onh = hArr[j]; onl = lArr[j]; onhLock = 0; onlLock = 0;
         macHi = -1e18; macLo = 1e18; macLocked = false;
         or5Hi = 0; or5Lo = 0; swpMacLo = false; swpMacHi = false;
         vwAct = false; vwPv = 0; vwV = 0;
         macT1 = 0; macT2 = 0; onT1 = 0; or5T1 = 0;
      }
      if(nm < 510) { if(hArr[j] > onh) onh = hArr[j]; if(lArr[j] < onl) onl = lArr[j]; }
      if(nm >= 510 && onhLock == 0) { onhLock = onh; onlLock = onl; onT1 = time[idx]; }
      if(nm >= 510 && nm < 570)
      {
         if(macT1 == 0) macT1 = time[idx];
         macT2 = time[idx];
         if(hArr[j] > macHi) macHi = hArr[j];
         if(lArr[j] < macLo) macLo = lArr[j];
         if(nm + barMin >= 570) macLocked = true;
      }
      else if(nm >= 570 && macHi > -1e17) macLocked = true;
      if(nm == 570) { or5Hi = hArr[j]; or5Lo = lArr[j]; or5T1 = time[idx]; }

      // Draw zones on last 3 sessions cleanly
      if(j > n - 260 && nm < 960)
      {
         string dkStr = IntegerToString(dk);
         if(InpShowMacroBox && macT1 > 0 && macHi > -1e17)
            DrawRect(g_pfx + "MAC_" + dkStr, macT1, macHi, macT2 + tfSec, macLo, C'14,58,86', true);
         if(InpShowOnhl && onT1 > 0 && onhLock > 0)
         {
            DrawTrend(g_pfx + "ONH_" + dkStr, onT1, onhLock, time[idx], onhLock, clrMediumOrchid, STYLE_DASH, 1);
            DrawTrend(g_pfx + "ONL_" + dkStr, onT1, onlLock, time[idx], onlLock, clrMediumOrchid, STYLE_DASH, 1);
         }
         if(InpShowOr5 && or5T1 > 0 && or5Hi > 0)
            DrawRect(g_pfx + "OR5_" + dkStr, or5T1, or5Hi, or5T1 + tfSec * 4, or5Lo, C'15,75,45', true);
      }

      // NY 08:30 Anchored VWAP
      double vwNow = 0.0;
      if(nm >= 510 && nm < 960)
      {
         double tpPx = (hArr[j] + lArr[j] + cArr[j]) / 3.0;
         double v0 = MathMax(1.0, (double)tick_volume[idx]);
         if(!vwAct) { vwAct = true; vwPv = tpPx * v0; vwV = v0; }
         else       { vwPv += tpPx * v0; vwV += v0; }
         vwNow = vwPv / MathMax(1.0, vwV);
         BufVwap[idx] = vwNow;
      }

      // Closed-bar Signal Evaluation (j < n - 1 -> 0% Repaint!)
      if(!InpShowSignals || mode == EVE_PRESET_ZONES_ONLY || j < 55 || j >= n - 1) continue;
      if(trDir != 0 || pendDir != 0 || nm < 510 || nm > 705) continue;

      bool isDz = InpBlockDeadZone && (mode == EVE_PRESET_NAS_BOTH || mode == EVE_PRESET_NAS_VWAP || mode == EVE_PRESET_NAS_MACRO) && (nm >= 555 && nm < 570);
      double r0 = MathMax(_Point, hArr[j] - lArr[j]);
      double br0 = MathAbs(cArr[j] - oArr[j]) / r0;
      double clv0 = (cArr[j] - lArr[j]) / r0;
      bool isB = cArr[j] > oArr[j], isS = cArr[j] < oArr[j];
      bool macUp = (hb4 == 1 && (db1 >= 0 || hb1 == 1));
      bool macDn = (hb4 == -1 && (db1 <= 0 || hb1 == -1));

      if((mode == EVE_PRESET_NAS_BOTH || mode == EVE_PRESET_NAS_VWAP) && !isDz && nm >= 535 && vwNow > 0 && lastVwapDay != dk)
      {
         if(macUp && e9[j] > e20[j] && lArr[j] <= vwNow + 0.30 * a && cArr[j] > vwNow && isB && br0 >= 0.44 && clv0 >= 0.62)
         { pendDir = 1; pendSetup = "VWAP PB"; pendExit = "PART50_TRAIL"; pendSl = MathMin(MathMin(lArr[j], lArr[j-1]), vwNow) - InpSlPadAtr * a; pendAtr = a; pendDk = dk; lastVwapDay = dk; }
         else if(macDn && e9[j] < e20[j] && hArr[j] >= vwNow - 0.30 * a && cArr[j] < vwNow && isS && br0 >= 0.44 && clv0 <= 0.38)
         { pendDir = -1; pendSetup = "VWAP PB"; pendExit = "PART50_TRAIL"; pendSl = MathMax(MathMax(hArr[j], hArr[j-1]), vwNow) + InpSlPadAtr * a; pendAtr = a; pendDk = dk; lastVwapDay = dk; }
      }
      if(pendDir == 0 && (mode == EVE_PRESET_NAS_BOTH || mode == EVE_PRESET_NAS_MACRO) && macLocked && nm >= 570 && nm <= 690 && vwNow > 0 && lastMacroDay != dk)
      {
         double macW = macHi - macLo;
         if(macW >= 0.5 * a && macW <= 4.0 * a)
         {
            if(isB && cArr[j] > macHi && cArr[j-1] <= macHi && cArr[j] > vwNow && hb4 == 1 && r0 >= 0.75 * a && br0 >= 0.42)
            { pendDir = 1; pendSetup = "MACRO BRK"; pendExit = "PART50_TRAIL"; pendSl = MathMin(lArr[j], 0.5 * (macHi + macLo)) - 0.20 * a; pendAtr = a; pendDk = dk; lastMacroDay = dk; }
            else if(isS && cArr[j] < macLo && cArr[j-1] >= macLo && cArr[j] < vwNow && hb4 == -1 && r0 >= 0.75 * a && br0 >= 0.42)
            { pendDir = -1; pendSetup = "MACRO BRK"; pendExit = "PART50_TRAIL"; pendSl = MathMax(hArr[j], 0.5 * (macHi + macLo)) + 0.20 * a; pendAtr = a; pendDk = dk; lastMacroDay = dk; }
         }
      }
      if(pendDir == 0 && mode == EVE_PRESET_XAU_JUDAS && macLocked && nm >= 570 && (macHi - macLo) >= 0.6 * a && lastJudasDay != dk)
      {
         bool dowOk = !InpGoldMonWedOnly || (dow == 1 || dow == 2 || dow == 3);
         if(lArr[j] < macLo) swpMacLo = true;
         if(hArr[j] > macHi) swpMacHi = true;
         double macMid = 0.5 * (macHi + macLo);
         if(dowOk)
         {
            if(swpMacLo && isB && cArr[j] > macLo && cArr[j] < macMid + 0.35 * a && br0 >= 0.44 && clv0 >= 0.60 && (hb4 >= 0 || hb1 == 1))
            { pendDir = 1; pendSetup = "JUDAS GOLD"; pendExit = InpGoldMonWedOnly ? "FULL_2R" : "PART50_TRAIL"; pendSl = MathMin(lArr[j], lArr[j-1]) - InpSlPadAtr * a; pendAtr = a; pendDk = dk; swpMacLo = false; lastJudasDay = dk; }
            else if(swpMacHi && isS && cArr[j] < macHi && cArr[j] > macMid - 0.35 * a && br0 >= 0.44 && clv0 <= 0.40 && (hb4 <= 0 || hb1 == -1))
            { pendDir = -1; pendSetup = "JUDAS GOLD"; pendExit = InpGoldMonWedOnly ? "FULL_2R" : "PART50_TRAIL"; pendSl = MathMax(hArr[j], hArr[j-1]) + InpSlPadAtr * a; pendAtr = a; pendDk = dk; swpMacHi = false; lastJudasDay = dk; }
         }
      }

      if(pendDir == 1)  BufBuy[idx]  = lArr[j] - 0.35 * a;
      if(pendDir == -1) BufSell[idx] = hArr[j] + 0.35 * a;

      if(InpEnableAlerts && pendDir != 0 && j == n - 2 && time[idx] != g_lastAlertBar)
      {
         g_lastAlertBar = time[idx];
         Alert("Evening VN Pro v2.0 ", (pendDir == 1 ? "BUY " : "SELL "), pendSetup, " on ", _Symbol);
      }
   }

   // Render Clean HUD (Verified NY / VN / UTC / Offset Clock + Avg RR Stats)
   if(InpShowHud && !MQLInfoInteger(MQL_TESTER))
   {
      datetime nowUtc = BarTimeToUtc(time[rates_total - 1]);
      int dkN, nmN, dowN; bool dstN;
      GetNyInfo(nowUtc, dkN, nmN, dowN, dstN);
      MqlDateTime dtUtc, dtVn;
      TimeToStruct(nowUtc, dtUtc);
      TimeToStruct(nowUtc + 7 * 3600, dtVn);
      int bOffH = GetBrokerGmtOffsetSec(time[rates_total - 1]) / 3600;
      double wrP = (stClosed > 0) ? ((double)stWins / stClosed * 100.0) : 0.0;
      double avgW = (stWins > 0) ? (stGrossW / stWins) : 0.0;
      int lCnt = stClosed - stWins;
      double avgL = (lCnt > 0 && stGrossL > 0) ? (stGrossL / lCnt) : 1.0;
      double avgRr = (avgW > 0) ? (avgW / MathMax(0.01, avgL)) : 0.0;
      double pfV = (stGrossL > 0) ? MathMin(9.99, stGrossW / stGrossL) : ((stGrossW > 0) ? 9.99 : 0.0);

      string clk = StringFormat("NY %02d:%02d %s | VN %02d:%02d | UTC %02d:%02d | Brk GMT+%d",
                                nmN / 60, nmN % 60, dstN ? "EDT" : "EST", dtVn.hour, dtVn.min, dtUtc.hour, dtUtc.min, bOffH);
      string liveS = (trDir != 0) ? StringFormat("LIVE %s %s | En:%.2f SL:%.2f", (trDir==1?"BUY":"SELL"), trSetup, trEntry, trCurSl)
                                  : (isFx ? "CANH BAO: FX FAIL M1-EXACT (Spread/OOS)" : "Cho tin hieu dong nen (0% Repaint)");
      string statS = StringFormat("T:%d | WR:%.1f%% | AvgRR:%.2fx | PF:%.2f | Net:%+.1fR", stClosed, wrP, avgRr, pfV, stNetR);

      DrawHudLabel(g_pfx + "H1", 14, 20, "EVENING VN MULTI-ASSET PRO v2.0 • " + _Symbol, clrWhite, 10);
      DrawHudLabel(g_pfx + "H2", 14, 38, clk, clrDeepSkyBlue, 9);
      DrawHudLabel(g_pfx + "H3", 14, 54, liveS, (trDir != 0) ? clrGold : (isFx ? clrTomato : clrSilver), 9);
      DrawHudLabel(g_pfx + "H4", 14, 70, statS, (stNetR >= 0) ? clrMediumSpringGreen : clrTomato, 9);
   }

   return rates_total;
}
//+------------------------------------------------------------------+
