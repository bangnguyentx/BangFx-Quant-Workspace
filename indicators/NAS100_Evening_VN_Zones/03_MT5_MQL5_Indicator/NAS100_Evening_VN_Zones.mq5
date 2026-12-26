//+------------------------------------------------------------------+
//| NAS100_Evening_VN_Zones.mq5                                      |
//| BangFx Quant Lab — Pure Structural Zones (ZERO Buy/Sell Arrows!) |
//| Target: NAS100 Evening VN (08:30-12:00 NY | 19:30 DST / 20:30 STD)|
//| Auto US DST via TimeGMT() + ComputeWilderATR() (0 iATR()!)       |
//+------------------------------------------------------------------+
#property copyright "BangFx Quant Lab (2026)"
#property version   "1.00"
#property indicator_chart_window
#property indicator_buffers 3
#property indicator_plots   3

#property indicator_label1  "NY 08:30 VWAP"
#property indicator_type1   DRAW_LINE
#property indicator_color1  clrGold
#property indicator_width1  2

#property indicator_label2  "VWAP +1 Sigma"
#property indicator_type2   DRAW_LINE
#property indicator_color2  clrGoldenrod
#property indicator_style2  STYLE_DOT
#property indicator_width2  1

#property indicator_label3  "VWAP -1 Sigma"
#property indicator_type3   DRAW_LINE
#property indicator_color3  clrGoldenrod
#property indicator_style3  STYLE_DOT
#property indicator_width3  1

input int    InpKeepDays         = 5;          // So Phien Toi VN Hien Thi
input int    InpBrokerGmtMode    = 0;          // 0=Auto(TimeGMT), 1=Manual GMT Offset
input int    InpManualGmtHours   = 2;          // Manual Broker GMT Offset (neu Mode=1)
input bool   InpShowMacroBox     = true;       // 1) Hop NY Macro 08:30-09:30 + Mid 50%
input bool   InpShowOnHL         = true;       // 2) Thanh Khoan Dem ONH / ONL
input bool   InpShowOr5Box       = true;       // 3) Hop Cash Open OR5 09:30-09:35
input bool   InpShowPdVaPdc      = true;       // 4) PD Value Area (VAH/POC/VAL) + PDC 16:00
input bool   InpShowFreshFvg     = true;       // 5) O Fresh FVG (08:30-10:30 NY)
input bool   InpShowAdrRails     = true;       // 6) Canh Bao ADR14 (+-0.85 / +-1.00)
input bool   InpShowHud          = true;       // Hien Bang Boi Canh Phien Toi VN
input color  InpColMacro         = clrDeepSkyBlue;
input color  InpColOnh           = clrTomato;
input color  InpColOnl           = clrMediumSpringGreen;
input color  InpColOr5           = clrMediumPurple;
input color  InpColPdc           = clrHotPink;
input color  InpColAdr           = clrDarkOrange;

double BufVwap[], BufVwapUp[], BufVwapDn[];
string g_Prefix = "NAS_EVE_VN_";

// Exact US DST Rule (2nd Sunday March 07:00 UTC -> 1st Sunday November 06:00 UTC)
bool IsUsDstUtc(datetime utcTime)
{
   MqlDateTime dt;
   TimeToStruct(utcTime, dt);
   if(dt.mon < 3 || dt.mon > 11) return false;
   if(dt.mon > 3 && dt.mon < 11) return true;
   MqlDateTime first;
   first.year = dt.year; first.mon = dt.mon; first.day = 1;
   first.hour = 0; first.min = 0; first.sec = 0;
   TimeToStruct(StructToTime(first), first);
   int firstSun = (first.day_of_week == 0) ? 1 : (8 - first.day_of_week);
   if(dt.mon == 3)
   {
      int secondSun = firstSun + 7;
      if(dt.day > secondSun) return true;
      if(dt.day < secondSun) return false;
      return (dt.hour >= 7);
   }
   if(dt.day < firstSun) return true;
   if(dt.day > firstSun) return false;
   return (dt.hour < 6);
}

int GetBrokerOffsetSec()
{
   if(InpBrokerGmtMode == 1) return InpManualGmtHours * 3600;
   double diff = (double)(TimeCurrent() - TimeGMT());
   return (int)(MathRound(diff / 900.0) * 900.0);
}

void GetNyParts(datetime utcT, int &nyDayKey, int &nyMod, int &nyDow, bool &isDst)
{
   isDst = IsUsDstUtc(utcT);
   int off = isDst ? (-4 * 3600) : (-5 * 3600);
   MqlDateTime ny;
   TimeToStruct(utcT + off, ny);
   nyDayKey = ny.year * 10000 + ny.mon * 100 + ny.day;
   nyMod    = ny.hour * 60 + ny.min;
   nyDow    = ny.day_of_week;
}

