//+------------------------------------------------------------------+
//| XAUUSD_Master_v8_TradeTuDo_12Setups.mq5                          |
//| XAUUSD Trade Tu Do Turbo Master v8 (12 Setups @ 0.40%)           |
//| 13M M1-Exact: 12 Setups XAUUSD (10 FTMO + 2 High-Freq M5/M10) —  |
//| Apex v8 Master Multi-TF Portfolio EA (1 Chart = All Setups!)     |
//+------------------------------------------------------------------+
#property copyright "Apex v8 Elite Master Portfolio"
#property version   "8.00"
#property description "XAUUSD Trade Tu Do Turbo Master v8 (12 Setups @ 0.40%)"
#property description "13M M1-Exact: 12 Setups XAUUSD (10 FTMO + 2 High-Freq M5/M10) — Turbo Compounding"
#property strict

#include <Trade\Trade.mqh>

#define MASTER_TITLE "XAUUSD Trade Tu Do Turbo Master v8 (12 Setups @ 0.40%)"
#define MASTER_REF   "12 Setups XAUUSD (10 FTMO + 2 High-Freq M5/M10) — Turbo Compounding"

enum ENUM_CAP_SRC    { CAP_BALANCE = 0, CAP_EQUITY = 1 };
enum ENUM_MAXDD_MODE { DD_TRAILING_PEAK = 0, DD_STATIC_INIT = 1 };
enum ENUM_EXIT_V8    { EXIT_CHAND_PURE = 0, EXIT_EMA20_TRAIL = 1, EXIT_AUTOBE_RR = 2 };

input group "=== 1. MASTER CAPITAL, RISK & FTMO GUARDS ==="
input bool            inpEnableTrading         = true;              // [BAT/TAT] Cho phep mo lenh moi
input bool            inpShowPanel             = true;              // [BAT/TAT] Hien Quant Dashboard
input ulong           inpBaseMagicNumber       = 89101;       // Magic goc (moi module tu cong +1..+12)
input ENUM_CAP_SRC    inpCapitalSource         = CAP_BALANCE;       // Nguon von (Balance / Equity)
input double          inpRiskPctPerTrade       = 0.40;        // Risk % moi lenh (FTMO: 0.25% | TuDo: 0.35-0.40%)
input int             inpMaxConcurrentTrades   = 6;      // Max lenh mo dong thoi cua Master EA
input int             inpAntiOverlapSec        = 300;               // Chong trung huong trong N giay (300s = 5 phut)
input bool            inpEnableMaxDdGuard      = true;              // [BAT/TAT] Khien MaxDD tong (FTMO < 10%)
input ENUM_MAXDD_MODE inpMaxDdMode             = DD_TRAILING_PEAK;  //   -> Kieu do MaxDD
input double          inpMaxTotalDdPct         = 14.0;       //   -> Nguong MaxDD toi da (%)
input bool            inpCloseAllOnMaxDd       = true;              //   -> Dong het lenh khi cham MaxDD
input bool            inpEnableDailyLossGuard  = true;              // [BAT/TAT] Khien Lo Ngay FTMO (< 5%)
input double          inpDailyLossLimitPct     = 3.5;               //   -> Gioi han Lo Ngay (%)
input bool            inpCloseAllOnDailyLoss   = true;              //   -> Dong het lenh khi cham Lo Ngay
input bool            inpEnableRolloverLock    = true;              // [BAT/TAT] Khoa gio giao ngay UTC 21:55-22:15
input bool            inpEnableSpreadToSlFilter= true;              // [BAT/TAT] Loc ty le Spread / SL
input double          inpMaxSpreadToSlRatio    = 0.12;        //   -> Spread toi da (% SL)
input int             inpMaxSpreadPoints       = 60;       //   -> Tran Spread (points)
input int             inpSlippagePoints        = 20;                //   -> Truot gia (points)
input bool            inpParityCheckMode       = false;             // [BAT/TAT] Dual Verification Mode
input int             inpBacktestGmtOffset     = 2;                 // Mui gio server san (GMT+2/+3)

input group "=== 2. CONG TAC BAT/TAT TUNG SETUP MODULE TRONG MASTER EA ==="
input bool inpUse_V8_F01  = true; // V8_F01: H1 P9_EMA_Ribbon_PB (H4+D1 | EMA20_TRAIL_12R)
input bool inpUse_V8_F02  = true; // V8_F02: M10 P8_RSI4_TrendSnap (H4+D1 | CHAND_30_15R)
input bool inpUse_V8_F03  = true; // V8_F03: M5 O1_M1Delta_R6_Break (H4+D1 | CHAND_30_15R)
input bool inpUse_V8_F04  = true; // V8_F04: H1 P2_SuperTrend_PB (H4 | CHAND_30_15R)
input bool inpUse_V8_F05  = true; // V8_F05: M10 P7_NR7_CoilBreak (H4+D1 | EMA20_TRAIL_12R)
input bool inpUse_V8_F06  = true; // V8_F06: H1 P13_Session_R12 (H4+D1 | AUTOBE_2.5)
input bool inpUse_V8_F07  = true; // V8_F07: H1 P12_VWAP_Bounce (H4+D1 | EMA20_TRAIL_12R)
input bool inpUse_V8_F08  = true; // V8_F08: M15 P4_Donchian10_Fast (H4+D1 | AUTOBE_4.0)
input bool inpUse_V8_F09  = true; // V8_F09: M30 P6_NR4_CoilBreak (H4+D1 | CHAND_25_15R)
input bool inpUse_V8_F10  = true; // V8_F10: M30 P16_R6_EMA_Momentum (H4+D1 | CHAND_30_15R)
input bool inpUse_V8_G01  = true; // V8_G01: M10 P9_EMA_Ribbon_PB (H4+D1 | EMA20_TRAIL_12R)
input bool inpUse_V8_G02  = true; // V8_G02: M5 P7_NR7_CoilBreak (H1+H4+D1 | EMA20_TRAIL_12R)

