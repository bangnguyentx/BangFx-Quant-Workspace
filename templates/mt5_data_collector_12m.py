#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
MT5 12-Month Quant Data Collector & Parity Auditor (v1.0)
=========================================================
Thu thap day du 12 thang + 30 ngay Warmup (tong ~13 thang) cho:
  - 5 Cap tien : EURUSD, XAUUSD, NAS100, USDJPY, GBPUSD (tu dong do ma theo san)
  - 8 Khung    : M1, M5, M10, M15, M30, H1, H4, D1 (M10 tu resample tu M1 neu san khong ho tro)
  - Chuan hoa  : Pure UTC (tu dong bu DST GMT+2/+3 cua san NY-Close nhu Vantage/ICMarkets/FTMO),
                 cat nen cuoi dang chay do (chong repaint), loc trung & sua loi OHLC
  - Cot CSV    : time,open,high,low,close,tick_volume,spread (tuong thich 100% apex_v4_quant_lab.py)
  - Kiem dinh  : Tu sinh bao cao data_audit_report.html (ty le du nen, gap bat thuong, Spread TB/P95 theo phien)
  - Dong goi   : Resume khi rot mang + tu nen thanh 2 goi gon nhe:
                 1) MT5_Data_12M_M5_to_D1_Light.zip
                 2) MT5_Data_12M_M1_Full.zip
