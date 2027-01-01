//+------------------------------------------------------------------+
//|                                     BangFx_Telemetry_Bridge.mq5  |
//|  Zero-Interference MT5 Account Telemetry & Trade History Bridge  |
//|  - Attach to ONE chart only; NEVER places/modifies/closes orders |
//|  - Idempotent Closed-Trade Sync grouped by DEAL_POSITION_ID      |
//|  - Captures Initial SL Risk BEFORE BE/Partial moves for exact R  |
//|  - 24/7 VPS Resilient: Batched Backfill, Backoff Retry, ISO UTC  |
//+------------------------------------------------------------------+
#property copyright "BangFx Quant Workspace"
#property version   "1.00"
#property strict

input group "=== 1. Ket Noi Cloudflare Worker API ==="
input string InpApiBaseUrl        = "https://bangfx-telemetry-api.YOUR_SUBDOMAIN.workers.dev"; // URL Worker (khong co dau / cuoi)
input string InpApiKey            = "REPLACE_WITH_YOUR_SECRET_API_KEY";                       // X-API-Key / Bearer Token
input string InpAccountAlias      = "FTMO_Swing_100k";                                        // Ten goi nho cho tai khoan tren Web
input string InpAccountBranch     = "PROP";                                                   // "PROP" | "PERSONAL" | "DEMO"

input group "=== 2. Lich Dong Bo & Backfill 24/7 VPS ==="
input int    InpHeartbeatSec      = 20;     // Chu ky gui Heartbeat + Open Positions (giay, >= 10s)
input int    InpBackfillDays      = 180;    // So ngay dong bo bu lich su khi moi cai / mat mang
input int    InpBatchSize         = 35;     // So lenh dong toi da moi lan POST (tranh payload qua lon)
input int    InpHttpTimeoutMs     = 5000;   // Timeout WebRequest (ms)
input int    InpManualBrokerGmt   = 2;      // Offset mua dong san (2 = Vantage/FTMO/IC, 0 = Pure UTC)
input bool   InpShowStatusHud     = true;   // Hien thi bang trang thai Bridge tren chart

// --- Runtime State ---
datetime g_lastHeartbeatUtc   = 0;
datetime g_lastClosedSyncUtc  = 0;
datetime g_nextRetryAllowed   = 0;
int      g_consecutiveFails   = 0;
int      g_totalTradesSynced  = 0;
bool     g_backfillCompleted  = false;
bool     g_dirtyClosedTrades  = true;
string   g_lastHttpStatus     = "INIT";
double   g_peakEquity         = 0.0;
double   g_dayStartEquity     = 0.0;
int      g_curUtcDayKey       = -1;

// Lightweight position aggregation struct for HistorySelect grouping by POSITION_ID
struct ClosedPosAgg
{
   ulong    posId;
   long     magic;
   string   symbol;
   string   direction;
   double   openVol;
   double   closedVol;
   datetime openTimeSrv;
   datetime closeTimeSrv;
   double   openPrice;
   double   closePriceWeighted;
   double   closeVolWeightSum;
   double   inOrderSl;
   double   inOrderTp;
   double   lastOutSl;
   double   lastOutTp;
   double   commission;
   double   swap;
   double   profitMoney;
   int      outDealsCount;
   string   comment;
   string   closeReason;
   bool     hasIn;
   bool     hasOut;
};

//+------------------------------------------------------------------+
//| Exact US DST & Weekend-Safe Broker GMT Offset                    |
//+------------------------------------------------------------------+
bool IsUsDstUtc(datetime utcTime)
{
   MqlDateTime dt;
   TimeToStruct(utcTime, dt);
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
   double diff = (double)(TimeCurrent() - TimeGMT());
   if(MathAbs(diff) > 14.0 * 3600.0)
   {
      if(InpManualBrokerGmt == 2 || InpManualBrokerGmt == 3)
         return IsUsDstUtc(barServerTime - 2 * 3600) ? (3 * 3600) : (2 * 3600);
      return InpManualBrokerGmt * 3600;
   }
   int curOff = (int)(MathRound(diff / 900.0) * 900.0);
   if(curOff == 2 * 3600 || curOff == 3 * 3600)
      return IsUsDstUtc(barServerTime - 2 * 3600) ? (3 * 3600) : (2 * 3600);
   return curOff;
}