struct SMMod {
   string id; bool on; ENUM_TIMEFRAMES tf; int mn;
   bool uH1; bool uH4; bool uD1;
   ENUM_EXIT_V8 ex; double tRr; double beR; double trM; double hCap;
   ulong mg; datetime lBarT; int bCnt; int lEntB; double lAtr1; double lE20_1;
};
struct SMPos { ulong tk; int mi; bool isB; double en; double beT; double bestE; bool s1; datetime opT; };

CTrade g_tr; SMMod g_m[]; SMPos g_p[];
int g_lDay = -1; double g_iCap = 0, g_pkEq = 0, g_dEq = 0, g_mDd = 0;
bool g_ddLk = false, g_dLk = false; datetime g_lBuy = 0, g_lSell = 0, g_lHud = 0;

datetime BarTimeToUtc(datetime t) { if(MQLInfoInteger(MQL_TESTER)) return t - inpBacktestGmtOffset*3600; return t - (datetime)((long)MathRound(((double)((long)TimeCurrent()-(long)TimeGMT()))/900.0)*900); }
bool IsUsDstUtc(datetime u) { MqlDateTime d; TimeToStruct(u,d); if(d.mon<3||d.mon>11) return false; if(d.mon>3&&d.mon<11) return true; int ps=d.day-d.day_of_week; if(d.mon==3){if(ps>7)return true;if(ps<7)return false;return (d.day_of_week==0)?(d.hour>=7):true;} if(ps<1)return true;if(ps>1)return false;return (d.day_of_week==0)?(d.hour<6):false; }
int GetNyDay(datetime u) { MqlDateTime d; TimeToStruct(u+(IsUsDstUtc(u)?-4:-5)*3600,d); return d.year*10000+d.mon*100+d.day; }
void CalcRMA(const double &x[],int n,int l,double &o[]){ArrayResize(o,n);double s=0;for(int i=0;i<n;i++){if(i<l){s+=x[i];o[i]=s/(i+1);}else o[i]=(o[i-1]*(l-1)+x[i])/l;}}
void CalcEMA(const double &x[],int n,int l,double &o[]){ArrayResize(o,n);if(n<=0)return;double k=2.0/(l+1.0);o[0]=x[0];for(int i=1;i<n;i++)o[i]=x[i]*k+o[i-1]*(1.0-k);}
void CalcSMA(const double &x[],int n,int l,double &o[]){ArrayResize(o,n);double s=0;for(int i=0;i<n;i++){s+=x[i];if(i>=l)s-=x[i-l];o[i]=s/MathMin(i+1,l);}}
void CalcATR(const MqlRates &r[],int n,int l,double &a[]){double tr[];ArrayResize(tr,n);tr[0]=r[0].high-r[0].low;for(int i=1;i<n;i++)tr[i]=MathMax(r[i].high-r[i].low,MathMax(MathAbs(r[i].high-r[i-1].close),MathAbs(r[i].low-r[i-1].close)));CalcRMA(tr,n,l,a);}
void CalcRSI(const double &c[],int n,int l,double &o[]){double g[],ls[],ag[],al[];ArrayResize(g,n);ArrayResize(ls,n);ArrayResize(o,n);g[0]=0;ls[0]=0;for(int i=1;i<n;i++){double d=c[i]-c[i-1];g[i]=d>0?d:0;ls[i]=d<0?-d:0;}CalcRMA(g,n,l,ag);CalcRMA(ls,n,l,al);for(int i=0;i<n;i++)o[i]=(al[i]<=1e-12)?(ag[i]>1e-12?100.0:50.0):(100.0-100.0/(1.0+ag[i]/al[i]));}
void CalcST(const MqlRates &r[],int n,const double &a10[],double mu,int &sd[]){ArrayResize(sd,n);double fu[],fl[];ArrayResize(fu,n);ArrayResize(fl,n);fu[0]=(r[0].high+r[0].low)*0.5+mu*a10[0];fl[0]=(r[0].high+r[0].low)*0.5-mu*a10[0];sd[0]=1;for(int i=1;i<n;i++){double m=(r[i].high+r[i].low)*0.5,ub=m+mu*a10[i],lb=m-mu*a10[i];fu[i]=(ub<fu[i-1]||r[i-1].close>fu[i-1])?ub:fu[i-1];fl[i]=(lb>fl[i-1]||r[i-1].close<fl[i-1])?lb:fl[i-1];sd[i]=(sd[i-1]==1)?(r[i].close<fl[i]?-1:1):(r[i].close>fu[i]?1:-1);}}
void CalcVWAP(const MqlRates &r[],int n,double &vw[]){ArrayResize(vw,n);double pv=0,v=0;long ld=-1;for(int i=0;i<n;i++){long d=(long)(BarTimeToUtc(r[i].time)/86400);if(d!=ld){ld=d;pv=0;v=0;}double vl=MathMax(1.0,(double)r[i].tick_volume);pv+=((r[i].high+r[i].low+r[i].close)/3.0)*vl;v+=vl;vw[i]=pv/v;}}
double CalcTodRvol(const MqlRates &r[],int n){if(n<20)return 1.0;int l=n-1,sl=(int)((BarTimeToUtc(r[l].time)%86400)/60),cnt=0;double sv=0;for(int k=l-1;k>=0&&cnt<12;k--)if((int)((BarTimeToUtc(r[k].time)%86400)/60)==sl){sv+=MathMax(1.0,(double)r[k].tick_volume);cnt++;}return (cnt>=3&&sv>1e-6)?(MathMax(1.0,(double)r[l].tick_volume)/(sv/cnt)):1.0;}
double GetM1Delta(datetime bo,int ps){MqlRates m1[];ArraySetAsSeries(m1,false);int c=CopyRates(_Symbol,PERIOD_M1,bo,bo+ps-1,m1);if(c<=0)return 0.0;double dv=0,sv=0;for(int k=0;k<c;k++){double v=MathMax(1.0,(double)m1[k].tick_volume);sv+=v;if(m1[k].close>m1[k].open)dv+=v;else if(m1[k].close<m1[k].open)dv-=v;}return sv>0?(dv/sv):0.0;}
bool GetBias(ENUM_TIMEFRAMES tf,int f,int s,int mi,datetime cc,int &b){b=0;MqlRates h[];ArraySetAsSeries(h,false);int m=CopyRates(_Symbol,tf,0,MathMax(120,s+70),h);if(m<mi+5)return false;int ps=PeriodSeconds(tf),idx=-1;for(int i=m-1;i>=0;i--)if(h[i].time+ps<=cc){idx=i;break;}if(idx<mi)return false;double cl[],ef[],es[];ArrayResize(cl,m);for(int i=0;i<m;i++)cl[i]=h[i].close;CalcEMA(cl,m,f,ef);CalcEMA(cl,m,s,es);if(ef[idx]>es[idx]&&cl[idx]>es[idx])b=1;else if(ef[idx]<es[idx]&&cl[idx]<es[idx])b=-1;return true;}
double NormLot(double x){double mn=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MIN),mx=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_MAX),st=SymbolInfoDouble(_Symbol,SYMBOL_VOLUME_STEP);if(st<=0)st=0.01;return NormalizeDouble(MathMax(mn,MathMin(mx,MathFloor(x/st+1e-9)*st)),2);}
bool IsMine(ulong mg){return (mg>=inpBaseMagicNumber && mg<=inpBaseMagicNumber+20);}
int CntOpen(ulong mg){int c=0;for(int i=PositionsTotal()-1;i>=0;i--){ulong t=PositionGetTicket(i);if(!PositionSelectByTicket(t)||PositionGetString(POSITION_SYMBOL)!=_Symbol)continue;ulong pm=(ulong)PositionGetInteger(POSITION_MAGIC);if((mg==0&&IsMine(pm))||(mg>0&&pm==mg))c++;}return c;}
void CloseAllMine(){for(int i=PositionsTotal()-1;i>=0;i--){ulong t=PositionGetTicket(i);if(PositionSelectByTicket(t)&&PositionGetString(POSITION_SYMBOL)==_Symbol&&IsMine((ulong)PositionGetInteger(POSITION_MAGIC)))g_tr.PositionClose(t);}}

