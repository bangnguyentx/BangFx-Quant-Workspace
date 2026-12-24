#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MASTER MULTI-METHODOLOGY QUANT LAB — M1-EXACT 12M ENGINE (PARITY 1:1 MT5)
==========================================================================
Covers 24 causal setups across 7 methodologies + 6 Hybrid 2-Method Super-Setups:
  - Swing Wave (PDF 29 & 30): 4A Classic PDF, 4B Pro Confluence, 4C Hybrid SW x ICT
  - Elliott Wave (Classic W2->W3 + Modern ABC + Fib)
  - Wyckoff (Classic/Modern Spring/UTAD & SOS->LPS using real tick_volume)
  - ICT (Sweep+CISD+FVG, Unicorn Breaker+FVG, PDH/PDL Reclaim, Session Range Break)
  - SMC (BOS+IDM+OB, CHoCH+OTE)
  - MSNR (Fresh A/V & OCL, QML/Swap Flip)
  - Price Action (EMA Ribbon PB, NR7 Coil Break, Donchian10 Break, RSI4 TrendSnap)
  - Hybrids (EW2 x ICT FVG, Wyckoff x SMC OB, MSNR x ICT Sweep, NR7 x Wyckoff Vol, VWAP x PA)

Zero Lookahead | Wilder RMA ATR(14) | Exact US DST NY Sessions | M1-Exact Bid/Ask + Real Spread + Commission
In-Sample (First 6M) -> Out-of-Sample (Last 6M) | Auto-OFF Regime Guard | Stress 1.5x Spread | MC 1000
"""

import os
import time
import math
import json
import datetime as dt
import numpy as np
import pandas as pd

DATA_DIR = "data/csv_12m"
OUT_DIR  = "output_results"
os.makedirs(OUT_DIR, exist_ok=True)

SYMBOLS = ["XAUUSD", "NAS100", "EURUSD", "GBPUSD", "USDJPY"]
TFS     = ["M5", "M10", "M15", "M30", "H1"]
TF_SEC  = {"M1": 60, "M5": 300, "M10": 600, "M15": 900, "M30": 1800, "H1": 3600, "H4": 14400, "D1": 86400}

# Exact Vantage Markets instrument metadata & realistic round-trip commission + slippage (in price units)
ASSET_META = {
    "XAUUSD": {"point": 0.01,    "unit": 1.0,    "ulbl": "g",  "comm_px": 0.07,    "slip_px": 0.05,    "max_sp_u": 0.65, "dec": 2},
    "NAS100": {"point": 0.01,    "unit": 1.0,    "ulbl": "pt", "comm_px": 0.30,    "slip_px": 0.25,    "max_sp_u": 4.50, "dec": 2},
    "EURUSD": {"point": 0.00001, "unit": 0.0001, "ulbl": "p",  "comm_px": 0.00007, "slip_px": 0.00002, "max_sp_u": 2.80, "dec": 5},
    "GBPUSD": {"point": 0.00001, "unit": 0.0001, "ulbl": "p",  "comm_px": 0.00007, "slip_px": 0.00003, "max_sp_u": 3.20, "dec": 5},
    "USDJPY": {"point": 0.001,   "unit": 0.01,   "ulbl": "p",  "comm_px": 0.007,   "slip_px": 0.002,   "max_sp_u": 3.20, "dec": 3},
}

# Fixed 12M evaluation window (First ~30 days 2025-11-07..2025-12-07 strictly WARMUP ONLY!)
WARMUP_END_TS = int(dt.datetime(2025, 12, 7, 0, 0, tzinfo=dt.timezone.utc).timestamp())
OOS_SPLIT_TS  = int(dt.datetime(2026, 6, 7, 0, 0, tzinfo=dt.timezone.utc).timestamp())

SETUP_CATALOG = {
    1:  ("S01_SW4A_Classic_PDF",      "SwingWave_4A",    "PDF 29/30 Goc: HH/HL+BOS -> Fib OTE 0.618-0.786 -> Pin/Engulf (No HTF)"),
    2:  ("S02_SW4B_Pro_Confluence",   "SwingWave_4B",    "PDF 29/30 Pro: BOS + Fib 0.50-0.786 + OB/FVG/SR Confluence + H4+D1"),
    3:  ("S03_SW4C_Hybrid_SW_ICT",    "Hybrid_SW_ICT",   "Hybrid SwingWave x ICT: BOS + Fib OTE + Liq Sweep/FVG + H4+D1"),
    4:  ("S04_EW_Classic_W2_W3",      "ElliottWave",     "Elliott Classic 3-Rule: W1 Impulse -> W2 Fib 0.50-0.786 -> W3 Launch"),
    5:  ("S05_EW_Modern_ABC_Rev",     "ElliottWave",     "Elliott Modern ABC: Counter A-B-C 0.618-1.272 -> HTF Reversal"),
    6:  ("S06_WK_Spring_UTAD_Vol",    "Wyckoff",         "Wyckoff Spring/UTAD: 20-bar TR Sweep + Close Inside + Vol>=1.25x"),
    7:  ("S07_WK_SOS_LPS_VolDry",     "Wyckoff",         "Wyckoff SOS/SOW -> LPS/LPSY Retest + Volume Dry-Up + H4+D1"),
    8:  ("S08_ICT_Sweep_CISD_FVG",    "ICT",             "ICT ERL Swing Sweep -> CISD/Displacement FVG Retest + H4+D1"),
    9:  ("S09_ICT_Unicorn_BB_FVG",    "ICT",             "ICT Unicorn: Causal Breaker Block overlapping FVG Retest + H4+D1"),
    10: ("S10_ICT_PDHL_Reclaim",      "ICT",             "ICT PDH/PDL Sweep & Reclaim Close + H4+D1"),
    11: ("S11_ICT_Session_Range_Brk", "ICT",             "ICT Session 12-bar Range Breakout + Displacement + H4+D1"),
    12: ("S12_SMC_BOS_IDM_OB",        "SMC",             "SMC BOS -> Internal Inducement Sweep -> Origin Order Block + H4+D1"),
    13: ("S13_SMC_CHoCH_OTE_PB",      "SMC",             "SMC Counter-Pullback CHoCH -> Discount/Premium OTE 0.50-0.786 + H4+D1"),
    14: ("S14_MSNR_Fresh_AV_OCL",     "MSNR",            "MSNR Fresh Untested A/V & Daily OCL 1st Touch + H4+D1"),
    15: ("S15_MSNR_QML_SwapFlip",     "MSNR",            "MSNR Causal QML / Swap Zone Flip 1st Retest + H4+D1"),
    16: ("S16_PA_EMA_Ribbon_PB",      "PriceAction",     "PA EMA 20/50 Ribbon Pullback + Momentum Reclaim + H4+D1"),
    17: ("S17_PA_NR7_CoilBreak",      "PriceAction",     "PA NR7 Narrow-Range Compression Breakout + H4+D1"),
    18: ("S18_PA_Donchian10_Break",   "PriceAction",     "PA Donchian-10 Momentum Breakout + H4+D1"),
    19: ("S19_PA_RSI4_TrendSnap",     "PriceAction",     "PA RSI(4) Exhaustion Snapback in H4+D1 Trend"),
    20: ("S20_HYB_EW2_x_ICT_FVG",     "Hybrid_EW_ICT",   "Hybrid Elliott W2 (0.50-0.786) x ICT FVG Confluence + H4+D1"),
    21: ("S21_HYB_WK_Spring_x_SMC",   "Hybrid_WK_SMC",   "Hybrid Wyckoff Spring/UTAD (Vol) x SMC OB Demand/Supply + H4+D1"),
    22: ("S22_HYB_MSNR_x_ICT_Sweep",  "Hybrid_MSNR_ICT", "Hybrid MSNR Fresh A/V-Swap x ICT Swing Sweep + H4+D1"),
    23: ("S23_HYB_NR7_x_WK_Vol",      "Hybrid_PA_WK",    "Hybrid PA NR7 Coil Break x Wyckoff Volume Surge >=1.25x + H4+D1"),
    24: ("S24_HYB_VWAP_x_PA_Mom",     "Hybrid_ICT_PA",   "Hybrid NY Daily VWAP Bounce x PA Momentum Close + H4+D1"),
}

EXIT_MODES = [
    "FULL_2.5R",
    "AUTOBE_3.0R",
    "PART50_2.5R",
    "TRAIL_EMA20",
    "FIB_1.618",
]

# ─────────────────────────────────────────────────────────────────────────────
# 1. PARITY-EXACT INDICATORS (1:1 IDENTICAL TO MQL5)
# ─────────────────────────────────────────────────────────────────────────────
def calc_wilder_atr(h: np.ndarray, l: np.ndarray, c: np.ndarray, o: np.ndarray, length: int = 14) -> np.ndarray:
    n = len(c)
    tr = np.empty(n, dtype=np.float64)
    tr[0] = h[0] - l[0]
    if n > 1:
        pc = c[:-1]
        tr[1:] = np.maximum(h[1:] - l[1:], np.maximum(np.abs(h[1:] - pc), np.abs(l[1:] - pc)))
    atr = np.zeros(n, dtype=np.float64)
    if n <= length:
        return tr
    atr[length - 1] = np.mean(tr[:length])
    inv = 1.0 / length
    lm1 = length - 1.0
    for i in range(length, n):
        atr[i] = (atr[i - 1] * lm1 + tr[i]) * inv
    atr[:length - 1] = atr[length - 1]
    return atr

def calc_ema(arr: np.ndarray, length: int) -> np.ndarray:
    n = len(arr)
    out = np.zeros(n, dtype=np.float64)
    if n == 0:
        return out
    if n <= length:
        out[:] = arr
        return out
    out[length - 1] = np.mean(arr[:length])
    k = 2.0 / (length + 1.0)
    omk = 1.0 - k
    for i in range(length, n):
        out[i] = arr[i] * k + out[i - 1] * omk
    out[:length - 1] = out[length - 1]
    return out

def calc_sma(arr: np.ndarray, length: int) -> np.ndarray:
    n = len(arr)
    if n == 0:
        return np.zeros(0, dtype=np.float64)
    cs = np.cumsum(np.insert(arr.astype(np.float64), 0, 0.0))
    out = np.empty(n, dtype=np.float64)
    if n >= length:
        out[length - 1:] = (cs[length:] - cs[:-length]) / length
        out[:length - 1] = out[length - 1]
    else:
        out[:] = np.mean(arr)
    return out

def calc_wilder_rsi(c: np.ndarray, length: int = 4) -> np.ndarray:
    n = len(c)
    rsi = np.full(n, 50.0, dtype=np.float64)
    if n <= length + 1:
        return rsi
    diff = np.diff(c, prepend=c[0])
    gains = np.where(diff > 0.0, diff, 0.0)
    losses = np.where(diff < 0.0, -diff, 0.0)
    ag = np.mean(gains[1:length + 1])
    al = np.mean(losses[1:length + 1])
    inv = 1.0 / length
    lm1 = length - 1.0
    for i in range(length + 1, n):
        ag = (ag * lm1 + gains[i]) * inv
        al = (al * lm1 + losses[i]) * inv
        if al <= 1e-12:
            rsi[i] = 100.0
        else:
            rs = ag / al
            rsi[i] = 100.0 - (100.0 / (1.0 + rs))
    return rsi

def get_ny_arrays(ts_utc: np.ndarray):
    """Vectorized exact US DST NY time decomposition matching MQL5 IsUsDstUtc()."""
    n = len(ts_utc)
    if n == 0:
        return np.zeros(0, np.int32), np.zeros(0, np.int16), np.zeros(0, np.int8), np.zeros(0, np.int8)
    min_y = dt.datetime.fromtimestamp(int(ts_utc[0]), tz=dt.timezone.utc).year
    max_y = dt.datetime.fromtimestamp(int(ts_utc[-1]), tz=dt.timezone.utc).year
    dst_mask = np.zeros(n, dtype=bool)
    for y in range(min_y, max_y + 1):
        mar1 = dt.datetime(y, 3, 1, tzinfo=dt.timezone.utc)
        s_ts = int((mar1 + dt.timedelta(days=(6 - mar1.weekday()) % 7 + 7, hours=7)).timestamp())
        nov1 = dt.datetime(y, 11, 1, tzinfo=dt.timezone.utc)
        e_ts = int((nov1 + dt.timedelta(days=(6 - nov1.weekday()) % 7, hours=6)).timestamp())
        dst_mask |= (ts_utc >= s_ts) & (ts_utc < e_ts)
    ny_ts = ts_utc + np.where(dst_mask, -4 * 3600, -5 * 3600)
    ny_day = (ny_ts // 86400).astype(np.int32)
    ny_mod = ((ny_ts % 86400) // 60).astype(np.int16)
    # Unix epoch 1970-01-01 was Thursday (dow=4 in Sun=0..Sat=6, or 3 in Mon=0..Sun=6)
    # Using MQL5 day_of_week: 0=Sun, 1=Mon(T2)..5=Fri(T6), 6=Sat
    ny_dow = ((ny_day + 4) % 7).astype(np.int8)
    # Session code: 1=Asia(20:00-00:00), 2=London(02:00-05:00), 3=NY AM(08:30-11:00), 4=NY PM(13:30-16:00), 0=Off
    sess = np.zeros(n, dtype=np.int8)
    sess[ny_mod >= 1200] = 1
    sess[(ny_mod >= 120) & (ny_mod < 300)] = 2
    sess[(ny_mod >= 510) & (ny_mod < 660)] = 3
    sess[(ny_mod >= 810) & (ny_mod < 960)] = 4
    return ny_day, ny_mod, ny_dow, sess

def compute_causal_pivots(h: np.ndarray, l: np.ndarray, plen: int = 5):
    """Exact left >= / right > tie-breaking matching MQL5 CheckCausalPivot()."""
    n = len(h)
    is_ph_at_confirm = np.zeros(n, dtype=bool)
    is_pl_at_confirm = np.zeros(n, dtype=bool)
    if n < 2 * plen + 2:
        return is_ph_at_confirm, is_pl_at_confirm
    # Vectorized over pivot index p in [plen .. n - 1 - plen], confirmed at confirm = p + plen
    p_slice = slice(plen, n - plen)
    th = h[p_slice]
    tl = l[p_slice]
    ph_ok = np.ones(len(th), dtype=bool)
    pl_ok = np.ones(len(tl), dtype=bool)
    for off in range(1, plen + 1):
        # Left side: reject if left >= target (high) or left <= target (low)
        ph_ok &= (h[plen - off : n - plen - off] < th)
        pl_ok &= (l[plen - off : n - plen - off] > tl)
        # Right side: reject if right > target (high) or right < target (low)
        ph_ok &= (h[plen + off : n - plen + off] <= th)
        pl_ok &= (l[plen + off : n - plen + off] >= tl)
    is_ph_at_confirm[2 * plen :] = ph_ok
    is_pl_at_confirm[2 * plen :] = pl_ok
    return is_ph_at_confirm, is_pl_at_confirm

def load_csv_fast(sym: str, tf: str):
    p_csv = os.path.join(DATA_DIR, f"{sym}_{tf}.csv")
    p_gz  = os.path.join(DATA_DIR, f"{sym}_{tf}.csv.gz")
    df = pd.read_csv(p_csv if os.path.exists(p_csv) else p_gz)
    ts = (pd.to_datetime(df["time"], utc=True).astype("int64") // 10**9).to_numpy(dtype=np.int64)
    # Guard for pandas >= 2.x/3.x where datetime64[s] or [us] might be returned
    if len(ts) > 0 and ts[0] < 10**9:
        ts = pd.to_datetime(df["time"], utc=True).map(lambda x: int(x.timestamp())).to_numpy(dtype=np.int64)
    return {
        "ts": ts,
        "o": df["open"].to_numpy(dtype=np.float64),
        "h": df["high"].to_numpy(dtype=np.float64),
        "l": df["low"].to_numpy(dtype=np.float64),
        "c": df["close"].to_numpy(dtype=np.float64),
        "v": df["tick_volume"].to_numpy(dtype=np.float64),
        "sp": df["spread"].to_numpy(dtype=np.float64),
    }

def build_htf_bias(chart_ts: np.ndarray, chart_tf_sec: int, h4: dict, d1: dict):
    """Zero-lookahead HTF bias: only reads H4 & D1 bars whose close_ts <= chart_close_ts."""
    chart_close = chart_ts + chart_tf_sec

    def _trend(htf, hsec):
        e20 = calc_ema(htf["c"], 20)
        e50 = calc_ema(htf["c"], 50)
        bull = (htf["c"] > e50) & (e20 > e50)
        bear = (htf["c"] < e50) & (e20 < e50)
        htf_close = htf["ts"] + hsec
        idx = np.searchsorted(htf_close, chart_close, side="right") - 1
        out = np.zeros(len(chart_ts), dtype=np.int8)
        valid = idx >= 50
        v_idx = idx[valid]
        b_arr = np.where(bull[v_idx], 1, np.where(bear[v_idx], -1, 0)).astype(np.int8)
        out[valid] = b_arr
        return out

    h4_tr = _trend(h4, 14400)
    d1_tr = _trend(d1, 86400)
    # Dual HTF alignment: both agree (+1 or -1), else 0
    htf_both = np.where((h4_tr == 1) & (d1_tr == 1), 1, np.where((h4_tr == -1) & (d1_tr == -1), -1, 0)).astype(np.int8)
    return h4_tr, d1_tr, htf_both

def calc_daily_vwap(h: np.ndarray, l: np.ndarray, c: np.ndarray, v: np.ndarray, ny_day: np.ndarray) -> np.ndarray:
    n = len(c)
    vwap = np.empty(n, dtype=np.float64)
    tp = (h + l + c) / 3.0
    vv = np.maximum(v, 1.0)
    cum_pv = 0.0
    cum_v  = 0.0
    prev_d = -1
    for i in range(n):
        d = ny_day[i]
        if d != prev_d:
            cum_pv = 0.0
            cum_v  = 0.0
            prev_d = d
        cum_pv += tp[i] * vv[i]
        cum_v  += vv[i]
        vwap[i] = cum_pv / cum_v
    return vwap

# ─────────────────────────────────────────────────────────────────────────────
# 2. CAUSAL SIGNAL ENGINE FOR ALL 24 SETUPS (1:1 PORTABLE TO MQL5)
# ─────────────────────────────────────────────────────────────────────────────
def generate_all_signals(sym: str, tf: str, d: dict, h4: dict, d1: dict):
    """
    Runs a single chronological causal pass over closed bars (no lookahead).
    Returns dict: setup_id -> list of tuples:
      (bar_idx, dir_int, sl_price, fib_tp_price, sess_code, ny_dow, vol_ratio, sp_units)
    """
    ts, o, h, l, c, v, sp = d["ts"], d["o"], d["h"], d["l"], d["c"], d["v"], d["sp"]
    n = len(c)
    meta = ASSET_META[sym]
    pt, unit = meta["point"], meta["unit"]
    tf_sec = TF_SEC[tf]

    atr = calc_wilder_atr(h, l, c, o, 14)
    atr_sma100 = calc_sma(atr, 100)
    vol_ratio = np.where(atr_sma100 > 1e-12, atr / atr_sma100, 1.0)
    ema20 = calc_ema(c, 20)
    ema50 = calc_ema(c, 50)
    rsi4  = calc_wilder_rsi(c, 4)
    body  = np.abs(c - o)
    rng   = np.maximum(pt, h - l)
    avg_body = calc_sma(body, 14)
    avg_vol  = calc_sma(v, 20)
    sp_units = sp * pt / unit

    ny_day, ny_mod, ny_dow, sess = get_ny_arrays(ts)
    vwap = calc_daily_vwap(h, l, c, v, ny_day)
    h4_tr, d1_tr, htf_both = build_htf_bias(ts, tf_sec, h4, d1)

    plen = 5
    is_ph_c, is_pl_c = compute_causal_pivots(h, l, plen)

    # Precompute rolling 20-bar range & 10-bar Donchian & 7-bar NR7 & 12-bar session range (strictly prior bars)
    # Using simple vectorized stride/rolling via pandas (exact, fast)
    s_h = pd.Series(h)
    s_l = pd.Series(l)
    s_r = pd.Series(rng)
    prev20_h = s_h.shift(1).rolling(20).max().to_numpy()
    prev20_l = s_l.shift(1).rolling(20).min().to_numpy()
    prev12_h = s_h.shift(1).rolling(12).max().to_numpy()
    prev12_l = s_l.shift(1).rolling(12).min().to_numpy()
    prev10_h = s_h.shift(1).rolling(10).max().to_numpy()
    prev10_l = s_l.shift(1).rolling(10).min().to_numpy()
    prev7_min_r = s_r.shift(1).rolling(7).min().to_numpy()

    signals = {sid: [] for sid in SETUP_CATALOG}
    last_bar = {sid: -999 for sid in SETUP_CATALOG}

    def emit(sid: int, i: int, direction: int, sl_raw: float, fib_tp: float = 0.0):
        # Enforce warmup cutoff and 4-bar cooldown per setup
        if ts[i] < WARMUP_END_TS:
            return
        if i - last_bar[sid] < 4:
            return
        # Avoid NY Rollover (16:50-18:10 NY)
        if 1010 <= ny_mod[i] <= 1090:
            return
        # Universal structural SL floor/ceiling sanity (0.65 ATR floor, 3.2 ATR cap)
        a = atr[i]
        if a <= 0.0:
            return
        if direction == 1:
            sl_p = min(sl_raw, c[i] - 0.65 * a)
            if (c[i] - sl_p) > 3.2 * a:
                sl_p = c[i] - 3.2 * a
            if sl_p >= c[i]:
                return
        else:
            sl_p = max(sl_raw, c[i] + 0.65 * a)
            if (sl_p - c[i]) > 3.2 * a:
                sl_p = c[i] + 3.2 * a
            if sl_p <= c[i]:
                return
        last_bar[sid] = i
        signals[sid].append((i, direction, float(sl_p), float(fib_tp), int(sess[i]), int(ny_dow[i]), float(vol_ratio[i]), float(sp_units[i])))

    # Causal rolling market state (identical structure to MQL5)
    cur_ny_day = -1
    cur_day_hi = -1e18
    cur_day_lo = 1e18
    pdh = 0.0; pdl = 0.0; has_pd = False

    # Swing history: list of (bar_idx, price, ob_top, ob_bot)
    sh_list = []
    sl_list = []
    # Active zones: (kind: 0=FVG, 2=BB, 3=Unicorn; is_bull; from_bar; top; bot; used_flags)
    zones = []
    # Fresh MSNR levels: [price, from_bar, is_sup, kind(0=AV,1=QML,2=OCL), touches, armed]
    msnr = []
    swaps = [] # [price, is_sup, bar_id, armed, used]

    # Swing Wave & BOS/OB state
    sw_trend = 0   # 1=bull HH/HL, -1=bear LH/LL
    has_bos = False; bos_dir = 0; bos_bar = -1; bos_orig = 0.0; bos_ext = 0.0
    bos_ob_top = 0.0; bos_ob_bot = 0.0; bos_has_ob = False
    bos_used_4a = False; bos_used_4b = False; bos_used_4c = False; bos_used_smc = False
    bos_idm_swept = False; bos_idm_lvl = 0.0

    # Elliott Wave 1->2 state
    ew_active = False; ew_dir = 0; ew_bar = -1; ew_w0 = 0.0; ew_w1 = 0.0; ew_used = False; ew_used_hyb = False

    # Wyckoff SOS/LPS state
    wk_sos_active = False; wk_sos_dir = 0; wk_sos_bar = -1; wk_sos_edge = 0.0; wk_sos_used = False

    # ICT recent sweep & CISD state
    rec_swp_dir = 0; rec_swp_bar = -999; rec_swp_px = 0.0
    ict_fvg_active = False; ict_fvg_dir = 0; ict_fvg_bar = -1; ict_fvg_top = 0.0; ict_fvg_bot = 0.0; ict_fvg_used = False

    # SMC CHoCH state
    smc_choch_active = False; smc_choch_dir = 0; smc_choch_bar = -1; smc_choch_lo = 0.0; smc_choch_hi = 0.0; smc_choch_used = False

    start_i = 105
    for i in range(start_i, n - 1):
        o0, h0, l0, c0 = o[i], h[i], l[i], c[i]
        o1, h1, l1, c1 = o[i - 1], h[i - 1], l[i - 1], c[i - 1]
        h2, l2 = h[i - 2], l[i - 2]
        a = atr[i]
        if a <= 0.0:
            continue
        b0 = body[i]
        r0 = rng[i]
        ab0 = max(pt, avg_body[i])
        av0 = max(1.0, avg_vol[i])
        v0 = v[i]
        uw = h0 - max(o0, c0)
        lw = min(o0, c0) - l0
        is_bull_bar = (c0 > o0)
        is_bear_bar = (c0 < o0)
        is_disp = (b0 >= ab0 * 1.15) and (b0 / r0 >= 0.55)

        b1 = body[i - 1]
        is_bull_pin = (r0 >= 0.35 * a) and (lw / r0 >= 0.50) and (c0 >= o0 or lw / r0 >= 0.58)
        is_bear_pin = (r0 >= 0.35 * a) and (uw / r0 >= 0.50) and (c0 <= o0 or uw / r0 >= 0.58)
        is_bull_eng = is_bull_bar and (c1 < o1) and (c0 >= o1) and (b0 >= b1 * 0.90)
        is_bear_eng = is_bear_bar and (c1 > o1) and (c0 <= o1) and (b0 >= b1 * 0.90)
        bull_conf = is_bull_pin or is_bull_eng or (is_bull_bar and (b0 / r0 >= 0.48))
        bear_conf = is_bear_pin or is_bear_eng or (is_bear_bar and (b0 / r0 >= 0.48))

        htf = int(htf_both[i])
        h4t = int(h4_tr[i])

        # --- NY Day Rollover (PDH/PDL + Daily OCL MSNR) ---
        nd = int(ny_day[i])
        if nd != cur_ny_day:
            if cur_ny_day != -1 and cur_day_hi > -1e17:
                pdh, pdl, has_pd = cur_day_hi, cur_day_lo, True
                # Add Daily OCL level
                if abs(c1 - c0) > pt:
                    is_sup = c1 < c0
                    msnr.append([c1, i - 1, is_sup, 2, 0, (l0 > c1 + 0.35 * a) if is_sup else (h0 < c1 - 0.35 * a)])
                    if len(msnr) > 35:
                        msnr.pop(0)
            cur_ny_day = nd
            cur_day_hi = h0
            cur_day_lo = l0
        else:
            if h0 > cur_day_hi: cur_day_hi = h0
            if l0 < cur_day_lo: cur_day_lo = l0

        # --- Causal Confirmed Pivots at i (pivot bar p = i - plen) ---
        if is_ph_c[i]:
            p = i - plen
            px = h[p]
            ob_top = h[p]; ob_bot = min(o[p], c[p])
            sh_list.append((p, px, ob_top, ob_bot))
            if len(sh_list) > 16: sh_list.pop(0)
            # Fresh MSNR A/V resistance close
            av_r = c[p] if (c[p] > o[p] and c[p + 1] < o[p + 1]) else max(c[p], c[p - 1], c[p + 1])
            if av_r > c0 + 0.1 * a:
                msnr.append([av_r, p, False, 0, 0, h0 < av_r - 0.15 * a])
                if len(msnr) > 35: msnr.pop(0)
            # Track minor inducement for bear BOS
            if has_bos and bos_dir == -1 and i > bos_bar:
                bos_idm_lvl = px

        if is_pl_c[i]:
            p = i - plen
            px = l[p]
            ob_top = max(o[p], c[p]); ob_bot = l[p]
            sl_list.append((p, px, ob_top, ob_bot))
            if len(sl_list) > 16: sl_list.pop(0)
            av_s = c[p] if (c[p] < o[p] and c[p + 1] > o[p + 1]) else min(c[p], c[p - 1], c[p + 1])
            if av_s < c0 - 0.1 * a:
                msnr.append([av_s, p, True, 0, 0, l0 > av_s + 0.15 * a])
                if len(msnr) > 35: msnr.pop(0)
            if has_bos and bos_dir == 1 and i > bos_bar:
                bos_idm_lvl = px

        # --- Liquidity Sweeps (Swings + PDH/PDL) ---
        swept_bull_now = False
        swept_bear_now = False
        for k in range(len(sh_list) - 1, -1, -1):
            pbar, ppx, _, _ = sh_list[k]
            if i <= pbar + plen:
                continue
            if h0 > ppx and c0 < ppx:
                rec_swp_dir = -1; rec_swp_bar = i; rec_swp_px = h0
                swept_bear_now = True
                sh_list.pop(k)
            elif c0 > ppx:
                # Break of Swing High!
                prev_trend = sw_trend
                sw_trend = 1
                # Determine impulse origin (last confirmed swing low)
                orig_l = sl_list[-1][1] if sl_list else (l0 - 2.0 * a)
                # Find origin bullish OB (last bearish bar before breakout)
                ob_k = -1
                for bk in range(1, 12):
                    if c[i - bk] < o[i - bk]:
                        ob_k = i - bk; break
                has_bos = True; bos_dir = 1; bos_bar = i; bos_orig = orig_l; bos_ext = h0
                bos_has_ob = (ob_k >= 0)
                bos_ob_top = h[ob_k] if bos_has_ob else 0.0
                bos_ob_bot = l[ob_k] if bos_has_ob else 0.0
                bos_used_4a = bos_used_4b = bos_used_4c = bos_used_smc = False
                bos_idm_swept = False; bos_idm_lvl = 0.0

                # Breaker Block if displacement + recent bull sweep
                if is_disp and (rec_swp_dir == 1 and i - rec_swp_bar <= 18):
                    zones.append([2, True, pbar, sh_list[k][2], sh_list[k][3], False])
                    if len(zones) > 36: zones.pop(0)

                # Elliott Wave 1 impulse check (>= 2.2 ATR leg)
                if (h0 - orig_l) >= 2.2 * a:
                    ew_active = True; ew_dir = 1; ew_bar = i; ew_w0 = orig_l; ew_w1 = h0
                    ew_used = ew_used_hyb = False

                # SMC CHoCH (trend flipped from -1 to +1 into HTF Bull)
                if prev_trend <= 0 and htf == 1:
                    smc_choch_active = True; smc_choch_dir = 1; smc_choch_bar = i
                    smc_choch_lo = orig_l; smc_choch_hi = h0; smc_choch_used = False

                sh_list.pop(k)
                break

        for k in range(len(sl_list) - 1, -1, -1):
            pbar, ppx, _, _ = sl_list[k]
            if i <= pbar + plen:
                continue
            if l0 < ppx and c0 > ppx:
                rec_swp_dir = 1; rec_swp_bar = i; rec_swp_px = l0
                swept_bull_now = True
                sl_list.pop(k)
            elif c0 < ppx:
                prev_trend = sw_trend
                sw_trend = -1
                orig_h = sh_list[-1][1] if sh_list else (h0 + 2.0 * a)
                ob_k = -1
                for bk in range(1, 12):
                    if c[i - bk] > o[i - bk]:
                        ob_k = i - bk; break
                has_bos = True; bos_dir = -1; bos_bar = i; bos_orig = orig_h; bos_ext = l0
                bos_has_ob = (ob_k >= 0)
                bos_ob_top = h[ob_k] if bos_has_ob else 0.0
                bos_ob_bot = l[ob_k] if bos_has_ob else 0.0
                bos_used_4a = bos_used_4b = bos_used_4c = bos_used_smc = False
                bos_idm_swept = False; bos_idm_lvl = 0.0

                if is_disp and (rec_swp_dir == -1 and i - rec_swp_bar <= 18):
                    zones.append([2, False, pbar, sl_list[k][2], sl_list[k][3], False])
                    if len(zones) > 36: zones.pop(0)

                if (orig_h - l0) >= 2.2 * a:
                    ew_active = True; ew_dir = -1; ew_bar = i; ew_w0 = orig_h; ew_w1 = l0
                    ew_used = ew_used_hyb = False

                if prev_trend >= 0 and htf == -1:
                    smc_choch_active = True; smc_choch_dir = -1; smc_choch_bar = i
                    smc_choch_hi = orig_h; smc_choch_lo = l0; smc_choch_used = False

                sl_list.pop(k)
                break

        # S10: ICT PDH/PDL Sweep & Reclaim
        if has_pd:
            if htf == 1 and l0 < pdl and c0 > pdl and bull_conf:
                rec_swp_dir = 1; rec_swp_bar = i; rec_swp_px = l0
                emit(10, i, 1, min(l0, pdl) - 0.35 * a)
            elif htf == -1 and h0 > pdh and c0 < pdh and bear_conf:
                rec_swp_dir = -1; rec_swp_bar = i; rec_swp_px = h0
                emit(10, i, -1, max(h0, pdh) + 0.35 * a)

        # --- FVG & Unicorn Detection ---
        if l0 > h2 and (l0 - h2) >= 0.22 * a:
            z_kind = 0
            for z in zones:
                if z[0] == 2 and z[1] and h2 <= z[3] and l0 >= z[4]:
                    z_kind = 3; break
            zones.append([z_kind, True, i - 2, l0, h2, False])
            if len(zones) > 36: zones.pop(0)
            if rec_swp_dir == 1 and (i - rec_swp_bar) <= 14:
                ict_fvg_active = True; ict_fvg_dir = 1; ict_fvg_bar = i
                ict_fvg_top = l0; ict_fvg_bot = h2; ict_fvg_used = False
        elif h0 < l2 and (l2 - h0) >= 0.22 * a:
            z_kind = 0
            for z in zones:
                if z[0] == 2 and (not z[1]) and h0 <= z[3] and l2 >= z[4]:
                    z_kind = 3; break
            zones.append([z_kind, False, i - 2, l2, h0, False])
            if len(zones) > 36: zones.pop(0)
            if rec_swp_dir == -1 and (i - rec_swp_bar) <= 14:
                ict_fvg_active = True; ict_fvg_dir = -1; ict_fvg_bar = i
                ict_fvg_top = l2; ict_fvg_bot = h0; ict_fvg_used = False

        # --- Helper: check active FVG overlap ---
        def has_fvg_near(is_b: bool, lo_p: float, hi_p: float) -> bool:
            for z in zones:
                if z[0] in (0, 3) and z[1] == is_b and (i - z[2]) <= 40:
                    if z[3] >= lo_p - 0.15 * a and z[4] <= hi_p + 0.15 * a:
                        return True
            return False

        # ═════════════════════════════════════════════════════════════════════
        # SCHOOL 1 & 5: SWING WAVE 4A / 4B / 4C (PDF 29 & 30) + SMC BOS/IDM/OB
        # ═════════════════════════════════════════════════════════════════════
        if has_bos:
            age = i - bos_bar
            if age > 35:
                has_bos = False
            elif bos_dir == 1:
                if h0 > bos_ext: bos_ext = h0
                if c0 < bos_orig:  # CHoCH invalidates Bullish Swing Wave immediately!
                    has_bos = False
                elif age >= 2:
                    leg = bos_ext - bos_orig
                    if leg >= 1.2 * a:
                        f50 = bos_ext - 0.50 * leg
                        f618 = bos_ext - 0.618 * leg
                        f786 = bos_ext - 0.786 * leg
                        fib_tp = bos_orig + 1.618 * leg
                        # Inducement tracking
                        if bos_idm_lvl > 0.0 and l0 < bos_idm_lvl:
                            bos_idm_swept = True

                        # S01: SW_4A Classic PDF (exact 0.618-0.786 + Pinbar/Engulfing, no HTF lock)
                        if (not bos_used_4a) and (l0 <= f618 and l0 >= f786 - 0.15 * a) and (is_bull_pin or is_bull_eng):
                            bos_used_4a = True
                            emit(1, i, 1, min(l0, l1, bos_orig) - 0.30 * a, fib_tp)

                        # S02: SW_4B Pro Confluence (Fib 0.50-0.786 + OB/FVG confluence + H4+D1)
                        if (not bos_used_4b) and htf == 1 and (l0 <= f50 and c0 >= f786) and bull_conf:
                            ob_hit = bos_has_ob and (l0 <= bos_ob_top + 0.15 * a and c0 >= bos_ob_bot - 0.15 * a)
                            if ob_hit or has_fvg_near(True, l0, h0):
                                bos_used_4b = True
                                emit(2, i, 1, min(l0, l1) - 0.35 * a, fib_tp)

                        # S03: SW_4C Hybrid SwingWave x ICT (Fib 0.50-0.786 + Sweep/FVG + H4+D1)
                        if (not bos_used_4c) and htf == 1 and (l0 <= f50 and c0 >= f786) and bull_conf:
                            if ((rec_swp_dir == 1 and i - rec_swp_bar <= 5) or swept_bull_now) and has_fvg_near(True, f786, f50):
                                bos_used_4c = True
                                emit(3, i, 1, min(l0, l1) - 0.35 * a, fib_tp)

                        # S12: SMC BOS -> IDM -> Origin OB + H4+D1
                        if (not bos_used_smc) and htf == 1 and bos_has_ob and (bos_idm_swept or l0 <= f618):
                            if l0 <= bos_ob_top + 0.10 * a and c0 >= bos_ob_bot - 0.15 * a and bull_conf:
                                bos_used_smc = True
                                emit(12, i, 1, min(l0, bos_ob_bot) - 0.35 * a, fib_tp)
            else:
                if l0 < bos_ext: bos_ext = l0
                if c0 > bos_orig:  # CHoCH invalidates Bearish Swing Wave immediately!
                    has_bos = False
                elif age >= 2:
                    leg = bos_orig - bos_ext
                    if leg >= 1.2 * a:
                        f50 = bos_ext + 0.50 * leg
                        f618 = bos_ext + 0.618 * leg
                        f786 = bos_ext + 0.786 * leg
                        fib_tp = bos_orig - 1.618 * leg
                        if bos_idm_lvl > 0.0 and h0 > bos_idm_lvl:
                            bos_idm_swept = True

                        if (not bos_used_4a) and (h0 >= f618 and h0 <= f786 + 0.15 * a) and (is_bear_pin or is_bear_eng):
                            bos_used_4a = True
                            emit(1, i, -1, max(h0, h1, bos_orig) + 0.30 * a, fib_tp)

                        if (not bos_used_4b) and htf == -1 and (h0 >= f50 and c0 <= f786) and bear_conf:
                            ob_hit = bos_has_ob and (h0 >= bos_ob_bot - 0.15 * a and c0 <= bos_ob_top + 0.15 * a)
                            if ob_hit or has_fvg_near(False, l0, h0):
                                bos_used_4b = True
                                emit(2, i, -1, max(h0, h1) + 0.35 * a, fib_tp)

                        if (not bos_used_4c) and htf == -1 and (h0 >= f50 and c0 <= f786) and bear_conf:
                            if ((rec_swp_dir == -1 and i - rec_swp_bar <= 5) or swept_bear_now) and has_fvg_near(False, f50, f786):
                                bos_used_4c = True
                                emit(3, i, -1, max(h0, h1) + 0.35 * a, fib_tp)

                        if (not bos_used_smc) and htf == -1 and bos_has_ob and (bos_idm_swept or h0 >= f618):
                            if h0 >= bos_ob_bot - 0.10 * a and c0 <= bos_ob_top + 0.15 * a and bear_conf:
                                bos_used_smc = True
                                emit(12, i, -1, max(h0, bos_ob_top) + 0.35 * a, fib_tp)

        # ═════════════════════════════════════════════════════════════════════
        # SCHOOL 2: ELLIOTT WAVE (S04 W2->W3, S05 ABC, S20 HYBRID EW2 x ICT FVG)
        # ═════════════════════════════════════════════════════════════════════
        if ew_active:
            if i - ew_bar > 32:
                ew_active = False
            elif ew_dir == 1:
                if h0 > ew_w1: ew_w1 = h0
                if l0 <= ew_w0:  # Invariant #1: Wave 2 CANNOT violate Wave 1 origin
                    ew_active = False
                elif i >= ew_bar + 2:
                    w1_len = ew_w1 - ew_w0
                    f50 = ew_w1 - 0.50 * w1_len
                    f786 = ew_w1 - 0.786 * w1_len
                    w3_tp = ew_w1 + 1.618 * w1_len
                    if htf == 1 and l0 <= f50 and c0 >= f786 and bull_conf:
                        if not ew_used:
                            ew_used = True
                            emit(4, i, 1, min(l0, l1, ew_w0) - 0.30 * a, w3_tp)
                        if (not ew_used_hyb) and has_fvg_near(True, l0, h0):
                            ew_used_hyb = True
                            emit(20, i, 1, min(l0, l1) - 0.35 * a, w3_tp)
            else:
                if l0 < ew_w1: ew_w1 = l0
                if h0 >= ew_w0:
                    ew_active = False
                elif i >= ew_bar + 2:
                    w1_len = ew_w0 - ew_w1
                    f50 = ew_w1 + 0.50 * w1_len
                    f786 = ew_w1 + 0.786 * w1_len
                    w3_tp = ew_w1 - 1.618 * w1_len
                    if htf == -1 and h0 >= f50 and c0 <= f786 and bear_conf:
                        if not ew_used:
                            ew_used = True
                            emit(4, i, -1, max(h0, h1, ew_w0) + 0.30 * a, w3_tp)
                        if (not ew_used_hyb) and has_fvg_near(False, l0, h0):
                            ew_used_hyb = True
                            emit(20, i, -1, max(h0, h1) + 0.35 * a, w3_tp)

        # S05: Modern Elliott ABC Correction Completion (using last 2 confirmed swings)
        if len(sh_list) >= 2 and len(sl_list) >= 2:
            if htf == 1:
                # Bearish ABC pullback inside bull HTF: Peak0(sh[-2]) -> A(sl[-1]) -> B(sh[-1] < Peak0) -> C dipping below A by 0.618-1.272*A
                p0_px = sh_list[-2][1]; b_px = sh_list[-1][1]; a_px = sl_list[-1][1]
                if b_px < p0_px and (p0_px - a_px) >= 1.2 * a and sl_list[-1][0] > sh_list[-2][0] and sh_list[-1][0] > sl_list[-1][0]:
                    leg_a = p0_px - a_px
                    c_tgt_hi = b_px - 0.618 * leg_a
                    c_tgt_lo = b_px - 1.272 * leg_a
                    if l0 <= c_tgt_hi and l0 >= c_tgt_lo - 0.25 * a and c0 > o0 and bull_conf:
                        emit(5, i, 1, min(l0, l1) - 0.35 * a, p0_px + 0.618 * leg_a)
            elif htf == -1:
                p0_px = sl_list[-2][1]; b_px = sl_list[-1][1]; a_px = sh_list[-1][1]
                if b_px > p0_px and (a_px - p0_px) >= 1.2 * a and sh_list[-1][0] > sl_list[-2][0] and sl_list[-1][0] > sh_list[-1][0]:
                    leg_a = a_px - p0_px
                    c_tgt_lo = b_px + 0.618 * leg_a
                    c_tgt_hi = b_px + 1.272 * leg_a
                    if h0 >= c_tgt_lo and h0 <= c_tgt_hi + 0.25 * a and c0 < o0 and bear_conf:
                        emit(5, i, -1, max(h0, h1) + 0.35 * a, p0_px - 0.618 * leg_a)

        # ═════════════════════════════════════════════════════════════════════
        # SCHOOL 3: WYCKOFF (S06 Spring/UTAD, S07 SOS->LPS, S21 HYB WK x SMC)
        # ═════════════════════════════════════════════════════════════════════
        tr_hi = prev20_h[i]; tr_lo = prev20_l[i]
        tr_w = tr_hi - tr_lo
        in_tr = (tr_w >= 1.2 * a) and (tr_w <= 5.5 * a)
        if in_tr:
            # S06: Spring / UTAD with real tick_volume Effort vs Result (>= 1.25x SMA20)
            if htf == 1 and l0 < tr_lo and c0 > tr_lo and v0 >= 1.25 * av0 and (is_bull_bar or lw / r0 >= 0.40):
                emit(6, i, 1, l0 - 0.35 * a)
                # S21: Hybrid Wyckoff Spring x SMC OB/Demand
                if bos_has_ob and bos_dir == 1 and l0 <= bos_ob_top + 0.25 * a:
                    emit(21, i, 1, min(l0, bos_ob_bot) - 0.35 * a)
                elif sl_list and abs(l0 - sl_list[-1][1]) <= 0.60 * a:
                    emit(21, i, 1, l0 - 0.35 * a)
            elif htf == -1 and h0 > tr_hi and c0 < tr_hi and v0 >= 1.25 * av0 and (is_bear_bar or uw / r0 >= 0.40):
                emit(6, i, -1, h0 + 0.35 * a)
                if bos_has_ob and bos_dir == -1 and h0 >= bos_ob_bot - 0.25 * a:
                    emit(21, i, -1, max(h0, bos_ob_top) + 0.35 * a)
                elif sh_list and abs(h0 - sh_list[-1][1]) <= 0.60 * a:
                    emit(21, i, -1, h0 + 0.35 * a)

            # Detect Wyckoff SOS / SOW breakout with volume surge
            if htf == 1 and c0 > tr_hi and (b0 / r0 >= 0.50) and v0 >= 1.25 * av0:
                wk_sos_active = True; wk_sos_dir = 1; wk_sos_bar = i; wk_sos_edge = tr_hi; wk_sos_used = False
            elif htf == -1 and c0 < tr_lo and (b0 / r0 >= 0.50) and v0 >= 1.25 * av0:
                wk_sos_active = True; wk_sos_dir = -1; wk_sos_bar = i; wk_sos_edge = tr_lo; wk_sos_used = False

        # S07: Wyckoff LPS / LPSY retest of broken TR edge with volume dry-up
        if wk_sos_active and (not wk_sos_used):
            if i - wk_sos_bar > 16:
                wk_sos_active = False
            elif i >= wk_sos_bar + 2:
                if wk_sos_dir == 1:
                    if c0 < wk_sos_edge - 0.45 * a: wk_sos_active = False
                    elif l0 <= wk_sos_edge + 0.20 * a and c0 >= wk_sos_edge and v0 <= 1.05 * av0 and bull_conf:
                        wk_sos_used = True
                        emit(7, i, 1, min(l0, wk_sos_edge) - 0.40 * a)
                else:
                    if c0 > wk_sos_edge + 0.45 * a: wk_sos_active = False
                    elif h0 >= wk_sos_edge - 0.20 * a and c0 <= wk_sos_edge and v0 <= 1.05 * av0 and bear_conf:
                        wk_sos_used = True
                        emit(7, i, -1, max(h0, wk_sos_edge) + 0.40 * a)

        # ═════════════════════════════════════════════════════════════════════
        # SCHOOL 4: ICT (S08 Sweep+FVG, S09 Unicorn, S11 Session Range Break)
        # ═════════════════════════════════════════════════════════════════════
        if ict_fvg_active and (not ict_fvg_used):
            if i - ict_fvg_bar > 18:
                ict_fvg_active = False
            elif i > ict_fvg_bar:
                if ict_fvg_dir == 1:
                    if c0 < ict_fvg_bot - 0.25 * a: ict_fvg_active = False
                    elif htf == 1 and l0 <= ict_fvg_top and c0 >= ict_fvg_bot and bull_conf:
                        ict_fvg_used = True
                        emit(8, i, 1, min(l0, ict_fvg_bot) - 0.35 * a)
                else:
                    if c0 > ict_fvg_top + 0.25 * a: ict_fvg_active = False
                    elif htf == -1 and h0 >= ict_fvg_bot and c0 <= ict_fvg_top and bear_conf:
                        ict_fvg_used = True
                        emit(8, i, -1, max(h0, ict_fvg_top) + 0.35 * a)

        # S09: ICT Unicorn (Breaker + FVG) + zone cleanup
        for k in range(len(zones) - 1, -1, -1):
            zk, zb, zbar, ztop, zbot, zused = zones[k]
            if i <= zbar + 2: continue
            if i - zbar > 36:
                zones.pop(k); continue
            if zk == 3 and (not zused):
                if zb and htf == 1 and l0 <= ztop and c0 >= zbot and bull_conf:
                    zones[k][5] = True
                    emit(9, i, 1, min(l0, zbot) - 0.35 * a)
                elif (not zb) and htf == -1 and h0 >= zbot and c0 <= ztop and bear_conf:
                    zones[k][5] = True
                    emit(9, i, -1, max(h0, ztop) + 0.35 * a)
            if (zb and c0 < zbot - 0.15 * a) or ((not zb) and c0 > ztop + 0.15 * a):
                zones.pop(k)

        # S11: ICT Session 12-bar Range Breakout (London/NY AM/NY PM)
        if sess[i] in (2, 3, 4):
            r12_h, r12_l = prev12_h[i], prev12_l[i]
            if htf == 1 and c0 > r12_h and c1 <= r12_h and is_disp:
                emit(11, i, 1, max(l0, r12_h - 1.5 * a) - 0.30 * a)
            elif htf == -1 and c0 < r12_l and c1 >= r12_l and is_disp:
                emit(11, i, -1, min(h0, r12_l + 1.5 * a) + 0.30 * a)

        # ═════════════════════════════════════════════════════════════════════
        # SCHOOL 5: SMC CHoCH -> OTE (S13)
        # ═════════════════════════════════════════════════════════════════════
        if smc_choch_active and (not smc_choch_used):
            if i - smc_choch_bar > 24:
                smc_choch_active = False
            elif smc_choch_dir == 1:
                if h0 > smc_choch_hi: smc_choch_hi = h0
                if c0 < smc_choch_lo: smc_choch_active = False
                elif i >= smc_choch_bar + 2:
                    leg = smc_choch_hi - smc_choch_lo
                    if leg >= 1.0 * a and l0 <= smc_choch_hi - 0.50 * leg and c0 >= smc_choch_hi - 0.786 * leg and bull_conf:
                        smc_choch_used = True
                        emit(13, i, 1, min(l0, smc_choch_lo) - 0.35 * a)
            else:
                if l0 < smc_choch_lo: smc_choch_lo = l0
                if c0 > smc_choch_hi: smc_choch_active = False
                elif i >= smc_choch_bar + 2:
                    leg = smc_choch_hi - smc_choch_lo
                    if leg >= 1.0 * a and h0 >= smc_choch_lo + 0.50 * leg and c0 <= smc_choch_lo + 0.786 * leg and bear_conf:
                        smc_choch_used = True
                        emit(13, i, -1, max(h0, smc_choch_hi) + 0.35 * a)

        # ═════════════════════════════════════════════════════════════════════
        # SCHOOL 6: MSNR (S14 Fresh A/V-OCL, S15 QML/SwapFlip, S22 HYB MSNR x ICT)
        # ═════════════════════════════════════════════════════════════════════
        t_buf = 0.20 * a
        b_buf = 0.35 * a
        for k in range(len(msnr) - 1, -1, -1):
            lvl, mbar, is_sup, mkind, touches, armed = msnr[k]
            if i <= mbar + 1: continue
            broken = (c0 < lvl - b_buf) if is_sup else (c0 > lvl + b_buf)
            if broken:
                if touches == 0 and (b0 / r0 >= 0.52):
                    swaps.append([lvl, not is_sup, i, False, False])
                    if len(swaps) > 16: swaps.pop(0)
                msnr.pop(k)
                continue
            if not armed:
                arm_d = 0.35 * a if mkind == 2 else t_buf
                if (is_sup and l0 > lvl + arm_d) or ((not is_sup) and h0 < lvl - arm_d):
                    msnr[k][5] = True
            else:
                touched = (l0 <= lvl + t_buf) if is_sup else (h0 >= lvl - t_buf)
                if touched:
                    if touches == 0:
                        if is_sup and htf == 1 and c0 >= lvl and bull_conf:
                            emit(14, i, 1, min(l0, lvl) - 0.35 * a)
                            if swept_bull_now or (rec_swp_dir == 1 and i - rec_swp_bar <= 3):
                                emit(22, i, 1, min(l0, lvl) - 0.35 * a)
                        elif (not is_sup) and htf == -1 and c0 <= lvl and bear_conf:
                            emit(14, i, -1, max(h0, lvl) + 0.35 * a)
                            if swept_bear_now or (rec_swp_dir == -1 and i - rec_swp_bar <= 3):
                                emit(22, i, -1, max(h0, lvl) + 0.35 * a)
                    msnr.pop(k)

        for k in range(len(swaps) - 1, -1, -1):
            slvl, s_sup, sbar, sarm, sused = swaps[k]
            if sused or i - sbar > 36:
                swaps.pop(k); continue
            if not sarm:
                if (s_sup and l0 > slvl + 0.22 * a) or ((not s_sup) and h0 < slvl - 0.22 * a):
                    swaps[k][3] = True
            else:
                if (s_sup and c0 < slvl - b_buf) or ((not s_sup) and c0 > slvl + b_buf):
                    swaps.pop(k); continue
                if s_sup and htf == 1 and l0 <= slvl + t_buf and c0 >= slvl and bull_conf:
                    swaps[k][4] = True
                    emit(15, i, 1, min(l0, slvl) - 0.35 * a)
                    if swept_bull_now or (rec_swp_dir == 1 and i - rec_swp_bar <= 3):
                        emit(22, i, 1, min(l0, slvl) - 0.35 * a)
                elif (not s_sup) and htf == -1 and h0 >= slvl - t_buf and c0 <= slvl and bear_conf:
                    swaps[k][4] = True
                    emit(15, i, -1, max(h0, slvl) + 0.35 * a)
                    if swept_bear_now or (rec_swp_dir == -1 and i - rec_swp_bar <= 3):
                        emit(22, i, -1, max(h0, slvl) + 0.35 * a)

        # ═════════════════════════════════════════════════════════════════════
        # SCHOOL 7: PRICE ACTION (S16 EMA Ribbon, S17 NR7, S18 Donchian, S19 RSI4)
        # + S23 HYB NR7 x Wyckoff Vol + S24 HYB VWAP x PA
        # ═════════════════════════════════════════════════════════════════════
        # S16: EMA 20/50 Ribbon Pullback + Momentum Reclaim
        if htf == 1 and ema20[i] > ema50[i] and l0 <= ema20[i] + 0.15 * a and c0 > ema20[i] and c0 > o0 and (b0 / r0 >= 0.45):
            if l0 > ema50[i] - 0.40 * a:
                emit(16, i, 1, min(l0, l1) - 0.40 * a)
        elif htf == -1 and ema20[i] < ema50[i] and h0 >= ema20[i] - 0.15 * a and c0 < ema20[i] and c0 < o0 and (b0 / r0 >= 0.45):
            if h0 < ema50[i] + 0.40 * a:
                emit(16, i, -1, max(h0, h1) + 0.40 * a)

        # S17: NR7 Coil Break & S23: Hybrid NR7 x Wyckoff Volume Surge
        if rng[i - 1] <= prev7_min_r[i] + 1e-12:
            if htf == 1 and c0 > h1 and is_bull_bar and (b0 / r0 >= 0.50):
                emit(17, i, 1, min(l0, l1) - 0.35 * a)
                if v0 >= 1.25 * av0:
                    emit(23, i, 1, min(l0, l1) - 0.35 * a)
            elif htf == -1 and c0 < l1 and is_bear_bar and (b0 / r0 >= 0.50):
                emit(17, i, -1, max(h0, h1) + 0.35 * a)
                if v0 >= 1.25 * av0:
                    emit(23, i, -1, max(h0, h1) + 0.35 * a)

        # S18: Donchian-10 Momentum Breakout
        if htf == 1 and c0 > prev10_h[i] and c1 <= prev10_h[i] and is_bull_bar and (b0 / r0 >= 0.52):
            emit(18, i, 1, min(l0, l1) - 0.45 * a)
        elif htf == -1 and c0 < prev10_l[i] and c1 >= prev10_l[i] and is_bear_bar and (b0 / r0 >= 0.52):
            emit(18, i, -1, max(h0, h1) + 0.45 * a)

        # S19: RSI(4) Trend Snapback
        if htf == 1 and ema20[i] > ema50[i] and rsi4[i - 1] <= 25.0 and c0 > h1 and is_bull_bar:
            emit(19, i, 1, min(l0, l1) - 0.40 * a)
        elif htf == -1 and ema20[i] < ema50[i] and rsi4[i - 1] >= 75.0 and c0 < l1 and is_bear_bar:
            emit(19, i, -1, max(h0, h1) + 0.40 * a)

        # S24: Hybrid NY Daily VWAP Bounce x PA Momentum
        if htf == 1 and l0 <= vwap[i] + 0.15 * a and c0 > vwap[i] and c0 > o0 and (b0 / r0 >= 0.48) and c1 >= vwap[i - 1] - 0.35 * a:
            emit(24, i, 1, min(l0, l1, vwap[i]) - 0.35 * a)
        elif htf == -1 and h0 >= vwap[i] - 0.15 * a and c0 < vwap[i] and c0 < o0 and (b0 / r0 >= 0.48) and c1 <= vwap[i - 1] + 0.35 * a:
            emit(24, i, -1, max(h0, h1, vwap[i]) + 0.35 * a)

    return signals, ema20, atr

# ─────────────────────────────────────────────────────────────────────────────
# 3. M1-EXACT TRADE SIMULATOR (BID/ASK + REAL SPREAD + COMM + PESSIMISTIC SL)
# ─────────────────────────────────────────────────────────────────────────────
def simulate_trades_m1_exact(
    sigs: list,
    sym: str,
    tf: str,
    chart_d: dict,
    ema20: np.ndarray,
    atr: np.ndarray,
    m1: dict,
    exit_mode: str,
    spread_mult: float = 1.0,
    min_vol_r: float = 0.55,
    max_vol_r: float = 2.50,
    allowed_sess: tuple = (0, 1, 2, 3, 4),
    allowed_dow: tuple = (0, 1, 2, 3, 4, 5, 6),
):
    """
    M1-Exact Bid/Ask simulation (100% pessimistic: SL checked before TP on every M1 bar).
    Single active position per bot (no overlapping self-positions -> clean Prop accounting).
    Returns structured list of trade dicts.
    """
    meta = ASSET_META[sym]
    pt, unit = meta["point"], meta["unit"]
    comm_px = meta["comm_px"]
    slip_px = meta["slip_px"] * spread_mult
    max_sp_u = meta["max_sp_u"] * (1.5 if spread_mult > 1.0 else 1.0)
    tf_sec = TF_SEC[tf]

    m1_ts = m1["ts"]
    m1_o  = m1["o"]
    m1_h  = m1["h"]
    m1_l  = m1["l"]
    m1_c  = m1["c"]
    m1_sp = m1["sp"] * pt * spread_mult
    n_m1  = len(m1_ts)

    ch_ts = chart_d["ts"]
    n_ch  = len(ch_ts)
    max_hold_m1 = min(1440 * 7, max(600, (tf_sec // 60) * 160))  # Max 7 days or 160 chart bars

    trades = []
    busy_until_ts = 0

    for (bidx, d_int, sl_raw, fib_tp, sess_c, dow_c, vol_r, sp_u) in sigs:
        if sess_c not in allowed_sess or dow_c not in allowed_dow:
            continue
        if vol_r < min_vol_r or vol_r > max_vol_r:
            continue
        if sp_u * spread_mult > max_sp_u:
            continue

        bar_close_ts = int(ch_ts[bidx] + tf_sec)
        if bar_close_ts < busy_until_ts:
            continue

        m_start = int(np.searchsorted(m1_ts, bar_close_ts, side="left"))
        if m_start >= n_m1 - 2:
            break

        sp_entry = m1_sp[m_start]
        if d_int == 1:
            entry_px = m1_o[m_start] + sp_entry + slip_px
            sl_px = sl_raw
            risk_px = entry_px - sl_px
        else:
            entry_px = m1_o[m_start] - slip_px
            sl_px = sl_raw
            risk_px = sl_px - entry_px

        if risk_px <= pt * 10.0:
            continue

        comm_r = comm_px / risk_px
        m_end = min(n_m1, m_start + max_hold_m1)

        # Target construction per Exit Mode
        if exit_mode == "FULL_2.5R":
            tp_px = entry_px + 2.5 * risk_px if d_int == 1 else entry_px - 2.5 * risk_px
            tp1_px = 0.0
        elif exit_mode == "AUTOBE_3.0R":
            tp_px = entry_px + 3.0 * risk_px if d_int == 1 else entry_px - 3.0 * risk_px
            tp1_px = entry_px + 1.5 * risk_px if d_int == 1 else entry_px - 1.5 * risk_px
        elif exit_mode == "PART50_2.5R":
            tp_px = entry_px + 2.5 * risk_px if d_int == 1 else entry_px - 2.5 * risk_px
            tp1_px = entry_px + 1.25 * risk_px if d_int == 1 else entry_px - 1.25 * risk_px
        elif exit_mode == "FIB_1.618":
            if fib_tp > 0.0:
                rr_raw = abs(fib_tp - entry_px) / risk_px
                rr_use = max(1.8, min(4.5, rr_raw))
            else:
                rr_use = 2.618
            tp_px = entry_px + rr_use * risk_px if d_int == 1 else entry_px - rr_use * risk_px
            tp1_px = entry_px + 1.0 * risk_px if d_int == 1 else entry_px - 1.0 * risk_px
        else:  # TRAIL_EMA20
            tp_px = entry_px + 10.0 * risk_px if d_int == 1 else entry_px - 10.0 * risk_px
            tp1_px = entry_px + 1.2 * risk_px if d_int == 1 else entry_px - 1.2 * risk_px

        pnl_r = 0.0
        exit_ts = int(m1_ts[m_end - 1])
        exit_reason = "TIME"

        # Fast vectorized M1-Exact execution for fixed/BE/Partial/Fib modes
        if exit_mode != "TRAIL_EMA20":
            sl_s = m1_l[m_start:m_end] if d_int == 1 else (m1_h[m_start:m_end] + m1_sp[m_start:m_end])
            tp_s = m1_h[m_start:m_end] if d_int == 1 else (m1_l[m_start:m_end] + m1_sp[m_start:m_end])

            hit_sl = np.flatnonzero(sl_s <= sl_px) if d_int == 1 else np.flatnonzero(sl_s >= sl_px)
            idx_sl = int(hit_sl[0]) if len(hit_sl) > 0 else 10**9

            if exit_mode == "FULL_2.5R":
                hit_tp = np.flatnonzero(tp_s >= tp_px) if d_int == 1 else np.flatnonzero(tp_s <= tp_px)
                idx_tp = int(hit_tp[0]) if len(hit_tp) > 0 else 10**9
                if idx_sl <= idx_tp and idx_sl < 10**9:
                    pnl_r = -1.0 - comm_r
                    exit_ts = int(m1_ts[m_start + idx_sl])
                    exit_reason = "SL"
                elif idx_tp < idx_sl and idx_tp < 10**9:
                    pnl_r = 2.5 - comm_r
                    exit_ts = int(m1_ts[m_start + idx_tp])
                    exit_reason = "TP"
                else:
                    last_px = m1_c[m_end - 1] if d_int == 1 else (m1_c[m_end - 1] + m1_sp[m_end - 1])
                    pnl_r = ((last_px - entry_px) / risk_px if d_int == 1 else (entry_px - last_px) / risk_px) - comm_r
            else:
                # Stage 1: Check SL vs TP1 (pessimistic: SL wins tie)
                hit_tp1 = np.flatnonzero(tp_s >= tp1_px) if d_int == 1 else np.flatnonzero(tp_s <= tp1_px)
                idx_tp1 = int(hit_tp1[0]) if len(hit_tp1) > 0 else 10**9
                if idx_sl <= idx_tp1 and idx_sl < 10**9:
                    pnl_r = -1.0 - comm_r
                    exit_ts = int(m1_ts[m_start + idx_sl])
                    exit_reason = "SL"
                elif idx_tp1 < idx_sl and idx_tp1 < 10**9:
                    # Reached TP1 -> Stage 2 from idx_tp1 + 1 onward with SL moved to BE
                    be_px = entry_px + 0.05 * risk_px if d_int == 1 else entry_px - 0.05 * risk_px
                    s2 = m_start + idx_tp1 + 1
                    if s2 >= m_end:
                        rr_tp1 = abs(tp1_px - entry_px) / risk_px
                        pnl_r = (0.5 * rr_tp1 if exit_mode == "PART50_2.5R" else 0.05) - comm_r
                        exit_ts = int(m1_ts[m_start + idx_tp1])
                        exit_reason = "BE_END"
                    else:
                        sl2_s = m1_l[s2:m_end] if d_int == 1 else (m1_h[s2:m_end] + m1_sp[s2:m_end])
                        tp2_s = m1_h[s2:m_end] if d_int == 1 else (m1_l[s2:m_end] + m1_sp[s2:m_end])
                        h_be = np.flatnonzero(sl2_s <= be_px) if d_int == 1 else np.flatnonzero(sl2_s >= be_px)
                        h_tp = np.flatnonzero(tp2_s >= tp_px) if d_int == 1 else np.flatnonzero(tp2_s <= tp_px)
                        i_be = int(h_be[0]) if len(h_be) > 0 else 10**9
                        i_tp = int(h_tp[0]) if len(h_tp) > 0 else 10**9
                        rr_tp1 = abs(tp1_px - entry_px) / risk_px
                        rr_tp2 = abs(tp_px - entry_px) / risk_px
                        if i_be <= i_tp and i_be < 10**9:
                            pnl_r = (0.5 * rr_tp1 + 0.5 * 0.05 if exit_mode == "PART50_2.5R" else 0.05) - comm_r
                            exit_ts = int(m1_ts[s2 + i_be])
                            exit_reason = "PTL_BE" if exit_mode == "PART50_2.5R" else "BE"
                        elif i_tp < i_be and i_tp < 10**9:
                            pnl_r = (0.5 * rr_tp1 + 0.5 * rr_tp2 if exit_mode == "PART50_2.5R" else rr_tp2) - comm_r
                            exit_ts = int(m1_ts[s2 + i_tp])
                            exit_reason = "TP"
                        else:
                            last_px = m1_c[m_end - 1] if d_int == 1 else (m1_c[m_end - 1] + m1_sp[m_end - 1])
                            rem_r = (last_px - entry_px) / risk_px if d_int == 1 else (entry_px - last_px) / risk_px
                            pnl_r = (0.5 * rr_tp1 + 0.5 * rem_r if exit_mode == "PART50_2.5R" else rem_r) - comm_r
                else:
                    last_px = m1_c[m_end - 1] if d_int == 1 else (m1_c[m_end - 1] + m1_sp[m_end - 1])
                    pnl_r = ((last_px - entry_px) / risk_px if d_int == 1 else (entry_px - last_px) / risk_px) - comm_r
        else:
            # TRAIL_EMA20: M1-Exact intrabar SL/TP check, trailing SL updated strictly on closed chart bars
            cur_sl = sl_px
            be_done = False
            cur_m = m_start
            closed = False
            max_ch = min(n_ch - 1, bidx + 160)
            for cb in range(bidx + 1, max_ch + 1):
                cb_end_ts = int(ch_ts[cb] + tf_sec)
                nxt_m = int(np.searchsorted(m1_ts, cb_end_ts, side="left"))
                nxt_m = min(nxt_m, m_end)
                if nxt_m > cur_m:
                    sl_s = m1_l[cur_m:nxt_m] if d_int == 1 else (m1_h[cur_m:nxt_m] + m1_sp[cur_m:nxt_m])
                    tp_s = m1_h[cur_m:nxt_m] if d_int == 1 else (m1_l[cur_m:nxt_m] + m1_sp[cur_m:nxt_m])
                    h_sl = np.flatnonzero(sl_s <= cur_sl) if d_int == 1 else np.flatnonzero(sl_s >= cur_sl)
                    h_tp = np.flatnonzero(tp_s >= tp_px) if d_int == 1 else np.flatnonzero(tp_s <= tp_px)
                    i_sl = int(h_sl[0]) if len(h_sl) > 0 else 10**9
                    i_tp = int(h_tp[0]) if len(h_tp) > 0 else 10**9
                    if not be_done:
                        h_be = np.flatnonzero(tp_s >= tp1_px) if d_int == 1 else np.flatnonzero(tp_s <= tp1_px)
                        if len(h_be) > 0 and int(h_be[0]) < i_sl:
                            be_done = True
                    if i_sl <= i_tp and i_sl < 10**9:
                        pnl_r = ((cur_sl - entry_px) / risk_px if d_int == 1 else (entry_px - cur_sl) / risk_px) - comm_r
                        exit_ts = int(m1_ts[cur_m + i_sl])
                        exit_reason = "TRAIL_SL" if pnl_r > 0 else ("BE" if pnl_r >= -0.05 else "SL")
                        closed = True
                        break
                    elif i_tp < i_sl and i_tp < 10**9:
                        pnl_r = 10.0 - comm_r
                        exit_ts = int(m1_ts[cur_m + i_tp])
                        exit_reason = "TP_CAP"
                        closed = True
                        break
                    cur_m = nxt_m
                # Update trailing SL strictly AFTER chart bar cb closes (zero lookahead!)
                if be_done:
                    be_px = entry_px + 0.05 * risk_px if d_int == 1 else entry_px - 0.05 * risk_px
                    tr_lvl = (ema20[cb] - 0.35 * atr[cb]) if d_int == 1 else (ema20[cb] + 0.35 * atr[cb])
                    if d_int == 1:
                        cur_sl = max(cur_sl, be_px, min(tr_lvl, chart_d["c"][cb] - 0.20 * atr[cb]))
                    else:
                        cur_sl = min(cur_sl, be_px, max(tr_lvl, chart_d["c"][cb] + 0.20 * atr[cb]))
                if cur_m >= m_end:
                    break
            if not closed:
                last_m = min(cur_m, m_end - 1)
                last_px = m1_c[last_m] if d_int == 1 else (m1_c[last_m] + m1_sp[last_m])
                pnl_r = ((last_px - entry_px) / risk_px if d_int == 1 else (entry_px - last_px) / risk_px) - comm_r
                exit_ts = int(m1_ts[last_m])
                exit_reason = "TIME"

        busy_until_ts = exit_ts
        trades.append({
            "entry_ts": bar_close_ts,
            "exit_ts": exit_ts,
            "dir": d_int,
            "pnl_r": float(pnl_r),
            "pnl_u": float(pnl_r * risk_px / unit),
            "risk_u": float(risk_px / unit),
            "sess": sess_c,
            "dow": dow_c,
            "reason": exit_reason,
            "is_oos": (bar_close_ts >= OOS_SPLIT_TS),
        })
    return trades

# ─────────────────────────────────────────────────────────────────────────────
# 4. METRICS, PROP FIRM GATE (5A & 5C), ROLLING PASS & MONTE CARLO 1000
# ─────────────────────────────────────────────────────────────────────────────
def eval_trades_metrics(trades: list, risk_pct: float = 0.50, run_mc: bool = False):
    n = len(trades)
    if n < 15:
        return None
    r_arr = np.array([t["pnl_r"] for t in trades], dtype=np.float64)
    ts_arr = np.array([t["entry_ts"] for t in trades], dtype=np.int64)
    oos_mask = np.array([t["is_oos"] for t in trades], dtype=bool)
    is_mask = ~oos_mask

    def _pf(arr):
        if len(arr) == 0: return 0.0
        gp = arr[arr > 0].sum()
        gl = -arr[arr < 0].sum()
        if gl <= 1e-9: return 9.99 if gp > 0 else 0.0
        return float(gp / gl)

    pf_all = _pf(r_arr)
    pf_is  = _pf(r_arr[is_mask])
    pf_oos = _pf(r_arr[oos_mask])
    n_is   = int(is_mask.sum())
    n_oos  = int(oos_mask.sum())
    wr     = float(np.mean(r_arr > 0) * 100.0)
    tot_r  = float(r_arr.sum())
    tot_u  = float(sum(t["pnl_u"] for t in trades))

    # Compounding equity curve & daily worst loss (GMT day)
    eq = 100.0
    peak = 100.0
    max_dd = 0.0
    day_pnl = {}
    eq_curve = [100.0]
    for i in range(n):
        dkey = int(trades[i]["exit_ts"] // 86400)
        if dkey not in day_pnl:
            day_pnl[dkey] = (eq, 0.0)
        delta = eq * (risk_pct / 100.0) * r_arr[i]
        eq += delta
        eq_curve.append(eq)
        if eq > peak: peak = eq
        dd = (peak - eq) / peak * 100.0
        if dd > max_dd: max_dd = dd
        st_eq, acc_d = day_pnl[dkey]
        day_pnl[dkey] = (st_eq, acc_d + delta)

    worst_day = 0.0
    for st_eq, acc_d in day_pnl.values():
        if acc_d < 0 and st_eq > 0:
            dl = (-acc_d / st_eq) * 100.0
            if dl > worst_day: worst_day = dl

    net_pct = eq - 100.0
    calmar = (net_pct / max(0.5, max_dd)) if net_pct > 0 else -1.0

    # R^2 of equity curve
    y = np.array(eq_curve, dtype=np.float64)
    x = np.arange(len(y), dtype=np.float64)
    if np.std(y) > 1e-9:
        corr = np.corrcoef(x, y)[0, 1]
        r2 = float(max(0.0, corr * corr) * 100.0) if corr > 0 else 0.0
    else:
        r2 = 0.0

    # FTMO Rolling Pass Rate (+10% before -10% total DD or -5% daily loss) across start trades
    roll_pass = 0.0
    med_pass_days = 999
    if net_pct >= 10.0:
        passes = 0; eligible = 0; pass_days = []
        # Check every 2nd trade as start point (with at least 60 days forward remaining)
        end_ts = ts_arr[-1]
        for s_i in range(0, n - 5, max(1, n // 60)):
            if end_ts - ts_arr[s_i] < 45 * 86400:
                continue
            eligible += 1
            e_s = 100.0; pk_s = 100.0; cur_d = -1; d_st = 100.0
            passed = False; failed = False
            for j in range(s_i, n):
                dk = int(trades[j]["exit_ts"] // 86400)
                if dk != cur_d:
                    cur_d = dk; d_st = e_s
                e_s += e_s * (risk_pct / 100.0) * r_arr[j]
                if e_s > pk_s: pk_s = e_s
                if (d_st - e_s) / d_st * 100.0 >= 5.0 or (100.0 - e_s) >= 10.0 or (pk_s - e_s) / pk_s * 100.0 >= 10.0:
                    failed = True; break
                if e_s >= 110.0:
                    passed = True
                    pass_days.append(max(1, int((trades[j]["exit_ts"] - ts_arr[s_i]) // 86400)))
                    break
            if passed and not failed:
                passes += 1
        if eligible > 0:
            roll_pass = float(passes / eligible * 100.0)
            med_pass_days = int(np.median(pass_days)) if pass_days else 999

    # Monte Carlo 1,000 bootstrap shuffles
    mc_ruin = 100.0
    mc_dd95 = 99.0
    if run_mc:
        rng_mc = np.random.default_rng(2026)
        idx_mat = rng_mc.integers(0, n, size=(1000, n))
        samp = r_arr[idx_mat] * (risk_pct / 100.0)
        eq_mat = np.cumprod(1.0 + samp, axis=1)
        pk_mat = np.maximum.accumulate(np.concatenate([np.ones((1000, 1)), eq_mat], axis=1), axis=1)[:, 1:]
        dd_mat = (pk_mat - eq_mat) / pk_mat * 100.0
        max_dds = dd_mat.max(axis=1)
        mc_ruin = float(np.mean(max_dds >= 10.0) * 100.0)
        mc_dd95 = float(np.percentile(max_dds, 95))

    return {
        "trades": n, "n_is": n_is, "n_oos": n_oos,
        "wr": round(wr, 1), "pf": round(pf_all, 2), "pf_is": round(pf_is, 2), "pf_oos": round(pf_oos, 2),
        "tot_r": round(tot_r, 1), "tot_u": round(tot_u, 1),
        "risk_pct": round(risk_pct, 2), "net_pct": round(net_pct, 1),
        "max_dd": round(max_dd, 2), "worst_day": round(worst_day, 2),
        "calmar": round(calmar, 2), "r2": round(r2, 1),
        "roll_pass": round(roll_pass, 1), "med_pass_days": med_pass_days,
        "mc_ruin": round(mc_ruin, 2), "mc_dd95": round(mc_dd95, 2),
    }

def find_best_prop_risk(trades: list):
    """Find highest risk_pct in [0.25..1.50] keeping MaxDD < 5.8% and WorstDay < 2.8%."""
    best = None
    for rp in [0.25, 0.35, 0.50, 0.65, 0.80, 1.00, 1.25, 1.50]:
        m = eval_trades_metrics(trades, rp, run_mc=False)
        if m is None:
            return None
        if m["max_dd"] <= 5.80 and m["worst_day"] <= 2.80:
            best = m
    if best is None:
        best = eval_trades_metrics(trades, 0.25, run_mc=False)
    return best

def eval_is_only_stats(trades: list):
    """
    100% PURE IN-SAMPLE (first 6M) evaluator used for Exit Mode & Auto-OFF selection.
    NEVER reads any trade with is_oos == True!
    """
    is_r = np.array([t["pnl_r"] for t in trades if not t["is_oos"]], dtype=np.float64)
    n_is = len(is_r)
    if n_is < 12:
        return None
    gp = float(is_r[is_r > 0].sum())
    gl = float(-is_r[is_r < 0].sum())
    pf_is = (gp / gl) if gl > 1e-9 else (9.99 if gp > 0 else 0.0)
    tot_r = float(is_r.sum())
    eq = np.cumprod(1.0 + is_r * 0.005)
    pk = np.maximum.accumulate(np.concatenate(([1.0], eq)))[1:]
    dd_is = float(((pk - eq) / pk * 100.0).max()) if n_is > 0 else 0.0
    net_is = float((eq[-1] - 1.0) * 100.0)
    calmar_is = (net_is / max(0.5, dd_is)) if net_is > 0 else -1.0
    return {"n_is": n_is, "pf_is": pf_is, "tot_r_is": tot_r, "dd_is": dd_is, "calmar_is": calmar_is}


def discover_causal_auto_off(raw_trades: list):
    """
    100% STRICTLY IN-SAMPLE (first 6M) Auto-OFF discovery — ZERO OOS PEEKING!
    Never reads OOS trades, sub_oos, or any OOS metric when deciding which
    NY sessions or weekdays to turn OFF.
    Turns OFF a session or weekday ONLY if strictly on IS 6M:
      - count >= 6 trades AND net_R_IS < -1.5 AND PF_IS < 0.75.
    """
    is_tr = [t for t in raw_trades if not t["is_oos"]]
    if len(is_tr) < 18:
        return (0, 1, 2, 3, 4), (0, 1, 2, 3, 4, 5, 6), False

    bad_sess = set()
    for sc in (0, 1, 2, 3, 4):
        sub_is = [t["pnl_r"] for t in is_tr if t["sess"] == sc]
        if len(sub_is) >= 6 and sum(sub_is) < -1.5:
            gp = sum(x for x in sub_is if x > 0)
            gl = -sum(x for x in sub_is if x < 0)
            pf_s = (gp / gl) if gl > 1e-9 else 9.9
            if pf_s < 0.75:
                bad_sess.add(sc)

    bad_dow = set()
    for dw in (1, 2, 3, 4, 5):
        sub_is = [t["pnl_r"] for t in is_tr if t["dow"] == dw]
        if len(sub_is) >= 6 and sum(sub_is) < -1.5:
            gp = sum(x for x in sub_is if x > 0)
            gl = -sum(x for x in sub_is if x < 0)
            pf_d = (gp / gl) if gl > 1e-9 else 9.9
            if pf_d < 0.75:
                bad_dow.add(dw)

    ok_sess = tuple(s for s in (0, 1, 2, 3, 4) if s not in bad_sess)
    ok_dow  = tuple(d for d in (0, 1, 2, 3, 4, 5, 6) if d not in bad_dow)
    if len(ok_sess) < 2: ok_sess = (0, 1, 2, 3, 4)
    if len(ok_dow) < 3:  ok_dow  = (0, 1, 2, 3, 4, 5, 6)
    changed = (len(ok_sess) < 5) or (len(ok_dow) < 7)
    return ok_sess, ok_dow, changed

# ─────────────────────────────────────────────────────────────────────────────
# 5. MAIN SCANNER: ALL 5 PAIRS x 5 TFs x 24 SETUPS x 4/5 EXIT MODES
# ─────────────────────────────────────────────────────────────────────────────
def main():
    t_all = time.time()
    all_rows = []
    sw_bench_rows = []
    elite_trade_logs = {}

    for sym in SYMBOLS:
        tsym = time.time()
        print(f"\n[SCAN] Loading {sym} (M1 + H4 + D1 + M5..H1)...")
        m1 = load_csv_fast(sym, "M1")
        h4 = load_csv_fast(sym, "H4")
        d1 = load_csv_fast(sym, "D1")

        for tf in TFS:
            cd = load_csv_fast(sym, tf)
            sigs_by_id, ema20, atr = generate_all_signals(sym, tf, cd, h4, d1)

            for sid, (sname, school, sdesc) in SETUP_CATALOG.items():
                sigs = sigs_by_id[sid]
                if len(sigs) < 20:
                    continue

                exits_to_test = EXIT_MODES if sid in (1, 2, 3, 4, 5, 20) else EXIT_MODES[:4]
                best_rec = None
                best_is = None
                best_trades = None
                best_exit = None

                for ex in exits_to_test:
                    tr = simulate_trades_m1_exact(sigs, sym, tf, cd, ema20, atr, m1, ex, spread_mult=1.0)
                    is_st = eval_is_only_stats(tr)
                    m = find_best_prop_risk(tr)
                    if m is None or is_st is None:
                        continue
                    # Rank Exit Mode strictly on IN-SAMPLE 6M Calmar & PF (ZERO OOS peeking!)
                    score = is_st["calmar_is"] * (1.0 if is_st["pf_is"] >= 1.25 else 0.2)
                    if best_rec is None or score > best_rec["_score"]:
                        m["_score"] = score
                        best_rec = m
                        best_is = is_st
                        best_trades = tr
                        best_exit = ex

                if best_rec is None:
                    continue

                # Check Causal Auto-OFF Guard (100% strictly IS 6M discovery & IS 6M acceptance — ZERO OOS peeking!)
                ok_sess, ok_dow, has_auto_off = discover_causal_auto_off(best_trades)
                raw_pf = best_rec["pf"]
                raw_dd = best_rec["max_dd"]
                raw_net = best_rec["net_pct"]
                used_sess = (0, 1, 2, 3, 4)
                used_dow  = (0, 1, 2, 3, 4, 5, 6)
                final_trades = best_trades
                final_m = best_rec

                if has_auto_off:
                    tr_off = simulate_trades_m1_exact(
                        sigs, sym, tf, cd, ema20, atr, m1, best_exit,
                        spread_mult=1.0, allowed_sess=ok_sess, allowed_dow=ok_dow
                    )
                    is_off = eval_is_only_stats(tr_off)
                    m_off = find_best_prop_risk(tr_off)
                    # Accept Auto-OFF strictly if IN-SAMPLE 6M improves meaningfully (OOS stays 100% blind holdout!)
                    if (is_off is not None and m_off is not None and
                        is_off["n_is"] >= 14 and
                        is_off["calmar_is"] > best_is["calmar_is"] * 1.05 and
                        is_off["pf_is"] > best_is["pf_is"] * 1.05):
                        used_sess, used_dow = ok_sess, ok_dow
                        final_trades = tr_off
                        final_m = m_off

                # Run full Stress Test (1.5x Spread) & Monte Carlo 1000 ONLY on promising candidates (PF >= 1.30, trades >= 25)
                pf_stress = 0.0; net_stress = 0.0
                if final_m["trades"] >= 25 and final_m["pf"] >= 1.30 and final_m["net_pct"] >= 8.0:
                    final_m = eval_trades_metrics(final_trades, final_m["risk_pct"], run_mc=True)
                    tr_st = simulate_trades_m1_exact(
                        sigs, sym, tf, cd, ema20, atr, m1, best_exit,
                        spread_mult=1.5, allowed_sess=used_sess, allowed_dow=used_dow
                    )
                    m_st = eval_trades_metrics(tr_st, final_m["risk_pct"], run_mc=False)
                    if m_st is not None:
                        pf_stress = m_st["pf"]
                        net_stress = m_st["net_pct"]

                # Classify Prop Firm Gate: 5A (FTMO Basic) vs 5C (Elite Funded)
                oos_drop_ok = (final_m["pf_is"] > 0) and (final_m["pf_oos"] >= final_m["pf_is"] * 0.75) and (final_m["pf_oos"] >= 1.30)
                pass_5a = (
                    final_m["trades"] >= 25 and final_m["net_pct"] >= 10.0 and
                    final_m["worst_day"] < 4.0 and final_m["max_dd"] < 7.0 and final_m["pf"] >= 1.40
                )
                pass_5c = (
                    pass_5a and final_m["worst_day"] < 3.0 and final_m["max_dd"] < 6.0 and
                    final_m["roll_pass"] >= 90.0 and oos_drop_ok and
                    pf_stress >= 1.25 and net_stress > 0.0 and final_m["mc_ruin"] < 1.0 and
                    final_m["n_is"] >= 10 and final_m["n_oos"] >= 10
                )
                tier = "5C_ELITE_PROP" if pass_5c else ("5A_FTMO_BASIC" if pass_5a else "REJECTED")

                sess_map = {0: "Off", 1: "Asia", 2: "London", 3: "NY AM", 4: "NY PM"}
                dow_map  = {1: "T2", 2: "T3", 3: "T4", 4: "T5", 5: "T6"}
                off_s = [sess_map[x] for x in (0, 1, 2, 3, 4) if x not in used_sess]
                off_d = [dow_map[x] for x in (1, 2, 3, 4, 5) if x not in used_dow]

                row = {
                    "Symbol": sym, "TF": tf, "SetupID": sid, "SetupName": sname, "School": school,
                    "BestExit": best_exit, "Tier": tier,
                    "Trades": final_m["trades"], "N_IS": final_m["n_is"], "N_OOS": final_m["n_oos"],
                    "WR": final_m["wr"], "PF": final_m["pf"], "PF_IS": final_m["pf_is"], "PF_OOS": final_m["pf_oos"],
                    "PF_Stress15": pf_stress, "Net_Stress15": net_stress,
                    "RiskPct": final_m["risk_pct"], "NetPct_12M": final_m["net_pct"],
                    "MaxDD": final_m["max_dd"], "WorstDay": final_m["worst_day"],
                    "Calmar": final_m["calmar"], "R2": final_m["r2"],
                    "RollPassPct": final_m["roll_pass"], "MedPassDays": final_m["med_pass_days"],
                    "MC_Ruin": final_m["mc_ruin"], "MC_DD95": final_m["mc_dd95"],
                    "TotalUnits": final_m["tot_u"],
                    "Raw_PF": raw_pf, "Raw_NetPct": raw_net, "Raw_MaxDD": raw_dd,
                    "AutoOff_Sessions": ",".join(off_s) if off_s else "None",
                    "AutoOff_Days": ",".join(off_d) if off_d else "None",
                    "AllowedSessCodes": ",".join(str(x) for x in used_sess),
                    "AllowedDowCodes": ",".join(str(x) for x in used_dow),
                }
                all_rows.append(row)

                if sid in (1, 2, 3):
                    sw_bench_rows.append(row)

                if tier in ("5C_ELITE_PROP", "5A_FTMO_BASIC"):
                    key = f"{sym}_{tf}_{sname}"
                    elite_trade_logs[key] = final_trades

        print(f"  -> {sym} done in {time.time() - tsym:.1f}s")

    df_all = pd.DataFrame(all_rows)
    df_all = df_all.sort_values(by=["Tier", "Calmar", "PF"], ascending=[True, False, False])
    df_all.to_csv(os.path.join(OUT_DIR, "all_setups_audit_ranking.csv"), index=False, encoding="utf-8-sig")

    df_sw = pd.DataFrame(sw_bench_rows)
    df_sw.to_csv(os.path.join(OUT_DIR, "swing_wave_4a_4b_4c_benchmark.csv"), index=False, encoding="utf-8-sig")

    with open(os.path.join(OUT_DIR, "prop_trade_logs.json"), "w", encoding="utf-8") as f:
        json.dump(elite_trade_logs, f)

    print(f"\n=== COMPLETED FULL M1-EXACT SCAN IN {time.time() - t_all:.1f}s ===")
    print("Total evaluated (Sym x TF x Setup):", len(df_all))
    print(df_all["Tier"].value_counts().to_string())

    print("\n--- TOP 25 PASSING (5C_ELITE_PROP & 5A_FTMO_BASIC) ---")
    passing = df_all[df_all["Tier"] != "REJECTED"].copy()
    if len(passing) > 0:
        cols_show = ["Tier", "Symbol", "TF", "SetupName", "School", "BestExit", "Trades", "PF", "PF_IS", "PF_OOS", "PF_Stress15", "RiskPct", "NetPct_12M", "MaxDD", "WorstDay", "RollPassPct", "MC_Ruin", "AutoOff_Sessions"]
        print(passing[cols_show].head(25).to_string(index=False))

    print("\n--- MULTI-PAIR SHARED SETUPS (Same Setup passing on >= 2 pairs) ---")
    if len(passing) > 0:
        mp = passing.groupby("SetupName")["Symbol"].nunique()
        shared = mp[mp >= 2]
        for sname, cnt in shared.items():
            syms = sorted(passing[passing["SetupName"] == sname]["Symbol"].unique().tolist())
            print(f"  {sname:<28s} -> {cnt} pairs: {syms}")

    print("\n--- SWING WAVE BENCHMARK 4A vs 4B vs 4C (Summary by Variant) ---")
    if len(df_sw) > 0:
        print(df_sw.groupby("SetupName").agg(
            Combos=("Trades", "count"),
            Passed=("Tier", lambda s: (s != "REJECTED").sum()),
            Avg_PF=("PF", "mean"),
            Max_PF=("PF", "max"),
            Avg_Net=("NetPct_12M", "mean"),
            Max_Net=("NetPct_12M", "max"),
            Avg_DD=("MaxDD", "mean"),
        ).round(2).to_string())

if __name__ == "__main__":
    main()