string ToIsoUtc(datetime srvTime)
{
   if(srvTime <= 0) return "";
   datetime u = srvTime - GetBrokerGmtOffsetSec(srvTime);
   MqlDateTime dt;
   TimeToStruct(u, dt);
   return StringFormat("%04d-%02d-%02dT%02d:%02d:%02dZ", dt.year, dt.mon, dt.day, dt.hour, dt.min, dt.sec);
}

string NowIsoUtc()
{
   MqlDateTime dt;
   TimeToStruct(TimeGMT(), dt);
   return StringFormat("%04d-%02d-%02dT%02d:%02d:%02dZ", dt.year, dt.mon, dt.day, dt.hour, dt.min, dt.sec);
}

string EscapeJson(string s)
{
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   StringReplace(s, "\r", " ");
   StringReplace(s, "\n", " ");
   StringReplace(s, "\t", " ");
   return s;
}

string SanitizeUidPart(string s)
{
   string out = s;
   StringReplace(out, " ", "_");
   StringReplace(out, "/", "_");
   StringReplace(out, "\\", "_");
   StringReplace(out, ":", "_");
   StringReplace(out, "?", "_");
   StringReplace(out, "&", "_");
   StringReplace(out, "\"", "");
   return out;
}

string AccountUid()
{
   return StringFormat("%I64d_%s", AccountInfoInteger(ACCOUNT_LOGIN), SanitizeUidPart(AccountInfoString(ACCOUNT_SERVER)));
}

string CleanBaseUrl(string raw)
{
   string u = raw;
   StringTrimLeft(u);
   StringTrimRight(u);
   while(StringLen(u) > 0 && StringSubstr(u, StringLen(u) - 1, 1) == "/")
      u = StringSubstr(u, 0, StringLen(u) - 1);
   return u;
}

//+------------------------------------------------------------------+
//| Capture Initial Risk Money for Open Positions BEFORE BE/Partial  |
//+------------------------------------------------------------------+
double CalcRiskMoney(string sym, double vol, double openPx, double slPx)
{
   if(slPx <= 0.0 || vol <= 0.0 || openPx <= 0.0) return 0.0;
   double tickSz  = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_SIZE);
   double tickVal = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_VALUE_LOSS);
   if(tickVal <= 0.0) tickVal = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_VALUE);
   if(tickSz <= 0.0 || tickVal <= 0.0) return 0.0;
   double dist = MathAbs(openPx - slPx);
   return (dist / tickSz) * tickVal * vol;
}

void SnapshotInitialRisks()
{
   long login = AccountInfoInteger(ACCOUNT_LOGIN);
   int total = PositionsTotal();
   for(int i = 0; i < total; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
      ulong posId = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
      string gvName = StringFormat("BFX_RK_%I64d_%I64u", login, posId);
      if(GlobalVariableCheck(gvName) && GlobalVariableGet(gvName) > 0.0) continue; // Already captured initial SL risk!
      string sym = PositionGetString(POSITION_SYMBOL);
      double vol = PositionGetDouble(POSITION_VOLUME);
      double op  = PositionGetDouble(POSITION_PRICE_OPEN);
      double sl  = PositionGetDouble(POSITION_SL);
      double rk  = CalcRiskMoney(sym, vol, op, sl);
      if(rk > 0.0)
         GlobalVariableSet(gvName, rk);
   }
}

