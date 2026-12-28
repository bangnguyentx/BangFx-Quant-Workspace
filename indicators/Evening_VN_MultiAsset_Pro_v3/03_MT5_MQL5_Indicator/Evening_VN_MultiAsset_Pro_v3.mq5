//+------------------------------------------------------------------+
//|                                  Evening_VN_MultiAsset_Pro_v3.mq5|
//|   Evening VN Multi-Asset Pro v3.0 — 6 Verified Methods (M5..M30) |
//|   - Pure Wilder RMA ComputeWilderATR() & ComputeWilderRSI()      |
//|   - Per-Bar Historical US-DST Broker Offset (Vantage/FTMO)       |
//|   - 6 Independent Method Toggles + Live Moving Entry/SL/TP Boxes |
//+------------------------------------------------------------------+
#property copyright "BangFx Quant Workspace"
#property version   "3.00"
#property indicator_chart_window
#property indicator_buffers 6
#property indicator_plots   6

#property indicator_label1  "NY 08:30 VWAP"
#property indicator_type1   DRAW_LINE
#property indicator_color1  clrOrange
#property indicator_width1  2

#property indicator_label2  "VWAP +1.45 Sigma"
#property indicator_type2   DRAW_LINE
#property indicator_color2  clrDarkGoldenrod
#property indicator_style2  STYLE_DOT

#property indicator_label3  "VWAP -1.45 Sigma"
#property indicator_type3   DRAW_LINE
#property indicator_color3  clrDarkGoldenrod
#property indicator_style3  STYLE_DOT

#property indicator_label4  "EMA 20 Trail Axis"
#property indicator_type4   DRAW_LINE
#property indicator_color4  clrDodgerBlue
#property indicator_width4  1

#property indicator_label5  "Evening VN v3 BUY"
#property indicator_type5   DRAW_ARROW
#property indicator_color5  clrMediumSpringGreen
#property indicator_width5  2

#property indicator_label6  "Evening VN v3 SELL"
#property indicator_type6   DRAW_ARROW
#property indicator_color6  clrTomato
#property indicator_width6  2

enum ENUM_CTX_MODE_V3
{
   CTX_AUTO_BEST   = 0, // Auto Toi Uu Tung Phuong Phap (H4 / D1 / M30)
   CTX_SINGLE_PURE = 1, // 1 Khung Don Le Thuan (0 HTF)
   CTX_FORCE_H4    = 2, // Loc H4 Bias
   CTX_FORCE_D1    = 3, // Loc D1 Bias
   CTX_FORCE_M30   = 4, // Loc M30 Bias
   CTX_FORCE_H1    = 5  // Loc H1 Bias
};

enum ENUM_BROKER_TZ_V3
{
   TZ_AUTO_USDST_GMT23 = 0, // Auto Broker US-DST (GMT+2 Dong / GMT+3 He - Vantage/FTMO)
   TZ_PURE_UTC         = 1, // Pure UTC (GMT+0)
   TZ_AUTO_TIMEGMT     = 2, // Auto Current TimeCurrent()-TimeGMT()
   TZ_MANUAL_OFFSET    = 3  // Manual Offset (Gio)
};

input group "=== 1. Bat/Tat Doc Lap 6 Phuong Phap v3.0 ==="
input bool              InpAutoMatchTf    = true; // Tu khop phuong phap theo Ma & Khung hien tai
input bool              InpEnM1VwapSnap   = true; // M1: XAUUSD M5 VWAP +-1.45s Snap (+50.1%)
input bool              InpEnM2JudasMacro = true; // M2: XAUUSD M10 Judas Macro Reclaim (+48.5%)
input bool              InpEnM3NasVwapPb  = true; // M3: NAS100 M15 08:30 VWAP Trend PB (+24.6%)
input bool              InpEnM4OrOpenM30  = true; // M4: XAUUSD M30 09:30 Cash OR Break (+22.1%)
input bool              InpEnM5MacEdgePb  = true; // M5: XAUUSD M10 Macro Edge PB [M30] (+18.2%)
input bool              InpEnM6NasMacroBrk= true; // M6: NAS100 M15 Macro Box Break (+17.4%)

input group "=== 2. Boi Canh Khung, Loc Thu & Mui Gio ==="
input ENUM_CTX_MODE_V3  InpCtxMode        = CTX_AUTO_BEST;
input bool              InpUseIsDowFilter = true;  // Bat loc thu Auto-OFF chuan IS
input bool              InpCloseAt1230NY  = false; // Dong lenh 12:30 NY (false = 15:50 NY)
input bool              InpBlockDeadZone  = true;  // Cam NAS100 Vung Chet 09:15-09:29 NY
input ENUM_BROKER_TZ_V3 InpBrokerTzMode   = TZ_AUTO_USDST_GMT23;
input int               InpManualGmtOff   = 2;