void ManageAll(const bool &nb[])
{
   double bid=SymbolInfoDouble(_Symbol,SYMBOL_BID), ask=SymbolInfoDouble(_Symbol,SYMBOL_ASK);
   double ms=MathMax(SymbolInfoInteger(_Symbol,SYMBOL_TRADE_STOPS_LEVEL),SymbolInfoInteger(_Symbol,SYMBOL_TRADE_FREEZE_LEVEL))*_Point;
   for(int k=ArraySize(g_p)-1;k>=0;k--) if(!PositionSelectByTicket(g_p[k].tk)){int l=ArraySize(g_p)-1;if(k<l)g_p[k]=g_p[l];ArrayResize(g_p,l);}
   for(int k=0;k<ArraySize(g_p);k++)
   {
      if(!PositionSelectByTicket(g_p[k].tk)) continue;
      int mi=g_p[k].mi; bool isB=g_p[k].isB; bool isNb=nb[mi];
      double csl=PositionGetDouble(POSITION_SL), ctp=PositionGetDouble(POSITION_TP);
      if(isNb && iBarShift(_Symbol,g_m[mi].tf,g_p[k].opT,false)>=280){g_tr.PositionClose(g_p[k].tk);continue;}
      if(!g_p[k].s1)
      {
         if(isB ? (bid>=g_p[k].beT) : (ask<=g_p[k].beT))
         {
            double nsl=NormalizeDouble(g_p[k].en,_Digits);
            if((isB?(bid-nsl>ms && csl<nsl-_Point):(nsl-ask>ms && (csl>nsl+_Point||csl==0)))) g_tr.PositionModify(g_p[k].tk,nsl,ctp);
            g_p[k].s1=true; g_p[k].bestE=isB?MathMax(g_p[k].en,bid):MathMin(g_p[k].en,ask);
         }
      }
      else if(isNb && g_m[mi].lAtr1>0 && (g_m[mi].ex==EXIT_CHAND_PURE||g_m[mi].ex==EXIT_EMA20_TRAIL))
      {
         double cd=csl;
         if(g_m[mi].ex==EXIT_EMA20_TRAIL && g_m[mi].lE20_1>0)
            cd=NormalizeDouble(isB?(g_m[mi].lE20_1-g_m[mi].lAtr1*g_m[mi].trM):(g_m[mi].lE20_1+g_m[mi].lAtr1*g_m[mi].trM),_Digits);
         else
         {
            double h1=iHigh(_Symbol,g_m[mi].tf,1), l1=iLow(_Symbol,g_m[mi].tf,1);
            if(isB){if(h1>g_p[k].bestE)g_p[k].bestE=h1; cd=NormalizeDouble(g_p[k].bestE-g_m[mi].lAtr1*g_m[mi].trM,_Digits);}
            else   {if(l1<g_p[k].bestE)g_p[k].bestE=l1; cd=NormalizeDouble(g_p[k].bestE+g_m[mi].lAtr1*g_m[mi].trM,_Digits);}
         }
         if(isB && cd>csl+_Point && cd>=g_p[k].en && bid-cd>ms) g_tr.PositionModify(g_p[k].tk,cd,ctp);
         else if(!isB && (cd<csl-_Point||csl==0) && cd<=g_p[k].en && cd-ask>ms) g_tr.PositionModify(g_p[k].tk,cd,ctp);
      }
   }
}