//+------------------------------------------------------------------+
//| Track Daily & Peak Drawdown Safely (Persisted Across VPS Reboot) |
//+------------------------------------------------------------------+
void UpdateEquityTrackers(double &dailyPnl, double &dailyDdPct, double &maxDdPct)
{
   double bal = AccountInfoDouble(ACCOUNT_BALANCE);
   double eq  = AccountInfoDouble(ACCOUNT_EQUITY);
   double baseEq = MathMax(bal, eq);
   MqlDateTime gmt;
   TimeToStruct(TimeGMT(), gmt);
   int dk = gmt.year * 10000 + gmt.mon * 100 + gmt.day;

   long login = AccountInfoInteger(ACCOUNT_LOGIN);
   string gvPeak   = StringFormat("BFX_PK_%I64d", login);
   string gvDayKey = StringFormat("BFX_DK_%I64d", login);
   string gvDayEq  = StringFormat("BFX_DE_%I64d", login);

   if(g_peakEquity <= 0.0)
   {
      double gvPkVal = GlobalVariableCheck(gvPeak) ? GlobalVariableGet(gvPeak) : 0.0;
      g_peakEquity = (gvPkVal > 0.0) ? MathMax(gvPkVal, baseEq) : baseEq;
   }
   if(eq > g_peakEquity && eq > 0.0)
   {
      g_peakEquity = eq;
      GlobalVariableSet(gvPeak, g_peakEquity);
   }
   else if(g_peakEquity > 0.0 && (!GlobalVariableCheck(gvPeak) || GlobalVariableGet(gvPeak) <= 0.0))
   {
      GlobalVariableSet(gvPeak, g_peakEquity);
   }

   if(g_curUtcDayKey < 0 && GlobalVariableCheck(gvDayKey) && (int)GlobalVariableGet(gvDayKey) == dk && GlobalVariableCheck(gvDayEq))
   {
      double gvDyVal = GlobalVariableGet(gvDayEq);
      if(gvDyVal > 0.0)
      {
         g_curUtcDayKey   = dk;
         g_dayStartEquity = gvDyVal;
      }
   }
   if(dk != g_curUtcDayKey && baseEq > 0.0)
   {
      g_curUtcDayKey   = dk;
      g_dayStartEquity = baseEq;
      GlobalVariableSet(gvDayKey, (double)dk);
      GlobalVariableSet(gvDayEq, g_dayStartEquity);
   }
   if(g_dayStartEquity <= 0.0 && baseEq > 0.0)
   {
      g_dayStartEquity = baseEq;
      GlobalVariableSet(gvDayKey, (double)dk);
      GlobalVariableSet(gvDayEq, g_dayStartEquity);
   }

   dailyPnl   = (g_dayStartEquity > 0.0 && eq > 0.0) ? (eq - g_dayStartEquity) : 0.0;
   dailyDdPct = (dailyPnl < 0.0 && g_dayStartEquity > 0.0) ? (-dailyPnl / g_dayStartEquity * 100.0) : 0.0;
   maxDdPct   = (g_peakEquity > 0.0 && eq > 0.0 && eq < g_peakEquity) ? ((g_peakEquity - eq) / g_peakEquity * 100.0) : 0.0;
}

//+------------------------------------------------------------------+
//| HTTP POST JSON Helper with Safe Backoff Retry                    |
//+------------------------------------------------------------------+
bool PostJson(string endpoint, string jsonBody)
{
   if(TimeGMT() < g_nextRetryAllowed) return false;
   string baseUrl = CleanBaseUrl(InpApiBaseUrl);
   if(StringLen(baseUrl) < 10 || StringFind(baseUrl, "YOUR_SUBDOMAIN") >= 0)
   {
      g_lastHttpStatus = "CONFIG_NEEDED (Set InpApiBaseUrl)";
      return false;
   }

   string url = baseUrl + endpoint;
   string headers = "Content-Type: application/json\r\n"
                  + "X-API-Key: " + InpApiKey + "\r\n"
                  + "Authorization: Bearer " + InpApiKey + "\r\n";

   char postData[];
   int len = StringToCharArray(jsonBody, postData, 0, WHOLE_ARRAY, CP_UTF8);
   if(len > 0 && postData[len - 1] == 0) ArrayResize(postData, len - 1);

   char result[];
   string resHeaders = "";
   ResetLastError();
   int code = WebRequest("POST", url, headers, InpHttpTimeoutMs, postData, result, resHeaders);

   if(code >= 200 && code < 300)
   {
      g_consecutiveFails = 0;
      g_nextRetryAllowed = 0;
      g_lastHttpStatus = StringFormat("OK %d (%s)", code, NowIsoUtc());
      return true;
   }

   g_consecutiveFails++;
   int backoffSec = MathMin(300, 15 * (int)MathPow(2, MathMin(4, g_consecutiveFails - 1)));
   g_nextRetryAllowed = TimeGMT() + backoffSec;
   int err = GetLastError();
   if(code == -1)
      g_lastHttpStatus = StringFormat("ERR_WEBREQ(%d) - Check Allow WebRequest URL! Retry %ds", err, backoffSec);
   else
      g_lastHttpStatus = StringFormat("HTTP_%d (Fail#%d, Retry %ds)", code, g_consecutiveFails, backoffSec);
   return false;
}