"""

import argparse
import csv
import datetime as dt
import html
import math
import os
import sys
import time
import zipfile
from typing import Dict, List, Optional, Tuple

import numpy as np
import pandas as pd

# ─────────────────────────────────────────────────────────────────────────────
# 1. CAU HINH MAC DINH (5 CAP x 8 KHUNG)
# ─────────────────────────────────────────────────────────────────────────────
DEFAULT_SYMBOLS = ["EURUSD", "XAUUSD", "NAS100", "USDJPY", "GBPUSD"]
DEFAULT_TFS = ["M1", "M5", "M10", "M15", "M30", "H1", "H4", "D1"]

SYMBOL_ALIASES: Dict[str, List[str]] = {
    "EURUSD": ["EURUSD", "EURUSD+", "EURUSDm", "EURUSD.a", "EURUSD.pro", "EURUSDc", "EURUSD.raw", "EURUSD_i", "EURUSD.r"],
    "XAUUSD": ["XAUUSD", "XAUUSD+", "XAUUSDm", "XAUUSD.a", "XAUUSD.pro", "XAUUSDc", "XAUUSD.raw", "GOLD", "GOLD+", "GOLDm", "XAUUSD_i"],
    "NAS100": ["NAS100", "NAS100+", "NAS100m", "NAS100.cash", "NAS100.a", "NAS100c",
               "US100", "US100+", "US100m", "US100.cash", "US100Cash", "US100.a",
               "USTEC", "USTEC+", "USTECm", "USTEC.cash", "NDX100", "NDX", "NQ100", "NAS100_i", "US100_i"],
    "USDJPY": ["USDJPY", "USDJPY+", "USDJPYm", "USDJPY.a", "USDJPY.pro", "USDJPYc", "USDJPY.raw", "USDJPY_i"],
    "GBPUSD": ["GBPUSD", "GBPUSD+", "GBPUSDm", "GBPUSD.a", "GBPUSD.pro", "GBPUSDc", "GBPUSD.raw", "GBPUSD_i"],
}

FUZZY_HINTS: Dict[str, List[str]] = {
    "EURUSD": ["EURUSD"],
    "XAUUSD": ["XAUUSD", "GOLD"],
    "NAS100": ["NAS100", "US100", "USTEC", "NDX100", "NQ100"],
    "USDJPY": ["USDJPY"],
    "GBPUSD": ["GBPUSD"],
}

ASSET_UNIT_META: Dict[str, dict] = {
    "EURUSD": {"unit_size": 0.0001, "unit_lbl": "pips", "default_point": 0.00001, "dec": 5},
    "XAUUSD": {"unit_size": 1.0,    "unit_lbl": "giá",  "default_point": 0.01,    "dec": 2},
    "NAS100": {"unit_size": 1.0,    "unit_lbl": "pts",  "default_point": 0.01,    "dec": 2},
    "USDJPY": {"unit_size": 0.01,   "unit_lbl": "pips", "default_point": 0.001,   "dec": 3},
    "GBPUSD": {"unit_size": 0.0001, "unit_lbl": "pips", "default_point": 0.00001, "dec": 5},
}

TF_MINUTES: Dict[str, int] = {
    "M1": 1, "M5": 5, "M10": 10, "M15": 15,
    "M30": 30, "H1": 60, "H4": 240, "D1": 1440,
}

# So ngay moi luot keo chia nho de chong cat cut lich su M1/M5 tren MT5
TF_CHUNK_DAYS: Dict[str, int] = {
    "M1": 14, "M5": 45, "M10": 60, "M15": 90,
    "M30": 120, "H1": 200, "H4": 420, "D1": 420,
}

# Uoc tinh so nen/ngay giao dich thuc te (FX ~24h, Gold/NAS ~23h)
TRADING_HOURS_PER_DAY: Dict[str, float] = {
    "EURUSD": 23.8, "USDJPY": 23.8, "GBPUSD": 23.8,
    "XAUUSD": 22.8, "NAS100": 22.5,
}

# ─────────────────────────────────────────────────────────────────────────────
# 2. US DST & CHUYEN DOI MUI GIO SERVER SAN -> PURE UTC (PARITY CHUAN 1:1)
# ─────────────────────────────────────────────────────────────────────────────
def series_to_epoch_sec(time_series) -> np.ndarray:
    """Safe UTC datetime -> int64 Unix seconds across pandas 1.x/2.x/3.x (ns, us, s)."""
    dt_s = pd.to_datetime(time_series, utc=True)
    ts = (dt_s.astype("int64") // 10**9).to_numpy(dtype=np.int64)
    if len(ts) > 0 and ts[0] < 10**9:
        ts = dt_s.map(lambda x: int(x.timestamp())).to_numpy(dtype=np.int64)
    return ts


def is_us_dst_utc_ts(utc_ts: int) -> bool:
    """US DST: 2nd Sunday of March 07:00 UTC -> 1st Sunday of November 06:00 UTC."""
    u = dt.datetime.fromtimestamp(int(utc_ts), tz=dt.timezone.utc)
    y = u.year
    mar1 = dt.datetime(y, 3, 1, tzinfo=dt.timezone.utc)
    mar_sun2 = mar1 + dt.timedelta(days=(6 - mar1.weekday()) % 7 + 7, hours=7)
    nov1 = dt.datetime(y, 11, 1, tzinfo=dt.timezone.utc)
    nov_sun1 = nov1 + dt.timedelta(days=(6 - nov1.weekday()) % 7, hours=6)
    return mar_sun2 <= u < nov_sun1


def convert_server_ts_array_to_utc(ts_arr: np.ndarray, tz_mode: str, fixed_offset_hrs: int = 0) -> np.ndarray:
    """
    Chuyen mang Unix timestamp gio server MT5 sang Pure UTC:
      - 'utc'      : San dung gio UTC (offset = 0) -> giu nguyen
      - 'fixed'    : Tru co dinh fixed_offset_hrs * 3600
      - 'ny_close' : San NY-Close (Vantage, ICMarkets, Pepperstone, FTMO...):
                     GMT+3 mua he (US DST), GMT+2 mua dong (US STD).
                     Cong thuc nghich dao chinh xac theo tung cay nen!
    """
    if len(ts_arr) == 0:
        return ts_arr.copy()
    if tz_mode == "utc":
        return ts_arr.astype(np.int64, copy=True)
    if tz_mode == "fixed":
        return (ts_arr.astype(np.int64) - int(fixed_offset_hrs) * 3600)

    # tz_mode == 'ny_close': server_ts = utc_ts + (3h if US_DST(utc_ts) else 2h)
    # Kiem tra nhanh theo tung nam + bien DST (vectorized, chay < 10ms cho 400k nen)
    s_ts = ts_arr.astype(np.int64)
    min_y = dt.datetime.fromtimestamp(int(s_ts.min()), tz=dt.timezone.utc).year - 1
    max_y = dt.datetime.fromtimestamp(int(s_ts.max()), tz=dt.timezone.utc).year + 1

    # Xay danh sach khoang [dst_start_server_ts, dst_end_server_ts)
    dst_mask = np.zeros(len(s_ts), dtype=bool)
    for y in range(min_y, max_y + 1):
        mar1 = dt.datetime(y, 3, 1, tzinfo=dt.timezone.utc)
        mar_sun2_utc = int((mar1 + dt.timedelta(days=(6 - mar1.weekday()) % 7 + 7, hours=7)).timestamp())
        nov1 = dt.datetime(y, 11, 1, tzinfo=dt.timezone.utc)
        nov_sun1_utc = int((nov1 + dt.timedelta(days=(6 - nov1.weekday()) % 7, hours=6)).timestamp())
        # Tai thoi diem chuyen he, server nhay tu +2h sang +3h
        srv_start = mar_sun2_utc + 3 * 3600
        srv_end = nov_sun1_utc + 3 * 3600
        dst_mask |= (s_ts >= srv_start) & (s_ts < srv_end)

    offsets = np.where(dst_mask, 3 * 3600, 2 * 3600).astype(np.int64)
    return s_ts - offsets


def detect_broker_tz_mode(mt5_mod, resolved_symbols: Dict[str, str], user_mode: str, manual_offset: int) -> Tuple[str, int, str]:
    """
    Tu dong phat hien mui gio server san (hoat dong ke ca cuoi tuan khi thi truong dong cua!):
      1) Quet khoang nghi rollover hang ngay cua XAUUSD M5 trong 14 ngay gan nhat.
         - Neu XAUUSD nghi luc 23:55 -> 01:00 gio server => Chuan NY-Close (GMT+2/GMT+3 US DST).
         - Neu XAUUSD nghi luc 20:55/21:55 -> 22:00/23:00 => Chuan Pure UTC (GMT+0).
      2) Du phong: So sanh tick.time moi nhat voi time.time() (neu dang trong gio giao dich).
    """
    if user_mode != "auto":
        desc = f"Manual ({user_mode}, offset={manual_offset:+d}h)"
        return user_mode, manual_offset, desc

    # Cach 1: Kiem tra gap rollover hang ngay cua XAUUSD M5 (chinh xac 100% ca thu 7/CN)
    probe_sym = resolved_symbols.get("XAUUSD") or next(iter(resolved_symbols.values()), None)
    if probe_sym is not None:
        end_dt = dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=1)
        start_dt = end_dt - dt.timedelta(days=20)
        rates = mt5_mod.copy_rates_range(probe_sym, mt5_mod.TIMEFRAME_M5, start_dt, end_dt)
        if rates is not None and len(rates) > 200:
            t = np.array(rates["time"], dtype=np.int64)
            diffs = np.diff(t)
            # Tim cac gap rollover 50..80 phut (XAU nghi 60 phut moi ngay)
            roll_idx = np.where((diffs >= 3000) & (diffs <= 5400))[0]
            if len(roll_idx) >= 2:
                close_hours = []
                open_hours = []
                for idx in roll_idx:
                    prev_h = dt.datetime.fromtimestamp(int(t[idx]), tz=dt.timezone.utc).hour
                    next_h = dt.datetime.fromtimestamp(int(t[idx + 1]), tz=dt.timezone.utc).hour
                    close_hours.append(prev_h)
                    open_hours.append(next_h)
                med_close = int(round(float(np.median(close_hours))))
                med_open = int(round(float(np.median(open_hours))))
                if med_close == 23 and med_open in (0, 1):
                    return "ny_close", 0, f"Auto-Detected NY-Close Server (GMT+2/+3 US DST, XAU break {med_close}:55->{med_open:02d}:00)"
                if med_close in (20, 21) and med_open in (22, 23):
                    return "utc", 0, f"Auto-Detected Pure UTC Server (GMT+0, XAU break {med_close}:55->{med_open:02d}:00)"

    # Cach 2: So sanh tick hien tai voi UTC (khi thi truong dang mo)
    if probe_sym is not None:
        tk = mt5_mod.symbol_info_tick(probe_sym)
        if tk is not None and tk.time > 0:
            now_u = int(time.time())
            diff_sec = int(tk.time) - now_u
            if abs(diff_sec) <= 14 * 3600:  # Thi truong dang mo hoac vua dong < 14h
                off_h = int(round(diff_sec / 3600.0))
                if off_h in (2, 3):
                    return "ny_close", off_h, f"Auto-Detected NY-Close via live tick (offset={off_h:+d}h)"
                if off_h == 0:
                    return "utc", 0, "Auto-Detected Pure UTC via live tick (offset=+0h)"
                return "fixed", off_h, f"Auto-Detected Fixed Offset via live tick ({off_h:+d}h)"

    return "ny_close", 0, "Fallback Default NY-Close (GMT+2/+3 US DST)"


# ─────────────────────────────────────────────────────────────────────────────
# 3. DO MA SYMBOL TU DONG & KEO DU LIEU CHIA NHO CHONG CAT CUT
# ─────────────────────────────────────────────────────────────────────────────
def resolve_symbol(mt5_mod, canonical: str) -> Optional[str]:
    for cand in SYMBOL_ALIASES.get(canonical, [canonical]):
        info = mt5_mod.symbol_info(cand)
        if info is not None:
            mt5_mod.symbol_select(cand, True)
            return cand

    # Quet fuzzy trong toan bo danh sach symbol cua san
    all_syms = mt5_mod.symbols_get()
    if all_syms:
        hints = FUZZY_HINTS.get(canonical, [canonical])
        matches = []
        for s in all_syms:
            nm = s.name.upper()
            for h in hints:
                if h in nm:
                    matches.append((len(s.name), s.name))
                    break
        if matches:
            matches.sort(key=lambda x: x[0])
            chosen = matches[0][1]
            mt5_mod.symbol_select(chosen, True)
            return chosen
    return None


def fetch_mt5_rates_chunked(
    mt5_mod, broker_sym: str, tf_name: str, start_utc: dt.datetime, end_utc: dt.datetime
) -> Optional[pd.DataFrame]:
    tf_map = {
        "M1": mt5_mod.TIMEFRAME_M1,
        "M5": mt5_mod.TIMEFRAME_M5,
        "M10": mt5_mod.TIMEFRAME_M10,
        "M15": mt5_mod.TIMEFRAME_M15,
        "M30": mt5_mod.TIMEFRAME_M30,
        "H1": mt5_mod.TIMEFRAME_H1,
        "H4": mt5_mod.TIMEFRAME_H4,
        "D1": mt5_mod.TIMEFRAME_D1,
    }
    tf_const = tf_map[tf_name]
    chunk_days = TF_CHUNK_DAYS.get(tf_name, 60)

    # Mo rong +-1 ngay hai dau khi hoi MT5 de khong sot nen do lech mui gio server
    query_start = start_utc - dt.timedelta(days=1)
    query_end = end_utc + dt.timedelta(days=1)

    chunks = []
    cur_end = query_end
    empty_streak = 0
    while cur_end > query_start:
        cur_start = max(query_start, cur_end - dt.timedelta(days=chunk_days))
        rates = mt5_mod.copy_rates_range(broker_sym, tf_const, cur_start, cur_end)
        if rates is not None and len(rates) > 0:
            chunks.append(pd.DataFrame(rates))
            empty_streak = 0
        else:
            empty_streak += 1
            # Neu 4 chunk lien tiep rong (vd san het lich su M1), dung som de tiet kiem thoi gian
            if empty_streak >= 4 and len(chunks) > 0:
                break
        cur_end = cur_start

    if not chunks:
        return None
    df = pd.concat(chunks, ignore_index=True)
    return df


def resample_m10_from_m1(m1_df: pd.DataFrame) -> pd.DataFrame:
    """Tong hop nen M10 chuan xac 100% tu du lieu M1 Pure UTC."""
    if m1_df is None or m1_df.empty:
        return pd.DataFrame(columns=["time", "open", "high", "low", "close", "tick_volume", "spread"])
    tmp = m1_df.copy()
    tmp["dt"] = pd.to_datetime(tmp["time"], utc=True)
    tmp = tmp.set_index("dt")
    agg = tmp.resample("10min", label="left", closed="left").agg(
        open=("open", "first"),
        high=("high", "max"),
        low=("low", "min"),
        close=("close", "last"),
        tick_volume=("tick_volume", "sum"),
        spread=("spread", "median"),
    ).dropna(subset=["open", "high", "low", "close"])
    agg["tick_volume"] = agg["tick_volume"].round().astype(np.int64)
    agg["spread"] = agg["spread"].round().astype(np.int64)
    agg = agg.reset_index()
    agg["time"] = agg["dt"].dt.strftime("%Y-%m-%d %H:%M:%S")
    return agg[["time", "open", "high", "low", "close", "tick_volume", "spread"]]


def clean_and_standardize_df(
    raw_df: pd.DataFrame,
    tf_name: str,
    tz_mode: str,
    fixed_offset_hrs: int,
    start_utc: dt.datetime,
    now_utc: dt.datetime,
    price_dec: int,
    already_utc: bool = False,
) -> Tuple[pd.DataFrame, dict]:
    """
    Chuan hoa Pure UTC, loc trung, sort tang dan, cat nen dang chay do (anti-repaint),
    va sua loi logic OHLC neu phat sinh.
    """
    stats = {"raw_rows": int(len(raw_df)), "dup_dropped": 0, "bad_price_dropped": 0, "ohlc_fixed": 0, "forming_dropped": 0}
    if raw_df is None or raw_df.empty:
        return pd.DataFrame(columns=["time", "open", "high", "low", "close", "tick_volume", "spread"]), stats

    df = raw_df.copy()
    if already_utc:
        ts_utc = series_to_epoch_sec(df["time"])
    else:
        ts_srv = df["time"].to_numpy(dtype=np.int64)
        ts_utc = convert_server_ts_array_to_utc(ts_srv, tz_mode, fixed_offset_hrs)

    df["ts_utc"] = ts_utc

    # Loc dung pham vi [start_utc, now_utc) va bo cay nen cuoi dang chay do
    tf_sec = TF_MINUTES[tf_name] * 60
    start_ts = int(start_utc.timestamp())
    now_ts = int(now_utc.timestamp())

    before_form = len(df)
    df = df[df["ts_utc"] + tf_sec <= now_ts]
    stats["forming_dropped"] = before_form - len(df)
    df = df[df["ts_utc"] >= start_ts]

    # Sort & xoa trung timestamp (giu ban ghi sau cung)
    df = df.sort_values("ts_utc")
    before_dup = len(df)
    df = df.drop_duplicates(subset=["ts_utc"], keep="last")
    stats["dup_dropped"] = before_dup - len(df)

    # Kiem tra gia hop le (> 0, khong NaN)
    for col in ("open", "high", "low", "close"):
        df[col] = pd.to_numeric(df[col], errors="coerce")
    before_bad = len(df)
    df = df.dropna(subset=["open", "high", "low", "close"])
    df = df[(df["open"] > 0) & (df["high"] > 0) & (df["low"] > 0) & (df["close"] > 0)]
    stats["bad_price_dropped"] = before_bad - len(df)

    if df.empty:
        return pd.DataFrame(columns=["time", "open", "high", "low", "close", "tick_volume", "spread"]), stats

    # Kiem tra & sua logic OHLC (High >= max(O,C), Low <= min(O,C))
    oc_max = np.maximum(df["open"].to_numpy(), df["close"].to_numpy())
    oc_min = np.minimum(df["open"].to_numpy(), df["close"].to_numpy())
    hi_arr = df["high"].to_numpy(copy=True)
    lo_arr = df["low"].to_numpy(copy=True)
    fix_mask = (hi_arr < oc_max) | (lo_arr > oc_min) | (hi_arr < lo_arr)
    stats["ohlc_fixed"] = int(np.sum(fix_mask))
    if stats["ohlc_fixed"] > 0:
        hi_arr = np.maximum(hi_arr, oc_max)
        lo_arr = np.minimum(lo_arr, oc_min)
        df["high"] = hi_arr
        df["low"] = lo_arr

    for col in ("open", "high", "low", "close"):
        df[col] = df[col].round(price_dec)

    if "tick_volume" not in df.columns:
        df["tick_volume"] = 0
    if "spread" not in df.columns:
        df["spread"] = 0
    df["tick_volume"] = pd.to_numeric(df["tick_volume"], errors="coerce").fillna(0).astype(np.int64)
    df["spread"] = pd.to_numeric(df["spread"], errors="coerce").fillna(0).astype(np.int64)

    df["time"] = pd.to_datetime(df["ts_utc"], unit="s", utc=True).dt.strftime("%Y-%m-%d %H:%M:%S")
    return df[["time", "open", "high", "low", "close", "tick_volume", "spread"]].reset_index(drop=True), stats


# ─────────────────────────────────────────────────────────────────────────────
# 4. KIEM DINH CHAT LUONG DU LIEU (DATA AUDIT + SPREAD THEO PHIEN NY)
# ─────────────────────────────────────────────────────────────────────────────
def get_ny_session_vectorized(ts_utc: np.ndarray) -> np.ndarray:
    """Tra ve ma phien NY: 0=Off, 1=Asia, 2=London, 3=NY AM, 4=NY PM (khop 1:1 Apex v4)."""
    if len(ts_utc) == 0:
        return np.zeros(0, dtype=np.int8)
    min_y = dt.datetime.fromtimestamp(int(ts_utc.min()), tz=dt.timezone.utc).year
    max_y = dt.datetime.fromtimestamp(int(ts_utc.max()), tz=dt.timezone.utc).year
    dst_mask = np.zeros(len(ts_utc), dtype=bool)
    for y in range(min_y, max_y + 1):
        mar1 = dt.datetime(y, 3, 1, tzinfo=dt.timezone.utc)
        s_ts = int((mar1 + dt.timedelta(days=(6 - mar1.weekday()) % 7 + 7, hours=7)).timestamp())
        nov1 = dt.datetime(y, 11, 1, tzinfo=dt.timezone.utc)
        e_ts = int((nov1 + dt.timedelta(days=(6 - nov1.weekday()) % 7, hours=6)).timestamp())
        dst_mask |= (ts_utc >= s_ts) & (ts_utc < e_ts)
    ny_ts = ts_utc + np.where(dst_mask, -4 * 3600, -5 * 3600)
    ny_mod = ((ny_ts % 86400) // 60).astype(np.int16)

    sess = np.zeros(len(ts_utc), dtype=np.int8)
    sess[(ny_mod >= 1200)] = 1                    # Asia 20:00-00:00 NY
    sess[(ny_mod >= 120) & (ny_mod < 300)] = 2    # London 02:00-05:00 NY
    sess[(ny_mod >= 510) & (ny_mod < 660)] = 3    # NY AM 08:30-11:00 NY
    sess[(ny_mod >= 810) & (ny_mod < 960)] = 4    # NY PM 13:30-16:00 NY
    return sess


def audit_dataframe(
    canonical_sym: str,
    broker_sym: str,
    tf_name: str,
    df: pd.DataFrame,
    source_tag: str,
    clean_stats: dict,
    target_days: int,
    symbol_point: float,
) -> dict:
    meta = ASSET_UNIT_META.get(canonical_sym, {"unit_size": 1.0, "unit_lbl": "pts", "default_point": 0.01, "dec": 2})
    pt = symbol_point if symbol_point > 0 else meta["default_point"]
    unit_sz = meta["unit_size"]
    tf_min = TF_MINUTES[tf_name]
    tf_sec = tf_min * 60

    if df is None or df.empty:
        return {
            "symbol": canonical_sym, "broker_sym": broker_sym, "tf": tf_name, "source": source_tag,
            "bars": 0, "expected_bars": 0, "coverage_pct": 0.0, "span_days": 0.0,
            "start_utc": "-", "end_utc": "-", "dup_dropped": 0, "ohlc_fixed": 0,
            "abnormal_gaps": 0, "max_weekday_gap_h": 0.0,
            "spread_avg_u": 0.0, "spread_p95_u": 0.0, "unit_lbl": meta["unit_lbl"],
            "status": "EMPTY", "note": "Khong co du lieu tu MT5",
        }

    ts_utc = series_to_epoch_sec(df["time"])
    n_bars = len(ts_utc)
    span_days = round((ts_utc[-1] - ts_utc[0]) / 86400.0, 1)
    start_s = df["time"].iloc[0]
    end_s = df["time"].iloc[-1]

    # Uoc tinh so nen ky vong cho target_days (~5/7 ngay giao dich)
    est_trade_days = target_days * (5.0 / 7.0) * 0.98
    hrs_day = TRADING_HOURS_PER_DAY.get(canonical_sym, 23.0)
    if tf_name == "D1":
        expected_bars = max(1, int(round(est_trade_days)))
    else:
        expected_bars = max(1, int(round(est_trade_days * (hrs_day * 60.0 / tf_min))))
    cov_pct = min(100.0, round((n_bars / expected_bars) * 100.0, 1))

    # Phat hien gap bat thuong trong ngay giao dich (loai tru cuoi tuan >= 40h va rollover <= 2.5h)
    diffs = np.diff(ts_utc)
    abnormal_gaps = 0
    max_wd_gap_h = 0.0
    if len(diffs) > 0 and tf_name != "D1":
        # Gap bat thuong: > max(4 * tf_sec, 3 * 3600) va < 40 * 3600 (khong phai cuoi tuan)
        gap_thr = max(4 * tf_sec, 3 * 3600)
        wd_gaps = diffs[(diffs > gap_thr) & (diffs < 40 * 3600)]
        abnormal_gaps = int(len(wd_gaps))
        if abnormal_gaps > 0:
            max_wd_gap_h = round(float(wd_gaps.max()) / 3600.0, 1)

    # Quy doi Spread tu points sang don vi thuc (gia vang / pips / pts)
    sp_u = df["spread"].to_numpy(dtype=np.float64) * pt / unit_sz
    sp_pos = sp_u[sp_u > 0]
    sp_avg = round(float(np.mean(sp_pos)), 3) if len(sp_pos) > 0 else 0.0
    sp_p95 = round(float(np.percentile(sp_pos, 95)), 3) if len(sp_pos) > 0 else 0.0

    # Danh gia trang thai du 12 thang hay bi cat cut
    if span_days >= 355.0 and cov_pct >= 80.0:
        status = "OK_12M"
        note = "Du chuan >= 12 thang"
    elif span_days >= 260.0:
        status = "WARN"
        note = f"Chi dat {span_days:.0f} ngay (~{span_days/30.4:.1f} thang)"
    else:
        status = "SHORT"
        note = f"BI SAN CAT CUT! Chi co {span_days:.0f} ngay (~{span_days/30.4:.1f} thang) - Hay kiem tra Max bars = Unlimited"

    return {
        "symbol": canonical_sym, "broker_sym": broker_sym, "tf": tf_name, "source": source_tag,
        "bars": n_bars, "expected_bars": expected_bars, "coverage_pct": cov_pct, "span_days": span_days,
        "start_utc": start_s, "end_utc": end_s,
        "dup_dropped": clean_stats.get("dup_dropped", 0),
        "ohlc_fixed": clean_stats.get("ohlc_fixed", 0),
        "abnormal_gaps": abnormal_gaps, "max_weekday_gap_h": max_wd_gap_h,
        "spread_avg_u": sp_avg, "spread_p95_u": sp_p95, "unit_lbl": meta["unit_lbl"],
        "status": status, "note": note,
    }


def compute_session_spread_stats(canonical_sym: str, df: pd.DataFrame, symbol_point: float) -> List[dict]:
    """Thong ke Spread TB & P95 theo 5 phien NY (Asia, London, NY AM, NY PM, Off)."""
    meta = ASSET_UNIT_META.get(canonical_sym, {"unit_size": 1.0, "unit_lbl": "pts", "default_point": 0.01})
    pt = symbol_point if symbol_point > 0 else meta["default_point"]
    unit_sz = meta["unit_size"]
    if df is None or df.empty:
        return []
    ts_utc = series_to_epoch_sec(df["time"])
    sess = get_ny_session_vectorized(ts_utc)
    sp_u = df["spread"].to_numpy(dtype=np.float64) * pt / unit_sz

    sess_names = [(1, "Asia"), (2, "London"), (3, "NY AM"), (4, "NY PM"), (0, "Off")]
    rows = []
    for code, nm in sess_names:
        vals = sp_u[(sess == code) & (sp_u > 0)]
        if len(vals) > 0:
            rows.append({
                "symbol": canonical_sym, "session": nm, "unit_lbl": meta["unit_lbl"],
                "bars": int(len(vals)),
                "avg_u": round(float(np.mean(vals)), 3),
                "med_u": round(float(np.median(vals)), 3),
                "p95_u": round(float(np.percentile(vals, 95)), 3),
            })
        else:
            rows.append({
                "symbol": canonical_sym, "session": nm, "unit_lbl": meta["unit_lbl"],
                "bars": 0, "avg_u": 0.0, "med_u": 0.0, "p95_u": 0.0,
            })
    return rows


def export_audit_html(out_html: str, audit_rows: List[dict], spread_rows: List[dict], meta_info: dict):
    ok_cnt = sum(1 for r in audit_rows if r["status"] == "OK_12M")
    warn_cnt = sum(1 for r in audit_rows if r["status"] == "WARN")
    short_cnt = sum(1 for r in audit_rows if r["status"] in ("SHORT", "EMPTY"))
    total_bars = sum(r["bars"] for r in audit_rows)

    tbl_rows = []
    for r in audit_rows:
        st = r["status"]
        bcls = "ok" if st == "OK_12M" else ("warn" if st == "WARN" else "bad")
        tbl_rows.append(
            f"<tr><td><b>{html.escape(r['symbol'])}</b><br><small>{html.escape(r['broker_sym'])}</small></td>"
            f"<td><b>{r['tf']}</b></td><td><code>{html.escape(r['source'])}</code></td>"
            f"<td>{r['bars']:,}</td><td>{r['span_days']:.0f}d ({r['coverage_pct']:.1f}%)</td>"
            f"<td><small>{r['start_utc']}</small></td><td><small>{r['end_utc']}</small></td>"
            f"<td>{r['dup_dropped']} / {r['ohlc_fixed']}</td>"
            f"<td>{r['abnormal_gaps']} (max {r['max_weekday_gap_h']}h)</td>"
            f"<td>{r['spread_avg_u']:.2f} / {r['spread_p95_u']:.2f} {r['unit_lbl']}</td>"
            f"<td><span class='badge {bcls}'>{st}</span><br><small>{html.escape(r['note'])}</small></td></tr>"
        )

    sp_html_rows = []
    for s in spread_rows:
        sp_html_rows.append(
            f"<tr><td><b>{html.escape(s['symbol'])}</b></td><td>{s['session']}</td><td>{s['bars']:,}</td>"
            f"<td><b>{s['avg_u']:.3f} {s['unit_lbl']}</b></td><td>{s['med_u']:.3f} {s['unit_lbl']}</td>"
            f"<td class='warn-txt'>{s['p95_u']:.3f} {s['unit_lbl']}</td></tr>"
        )

    page = f"""<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MT5 12-Month Quant Data Audit Report</title>