void RunMod(int mi)
{
   if(!g_m[mi].on) return;
   ENUM_TIMEFRAMES tf=g_m[mi].tf; int ps=PeriodSeconds(tf);
   int need=(g_m[mi].mn==5)?MathMin(4500,MathMax(260,15*(86400/MathMax(60,ps)))):240;
   MqlRates r[]; ArraySetAsSeries(r,false); int n=CopyRates(_Symbol,tf,1,need,r); if(n<80) return;

   double cl[],bd[],rg[],a[],a10[],e9[],e20[],e21[],e50[],ab[],r4[],vw[]; int sd[];
   ArrayResize(cl,n); ArrayResize(bd,n); ArrayResize(rg,n);
   for(int i=0;i<n;i++){cl[i]=r[i].close;bd[i]=MathAbs(r[i].close-r[i].open);rg[i]=MathMax(_Point,r[i].high-r[i].low);}
   CalcATR(r,n,14,a); CalcEMA(cl,n,9,e9); CalcEMA(cl,n,20,e20); CalcEMA(cl,n,21,e21); CalcEMA(cl,n,50,e50); CalcSMA(bd,n,14,ab);
   if(g_m[mi].mn==2) CalcRSI(cl,n,4,r4);
   if(g_m[mi].mn==6||g_m[mi].mn==11) CalcVWAP(r,n,vw);
   if(g_m[mi].mn==9){CalcATR(r,n,10,a10);CalcST(r,n,a10,2.5,sd);}

   int i=n-1; double atr=a[i]; g_m[mi].lAtr1=atr; g_m[mi].lE20_1=e20[i];
   if(atr<=1e-9 || !inpEnableTrading) return;
   if(CntOpen(g_m[mi].mg)>=1 || (inpMaxConcurrentTrades>0 && CntOpen(0)>=inpMaxConcurrentTrades)) return;
   if(g_m[mi].bCnt - g_m[mi].lEntB < 2) return;

   datetime uT=BarTimeToUtc(r[i].time); MqlDateTime u; TimeToStruct(uT,u);
   if(!inpParityCheckMode && inpEnableRolloverLock && ((u.hour==21&&u.min>=55)||(u.hour==22&&u.min<=15))) return;

   datetime cc=r[i].time+ps; int h1B=0,h4B=0,d1B=0;
   if(g_m[mi].uH1 && !GetBias(PERIOD_H1,20,50,50,cc,h1B)) return;
   if(g_m[mi].uH4 && !GetBias(PERIOD_H4,20,50,50,cc,h4B)) return;
   if(g_m[mi].uD1 && !GetBias(PERIOD_D1,10,20,22,cc,d1B)) return;

   bool bB=(r[i].close>r[i].open), sB=(r[i].close<r[i].open);
   double br=bd[i]/rg[i], clv=(r[i].close-r[i].low)/rg[i];
   double rv=(g_m[mi].mn==5)?CalcTodRvol(r,n):1.0;
   double dl=(g_m[mi].mn==5||g_m[mi].mn==11)?GetM1Delta(r[i].time,ps):0.0;
   int dir=0; double anc=0; int mn=g_m[mi].mn;

   if(mn==1){if(e9[i]>e21[i]&&e21[i]>e50[i]&&r[i-1].close<r[i-1].open&&r[i-1].low<=e9[i-1]+atr*0.15&&r[i-1].low>=e50[i]&&bB&&r[i].close>r[i-1].high&&br>=0.50){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(e9[i]<e21[i]&&e21[i]<e50[i]&&r[i-1].close>r[i-1].open&&r[i-1].high>=e9[i-1]-atr*0.15&&r[i-1].high<=e50[i]&&sB&&r[i].close<r[i-1].low&&br>=0.50){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}
   else if(mn==2){if(r[i].close>e50[i]&&r4[i-1]<=30.0&&r4[i]>r4[i-1]&&bB&&r[i].close>r[i-1].high&&br>=0.45){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(r[i].close<e50[i]&&r4[i-1]>=70.0&&r4[i]<r4[i-1]&&sB&&r[i].close<r[i-1].low&&br>=0.45){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}
   else if(mn==3){double m6=1e18;for(int k=i-7;k<=i-2;k++)if(rg[k]<m6)m6=rg[k];if(rg[i-1]<=m6&&br>=0.60&&bd[i]>=ab[i]*1.05){if(r[i].close>r[i-1].high&&bB&&r[i].close>e20[i]){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(r[i].close<r[i-1].low&&sB&&r[i].close<e20[i]){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}}
   else if(mn==4){double h10=-1e18,l10=1e18;for(int k=i-10;k<=i-1;k++){if(r[k].high>h10)h10=r[k].high;if(r[k].low<l10)l10=r[k].low;}if(r[i].close>h10&&r[i-1].close<=h10&&bB&&br>=0.55&&clv>=0.70){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(r[i].close<l10&&r[i-1].close>=l10&&sB&&br>=0.55&&clv<=0.30){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}
   else if(mn==5){double h6=-1e18,l6=1e18;for(int k=i-6;k<=i-1;k++){if(r[k].high>h6)h6=r[k].high;if(r[k].low<l6)l6=r[k].low;}if(r[i].close>e20[i]&&e9[i]>e20[i]&&r[i].close>h6&&r[i-1].close<=h6&&bB&&clv>=0.72&&rv>=1.25&&dl>=0.35){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(r[i].close<e20[i]&&e9[i]<e20[i]&&r[i].close<l6&&r[i-1].close>=l6&&sB&&clv<=0.28&&rv>=1.25&&dl<=-0.35){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}
   else if(mn==6){if(u.hour>=1&&u.hour<=19){if(r[i-1].close>vw[i-1]&&r[i].low<=vw[i]+atr*0.15&&r[i].close>vw[i]&&bB&&br>=0.45){dir=1;anc=MathMin(r[i].low,vw[i]-atr*0.20);}else if(r[i-1].close<vw[i-1]&&r[i].high>=vw[i]-atr*0.15&&r[i].close<vw[i]&&sB&&br>=0.45){dir=-1;anc=MathMax(r[i].high,vw[i]+atr*0.20);}}}
   else if(mn==7){double m3=1e18;for(int k=i-4;k<=i-2;k++)if(rg[k]<m3)m3=rg[k];if(rg[i-1]<=m3&&br>=0.58&&bd[i]>=ab[i]*1.05){if(r[i].close>r[i-1].high&&bB&&r[i].close>e20[i]){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(r[i].close<r[i-1].low&&sB&&r[i].close<e20[i]){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}}
   else if(mn==8){double h6=-1e18,l6=1e18;for(int k=i-6;k<=i-1;k++){if(r[k].high>h6)h6=r[k].high;if(r[k].low<l6)l6=r[k].low;}if(r[i].close>e20[i]&&e9[i]>e20[i]&&r[i].close>h6&&r[i-1].close<=h6&&bB&&clv>=0.72&&bd[i]>=ab[i]*1.05){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(r[i].close<e20[i]&&e9[i]<e20[i]&&r[i].close<l6&&r[i-1].close>=l6&&sB&&clv<=0.28&&bd[i]>=ab[i]*1.05){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}
   else if(mn==9){if(sd[i]==1&&r[i-1].close<r[i-1].open&&r[i-1].low<=e20[i]+atr*0.30&&bB&&r[i].close>r[i-1].high&&br>=0.50){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(sd[i]==-1&&r[i-1].close>r[i-1].open&&r[i-1].high>=e20[i]-atr*0.30&&sB&&r[i].close<r[i-1].low&&br>=0.50){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}
   else if(mn==10){if(u.hour>=6&&u.hour<=16){double h12=-1e18,l12=1e18;for(int k=i-12;k<=i-1;k++){if(r[k].high>h12)h12=r[k].high;if(r[k].low<l12)l12=r[k].low;}if(r[i].close>h12&&r[i-1].close<=h12&&bB&&br>=0.58&&bd[i]>=ab[i]*1.05){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(r[i].close<l12&&r[i-1].close>=l12&&sB&&br>=0.58&&bd[i]>=ab[i]*1.05){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}}
   else if(mn==11){if(r[i].low<r[i-1].low&&r[i].low<=MathMax(e20[i],vw[i])+atr*0.25&&r[i].close>e50[i]&&bB&&dl>=0.30&&br>=0.45){dir=1;anc=MathMin(r[i].low,r[i-1].low);}else if(r[i].high>r[i-1].high&&r[i].high>=MathMin(e20[i],vw[i])-atr*0.25&&r[i].close<e50[i]&&sB&&dl<=-0.30&&br>=0.45){dir=-1;anc=MathMax(r[i].high,r[i-1].high);}}

   if(dir==0) return;
   if(g_m[mi].uH1 && dir!=h1B) return; if(g_m[mi].uH4 && dir!=h4B) return; if(g_m[mi].uD1 && dir!=d1B) return;
   datetime nw=TimeCurrent();
   if((dir==1 && (!inpAllowBuy || nw-g_lBuy<inpAntiOverlapSec)) || (dir==-1 && (!inpAllowSell || nw-g_lSell<inpAntiOverlapSec))) return;
   if(!inpParityCheckMode && (g_ddLk || g_dLk || (inpMaxSpreadPoints>0 && SymbolInfoInteger(_Symbol,SYMBOL_SPREAD)>inpMaxSpreadPoints))) return;

   bool isB=(dir==1); double ask=SymbolInfoDouble(_Symbol,SYMBOL_ASK), bid=SymbolInfoDouble(_Symbol,SYMBOL_BID);
   double en=NormalizeDouble(isB?ask:bid,_Digits);
   if((isB&&en<=anc)||(!isB&&en>=anc)) return;
   double sl=isB?(anc-atr*0.35):(anc+atr*0.35);
   if(MathAbs(en-sl)<atr*0.75) sl=isB?(en-atr*0.75):(en+atr*0.75);
   sl=NormalizeDouble(sl,_Digits); double rk=MathAbs(en-sl);
   if(rk<=atr*0.25||(isB&&sl>=en)||(!isB&&sl<=en)) return;
   if(!inpParityCheckMode && inpEnableSpreadToSlFilter && ((ask-bid)/rk)>inpMaxSpreadToSlRatio) return;

   double hm=(g_m[mi].ex==EXIT_AUTOBE_RR)?g_m[mi].tRr:g_m[mi].hCap;
   double tp=NormalizeDouble(isB?(en+rk*hm):(en-rk*hm),_Digits);
   double be=NormalizeDouble(isB?(en+rk*g_m[mi].beR):(en-rk*g_m[mi].beR),_Digits);
   double tv=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_VALUE), ts=SymbolInfoDouble(_Symbol,SYMBOL_TRADE_TICK_SIZE);
   if(tv<=0||ts<=0) return;
   double baseCap=(inpCapitalSource==CAP_EQUITY)?MathMax(1.0,AccountInfoDouble(ACCOUNT_EQUITY)):MathMax(1.0,AccountInfoDouble(ACCOUNT_BALANCE));
   double lot=NormLot((baseCap*(inpRiskPctPerTrade/100.0))/((rk/ts)*tv));
   string cmt=StringFormat("M8|%s",g_m[mi].id);
   g_tr.SetExpertMagicNumber(g_m[mi].mg);

   MqlTradeRequest rq; MqlTradeCheckResult ck; ZeroMemory(rq); ZeroMemory(ck);
   rq.action=TRADE_ACTION_DEAL; rq.symbol=_Symbol; rq.volume=lot; rq.type=isB?ORDER_TYPE_BUY:ORDER_TYPE_SELL;
   rq.price=en; rq.sl=sl; rq.tp=tp; rq.deviation=inpSlippagePoints; rq.magic=g_m[mi].mg; rq.comment=cmt;
   if(!OrderCheck(rq,ck)) return;
   bool ok=isB?g_tr.Buy(lot,_Symbol,en,sl,tp,cmt):g_tr.Sell(lot,_Symbol,en,sl,tp,cmt);
   if(ok&&(g_tr.ResultRetcode()==TRADE_RETCODE_DONE||g_tr.ResultRetcode()==TRADE_RETCODE_PLACED))
   {
      g_m[mi].lEntB=g_m[mi].bCnt; if(isB)g_lBuy=nw; else g_lSell=nw;
      ulong ptk=g_tr.ResultOrder();
      if(!PositionSelectByTicket(ptk)) for(int k=PositionsTotal()-1;k>=0;k--){ulong t0=PositionGetTicket(k);if(PositionSelectByTicket(t0)&&PositionGetString(POSITION_SYMBOL)==_Symbol&&(ulong)PositionGetInteger(POSITION_MAGIC)==g_m[mi].mg){ptk=t0;break;}}
      if(ptk>0){int sz=ArraySize(g_p);ArrayResize(g_p,sz+1);double fp=(g_tr.ResultPrice()>0)?g_tr.ResultPrice():en;g_p[sz].tk=ptk;g_p[sz].mi=mi;g_p[sz].isB=isB;g_p[sz].en=fp;g_p[sz].beT=be;g_p[sz].bestE=fp;g_p[sz].s1=false;g_p[sz].opT=iTime(_Symbol,tf,0);}
   }
}

int OnInit()
{
   g_tr.SetDeviationInPoints(inpSlippagePoints);
   g_iCap=AccountInfoDouble(ACCOUNT_BALANCE); g_pkEq=AccountInfoDouble(ACCOUNT_EQUITY); g_dEq=g_pkEq;
   ArrayResize(g_m, 12);
   g_m[0].id="V8_F01"; g_m[0].on=inpUse_V8_F01; g_m[0].tf=PERIOD_H1; g_m[0].mn=1; g_m[0].uH1=false; g_m[0].uH4=true; g_m[0].uD1=true; g_m[0].ex=EXIT_EMA20_TRAIL; g_m[0].tRr=4.0; g_m[0].beR=1.0; g_m[0].trM=0.5; g_m[0].hCap=12.0; g_m[0].mg=inpBaseMagicNumber+1; g_m[0].lBarT=0; g_m[0].bCnt=0; g_m[0].lEntB=-999; g_m[0].lAtr1=0; g_m[0].lE20_1=0;
   g_m[1].id="V8_F02"; g_m[1].on=inpUse_V8_F02; g_m[1].tf=PERIOD_M10; g_m[1].mn=2; g_m[1].uH1=false; g_m[1].uH4=true; g_m[1].uD1=true; g_m[1].ex=EXIT_CHAND_PURE; g_m[1].tRr=4.0; g_m[1].beR=1.0; g_m[1].trM=3.0; g_m[1].hCap=15.0; g_m[1].mg=inpBaseMagicNumber+2; g_m[1].lBarT=0; g_m[1].bCnt=0; g_m[1].lEntB=-999; g_m[1].lAtr1=0; g_m[1].lE20_1=0;
   g_m[2].id="V8_F03"; g_m[2].on=inpUse_V8_F03; g_m[2].tf=PERIOD_M5; g_m[2].mn=5; g_m[2].uH1=false; g_m[2].uH4=true; g_m[2].uD1=true; g_m[2].ex=EXIT_CHAND_PURE; g_m[2].tRr=4.0; g_m[2].beR=1.0; g_m[2].trM=3.0; g_m[2].hCap=15.0; g_m[2].mg=inpBaseMagicNumber+3; g_m[2].lBarT=0; g_m[2].bCnt=0; g_m[2].lEntB=-999; g_m[2].lAtr1=0; g_m[2].lE20_1=0;
   g_m[3].id="V8_F04"; g_m[3].on=inpUse_V8_F04; g_m[3].tf=PERIOD_H1; g_m[3].mn=9; g_m[3].uH1=false; g_m[3].uH4=true; g_m[3].uD1=false; g_m[3].ex=EXIT_CHAND_PURE; g_m[3].tRr=4.0; g_m[3].beR=1.0; g_m[3].trM=3.0; g_m[3].hCap=15.0; g_m[3].mg=inpBaseMagicNumber+4; g_m[3].lBarT=0; g_m[3].bCnt=0; g_m[3].lEntB=-999; g_m[3].lAtr1=0; g_m[3].lE20_1=0;
   g_m[4].id="V8_F05"; g_m[4].on=inpUse_V8_F05; g_m[4].tf=PERIOD_M10; g_m[4].mn=3; g_m[4].uH1=false; g_m[4].uH4=true; g_m[4].uD1=true; g_m[4].ex=EXIT_EMA20_TRAIL; g_m[4].tRr=4.0; g_m[4].beR=1.0; g_m[4].trM=0.5; g_m[4].hCap=12.0; g_m[4].mg=inpBaseMagicNumber+5; g_m[4].lBarT=0; g_m[4].bCnt=0; g_m[4].lEntB=-999; g_m[4].lAtr1=0; g_m[4].lE20_1=0;
   g_m[5].id="V8_F06"; g_m[5].on=inpUse_V8_F06; g_m[5].tf=PERIOD_H1; g_m[5].mn=10; g_m[5].uH1=false; g_m[5].uH4=true; g_m[5].uD1=true; g_m[5].ex=EXIT_AUTOBE_RR; g_m[5].tRr=2.5; g_m[5].beR=1.25; g_m[5].trM=2.5; g_m[5].hCap=2.5; g_m[5].mg=inpBaseMagicNumber+6; g_m[5].lBarT=0; g_m[5].bCnt=0; g_m[5].lEntB=-999; g_m[5].lAtr1=0; g_m[5].lE20_1=0;
   g_m[6].id="V8_F07"; g_m[6].on=inpUse_V8_F07; g_m[6].tf=PERIOD_H1; g_m[6].mn=6; g_m[6].uH1=false; g_m[6].uH4=true; g_m[6].uD1=true; g_m[6].ex=EXIT_EMA20_TRAIL; g_m[6].tRr=4.0; g_m[6].beR=1.0; g_m[6].trM=0.5; g_m[6].hCap=12.0; g_m[6].mg=inpBaseMagicNumber+7; g_m[6].lBarT=0; g_m[6].bCnt=0; g_m[6].lEntB=-999; g_m[6].lAtr1=0; g_m[6].lE20_1=0;
   g_m[7].id="V8_F08"; g_m[7].on=inpUse_V8_F08; g_m[7].tf=PERIOD_M15; g_m[7].mn=4; g_m[7].uH1=false; g_m[7].uH4=true; g_m[7].uD1=true; g_m[7].ex=EXIT_AUTOBE_RR; g_m[7].tRr=4.0; g_m[7].beR=1.5; g_m[7].trM=2.5; g_m[7].hCap=4.0; g_m[7].mg=inpBaseMagicNumber+8; g_m[7].lBarT=0; g_m[7].bCnt=0; g_m[7].lEntB=-999; g_m[7].lAtr1=0; g_m[7].lE20_1=0;
   g_m[8].id="V8_F09"; g_m[8].on=inpUse_V8_F09; g_m[8].tf=PERIOD_M30; g_m[8].mn=7; g_m[8].uH1=false; g_m[8].uH4=true; g_m[8].uD1=true; g_m[8].ex=EXIT_CHAND_PURE; g_m[8].tRr=4.0; g_m[8].beR=1.0; g_m[8].trM=2.5; g_m[8].hCap=15.0; g_m[8].mg=inpBaseMagicNumber+9; g_m[8].lBarT=0; g_m[8].bCnt=0; g_m[8].lEntB=-999; g_m[8].lAtr1=0; g_m[8].lE20_1=0;
   g_m[9].id="V8_F10"; g_m[9].on=inpUse_V8_F10; g_m[9].tf=PERIOD_M30; g_m[9].mn=8; g_m[9].uH1=false; g_m[9].uH4=true; g_m[9].uD1=true; g_m[9].ex=EXIT_CHAND_PURE; g_m[9].tRr=4.0; g_m[9].beR=1.0; g_m[9].trM=3.0; g_m[9].hCap=15.0; g_m[9].mg=inpBaseMagicNumber+10; g_m[9].lBarT=0; g_m[9].bCnt=0; g_m[9].lEntB=-999; g_m[9].lAtr1=0; g_m[9].lE20_1=0;
   g_m[10].id="V8_G01"; g_m[10].on=inpUse_V8_G01; g_m[10].tf=PERIOD_M10; g_m[10].mn=1; g_m[10].uH1=false; g_m[10].uH4=true; g_m[10].uD1=true; g_m[10].ex=EXIT_EMA20_TRAIL; g_m[10].tRr=4.0; g_m[10].beR=1.0; g_m[10].trM=0.5; g_m[10].hCap=12.0; g_m[10].mg=inpBaseMagicNumber+11; g_m[10].lBarT=0; g_m[10].bCnt=0; g_m[10].lEntB=-999; g_m[10].lAtr1=0; g_m[10].lE20_1=0;
   g_m[11].id="V8_G02"; g_m[11].on=inpUse_V8_G02; g_m[11].tf=PERIOD_M5; g_m[11].mn=3; g_m[11].uH1=true; g_m[11].uH4=true; g_m[11].uD1=true; g_m[11].ex=EXIT_EMA20_TRAIL; g_m[11].tRr=4.0; g_m[11].beR=1.0; g_m[11].trM=0.5; g_m[11].hCap=12.0; g_m[11].mg=inpBaseMagicNumber+12; g_m[11].lBarT=0; g_m[11].bCnt=0; g_m[11].lEntB=-999; g_m[11].lAtr1=0; g_m[11].lE20_1=0;
   return INIT_SUCCEEDED;
}
void OnDeinit(const int r){if(inpShowPanel)Comment("");}
void OnTick()
{
   double eq=AccountInfoDouble(ACCOUNT_EQUITY); if(eq>g_pkEq)g_pkEq=eq;
   int nd=GetNyDay(BarTimeToUtc(TimeCurrent())); if(nd!=g_lDay){g_lDay=nd;g_dEq=eq;g_dLk=false;}
   if(!inpParityCheckMode)
   {
      double dr=(inpMaxDdMode==DD_STATIC_INIT&&g_iCap>0)?g_iCap:g_pkEq;
      double dd=(dr>0&&eq<dr)?((dr-eq)/dr*100.0):0.0; if(dd>g_mDd)g_mDd=dd;
      if(inpEnableMaxDdGuard&&inpMaxTotalDdPct>0&&dd>=inpMaxTotalDdPct&&!g_ddLk){g_ddLk=true;if(inpCloseAllOnMaxDd)CloseAllMine();}
      if(inpEnableDailyLossGuard&&inpDailyLossLimitPct>0&&g_dEq>0&&((g_dEq-eq)/g_dEq*100.0)>=inpDailyLossLimitPct&&!g_dLk){g_dLk=true;if(inpCloseAllOnDailyLoss)CloseAllMine();}
   }
   int mc=ArraySize(g_m); bool nb[]; ArrayResize(nb,mc);
   for(int k=0;k<mc;k++){datetime bt=iTime(_Symbol,g_m[k].tf,0); nb[k]=(bt!=g_m[k].lBarT && bt>0);}
   ManageAll(nb);
   for(int k=0;k<mc;k++) if(nb[k]){g_m[k].lBarT=iTime(_Symbol,g_m[k].tf,0); g_m[k].bCnt++; RunMod(k);}
   if(inpShowPanel&&!MQLInfoInteger(MQL_OPTIMIZATION)&&TimeCurrent()!=g_lHud){g_lHud=TimeCurrent();Comment(MASTER_TITLE+"\nOpen: "+IntegerToString(CntOpen(0))+" | Risk: "+DoubleToString(inpRiskPctPerTrade,2)+"% | PeakDD: -"+DoubleToString(g_mDd,2)+"%\n13M: "+MASTER_REF);}
}