//+------------------------------------------------------------------+
//| Build & Send Heartbeat + Open Positions Snapshot                 |
//+------------------------------------------------------------------+
void SendHeartbeatAndPositions()
{
   SnapshotInitialRisks();
   double dailyPnl = 0.0, dailyDdPct = 0.0, maxDdPct = 0.0;
   UpdateEquityTrackers(dailyPnl, dailyDdPct, maxDdPct);

   bool isDemo = (AccountInfoInteger(ACCOUNT_TRADE_MODE) != ACCOUNT_TRADE_MODE_REAL);
   string posJson = "[";
   int total = PositionsTotal();
   int emitted = 0;
   for(int i = 0; i < total; i++)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0 || !PositionSelectByTicket(ticket)) continue;
      if(emitted > 0) posJson += ",";
      ulong posId = (ulong)PositionGetInteger(POSITION_IDENTIFIER);
      long magic  = PositionGetInteger(POSITION_MAGIC);
      string sym  = PositionGetString(POSITION_SYMBOL);
      string dir  = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? "BUY" : "SELL";
      double vol  = PositionGetDouble(POSITION_VOLUME);
      double op   = PositionGetDouble(POSITION_PRICE_OPEN);
      double cp   = PositionGetDouble(POSITION_PRICE_CURRENT);
      double sl   = PositionGetDouble(POSITION_SL);
      double tp   = PositionGetDouble(POSITION_TP);
      double fp   = PositionGetDouble(POSITION_PROFIT);
      double sw   = PositionGetDouble(POSITION_SWAP);
      datetime ot = (datetime)PositionGetInteger(POSITION_TIME);
      string cmt  = EscapeJson(PositionGetString(POSITION_COMMENT));

      posJson += StringFormat(
         "{\"position_id\":\"%I64u\",\"magic_number\":%I64d,\"symbol\":\"%s\",\"direction\":\"%s\","
         "\"volume\":%.4f,\"open_time_utc\":\"%s\",\"open_price\":%.5f,\"current_price\":%.5f,"
         "\"sl\":%.5f,\"tp\":%.5f,\"floating_pnl\":%.2f,\"swap\":%.2f,\"comment\":\"%s\"}",
         posId, magic, EscapeJson(sym), dir, vol, ToIsoUtc(ot), op, cp, sl, tp, fp, sw, cmt
      );
      emitted++;
   }
   posJson += "]";

   string payload = StringFormat(
      "{\"account_id\":\"%s\",\"alias\":\"%s\",\"branch\":\"%s\",\"broker\":\"%s\",\"server\":\"%s\","
      "\"currency\":\"%s\",\"is_demo\":%s,\"balance\":%.2f,\"equity\":%.2f,\"margin\":%.2f,"
      "\"free_margin\":%.2f,\"floating_pnl\":%.2f,\"daily_pnl\":%.2f,\"daily_dd_pct\":%.2f,"
      "\"max_dd_pct\":%.2f,\"open_count\":%d,\"timestamp_utc\":\"%s\",\"open_positions\":%s}",
      AccountUid(), EscapeJson(InpAccountAlias), EscapeJson(InpAccountBranch),
      EscapeJson(AccountInfoString(ACCOUNT_COMPANY)), EscapeJson(AccountInfoString(ACCOUNT_SERVER)),
      EscapeJson(AccountInfoString(ACCOUNT_CURRENCY)), isDemo ? "true" : "false",
      AccountInfoDouble(ACCOUNT_BALANCE), AccountInfoDouble(ACCOUNT_EQUITY),
      AccountInfoDouble(ACCOUNT_MARGIN), AccountInfoDouble(ACCOUNT_MARGIN_FREE),
      AccountInfoDouble(ACCOUNT_PROFIT), dailyPnl, dailyDdPct, maxDdPct,
      emitted, NowIsoUtc(), posJson
   );

   if(PostJson("/api/ingest/heartbeat", payload))
      g_lastHeartbeatUtc = TimeGMT();
}