<style>
  body {{ font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:#0b1120; color:#e2e8f0; margin:0; padding:18px; font-size:13px; }}
  h1 {{ color:#fbbf24; margin:0 0 6px; font-size:20px; }}
  h2 {{ color:#38bdf8; margin:0 0 10px; font-size:15px; }}
  .meta {{ color:#94a3b8; font-size:12px; margin-bottom:14px; }}
  .kpi-grid {{ display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:10px; margin-bottom:16px; }}
  .kpi {{ background:#111827; border:1px solid #1f2937; border-radius:10px; padding:12px; }}
  .kpi span {{ display:block; color:#94a3b8; font-size:11px; }}
  .kpi b {{ font-size:18px; }}
  .card {{ background:#111827; border:1px solid #1f2937; border-radius:10px; padding:14px; margin-bottom:16px; }}
  .tbl-wrap {{ overflow-x:auto; }}
  table {{ width:100%; border-collapse:collapse; font-size:12px; }}
  th, td {{ border-bottom:1px solid #1f2937; padding:7px 8px; text-align:left; white-space:nowrap; }}
  th {{ background:#1e293b; color:#94a3b8; }}
  code {{ background:#1e293b; color:#fbbf24; padding:2px 5px; border-radius:4px; }}
  .badge {{ padding:2px 7px; border-radius:4px; font-weight:700; font-size:11px; }}
  .badge.ok {{ background:#10b98133; color:#34d399; border:1px solid #10b981; }}
  .badge.warn {{ background:#f59e0b33; color:#fbbf24; border:1px solid #f59e0b; }}
  .badge.bad {{ background:#ef444433; color:#f87171; border:1px solid #ef4444; }}
  .ok-txt {{ color:#34d399; }} .warn-txt {{ color:#fbbf24; }} .bad-txt {{ color:#f87171; }}
</style></head><body>
<h1>MT5 12-Month Quant Data Audit Report (Pure UTC + Anti-Repaint)</h1>
<div class="meta">Thoi gian tao (UTC): {meta_info['generated_utc']} | San / Tai khoan: <b>{html.escape(meta_info['broker'])}</b> | Mui gio xu ly: <code>{html.escape(meta_info['tz_desc'])}</code> | Muc tieu: {meta_info['months']} thang + {meta_info['warmup_days']} ngay Warmup</div>
<div class="kpi-grid">
  <div class="kpi"><span>Tong file da quet</span><b>{len(audit_rows)}</b></div>
  <div class="kpi"><span>Dat chuan >= 12 thang</span><b class="ok-txt">{ok_cnt}</b></div>
  <div class="kpi"><span>Canh bao (9-12 thang)</span><b class="warn-txt">{warn_cnt}</b></div>
  <div class="kpi"><span>Thieu / Bi cat (&lt; 9 thang)</span><b class="bad-txt">{short_cnt}</b></div>
  <div class="kpi"><span>Tong so nen sach (UTC)</span><b>{total_bars:,}</b></div>
</div>
<div class="card">
  <h2>1. BANG KIEM DINH 40 BO DU LIEU (5 CAP x 8 KHUNG M1 -> D1)</h2>
  <div class="tbl-wrap"><table>
    <thead><tr><th>Cap / Ma San</th><th>Khung</th><th>Nguon</th><th>So Nen</th><th>Do Phu</th><th>Bat Dau (UTC)</th><th>Ket Thuc (UTC)</th><th>Trung / Sua OHLC</th><th>Gap Trong Tuan</th><th>Spread TB / P95</th><th>Trang Thai</th></tr></thead>
    <tbody>{''.join(tbl_rows)}</tbody>
  </table></div>
</div>
<div class="card">
  <h2>2. THONG KE SPREAD THUC TE THEO PHIEN NY (DUNG CHO BACKTEST & LOC SPREAD BOT)</h2>
  <div class="tbl-wrap"><table>
    <thead><tr><th>Cap Tien</th><th>Phien (NY)</th><th>So Nen Mau</th><th>Spread Trung Binh</th><th>Spread Trung Vi</th><th>Spread P95 (Luc Gian)</th></tr></thead>
    <tbody>{''.join(sp_html_rows) if sp_html_rows else '<tr><td colspan="6">Chua co du lieu spread</td></tr>'}</tbody>
  </table></div>
</div>
</body></html>"""
    with open(out_html, "w", encoding="utf-8") as f:
        f.write(page)


# ─────────────────────────────────────────────────────────────────────────────
# 5. DONG GOI 2 FILE ZIP GON NHE (M5-D1 LIGHT + M1 FULL)
# ─────────────────────────────────────────────────────────────────────────────
def build_output_zips(out_dir: str, prefix: str) -> Tuple[str, str]:
    light_zip = f"{prefix}_M5_to_D1_Light.zip"
    m1_zip = f"{prefix}_M1_Full.zip"
    audit_files = ["data_audit_report.html", "data_audit_summary.csv"]

    with zipfile.ZipFile(light_zip, "w", zipfile.ZIP_DEFLATED) as zf:
        for fn in sorted(os.listdir(out_dir)):
            full_p = os.path.join(out_dir, fn)
            if not os.path.isfile(full_p):
                continue
            if fn.endswith(".csv") and "_M1.csv" not in fn:
                zf.write(full_p, arcname=fn)
            elif fn in audit_files:
                zf.write(full_p, arcname=fn)

    with zipfile.ZipFile(m1_zip, "w", zipfile.ZIP_DEFLATED) as zf:
        for fn in sorted(os.listdir(out_dir)):
            full_p = os.path.join(out_dir, fn)
            if not os.path.isfile(full_p):
                continue
            if fn.endswith("_M1.csv") or fn in audit_files:
                zf.write(full_p, arcname=fn)

    return light_zip, m1_zip


# ─────────────────────────────────────────────────────────────────────────────
# 6. SELF-TEST MODE (KIEM THU TOAN BO PIPELINE KHONG CAN MT5)
# ─────────────────────────────────────────────────────────────────────────────
def run_self_test(out_dir: str):
    print("[SELF-TEST] Dang tao du lieu gia lap NY-Close (GMT+2/+3) va kiem thu full pipeline...")
    os.makedirs(out_dir, exist_ok=True)
    now_utc = dt.datetime(2026, 12, 7, 8, 0, tzinfo=dt.timezone.utc)
    start_utc = now_utc - dt.timedelta(days=395)
    audit_rows = []
    spread_rows = []
    rng = np.random.default_rng(42)

    for sym in ["XAUUSD", "NAS100"]:
        meta = ASSET_UNIT_META[sym]
        # Tao 3 ngay M1 de test resample M10 + UTC convert
        n_m1 = 4320
        base_ts = int((now_utc - dt.timedelta(days=3)).timestamp())
        # Gia lap server time = utc + 2h (thang 12)
        srv_ts = np.arange(base_ts, base_ts + n_m1 * 60, 60, dtype=np.int64) + 2 * 3600
        px = 3800.0 + np.cumsum(rng.normal(0, 0.4, size=n_m1))
        raw_m1 = pd.DataFrame({
            "time": srv_ts,
            "open": px,
            "high": px + np.abs(rng.normal(0.3, 0.2, size=n_m1)),
            "low": px - np.abs(rng.normal(0.3, 0.2, size=n_m1)),
            "close": px + rng.normal(0, 0.15, size=n_m1),
            "tick_volume": rng.integers(50, 500, size=n_m1),
            "spread": rng.integers(18, 35, size=n_m1),
        })
        clean_m1, st1 = clean_and_standardize_df(raw_m1, "M1", "ny_close", 0, start_utc, now_utc, meta["dec"])
        clean_m1.to_csv(os.path.join(out_dir, f"{sym}_M1.csv"), index=False)
        audit_rows.append(audit_dataframe(sym, sym, "M1", clean_m1, "MT5_Native", st1, 395, meta["default_point"]))

        m10_df = resample_m10_from_m1(clean_m1)
        m10_df.to_csv(os.path.join(out_dir, f"{sym}_M10.csv"), index=False)
        audit_rows.append(audit_dataframe(sym, sym, "M10", m10_df, "Resampled_M1", {"dup_dropped": 0, "ohlc_fixed": 0}, 395, meta["default_point"]))
        spread_rows.extend(compute_session_spread_stats(sym, m10_df, meta["default_point"]))

    pd.DataFrame(audit_rows).to_csv(os.path.join(out_dir, "data_audit_summary.csv"), index=False, encoding="utf-8-sig")
    export_audit_html(
        os.path.join(out_dir, "data_audit_report.html"),
        audit_rows, spread_rows,
        {"generated_utc": now_utc.strftime("%Y-%m-%d %H:%M UTC"), "broker": "SelfTest_Demo", "tz_desc": "ny_close (test)", "months": 12, "warmup_days": 30},
    )
    z1, z2 = build_output_zips(out_dir, "SelfTest_12M")
    print(f"[SELF-TEST OK] Light={z1} ({os.path.getsize(z1)} B), M1={z2} ({os.path.getsize(z2)} B)")


# ─────────────────────────────────────────────────────────────────────────────
# 7. MAIN ENTRYPOINT (MT5 VPS COLLECTOR)
# ─────────────────────────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser(description="MT5 12-Month Quant Data Collector (5 Pairs x 8 TFs)")
    ap.add_argument("--symbols", default=",".join(DEFAULT_SYMBOLS), help="Danh sach cap tien (mac dinh: EURUSD,XAUUSD,NAS100,USDJPY,GBPUSD)")
    ap.add_argument("--tfs", default=",".join(DEFAULT_TFS), help="Danh sach khung (mac dinh: M1,M5,M10,M15,M30,H1,H4,D1)")
    ap.add_argument("--months", type=int, default=12, help="So thang lich su muc tieu (mac dinh: 12)")
    ap.add_argument("--warmup-days", type=int, default=30, help="So ngay dem Warmup cho chi bao (mac dinh: 30)")
    ap.add_argument("--out-dir", default="MT5_Data_12M", help="Thu muc luu CSV")
    ap.add_argument("--zip-prefix", default="MT5_Data_12M", help="Tien to ten 2 file .zip xuat ra")
    ap.add_argument("--nas-name", default="NAS100", choices=["NAS100", "US100"], help="Ten file dau ra cho Nasdaq (NAS100 hoac US100)")
    ap.add_argument("--also-us100", action="store_true", help="Tao them ban sao ten US100_*.csv de nap thang vao apex_v4_quant_lab.py")
    ap.add_argument("--tz-mode", default="auto", choices=["auto", "ny_close", "utc", "fixed"], help="Che do quy doi gio server san sang Pure UTC")
    ap.add_argument("--fixed-offset", type=int, default=0, help="Gio lech co dinh so voi UTC (chi dung khi --tz-mode fixed)")
    ap.add_argument("--force", action="store_true", help="Tai lai tat ca (tat che do Resume bo qua file da xong)")
    ap.add_argument("--self-test", action="store_true", help="Chay tu kiem thu pipeline khong can MT5")
    args = ap.parse_args()

    if args.self_test:
        run_self_test("_selftest_out")
        return

    try:
        import MetaTrader5 as mt5
    except ImportError:
        print("[LOI] Chua cai thu vien MetaTrader5! Hay chay: pip install MetaTrader5 pandas numpy")
        sys.exit(1)

    print("=========================================================================")
    print("  MT5 12-MONTH QUANT DATA COLLECTOR (EUR, XAU, NAS100, USDJPY, GBPUSD)")
    print("=========================================================================")
    if not mt5.initialize():
        print("[LOI] Khong ket noi duoc MT5! Hay dam bao phan mem MT5 dang MO va DA DANG NHAP tai khoan.")
        print("      Ma loi MT5:", mt5.last_error())
        sys.exit(1)

    try:
        acc = mt5.account_info()
        broker_str = f"{acc.company} (Login {acc.login})" if acc else "Unknown MT5 Broker"
        print(f"[+] Da ket noi MT5: {broker_str}")

        os.makedirs(args.out_dir, exist_ok=True)
        symbols = [s.strip().upper() for s in args.symbols.split(",") if s.strip()]
        tfs = [t.strip().upper() for t in args.tfs.split(",") if t.strip()]
        # Dam bao M1 luon chay truoc M10 de co du lieu resample neu san khong ho tro M10
        if "M1" in tfs:
            tfs = ["M1"] + [t for t in tfs if t != "M1"]

        total_days = args.months * 30 + 5 + args.warmup_days  # 12M (365d) + 30d warmup = 395d
        now_utc = dt.datetime.now(dt.timezone.utc)
        start_utc = now_utc - dt.timedelta(days=total_days)
        print(f"[+] Pham vi muc tieu (UTC): {start_utc.strftime('%Y-%m-%d')} -> {now_utc.strftime('%Y-%m-%d')} ({total_days} ngay)")

        # Buoc 1: Do ma symbol thuc te cua san
        resolved: Dict[str, str] = {}
        sym_points: Dict[str, float] = {}
        print("\n[1/4] Do ten ma (Symbol) tren san MT5...")
        for sym in symbols:
            bsym = resolve_symbol(mt5, sym)
            if bsym:
                resolved[sym] = bsym
                sinfo = mt5.symbol_info(bsym)
                sym_points[sym] = float(sinfo.point) if (sinfo and sinfo.point > 0) else ASSET_UNIT_META.get(sym, {}).get("default_point", 0.01)
                print(f"    OK  {sym:<8s} -> {bsym} (point={sym_points[sym]})")
            else:
                print(f"    [!] KHONG TIM THAY ma nao khop voi {sym} trong Market Watch!")

        if not resolved:
            print("[LOI] Khong tim thay bat ky ma nao. Hay mo Market Watch (Ctrl+M) -> Show All roi chay lai.")
            sys.exit(1)

        # Buoc 2: Tu dong nhan dien mui gio server san -> Pure UTC
        tz_mode, fixed_off, tz_desc = detect_broker_tz_mode(mt5, resolved, args.tz_mode, args.fixed_offset)
        print(f"\n[2/4] Mui gio du lieu: {tz_desc}")

        # Buoc 3: Keo du lieu tung cap x tung khung (co Resume + M10 Fallback)
        print(f"\n[3/4] Bat dau tai {len(resolved) * len(tfs)} bo du lieu (Resume={'TAT' if args.force else 'BAT'})...")
        audit_rows: List[dict] = []
        spread_rows: List[dict] = []

        for sym in symbols:
            if sym not in resolved:
                continue
            bsym = resolved[sym]
            meta = ASSET_UNIT_META.get(sym, {"unit_size": 1.0, "unit_lbl": "pts", "default_point": 0.01, "dec": 5})
            out_sym_name = args.nas_name if sym == "NAS100" else sym
            m1_cache_df: Optional[pd.DataFrame] = None
            spread_ref_df: Optional[pd.DataFrame] = None

            for tf in tfs:
                out_csv = os.path.join(args.out_dir, f"{out_sym_name}_{tf}.csv")
                source_tag = "MT5_Native"
                clean_stats = {"dup_dropped": 0, "ohlc_fixed": 0}
                df_clean: Optional[pd.DataFrame] = None

                # Resume: Bo qua neu file da ton tai, khong rong, va du dung luong hop le
                if (not args.force) and os.path.isfile(out_csv) and os.path.getsize(out_csv) > 1024:
                    try:
                        df_exist = pd.read_csv(out_csv)
                        if len(df_exist) >= 100 and {"time", "open", "high", "low", "close"}.issubset(df_exist.columns):
                            df_clean = df_exist
                            source_tag = "Resume_Cached"
                            print(f"    [SKIP-RESUME] {out_sym_name}_{tf}.csv ({len(df_clean):,} nen da co san)")
                    except Exception:
                        df_clean = None

                if df_clean is None:
                    t0 = time.time()
                    raw_df = fetch_mt5_rates_chunked(mt5, bsym, tf, start_utc, now_utc)
                    if raw_df is not None and len(raw_df) > 0:
                        df_clean, clean_stats = clean_and_standardize_df(
                            raw_df, tf, tz_mode, fixed_off, start_utc, now_utc, meta["dec"], already_utc=False
                        )

                    # Xu ly rieng cho M10: neu san khong ho tro hoac bi thieu nen so voi M1 -> tu resample tu M1!
                    if tf == "M10":
                        need_resample = (df_clean is None or len(df_clean) < 1000)
                        if (not need_resample) and (m1_cache_df is not None) and (len(m1_cache_df) > 10000):
                            if len(df_clean) < (len(m1_cache_df) / 10.0) * 0.75:
                                need_resample = True
                        if need_resample and (m1_cache_df is not None) and (len(m1_cache_df) > 0):
                            df_clean = resample_m10_from_m1(m1_cache_df)
                            source_tag = "Resampled_M1"
                            clean_stats = {"dup_dropped": 0, "ohlc_fixed": 0}

                    if df_clean is None:
                        df_clean = pd.DataFrame(columns=["time", "open", "high", "low", "close", "tick_volume", "spread"])
                    else:
                        df_clean.to_csv(out_csv, index=False)
                        if args.also_us100 and sym == "NAS100" and out_sym_name != "US100":
                            df_clean.to_csv(os.path.join(args.out_dir, f"US100_{tf}.csv"), index=False)

                    dt_sec = time.time() - t0
                    aud_tmp = audit_dataframe(out_sym_name, bsym, tf, df_clean, source_tag, clean_stats, total_days, sym_points[sym])
                    print(
                        f"    [{aud_tmp['status']:<6s}] {out_sym_name:<6s} {tf:<3s} | "
                        f"{aud_tmp['bars']:>7,} nen | {aud_tmp['span_days']:>5.0f} ngay ({aud_tmp['coverage_pct']:>5.1f}%) | "
                        f"{source_tag:<12s} | {dt_sec:.1f}s"
                    )
                    audit_rows.append(aud_tmp)
                else:
                    audit_rows.append(
                        audit_dataframe(out_sym_name, bsym, tf, df_clean, source_tag, clean_stats, total_days, sym_points[sym])
                    )

                if tf == "M1" and df_clean is not None and len(df_clean) > 0:
                    m1_cache_df = df_clean
                if tf in ("M5", "M15") and spread_ref_df is None and df_clean is not None and len(df_clean) > 0:
                    spread_ref_df = df_clean

            if spread_ref_df is not None:
                spread_rows.extend(compute_session_spread_stats(out_sym_name, spread_ref_df, sym_points[sym]))

        # Buoc 4: Xuat bao cao Audit HTML/CSV & nen thanh 2 goi ZIP
        print("\n[4/4] Dang xuat bao cao kiem dinh & dong goi 2 file .zip...")
        summary_csv = os.path.join(args.out_dir, "data_audit_summary.csv")
        report_html = os.path.join(args.out_dir, "data_audit_report.html")
        pd.DataFrame(audit_rows).to_csv(summary_csv, index=False, encoding="utf-8-sig")
        export_audit_html(
            report_html, audit_rows, spread_rows,
            {
                "generated_utc": now_utc.strftime("%Y-%m-%d %H:%M UTC"),
                "broker": broker_str,
                "tz_desc": tz_desc,
                "months": args.months,
                "warmup_days": args.warmup_days,
            },
        )
        light_zip, m1_zip = build_output_zips(args.out_dir, args.zip_prefix)

        ok_cnt = sum(1 for r in audit_rows if r["status"] == "OK_12M")
        bad_cnt = sum(1 for r in audit_rows if r["status"] in ("SHORT", "EMPTY"))
        print("\n=========================================================================")
        print(f"  HOAN TAT! Dat chuan >= 12 thang: {ok_cnt}/{len(audit_rows)} file (Canh bao/Thieu: {len(audit_rows)-ok_cnt})")
        print(f"  1) Goi nhe M5->D1 : {light_zip} ({os.path.getsize(light_zip)/1024/1024:.2f} MB)")
        print(f"  2) Goi M1 Full    : {m1_zip} ({os.path.getsize(m1_zip)/1024/1024:.2f} MB)")
        print(f"  3) Bao cao Audit  : {report_html}")
        if bad_cnt > 0:
            print("  [LUU Y] Co file bi cat duoi 9 thang (thuong la M1)!")
            print("          Hay vao MT5 -> Tools -> Options -> Charts -> Max bars in chart: Unlimited,")
            print("          khoi dong lai MT5, roi chay 1_CLICK_FORCE_REDOWNLOAD.bat.")
        print("=========================================================================")
    finally:
        mt5.shutdown()


if __name__ == "__main__":
    main()