double CalcCausalAdr14()
{
   MqlRates d1[];
   ArraySetAsSeries(d1, true);
   int got = CopyRates(_Symbol, PERIOD_D1, 1, 14, d1);
   if(got < 5) return 300.0;
   double s = 0.0;
   for(int i = 0; i < got; i++) s += (d1[i].high - d1[i].low);
   return s / (double)got;
}

void DrawRect(string name, datetime t1, double p1, datetime t2, double p2, color col, bool fill)
{
   if(ObjectFind(0, name) < 0) ObjectCreate(0, name, OBJ_RECTANGLE, 0, t1, p1, t2, p2);
   ObjectMove(0, name, 0, t1, p1);
   ObjectMove(0, name, 1, t2, p2);
   ObjectSetInteger(0, name, OBJPROP_COLOR, col);
   ObjectSetInteger(0, name, OBJPROP_FILL, fill);
   ObjectSetInteger(0, name, OBJPROP_BACK, true);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void DrawTrend(string name, datetime t1, double p1, datetime t2, double p2, color col, int width, ENUM_LINE_STYLE sty)
{
   if(ObjectFind(0, name) < 0) ObjectCreate(0, name, OBJ_TREND, 0, t1, p1, t2, p2);
   ObjectMove(0, name, 0, t1, p1);
   ObjectMove(0, name, 1, t2, p2);
   ObjectSetInteger(0, name, OBJPROP_COLOR, col);
   ObjectSetInteger(0, name, OBJPROP_WIDTH, width);
   ObjectSetInteger(0, name, OBJPROP_STYLE, sty);
   ObjectSetInteger(0, name, OBJPROP_RAY_RIGHT, false);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}

void SetHudLine(int idx, string txt, color clr)
{
   string nm = g_Prefix + "HUD_" + IntegerToString(idx);
   if(ObjectFind(0, nm) < 0)
   {
      ObjectCreate(0, nm, OBJ_LABEL, 0, 0, 0);
      ObjectSetInteger(0, nm, OBJPROP_CORNER, CORNER_RIGHT_UPPER);
      ObjectSetInteger(0, nm, OBJPROP_ANCHOR, ANCHOR_RIGHT_UPPER);
      ObjectSetInteger(0, nm, OBJPROP_XDISTANCE, 14);
      ObjectSetInteger(0, nm, OBJPROP_YDISTANCE, 18 + idx * 17);
      ObjectSetInteger(0, nm, OBJPROP_FONTSIZE, 9);
      ObjectSetString(0, nm, OBJPROP_FONT, "Consolas");
   }
   ObjectSetString(0, nm, OBJPROP_TEXT, txt);
   ObjectSetInteger(0, nm, OBJPROP_COLOR, clr);
}

int OnInit()
{
   SetIndexBuffer(0, BufVwap,   INDICATOR_DATA);
   SetIndexBuffer(1, BufVwapUp, INDICATOR_DATA);
   SetIndexBuffer(2, BufVwapDn, INDICATOR_DATA);
   PlotIndexSetDouble(0, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   PlotIndexSetDouble(1, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   PlotIndexSetDouble(2, PLOT_EMPTY_VALUE, EMPTY_VALUE);
   IndicatorSetString(INDICATOR_SHORTNAME, "NAS100 Evening VN Zones");
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   ObjectsDeleteAll(0, g_Prefix);
}

int OnCalculate(const int rates_total, const int prev_calculated,
                const datetime &time[], const double &open[], const double &high[],
                const double &low[], const double &close[],
                const long &tick_volume[], const long &volume[], const int &spread[])
{
   if(rates_total < 50) return 0;
   int start = MathMax(0, rates_total - MathMin(rates_total, 2500));
   for(int k = 0; k < rates_total; k++)
   {
      BufVwap[k] = EMPTY_VALUE; BufVwapUp[k] = EMPTY_VALUE; BufVwapDn[k] = EMPTY_VALUE;
   }

   int brokOff = GetBrokerOffsetSec();
   double adr14 = CalcCausalAdr14();
   ObjectsDeleteAll(0, g_Prefix + "S_");

   int curDay = -1;
   double curDayOpen = 0.0, curDayHi = -1e18, curDayLo = 1e18, curRthClose = 0.0;
   double curPostHi = -1e18, curPostLo = 1e18;
   double curDayPV = 0.0, curDayP2V = 0.0, curDayV = 0.0;
   double prevPdc = 0.0, prevPoc = 0.0, prevVah = 0.0, prevVal = 0.0;
   double prevPostHi = -1e18, prevPostLo = 1e18;
   double onh = -1e18, onl = 1e18;

   bool inSess = false;
   datetime sStart = 0, sEnd = 0, or5Start = 0;
   double macHi = 0.0, macLo = 0.0, or5Hi = 0.0, or5Lo = 0.0, onhLk = 0.0, onlLk = 0.0;
   double vwPV = 0.0, vwP2V = 0.0, vwV = 0.0;
   bool vwAct = false;
   int sessCount = 0;
   int dayKeys[]; ArrayResize(dayKeys, 0);

   // First pass: collect unique NY days to draw only last InpKeepDays sessions cleanly
   for(int i = start; i < rates_total; i++)
   {
      int dk = 0, nm = 0, dw = 0; bool isD = false;
      GetNyParts(time[i] - brokOff, dk, nm, dw, isD);
      int sz = ArraySize(dayKeys);
      if(sz == 0 || dayKeys[sz - 1] != dk) { ArrayResize(dayKeys, sz + 1); dayKeys[sz] = dk; }
   }
   int minDrawDay = (ArraySize(dayKeys) > InpKeepDays) ? dayKeys[ArraySize(dayKeys) - InpKeepDays] : 0;

   int lastMod = 0, lastDow = 1; bool lastDst = true;
   double lastVw = 0.0, lastGap = 0.0;

   for(int i = start; i < rates_total; i++)
   {
      int dk = 0, nm = 0, dw = 0; bool isD = false;
      GetNyParts(time[i] - brokOff, dk, nm, dw, isD);
      lastMod = nm; lastDow = dw; lastDst = isD;

      if(dk != curDay)
      {
         if(curDay != -1 && curDayV > 0.0)
         {
            prevPdc = (curRthClose > 0.0) ? curRthClose : close[i - 1];
            double dm = curDayPV / curDayV;
            double ds = MathSqrt(MathMax(0.0, (curDayP2V / curDayV) - dm * dm));
            prevPoc = dm; prevVah = MathMin(curDayHi, dm + ds); prevVal = MathMax(curDayLo, dm - ds);
            prevPostHi = curPostHi; prevPostLo = curPostLo;
         }
         curDay = dk; curDayOpen = open[i]; curDayHi = high[i]; curDayLo = low[i]; curRthClose = 0.0;
         curPostHi = -1e18; curPostLo = 1e18; curDayPV = 0.0; curDayP2V = 0.0; curDayV = 0.0;
         onh = (prevPostHi > -1e17) ? MathMax(high[i], prevPostHi) : high[i];
         onl = (prevPostLo <  1e17) ? MathMin(low[i],  prevPostLo) : low[i];
         inSess = false; vwAct = false; vwPV = 0.0; vwP2V = 0.0; vwV = 0.0;
         or5Start = 0; or5Hi = 0.0; or5Lo = 0.0;
      }
      else
      {
         if(high[i] > curDayHi) curDayHi = high[i];
         if(low[i]  < curDayLo) curDayLo = low[i];
      }

      double tp = (high[i] + low[i] + close[i]) / 3.0;
      double vv = MathMax(1.0, (double)tick_volume[i]);
      curDayPV += tp * vv; curDayP2V += tp * tp * vv; curDayV += vv;
      if(nm >= 570 && nm < 960) curRthClose = close[i];
      if(nm >= 960) { if(high[i] > curPostHi) curPostHi = high[i]; if(low[i] < curPostLo) curPostLo = low[i]; }
      if(nm < 510)  { if(high[i] > onh) onh = high[i]; if(low[i] < onl) onl = low[i]; }

      bool inPrime = (nm >= 510 && nm < 720);
      if(inPrime && !inSess)
      {
         inSess = true; sessCount++;
         sStart = time[i]; sEnd = time[i];
         macHi = high[i]; macLo = low[i];
         onhLk = onh; onlLk = onl;
         vwAct = true; vwPV = tp * vv; vwP2V = tp * tp * vv; vwV = vv;
      }
      else if(vwAct && nm >= 510 && nm < 960)
      {
         vwPV += tp * vv; vwP2V += tp * tp * vv; vwV += vv;
      }

      if(inPrime && inSess)
      {
         sEnd = time[i];
         if(nm < 570) { if(high[i] > macHi) macHi = high[i]; if(low[i] < macLo) macLo = low[i]; }
         if(nm >= 570 && nm < 575)
         {
            if(or5Start == 0) { or5Start = time[i]; or5Hi = high[i]; or5Lo = low[i]; }
            else { if(high[i] > or5Hi) or5Hi = high[i]; if(low[i] < or5Lo) or5Lo = low[i]; }
         }
         if(vwV > 0.0)
         {
            double vm = vwPV / vwV;
            double vs = MathSqrt(MathMax(0.0, (vwP2V / vwV) - vm * vm));
            BufVwap[i] = vm; BufVwapUp[i] = vm + vs; BufVwapDn[i] = vm - vs;
            lastVw = vm;
         }

         if(dk >= minDrawDay)
         {
            string tag = g_Prefix + "S_" + IntegerToString(dk) + "_";
            if(InpShowMacroBox)
            {
               DrawRect(tag + "MAC", sStart, macHi, sEnd, macLo, InpColMacro, false);
               DrawTrend(tag + "MID", sStart, (macHi + macLo) * 0.5, sEnd, (macHi + macLo) * 0.5, InpColMacro, 1, STYLE_DASH);
            }
            if(InpShowOnHL)
            {
               DrawTrend(tag + "ONH", sStart, onhLk, sEnd, onhLk, InpColOnh, 2, STYLE_SOLID);
               DrawTrend(tag + "ONL", sStart, onlLk, sEnd, onlLk, InpColOnl, 2, STYLE_SOLID);
            }
            if(InpShowOr5Box && or5Start > 0)
               DrawRect(tag + "OR5", or5Start, or5Hi, sEnd, or5Lo, InpColOr5, false);
            if(InpShowPdVaPdc && prevVah > 0.0 && prevVal > 0.0)
            {
               DrawRect(tag + "PDVA", sStart, prevVah, sEnd, prevVal, clrSlateGray, false);
               DrawTrend(tag + "PDPOC", sStart, prevPoc, sEnd, prevPoc, clrSilver, 1, STYLE_DOT);
            }
            if(InpShowPdVaPdc && prevPdc > 0.0)
               DrawTrend(tag + "PDC", sStart, prevPdc, sEnd, prevPdc, InpColPdc, 1, STYLE_DASH);
            if(InpShowAdrRails && curDayOpen > 0.0 && adr14 > 0.0)
            {
               DrawTrend(tag + "AH1", sStart, curDayOpen + 0.85 * adr14, sEnd, curDayOpen + 0.85 * adr14, InpColAdr, 1, STYLE_DOT);
               DrawTrend(tag + "AL1", sStart, curDayOpen - 0.85 * adr14, sEnd, curDayOpen - 0.85 * adr14, InpColAdr, 1, STYLE_DOT);
               DrawTrend(tag + "AH2", sStart, curDayOpen + 1.00 * adr14, sEnd, curDayOpen + 1.00 * adr14, clrCrimson, 1, STYLE_DASH);
               DrawTrend(tag + "AL2", sStart, curDayOpen - 1.00 * adr14, sEnd, curDayOpen - 1.00 * adr14, clrCrimson, 1, STYLE_DASH);
            }
            if(InpShowFreshFvg && nm >= 510 && nm < 630 && i >= 2)
            {
               double minG = MathMax(12.0, adr14 * 0.05);
               if(low[i] > high[i - 2] + minG)
                  DrawRect(tag + "FB_" + IntegerToString(i), time[i - 2], low[i], sEnd, high[i - 2], clrMediumSeaGreen, false);
               else if(high[i] < low[i - 2] - minG)
                  DrawRect(tag + "FS_" + IntegerToString(i), time[i - 2], low[i - 2], sEnd, high[i], clrIndianRed, false);
            }
         }
      }
      if(i == rates_total - 1 && prevPdc > 0.0) lastGap = close[i] - prevPdc;
   }

   if(InpShowHud)
   {
      double onr = (onh > -1e17 && onl < 1e17) ? (onh - onl) : 0.0;
      double comp = (adr14 > 0.0) ? (onr / adr14) : 0.0;
      double dayRng = (curDayHi > -1e17 && curDayLo < 1e17) ? (curDayHi - curDayLo) : 0.0;
      double adrPct = (adr14 > 0.0) ? (dayRng / adr14 * 100.0) : 0.0;
      string dstS = lastDst ? "MUA HE (US DST) | Mo 19:30 VN" : "MUA DONG (STD) | Mo 20:30 VN";
      SetHudLine(0, "NAS100 EVENING VN ZONES | " + dstS, clrDeepSkyBlue);
      SetHudLine(1, StringFormat("ONR/ADR: %.2fx (%s) | ADR Used: %.0f%%", comp, (comp < 0.35 ? "NEN CHAT" : (comp < 0.60 ? "TB" : "KIET SUC")), adrPct), (comp < 0.35 ? clrLimeGreen : clrGold));
      SetHudLine(2, StringFormat("Gap vs PDC16h: %+.1fpt | 08:30 VWAP: %s", lastGap, (lastVw > 0.0 ? (close[rates_total - 1] > lastVw ? "TREN VWAP" : "DUOI VWAP") : "CHO 08:30")), clrWhiteSmoke);
   }
   return rates_total;
}
//+------------------------------------------------------------------+