//+------------------------------------------------------------------+
//| Pair IN/OUT Deals by POSITION_ID & Sync Closed Trades in Batches |
//+------------------------------------------------------------------+
int FindOrCreateAgg(ClosedPosAgg &arr[], ulong posId)
{
   int n = ArraySize(arr);
   for(int i = 0; i < n; i++)
      if(arr[i].posId == posId) return i;
   ArrayResize(arr, n + 1);
   arr[n].posId = posId; arr[n].magic = 0; arr[n].symbol = ""; arr[n].direction = "BUY";
   arr[n].openVol = 0; arr[n].closedVol = 0; arr[n].openTimeSrv = 0; arr[n].closeTimeSrv = 0;
   arr[n].openPrice = 0; arr[n].closePriceWeighted = 0; arr[n].closeVolWeightSum = 0;
   arr[n].inOrderSl = 0; arr[n].inOrderTp = 0; arr[n].lastOutSl = 0; arr[n].lastOutTp = 0;
   arr[n].commission = 0; arr[n].swap = 0; arr[n].profitMoney = 0; arr[n].outDealsCount = 0;
   arr[n].comment = ""; arr[n].closeReason = "MANUAL"; arr[n].hasIn = false; arr[n].hasOut = false;
   return n;
}

string DecodeCloseReason(long dealReason, int outCount)
{
   if(dealReason == DEAL_REASON_SL) return (outCount > 1) ? "PARTIAL_SL_TRAIL" : "SL";
   if(dealReason == DEAL_REASON_TP) return (outCount > 1) ? "PARTIAL_TP" : "TP";
   if(dealReason == DEAL_REASON_SO) return "SO";
   if(dealReason == DEAL_REASON_EXPERT) return (outCount > 1) ? "EA_PARTIAL_EXIT" : "EA_EXIT";
   return "MANUAL";
}