input group "=== 3. Tin Hieu, Hop Entry/SL/TP & HUD ==="
input bool              InpShowSignals    = true;
input bool              InpShowTradeBoxes = true;
input double            InpSlPadAtr       = 0.22;
input int               InpMaxLookback    = 1400;
input bool              InpShowMacroBox   = true;
input bool              InpShowOnhl       = true;
input bool              InpShowOrBox      = true;
input bool              InpShowHud        = true;
input bool              InpEnableAlerts   = false;

double BufVwap[], BufVwU[], BufVwD[], BufEma20[], BufBuy[], BufSell[];
string g_pfx = "EVEVN3_";
datetime g_lastAlert = 0;

bool IsUsDstUtc(datetime utcTime)
{
   MqlDateTime dt; TimeToStruct(utcTime, dt);
   if(dt.mon < 3 || dt.mon > 11) return false;
   if(dt.mon > 3 && dt.mon < 11) return true;
   int dow1 = (dt.day_of_week - ((dt.day - 1) % 7) + 7) % 7;
   if(dt.mon == 3)
   {
      int sun2 = 1 + ((7 - dow1) % 7) + 7;
      return (dt.day > sun2) || (dt.day == sun2 && dt.hour >= 7);
   }
   int sun1 = 1 + ((7 - dow1) % 7);
   return (dt.day < sun1) || (dt.day == sun1 && dt.hour < 6);
}

int GetBrokerGmtOffsetSec(datetime barServerTime)
{
   if(InpBrokerTzMode == TZ_PURE_UTC) return 0;
   if(InpBrokerTzMode == TZ_MANUAL_OFFSET) return InpManualGmtOff * 3600;
   if(InpBrokerTzMode == TZ_AUTO_TIMEGMT)
      return (int)MathRound((double)(TimeCurrent() - TimeGMT()) / 900.0) * 900;
   return IsUsDstUtc(barServerTime - 2 * 3600) ? (3 * 3600) : (2 * 3600);
}

datetime BarTimeToUtc(datetime t) { return t - GetBrokerGmtOffsetSec(t); }

void GetNyInfo(datetime utcTime, int &nyDay, int &nyMod, int &nyDow, bool &isDst)
{
   isDst = IsUsDstUtc(utcTime);
   MqlDateTime dt; TimeToStruct(utcTime + (isDst ? -4 * 3600 : -5 * 3600), dt);
   nyDay = dt.year * 10000 + dt.mon * 100 + dt.day;
   nyMod = dt.hour * 60 + dt.min;
   nyDow = dt.day_of_week;
}

void ComputeWilderATR(const double &high[], const double &low[], const double &close[], const double &open[], int n, int period, double &out[])
{
   ArrayResize(out, n);
   double sumTr = 0.0;
   for(int i = 0; i < n; i++)
   {
      double pc = (i > 0) ? close[i - 1] : open[i];
      double tr = MathMax(high[i] - low[i], MathMax(MathAbs(high[i] - pc), MathAbs(low[i] - pc)));
      if(i < period) { sumTr += tr; out[i] = sumTr / (double)(i + 1); }
      else           out[i] = (out[i - 1] * (period - 1) + tr) / (double)period;
   }
}

void ComputeWilderRSI(const double &close[], int n, int period, double &out[])
{
   ArrayResize(out, n);
   double ag = 0.0, al = 0.0;
   for(int i = 0; i < n; i++)
   {
      if(i == 0) { out[0] = 50.0; continue; }
      double chg = close[i] - close[i - 1];
      double g = (chg > 0) ? chg : 0.0, l = (chg < 0) ? -chg : 0.0;
      if(i <= period)
      {
         ag += g / (double)period; al += l / (double)period;
         out[i] = (al <= 1e-10) ? 100.0 : (100.0 - 100.0 / (1.0 + ag / al));
      }
      else
      {
         ag = (ag * (period - 1) + g) / (double)period;
         al = (al * (period - 1) + l) / (double)period;
         out[i] = (al <= 1e-10) ? 100.0 : (100.0 - 100.0 / (1.0 + ag / al));
      }
   }
}

void ComputeEMA(const double &src[], int n, int period, double &out[])
{
   ArrayResize(out, n);
   double k = 2.0 / (double)(period + 1);
   for(int i = 0; i < n; i++) out[i] = (i == 0) ? src[0] : (src[i] * k + out[i - 1] * (1.0 - k));
}

bool CheckCtxV3(int dir, int defCtx, int bM30, int bH1, int bH4, int bD1)
{
   int uc = defCtx; // 0=SINGLE, 1=M30, 2=H1, 3=H4, 4=D1
   if(InpCtxMode == CTX_SINGLE_PURE) uc = 0;
   else if(InpCtxMode == CTX_FORCE_M30) uc = 1;
   else if(InpCtxMode == CTX_FORCE_H1)  uc = 2;
   else if(InpCtxMode == CTX_FORCE_H4)  uc = 3;
   else if(InpCtxMode == CTX_FORCE_D1)  uc = 4;
   if(uc == 0) return true;
   if(uc == 1) return (bM30 == dir);
   if(uc == 2) return (bH1  == dir);
   if(uc == 4) return (bD1  == dir);
   return (bH4 == dir);
}

