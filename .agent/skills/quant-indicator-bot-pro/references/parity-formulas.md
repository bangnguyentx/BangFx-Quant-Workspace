# Cross-Platform 1:1 Parity Reference (Python / Pine Script v5 / The Free Chart JS / MQL5)

Use these canonical math and execution patterns to keep Python Quant Labs, Pine Script, The Free Chart JS, and MetaTrader 5 (MQL5) aligned (~95-99% signal parity).

## 1. Wilder's RMA ATR, SMA-Seeded EMA & Wilder's RSI

MT5 built-in `iATR()` computes an SMA of True Range, while Pine `ta.atr(len)`, JS `bv.ma(tr, len, 'RMA')`, and Python `calc_wilder_atr` use Wilder's RMA (`alpha = 1 / len`). Always compute Wilder ATR, EMA, and RSI explicitly on oldest-first (`ArraySetAsSeries(..., false)`) closed bars:

```mql5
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
      if(i < len) { trSum += tr; if(i == len - 1) atrOut[i] = trSum / len; }
      else        { atrOut[i] = (atrOut[i - 1] * (len - 1) + tr) / len; }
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
   double k = 2.0 / (len + 1.0), omk = 1.0 - k;
   for(int i = len; i < count; i++) emaOut[i] = rates[i].close * k + emaOut[i - 1] * omk;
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
      rsiOut[i] = (al <= 1e-12) ? 100.0 : (100.0 - 100.0 / (1.0 + ag / al));
   }
   return true;
}
```

## 2. Causal Confirmed Pivot High / Low (Left >= / Right > Tie-Breaking)

```mql5
void CheckCausalPivot(const MqlRates &rates[], int confirmIdx, int pivotLen, bool &isPh, bool &isPl)
{
   isPh = true; isPl = true;
   int p = confirmIdx - pivotLen;
   if(p < pivotLen) { isPh = false; isPl = false; return; }
   double targetH = rates[p].high, targetL = rates[p].low;
   for(int k = p - pivotLen; k <= confirmIdx; k++)
   {
      if(k == p) continue;
      if(isPh && (k < p ? (rates[k].high >= targetH) : (rates[k].high > targetH))) isPh = false;
      if(isPl && (k < p ? (rates[k].low  <= targetL) : (rates[k].low  < targetL))) isPl = false;
      if(!isPh && !isPl) break;
   }
}
```

## 3. Zero-Lookahead HTF Synchronization

```mql5
int FindClosedHtfIndex(const MqlRates &htfRates[], int htfCount, ENUM_TIMEFRAMES htfTf,
                       datetime chartBarOpenTime, ENUM_TIMEFRAMES chartTf)
{
   int chartSec = PeriodSeconds(chartTf);
   int htfSec   = PeriodSeconds(htfTf);
   if(chartSec <= 0 || htfSec <= chartSec) return -1;
   datetime chartCloseTime = chartBarOpenTime + chartSec;
   int lo = 0, hi = htfCount - 1, ans = -1;
   while(lo <= hi)
   {
      int mid = (lo + hi) >> 1;
      if(htfRates[mid].time + htfSec <= chartCloseTime) { ans = mid; lo = mid + 1; }
      else hi = mid - 1;
   }
   return ans;
}
```

## 4. Exact US DST, Broker GMT Offset & NY Sessions via `TimeGMT()`

```mql5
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

int GetBrokerGmtOffsetSec(datetime barServerTime, bool autoGmt, int manualGmt)
{
   if(!autoGmt || MQLInfoInteger(MQL_TESTER))
   {
      if(manualGmt == 2 || manualGmt == 3)
      {
         datetime estUtc = barServerTime - manualGmt * 3600;
         return IsUsDstUtc(estUtc) ? (3 * 3600) : (2 * 3600);
      }
      return manualGmt * 3600;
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
   nyDow    = ny.day_of_week;
   if(nyMod >= 510 && nyMod < 660)      nySessCode = 3; // NY AM 08:30-11:00
   else if(nyMod >= 120 && nyMod < 300) nySessCode = 2; // London 02:00-05:00
   else if(nyMod >= 810 && nyMod < 960) nySessCode = 4; // NY PM 13:30-16:00
   else if(nyMod >= 1200)               nySessCode = 1; // Asia 20:00-00:00
   else                                 nySessCode = 0; // Off
}
```

## 5. Partial 50% TP1 MinLot Fallback & Independent DCA Rule

- Before calling `PositionClosePartial(ticket, halfVol)`, normalize both `halfVol` and `remVol = currentVol - halfVol` to `SYMBOL_VOLUME_STEP`. If either `< SYMBOL_VOLUME_MIN` (e.g. `0.01` lot), skip partial close and automatically trail SL to Breakeven (`Auto BE`) to avoid `Invalid Volume`.
- **Independent DCA Rule:** Tag original root orders as `ROOT|<setup>` and DCA orders as `DCA|<setup>`. When price returns to a DCA entry/BE target, close ONLY that DCA ticket and let the original ROOT ticket keep running until its own TP or SL is hit.

## 6. CSV Parity Diff Logger (`InpExportParityCsv`)

Columns: `TradeSeq,BarTimeUTC,BarOpen,Dir,SetupID,SignalBid,FillPrice,OrigSL,TP1,TP,IndVal1,IndVal2,ExitReason` written to `MQL5/Files/<Bot>_ParityLog.csv` strictly on entry/exit events (never per tick).