void SyncClosedTrades(int lookbackDays)
{
   datetime toSrv   = TimeCurrent() + 3600;
   datetime fromSrv = TimeCurrent() - lookbackDays * 86400;
   if(!HistorySelect(fromSrv, toSrv)) return;

   int totalDeals = HistoryDealsTotal();
   if(totalDeals <= 0)
   {
      g_backfillCompleted = true;
      g_dirtyClosedTrades = false;
      return;
   }

   ClosedPosAgg aggs[];
   for(int i = 0; i < totalDeals; i++)
   {
      ulong dealTicket = HistoryDealGetTicket(i);
      if(dealTicket == 0) continue;
      long dtype = HistoryDealGetInteger(dealTicket, DEAL_TYPE);
      if(dtype != DEAL_TYPE_BUY && dtype != DEAL_TYPE_SELL) continue; // Ignore balance/credit/deposit

      ulong posId = (ulong)HistoryDealGetInteger(dealTicket, DEAL_POSITION_ID);
      if(posId == 0) continue;

      long entryType = HistoryDealGetInteger(dealTicket, DEAL_ENTRY);
      int idx = FindOrCreateAgg(aggs, posId);

      double vol   = HistoryDealGetDouble(dealTicket, DEAL_VOLUME);
      double px    = HistoryDealGetDouble(dealTicket, DEAL_PRICE);
      double comm  = HistoryDealGetDouble(dealTicket, DEAL_COMMISSION) + HistoryDealGetDouble(dealTicket, DEAL_FEE);
      double sw    = HistoryDealGetDouble(dealTicket, DEAL_SWAP);
      double prof  = HistoryDealGetDouble(dealTicket, DEAL_PROFIT);
      datetime dT  = (datetime)HistoryDealGetInteger(dealTicket, DEAL_TIME);
      long magic   = HistoryDealGetInteger(dealTicket, DEAL_MAGIC);
      string sym   = HistoryDealGetString(dealTicket, DEAL_SYMBOL);

      aggs[idx].commission  += comm;
      aggs[idx].swap        += sw;
      aggs[idx].profitMoney += prof;
      if(aggs[idx].symbol == "") aggs[idx].symbol = sym;
      if(aggs[idx].magic == 0 && magic != 0) aggs[idx].magic = magic;

      if(entryType == DEAL_ENTRY_IN)
      {
         aggs[idx].hasIn = true;
         aggs[idx].direction = (dtype == DEAL_TYPE_BUY) ? "BUY" : "SELL";
         aggs[idx].openVol  += vol;
         if(aggs[idx].openTimeSrv == 0 || dT < aggs[idx].openTimeSrv)
         {
            aggs[idx].openTimeSrv = dT;
            aggs[idx].openPrice   = px;
            aggs[idx].comment     = HistoryDealGetString(dealTicket, DEAL_COMMENT);
            ulong ordTicket = (ulong)HistoryDealGetInteger(dealTicket, DEAL_ORDER);
            if(ordTicket > 0 && HistoryOrderSelect(ordTicket))
            {
               aggs[idx].inOrderSl = HistoryOrderGetDouble(ordTicket, ORDER_SL);
               aggs[idx].inOrderTp = HistoryOrderGetDouble(ordTicket, ORDER_TP);
            }
         }
      }
      else if(entryType == DEAL_ENTRY_OUT || entryType == DEAL_ENTRY_OUT_BY || entryType == DEAL_ENTRY_INOUT)
      {
         aggs[idx].hasOut = true;
         aggs[idx].closedVol += vol;
         aggs[idx].closePriceWeighted += px * vol;
         aggs[idx].closeVolWeightSum  += vol;
         aggs[idx].outDealsCount++;
         if(dT >= aggs[idx].closeTimeSrv)
         {
            aggs[idx].closeTimeSrv = dT;
            aggs[idx].lastOutSl    = HistoryDealGetDouble(dealTicket, DEAL_SL);
            aggs[idx].lastOutTp    = HistoryDealGetDouble(dealTicket, DEAL_TP);
            aggs[idx].closeReason  = DecodeCloseReason(HistoryDealGetInteger(dealTicket, DEAL_REASON), aggs[idx].outDealsCount);
         }
      }
   }

   // Build closed-only completed positions (ignore still-open partial positions!)
   int totalAgg = ArraySize(aggs);
   int batchMax = MathMax(5, MathMin(100, InpBatchSize));
   string batchItems = "";
   int inBatch = 0;
   bool allOk = true;

   for(int i = 0; i < totalAgg; i++)
   {
      if(!aggs[i].hasIn || !aggs[i].hasOut) continue;
      if(aggs[i].closedVol + 1e-6 < aggs[i].openVol) continue; // Still partially open!

      double avgClose = (aggs[i].closeVolWeightSum > 0.0) ? (aggs[i].closePriceWeighted / aggs[i].closeVolWeightSum) : aggs[i].openPrice;
      double netPnl   = aggs[i].profitMoney + aggs[i].commission + aggs[i].swap;

      // Exact R-Multiple: Priority 1 = Live-captured initial risk (before BE/Trail!), Priority 2 = IN-order SL
      double initRisk = 0.0;
      string rSrc = "NONE";
      string gvName = StringFormat("BFX_RK_%I64d_%I64u", AccountInfoInteger(ACCOUNT_LOGIN), aggs[i].posId);
      if(GlobalVariableCheck(gvName))
      {
         double gvRk = GlobalVariableGet(gvName);
         if(gvRk > 0.0)
         {
            initRisk = gvRk;
            rSrc = "LIVE_CAPTURED";
         }
      }
      if(initRisk <= 0.0 && aggs[i].inOrderSl > 0.0)
      {
         initRisk = CalcRiskMoney(aggs[i].symbol, aggs[i].openVol, aggs[i].openPrice, aggs[i].inOrderSl);
         rSrc = "IN_ORDER_SL";
      }
      double rMult = (initRisk > 0.01) ? (netPnl / initRisk) : 0.0;
      double slOut = (aggs[i].inOrderSl > 0.0) ? aggs[i].inOrderSl : aggs[i].lastOutSl;
      double tpOut = (aggs[i].inOrderTp > 0.0) ? aggs[i].inOrderTp : aggs[i].lastOutTp;

      if(inBatch > 0) batchItems += ",";
      batchItems += StringFormat(
         "{\"position_id\":\"%I64u\",\"magic_number\":%I64d,\"symbol\":\"%s\",\"direction\":\"%s\","
         "\"volume\":%.4f,\"open_time_utc\":\"%s\",\"close_time_utc\":\"%s\",\"open_price\":%.5f,"
         "\"close_price\":%.5f,\"sl\":%.5f,\"tp\":%.5f,\"commission\":%.2f,\"swap\":%.2f,"
         "\"profit_money\":%.2f,\"net_pnl_money\":%.2f,\"r_multiple\":%.4f,\"r_source\":\"%s\","
         "\"comment\":\"%s\",\"close_reason\":\"%s\"}",
         aggs[i].posId, aggs[i].magic, EscapeJson(aggs[i].symbol), aggs[i].direction,
         aggs[i].openVol, ToIsoUtc(aggs[i].openTimeSrv), ToIsoUtc(aggs[i].closeTimeSrv),
         aggs[i].openPrice, avgClose, slOut, tpOut, aggs[i].commission, aggs[i].swap,
         aggs[i].profitMoney, netPnl, rMult, rSrc, EscapeJson(aggs[i].comment), aggs[i].closeReason
      );
      inBatch++;

      if(inBatch >= batchMax)
      {
         string body = StringFormat("{\"account_id\":\"%s\",\"trades\":[%s]}", AccountUid(), batchItems);
         if(!PostJson("/api/ingest/trades", body)) { allOk = false; break; }
         g_totalTradesSynced += inBatch;
         batchItems = ""; inBatch = 0;
      }
   }

   if(allOk && inBatch > 0)
   {
      string body = StringFormat("{\"account_id\":\"%s\",\"trades\":[%s]}", AccountUid(), batchItems);
      if(PostJson("/api/ingest/trades", body))
         g_totalTradesSynced += inBatch;
      else
         allOk = false;
   }

   if(allOk)
   {
      // Clean up GlobalVariables for fully closed & synced positions to avoid unbounded GV accumulation
      for(int i = 0; i < totalAgg; i++)
      {
         if(!aggs[i].hasIn || !aggs[i].hasOut) continue;
         if(aggs[i].closedVol + 1e-6 < aggs[i].openVol) continue;
         string gvName = StringFormat("BFX_RK_%I64d_%I64u", AccountInfoInteger(ACCOUNT_LOGIN), aggs[i].posId);
         if(GlobalVariableCheck(gvName)) GlobalVariableDel(gvName);
      }
      g_backfillCompleted = true;
      g_dirtyClosedTrades = false;
      g_lastClosedSyncUtc = TimeGMT();
   }
}