void DrawRect(string name, datetime t1, double p1, datetime t2, double p2, color clr)
{
   if(ObjectFind(0, name) < 0) ObjectCreate(0, name, OBJ_RECTANGLE, 0, t1, p1, t2, p2);
   else { ObjectMove(0, name, 0, t1, p1); ObjectMove(0, name, 1, t2, p2); }
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_FILL, true);
   ObjectSetInteger(0, name, OBJPROP_BACK, true);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void DrawTrend(string name, datetime t1, double p1, datetime t2, double p2, color clr, ENUM_LINE_STYLE st, int w)
{
   if(ObjectFind(0, name) < 0) ObjectCreate(0, name, OBJ_TREND, 0, t1, p1, t2, p2);
   else { ObjectMove(0, name, 0, t1, p1); ObjectMove(0, name, 1, t2, p2); }
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_STYLE, st);
   ObjectSetInteger(0, name, OBJPROP_WIDTH, w);
   ObjectSetInteger(0, name, OBJPROP_RAY_RIGHT, false);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void DrawHud(string name, int x, int y, string txt, color clr, int fs = 9)
{
   if(ObjectFind(0, name) < 0) ObjectCreate(0, name, OBJ_LABEL, 0, 0, 0);
   ObjectSetInteger(0, name, OBJPROP_CORNER, CORNER_RIGHT_UPPER);
   ObjectSetInteger(0, name, OBJPROP_ANCHOR, ANCHOR_RIGHT_UPPER);
   ObjectSetInteger(0, name, OBJPROP_XDISTANCE, x);
   ObjectSetInteger(0, name, OBJPROP_YDISTANCE, y);
   ObjectSetString(0, name, OBJPROP_TEXT, txt);
   ObjectSetString(0, name, OBJPROP_FONT, "Consolas");
   ObjectSetInteger(0, name, OBJPROP_FONTSIZE, fs);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

int OnInit()
{
   SetIndexBuffer(0, BufVwap,  INDICATOR_DATA);
   SetIndexBuffer(1, BufVwU,   INDICATOR_DATA);
   SetIndexBuffer(2, BufVwD,   INDICATOR_DATA);
   SetIndexBuffer(3, BufEma20, INDICATOR_DATA);
   SetIndexBuffer(4, BufBuy,   INDICATOR_DATA);
   SetIndexBuffer(5, BufSell,  INDICATOR_DATA);
   for(int k = 0; k < 6; k++) PlotIndexSetDouble(k, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   PlotIndexSetInteger(4, PLOT_ARROW, 233);
   PlotIndexSetInteger(5, PLOT_ARROW, 234);
   IndicatorSetString(INDICATOR_SHORTNAME, "Evening VN Multi-Asset Pro v3.0");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason) { ObjectsDeleteAll(0, g_pfx); }

int OnCalculate(const int rates_total, const int prev_calculated,
                const datetime &time[], const double &open[], const double &high[],
                const double &low[], const double &close[],
                const long &tick_volume[], const long &volume[], const int &spread[])
{
   if(rates_total < 80) return 0;
   static datetime lastBarT = 0;
   if(prev_calculated > 0 && time[rates_total - 1] == lastBarT) return rates_total;
   lastBarT = time[rates_total - 1];
   ObjectsDeleteAll(0, g_pfx);

   int start = MathMax(0, rates_total - MathMax(250, InpMaxLookback));
   int n = rates_total - start;
   double oA[], hA[], lA[], cA[], atr[], rsi[], e9[], e20[];
   ArrayResize(oA, n); ArrayResize(hA, n); ArrayResize(lA, n); ArrayResize(cA, n);
   for(int j = 0; j < n; j++)
   {
      int idx = start + j;
      oA[j] = open[idx]; hA[j] = high[idx]; lA[j] = low[idx]; cA[j] = close[idx];
      BufVwap[idx] = EMPTY_VALUE; BufVwU[idx] = EMPTY_VALUE; BufVwD[idx] = EMPTY_VALUE;
      BufEma20[idx] = EMPTY_VALUE; BufBuy[idx] = EMPTY_VALUE; BufSell[idx] = EMPTY_VALUE;
   }
   ComputeWilderATR(hA, lA, cA, oA, n, 14, atr);
   ComputeWilderRSI(cA, n, 14, rsi);
   ComputeEMA(cA, n, 9, e9);
   ComputeEMA(cA, n, 20, e20);

   string symUp = _Symbol; StringToUpper(symUp);
   bool isNas  = (StringFind(symUp, "NAS") >= 0 || StringFind(symUp, "US100") >= 0 || StringFind(symUp, "NDX") >= 0 || StringFind(symUp, "USTEC") >= 0);
   bool isGold = (StringFind(symUp, "XAU") >= 0 || StringFind(symUp, "GOLD") >= 0);
   int tfSec = PeriodSeconds(_Period), barMin = MathMax(1, tfSec / 60);
   int eodNm = InpCloseAt1230NY ? 750 : 950;

   bool runM1 = InpEnM1VwapSnap   && (!InpAutoMatchTf || (isGold && barMin == 5));
   bool runM2 = InpEnM2JudasMacro && (!InpAutoMatchTf || (isGold && (barMin == 10 || barMin == 15)));
   bool runM3 = InpEnM3NasVwapPb  && (!InpAutoMatchTf || (isNas  && barMin == 15));
   bool runM4 = InpEnM4OrOpenM30  && (!InpAutoMatchTf || (isGold && barMin == 30));
   bool runM5 = InpEnM5MacEdgePb  && (!InpAutoMatchTf || (isGold && barMin == 10));
   bool runM6 = InpEnM6NasMacroBrk&& (!InpAutoMatchTf || (isNas  && barMin == 15));

   MqlRates rM30[], rH1[], rH4[], rD1[];
   int nM30 = CopyRates(_Symbol, PERIOD_M30, 0, 600, rM30);
   int nH1  = CopyRates(_Symbol, PERIOD_H1,  0, 500, rH1);
   int nH4  = CopyRates(_Symbol, PERIOD_H4,  0, 300, rH4);
   int nD1  = CopyRates(_Symbol, PERIOD_D1,  0, 120, rD1);
   double c30[], ef30[], es30[], c1[], ef1[], es1[], c4[], ef4[], es4[], cd[], efd[], esd[];
   if(nM30 > 50) { ArrayResize(c30, nM30); for(int k=0;k<nM30;k++) c30[k]=rM30[k].close; ComputeEMA(c30,nM30,20,ef30); ComputeEMA(c30,nM30,50,es30); }
   if(nH1  > 50) { ArrayResize(c1,  nH1);  for(int k=0;k<nH1; k++) c1[k] =rH1[k].close;  ComputeEMA(c1, nH1, 20,ef1);  ComputeEMA(c1, nH1, 50,es1); }
   if(nH4  > 50) { ArrayResize(c4,  nH4);  for(int k=0;k<nH4; k++) c4[k] =rH4[k].close;  ComputeEMA(c4, nH4, 20,ef4);  ComputeEMA(c4, nH4, 50,es4); }
   if(nD1  > 20) { ArrayResize(cd,  nD1);  for(int k=0;k<nD1; k++) cd[k] =rD1[k].close;  ComputeEMA(cd, nD1, 10,efd);  ComputeEMA(cd, nD1, 20,esd); }

   int p30 = 0, p1 = 0, p4 = 0, pd = 0, curDk = -1;
   double onh = -1e18, onl = 1e18, onhL = 0, onlL = 0, macHi = -1e18, macLo = 1e18, orHi = 0, orLo = 0;
   bool macLock = false, orLock = false, orDone = false, swpLo = false, swpHi = false, vwAct = false;
   double vwPv = 0, vwP2v = 0, vwV = 0;
   datetime macT1 = 0, macT2 = 0, onT1 = 0, orT1 = 0;
   int macBrkDir = 0, macBrkBar = -999, cntM1 = 0, cntM2 = 0, cntM3 = 0, cntM4 = 0, cntM5 = 0, cntM6 = 0;

   int trDir = 0, trDk = -1, pDir = 0, pDk = -1, trCnt = 0, stClosed = 0, stWins = 0;
   string trName = "", pName = "", trEx = "", pEx = "";
   double trEn = 0, trInitSl = 0, trCurSl = 0, trTp1 = 0, trTp = 0, trRisk = 0, trBanked = 0, trRemW = 1.0, trPartW = 0, trTrK = 0.4;
   double pSl = 0, pAtr = 0, stGW = 0, stGL = 0, stNetR = 0;
   bool trTp1Hit = false, trUseTr = false;
   datetime trEnT = 0;

   for(int j = 0; j < n; j++)
   {
      int idx = start + j;
      BufEma20[idx] = e20[j];
      datetime utcT = BarTimeToUtc(time[idx]);
      int dk, nm, dow; bool isDst;
      GetNyInfo(utcT, dk, nm, dow, isDst);
      double a = (atr[j] > 1e-10) ? atr[j] : MathMax(_Point, hA[j] - lA[j]);

      datetime chCloseUtc = utcT + tfSec;
      while(p30 + 1 < nM30 && (BarTimeToUtc(rM30[p30+1].time) + 1800)  <= chCloseUtc) p30++;
      while(p1  + 1 < nH1  && (BarTimeToUtc(rH1[p1+1].time)   + 3600)  <= chCloseUtc) p1++;
      while(p4  + 1 < nH4  && (BarTimeToUtc(rH4[p4+1].time)   + 14400) <= chCloseUtc) p4++;
      while(pd  + 1 < nD1  && (BarTimeToUtc(rD1[pd+1].time)   + 86400) <= chCloseUtc) pd++;

      int bM30 = (nM30 > 50 && p30 >= 50) ? ((ef30[p30]>es30[p30] && c30[p30]>es30[p30]) ? 1 : ((ef30[p30]<es30[p30] && c30[p30]<es30[p30]) ? -1 : 0)) : 0;
      int bH1  = (nH1  > 50 && p1  >= 50) ? ((ef1[p1]>es1[p1] && c1[p1]>es1[p1]) ? 1 : ((ef1[p1]<es1[p1] && c1[p1]<es1[p1]) ? -1 : 0)) : 0;
      int bH4  = (nH4  > 50 && p4  >= 50) ? ((ef4[p4]>es4[p4] && c4[p4]>es4[p4]) ? 1 : ((ef4[p4]<es4[p4] && c4[p4]<es4[p4]) ? -1 : 0)) : 0;
      int bD1  = (nD1  > 20 && pd  >= 20) ? ((efd[pd]>esd[pd] && cd[pd]>esd[pd]) ? 1 : ((efd[pd]<esd[pd] && cd[pd]<esd[pd]) ? -1 : 0)) : 0;

      if(pDir != 0 && trDir == 0)
      {
         double enP = oA[j], slP = pSl;
         if(pDir == 1) { slP = MathMin(slP, enP - 0.45 * pAtr); slP = MathMax(slP, enP - 2.40 * pAtr); }
         else          { slP = MathMax(slP, enP + 0.45 * pAtr); slP = MathMin(slP, enP + 2.40 * pAtr); }
         double rk = MathAbs(enP - slP);
         if(rk > _Point * 10)
         {
            double rrTp = (pEx=="FULL_2R") ? 2.0 : ((pEx=="FULL_3R" || pEx=="PART50_3R") ? 3.0 : (pEx=="PART33_TRAIL" ? 10.0 : 8.0));
            double tp1R = (pEx=="PART50_3R" || pEx=="PART50_TRAIL" || pEx=="PART33_TRAIL") ? 1.5 : 0.0;
            trPartW = (pEx=="PART33_TRAIL") ? 0.33 : ((pEx=="PART50_3R" || pEx=="PART50_TRAIL") ? 0.50 : 0.0);
            trUseTr = (pEx=="PART50_TRAIL" || pEx=="PART33_TRAIL");
            trTrK   = (pEx=="PART33_TRAIL") ? 0.45 : 0.40;
            trDir = pDir; trName = pName; trEx = pEx; trDk = pDk;
            trEn = enP; trInitSl = slP; trCurSl = slP; trRisk = rk;
            trTp1 = (tp1R > 0) ? (enP + (pDir==1 ? tp1R*rk : -tp1R*rk)) : 0.0;
            trTp  = enP + (pDir==1 ? rrTp*rk : -rrTp*rk);
            trTp1Hit = false; trBanked = 0; trRemW = 1.0; trEnT = time[idx]; trCnt++;
         }
         pDir = 0;
      }

      if(trDir != 0)
      {
         bool hitSl = (trDir==1) ? (lA[j] <= trCurSl) : (hA[j] >= trCurSl);
         bool hitTp = (trDir==1) ? (hA[j] >= trTp)    : (lA[j] <= trTp);
         bool hitT1 = (!trTp1Hit && trTp1 > 0) && ((trDir==1) ? (hA[j] >= trTp1) : (lA[j] <= trTp1));
         bool closedNow = false; double exP = cA[j];
         if(hitSl)      { closedNow = true; exP = trCurSl; }
         else if(hitTp) { closedNow = true; exP = trTp; }
         else
         {
            if(hitT1)
            {
               trTp1Hit = true; trBanked = trPartW * 1.5; trRemW = 1.0 - trPartW;
               double beP = trEn + (trDir==1 ? 0.05*trRisk : -0.05*trRisk);
               trCurSl = (trDir==1) ? MathMax(trCurSl, beP) : MathMin(trCurSl, beP);
            }
            if(j < n - 1)
            {
               if(dk != trDk || nm >= eodNm) { closedNow = true; exP = cA[j]; }
               else if(trUseTr && trTp1Hit)
               {
                  double cand = (trDir==1) ? MathMin(e20[j] - trTrK*a, cA[j] - 0.15*a) : MathMax(e20[j] + trTrK*a, cA[j] + 0.15*a);
                  if((trDir==1 && cand > trCurSl && cand < cA[j]) || (trDir==-1 && cand < trCurSl && cand > cA[j])) trCurSl = cand;
               }
            }
         }
         if(InpShowTradeBoxes && (closedNow || j == n - 1) && j > n - 350)
         {
            string tid = g_pfx + "T" + IntegerToString(trCnt) + "_";
            double tpV = (trTp1 > 0) ? trTp1 : trTp;
            DrawRect(tid + "R", trEnT, trEn, time[idx], trInitSl, clrMaroon);
            DrawRect(tid + "P", trEnT, trEn, time[idx], tpV,      clrDarkGreen);
            DrawTrend(tid + "EN", trEnT, trEn,    time[idx], trEn,    clrSilver, STYLE_DASH, 1);
            DrawTrend(tid + "SL", trEnT, trCurSl, time[idx], trCurSl, trTp1Hit ? clrGold : clrTomato, STYLE_SOLID, 2);
            DrawTrend(tid + "TP", trEnT, tpV,     time[idx], tpV,     clrMediumSpringGreen, STYLE_DASH, 1);
         }
         if(closedNow)
         {
            double remR = (trDir==1) ? (exP - trEn)/trRisk : (trEn - exP)/trRisk;
            double pnlR = trBanked + trRemW * MathMax(-1.0, remR);
            stClosed++; stNetR += pnlR;
            if(pnlR > 0.05) { stWins++; stGW += pnlR; } else if(pnlR < -0.05) stGL += -pnlR;
            trDir = 0;
         }
      }

      if(dk != curDk)
      {
         curDk = dk; onh = hA[j]; onl = lA[j]; onhL = 0; onlL = 0;
         macHi = -1e18; macLo = 1e18; macLock = false; orHi = 0; orLo = 0; orLock = false; orDone = false;
         swpLo = false; swpHi = false; vwAct = false; vwPv = 0; vwP2v = 0; vwV = 0;
         macT1 = 0; macT2 = 0; onT1 = 0; orT1 = 0; macBrkDir = 0; macBrkBar = -999;
         cntM1 = 0; cntM2 = 0; cntM3 = 0; cntM4 = 0; cntM5 = 0; cntM6 = 0;
      }
      if(nm < 510) { if(hA[j] > onh) onh = hA[j]; if(lA[j] < onl) onl = lA[j]; }
      if(nm >= 510 && onhL == 0) { onhL = onh; onlL = onl; onT1 = time[idx]; }
      if(nm >= 510 && nm < 570)
      {
         if(macT1 == 0) macT1 = time[idx];
         macT2 = time[idx];
         if(hA[j] > macHi) macHi = hA[j];
         if(lA[j] < macLo) macLo = lA[j];
         if(nm + barMin >= 570) macLock = true;
      }
      else if(nm >= 570 && macHi > -1e17) macLock = true;
      if(nm == 570) { orHi = hA[j]; orLo = lA[j]; orLock = true; orT1 = time[idx]; }

      if(j > n - 300 && nm < 960)
      {
         string dks = IntegerToString(dk);
         if(InpShowMacroBox && macT1 > 0 && macHi > -1e17) DrawRect(g_pfx + "MAC_" + dks, macT1, macHi, macT2 + tfSec, macLo, C'14,58,86');
         if(InpShowOnhl && onT1 > 0 && onhL > 0) { DrawTrend(g_pfx+"ONH_"+dks, onT1, onhL, time[idx], onhL, clrMediumOrchid, STYLE_DASH, 1); DrawTrend(g_pfx+"ONL_"+dks, onT1, onlL, time[idx], onlL, clrMediumOrchid, STYLE_DASH, 1); }
         if(InpShowOrBox && orT1 > 0 && orHi > 0) DrawRect(g_pfx + "OR_" + dks, orT1, orHi, orT1 + tfSec * 3, orLo, C'15,75,45');
      }

      double vwNow = 0.0, vwSig = 0.0;
      if(nm >= 510 && nm < 960)
      {
         double tpPx = (hA[j] + lA[j] + cA[j]) / 3.0, v0 = MathMax(1.0, (double)tick_volume[idx]);
         if(!vwAct) { vwAct = true; vwPv = tpPx * v0; vwP2v = tpPx * tpPx * v0; vwV = v0; }
         else       { vwPv += tpPx * v0; vwP2v += tpPx * tpPx * v0; vwV += v0; }
         vwNow = vwPv / MathMax(1.0, vwV);
         vwSig = MathSqrt(MathMax(0.0, (vwP2v / MathMax(1.0, vwV)) - vwNow * vwNow));
         BufVwap[idx] = vwNow; BufVwU[idx] = vwNow + 1.45 * vwSig; BufVwD[idx] = vwNow - 1.45 * vwSig;
      }

      if(!InpShowSignals || j < 55 || j >= n - 1 || trDir != 0 || pDir != 0 || nm < 510 || nm > 705) continue;
      bool isDz = InpBlockDeadZone && isNas && (nm >= 555 && nm < 570);
      double r0 = MathMax(_Point, hA[j] - lA[j]), br0 = MathAbs(cA[j] - oA[j]) / r0, clv0 = (cA[j] - lA[j]) / r0;
      bool isB = cA[j] > oA[j], isS = cA[j] < oA[j];
      bool dow1245 = !InpUseIsDowFilter || (dow==1 || dow==2 || dow==4 || dow==5);
      bool dow1235 = !InpUseIsDowFilter || (dow==1 || dow==2 || dow==3 || dow==5);

      if(runM1 && dow1245 && cntM1 < 2 && !isDz && nm >= 540 && vwNow > 0 && vwSig > 0.25 * a)
      {
         double bD = vwNow - 1.45 * vwSig, bU = vwNow + 1.45 * vwSig;
         if(lA[j] < bD && cA[j] > bD && isB && rsi[j] < 45 && clv0 >= 0.58 && br0 >= 0.30 && CheckCtxV3(1, 3, bM30, bH1, bH4, bD1))
         { pDir=1; pName="M1:SNAP"; pEx="FULL_3R"; pSl=MathMin(lA[j],lA[j-1])-InpSlPadAtr*a; pAtr=a; pDk=dk; cntM1++; }
         else if(hA[j] > bU && cA[j] < bU && isS && rsi[j] > 55 && clv0 <= 0.42 && br0 >= 0.30 && CheckCtxV3(-1, 3, bM30, bH1, bH4, bD1))
         { pDir=-1; pName="M1:SNAP"; pEx="FULL_3R"; pSl=MathMax(hA[j],hA[j-1])+InpSlPadAtr*a; pAtr=a; pDk=dk; cntM1++; }
      }
      if(pDir == 0 && runM2 && macLock && nm >= 570 && (macHi - macLo) >= 0.6 * a)
      {
         if(lA[j] < macLo) swpLo = true;
         if(hA[j] > macHi) swpHi = true;
         double mMid = 0.5 * (macHi + macLo);
         bool is1Tf = (InpCtxMode == CTX_SINGLE_PURE);
         bool m2Ok = is1Tf ? (!InpUseIsDowFilter || (dow==1||dow==2||dow==3)) : dow1235;
         if(m2Ok && cntM2 < 1)
         {
            if(swpLo && isB && cA[j] > macLo && cA[j] < mMid + 0.35*a && br0 >= 0.42 && clv0 >= 0.58 && CheckCtxV3(1, 3, bM30, bH1, bH4, bD1))
            { pDir=1; pName="M2:JUDAS"; pEx=is1Tf?"FULL_2R":"FULL_3R"; pSl=MathMin(lA[j],lA[j-1])-InpSlPadAtr*a; pAtr=a; pDk=dk; swpLo=false; cntM2++; }
            else if(swpHi && isS && cA[j] < macHi && cA[j] > mMid - 0.35*a && br0 >= 0.42 && clv0 <= 0.42 && CheckCtxV3(-1, 3, bM30, bH1, bH4, bD1))
            { pDir=-1; pName="M2:JUDAS"; pEx=is1Tf?"FULL_2R":"FULL_3R"; pSl=MathMax(hA[j],hA[j-1])+InpSlPadAtr*a; pAtr=a; pDk=dk; swpHi=false; cntM2++; }
         }
      }
      if(pDir == 0 && runM3 && cntM3 < 2 && !isDz && nm >= 530 && vwNow > 0)
      {
         if(e9[j]>e20[j] && cA[j]>e20[j] && lA[j]<=vwNow+0.30*a && cA[j]>vwNow && isB && br0>=0.42 && clv0>=0.60 && CheckCtxV3(1, 4, bM30, bH1, bH4, bD1))
         { pDir=1; pName="M3:VWAP-PB"; pEx="PART33_TRAIL"; pSl=MathMin(MathMin(lA[j],lA[j-1]),vwNow)-InpSlPadAtr*a; pAtr=a; pDk=dk; cntM3++; }
         else if(e9[j]<e20[j] && cA[j]<e20[j] && hA[j]>=vwNow-0.30*a && cA[j]<vwNow && isS && br0>=0.42 && clv0<=0.40 && CheckCtxV3(-1, 4, bM30, bH1, bH4, bD1))
         { pDir=-1; pName="M3:VWAP-PB"; pEx="PART33_TRAIL"; pSl=MathMax(MathMax(hA[j],hA[j-1]),vwNow)+InpSlPadAtr*a; pAtr=a; pDk=dk; cntM3++; }
      }
      if(pDir == 0 && runM4 && dow1245 && cntM4 < 1 && orLock && !orDone && nm > 570 && vwNow > 0)
      {
         if(isB && cA[j]>orHi && cA[j]>vwNow && r0>=0.80*a && br0>=0.42 && CheckCtxV3(1, 3, bM30, bH1, bH4, bD1))
         { pDir=1; pName="M4:OR-M30"; pEx="FULL_2R"; pSl=MathMin(lA[j],orLo)-InpSlPadAtr*a; pAtr=a; pDk=dk; orDone=true; cntM4++; }
         else if(isS && cA[j]<orLo && cA[j]<vwNow && r0>=0.80*a && br0>=0.42 && CheckCtxV3(-1, 3, bM30, bH1, bH4, bD1))
         { pDir=-1; pName="M4:OR-M30"; pEx="FULL_2R"; pSl=MathMax(hA[j],orHi)+InpSlPadAtr*a; pAtr=a; pDk=dk; orDone=true; cntM4++; }
      }
      if(pDir == 0 && runM5 && macLock && nm >= 570 && nm <= 690 && vwNow > 0)
      {
         if(macBrkDir == 0) { if(cA[j]>macHi && isB) { macBrkDir=1; macBrkBar=j; } else if(cA[j]<macLo && isS) { macBrkDir=-1; macBrkBar=j; } }
         else if(dow1245 && cntM5 < 1 && j > macBrkBar && j <= macBrkBar + 12)
         {
            if(macBrkDir==1 && lA[j]<=macHi+0.30*a && cA[j]>macHi && cA[j]>vwNow && isB && br0>=0.42 && clv0>=0.60 && CheckCtxV3(1, 1, bM30, bH1, bH4, bD1))
            { pDir=1; pName="M5:MAC-PB"; pEx="PART50_3R"; pSl=MathMin(lA[j],macHi)-InpSlPadAtr*a; pAtr=a; pDk=dk; macBrkDir=99; cntM5++; }
            else if(macBrkDir==-1 && hA[j]>=macLo-0.30*a && cA[j]<macLo && cA[j]<vwNow && isS && br0>=0.42 && clv0<=0.40 && CheckCtxV3(-1, 1, bM30, bH1, bH4, bD1))
            { pDir=-1; pName="M5:MAC-PB"; pEx="PART50_3R"; pSl=MathMax(hA[j],macLo)+InpSlPadAtr*a; pAtr=a; pDk=dk; macBrkDir=99; cntM5++; }
         }
      }
      if(pDir == 0 && runM6 && cntM6 < 1 && macLock && nm >= 570 && nm <= 690 && vwNow > 0)
      {
         double mw = macHi - macLo;
         if(mw >= 0.5*a && mw <= 4.0*a)
         {
            if(isB && cA[j]>macHi && cA[j-1]<=macHi && cA[j]>vwNow && r0>=0.75*a && br0>=0.42 && CheckCtxV3(1, 3, bM30, bH1, bH4, bD1))
            { pDir=1; pName="M6:MAC-BRK"; pEx="PART50_TRAIL"; pSl=MathMin(lA[j],0.5*(macHi+macLo))-0.20*a; pAtr=a; pDk=dk; cntM6++; }
            else if(isS && cA[j]<macLo && cA[j-1]>=macLo && cA[j]<vwNow && r0>=0.75*a && br0>=0.42 && CheckCtxV3(-1, 3, bM30, bH1, bH4, bD1))
            { pDir=-1; pName="M6:MAC-BRK"; pEx="PART50_TRAIL"; pSl=MathMax(hA[j],0.5*(macHi+macLo))+0.20*a; pAtr=a; pDk=dk; cntM6++; }
         }
      }

      if(pDir == 1)  BufBuy[idx]  = lA[j] - 0.35 * a;
      if(pDir == -1) BufSell[idx] = hA[j] + 0.35 * a;
      if(InpEnableAlerts && pDir != 0 && j == n - 2 && time[idx] != g_lastAlert)
      {
         g_lastAlert = time[idx];
         Alert("Evening VN Pro v3.0 ", (pDir==1?"BUY ":"SELL "), pName, " on ", _Symbol);
      }
   }

   if(InpShowHud && !MQLInfoInteger(MQL_TESTER))
   {
      datetime nowU = BarTimeToUtc(time[rates_total - 1]);
      int dkN, nmN, dowN; bool dstN; GetNyInfo(nowU, dkN, nmN, dowN, dstN);
      MqlDateTime dtU, dtV; TimeToStruct(nowU, dtU); TimeToStruct(nowU + 7 * 3600, dtV);
      int bOffH = GetBrokerGmtOffsetSec(time[rates_total - 1]) / 3600;
      double wrP = (stClosed > 0) ? ((double)stWins / stClosed * 100.0) : 0.0;
      double avgW = (stWins > 0) ? (stGW / stWins) : 0.0;
      int lCnt = stClosed - stWins;
      double avgL = (lCnt > 0 && stGL > 0) ? (stGL / lCnt) : 1.0;
      double avgRr = (avgW > 0) ? (avgW / MathMax(0.01, avgL)) : 0.0;
      double pfV = (stGL > 0) ? MathMin(9.99, stGW / stGL) : ((stGW > 0) ? 9.99 : 0.0);
      DrawHud(g_pfx+"H1", 14, 18, StringFormat("EVENING VN PRO v3.0 • %s M%d", _Symbol, barMin), clrWhite, 10);
      DrawHud(g_pfx+"H2", 14, 36, StringFormat("NY %02d:%02d %s | VN %02d:%02d | UTC %02d:%02d | Brk GMT+%d", nmN/60, nmN%60, dstN?"EDT":"EST", dtV.hour, dtV.min, dtU.hour, dtU.min, bOffH), clrDeepSkyBlue, 9);
      DrawHud(g_pfx+"H3", 14, 52, (trDir!=0) ? StringFormat("LIVE %s En:%.2f SL:%.2f", trName, trEn, trCurSl) : "Cho tin hieu dong nen (0% Repaint)", (trDir!=0)?clrGold:clrSilver, 9);
      DrawHud(g_pfx+"H4", 14, 68, StringFormat("T:%d | WR:%.1f%% | AvgRR:%.2fx | PF:%.2f | Net:%+.1fR", stClosed, wrP, avgRr, pfV, stNetR), (stNetR>=0)?clrMediumSpringGreen:clrTomato, 9);
   }
   return rates_total;
}
//+------------------------------------------------------------------+