//+------------------------------------------------------------------+
//| Clean Minimal Status HUD on Single Bridge Chart                  |
//+------------------------------------------------------------------+
void UpdateStatusHud()
{
   if(!InpShowStatusHud || MQLInfoInteger(MQL_TESTER)) return;
   string txt = StringFormat(
      "BangFx Telemetry Bridge v1.1 (Passive Monitor)\n"
      "Account : %s (%s)\n"
      "Status  : %s\n"
      "Synced  : %d trades | Backfill: %s\n"
      "Open Pos: %d | Balance: %.2f | Equity: %.2f",
      InpAccountAlias, InpAccountBranch, g_lastHttpStatus,
      g_totalTradesSynced, g_backfillCompleted ? "DONE" : "PENDING",
      PositionsTotal(), AccountInfoDouble(ACCOUNT_BALANCE), AccountInfoDouble(ACCOUNT_EQUITY)
   );
   Comment(txt);
}

int OnInit()
{
   if(MQLInfoInteger(MQL_TESTER)) return INIT_SUCCEEDED;
   int sec = MathMax(10, InpHeartbeatSec);
   EventSetTimer(sec);
   SnapshotInitialRisks();
   SendHeartbeatAndPositions();
   SyncClosedTrades(MathMax(1, MathMin(365, InpBackfillDays)));
   UpdateStatusHud();
   return INIT_SUCCEEDED;
}

void OnDeinit(const int reason)
{
   EventKillTimer();
   Comment("");
}

void OnTimer()
{
   if(MQLInfoInteger(MQL_TESTER)) return;
   SendHeartbeatAndPositions();
   if(!g_backfillCompleted)
      SyncClosedTrades(MathMax(1, MathMin(365, InpBackfillDays)));
   else if(g_dirtyClosedTrades || (TimeGMT() - g_lastClosedSyncUtc >= 300))
      SyncClosedTrades(7); // Fast 7-day rolling idempotent catch-up
   UpdateStatusHud();
}

void OnTradeTransaction(const MqlTradeTransaction &trans, const MqlTradeRequest &request, const MqlTradeResult &result)
{
   if(MQLInfoInteger(MQL_TESTER)) return;
   if(trans.type == TRADE_TRANSACTION_DEAL_ADD)
   {
      SnapshotInitialRisks();
      g_dirtyClosedTrades = true;
   }
   else if(trans.type == TRADE_TRANSACTION_POSITION || trans.type == TRADE_TRANSACTION_ORDER_UPDATE)
   {
      // Catch EAs that attach SL right after market entry fill
      SnapshotInitialRisks();
   }
}
//+------------------------------------------------------------------+
