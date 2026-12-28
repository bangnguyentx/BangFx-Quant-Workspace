#!/usr/bin/env python3
"""
Build Real 12M Seed for Cloudflare D1 SQLite & Liquid Glass Frontend Sandbox.
Reads 100% genuine M1-Exact 12M TradeLogs (47 bots, 92001-92047) and audited metadata.
Zero synthetic data. Strict Avg RR metric standard (Zero Max RR / MaxW).
"""
import csv
import json
import pathlib
import re
from datetime import datetime, timezone

ROOT = pathlib.Path(__file__).resolve().parents[2]
AUDIT_JSON = pathlib.Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "267e230a-e70a-4ddf-9901-7f5d1b43a7d0/scratch/redteam_47bots_audit.json"
)
OUT_SQL = ROOT / "telemetry" / "d1" / "seed_12m_47bots.sql"
OUT_JSON = ROOT / "telemetry" / "web" / "public" / "data" / "seed_12m_bundle.json"

PRESET_COMBOS = [
    {
        "id": "C9_B_FLAGSHIP_22",
        "name": "C9-B Flagship Clean (22 Bot)",
        "tag": "PROP SWING #1",
        "branch": "PROP",
        "defaultRisk": 0.12,
        "note": "C8 Clean (thay 92015 bằng 92013) + 3 vệ tinh P3 (92039, 92040, 92043). Bắt buộc TK Swing + Swap-Free.",
        "magics": [
            92001, 92002, 92003, 92004, 92005, 92006, 92007, 92008, 92009, 92010,
            92012, 92013, 92017, 92019, 92020, 92022,
            92029, 92033, 92034,
            92039, 92040, 92043,
        ],
    },
    {
        "id": "C9_A_CLEAN_19",
        "name": "C9-A Clean (19 Bot)",
        "tag": "PROP SWING",
        "branch": "PROP",
        "defaultRisk": 0.14,
        "note": "C6 Clean (16 bot, đã thay 92015 bằng 92013) + 3 vệ tinh P3 (92039, 92040, 92043).",
        "magics": [
            92001, 92002, 92003, 92004, 92005, 92006, 92007, 92008, 92009, 92010,
            92012, 92013, 92017, 92019, 92020, 92022,
            92039, 92040, 92043,
        ],
    },
    {
        "id": "C8_CLEAN_19",
        "name": "C8 Ultimate Clean (19 Bot)",
        "tag": "PROP SWING",
        "branch": "PROP",
        "defaultRisk": 0.14,
        "note": "C6 Clean (16 bot) + 3 Martin Luk Low-Corr (92029, 92033, 92034).",
        "magics": [
            92001, 92002, 92003, 92004, 92005, 92006, 92007, 92008, 92009, 92010,
            92012, 92013, 92017, 92019, 92020, 92022,
            92029, 92033, 92034,
        ],
    },
    {
        "id": "C6_CLEAN_16",
        "name": "C6 Ultimate Clean (16 Bot)",
        "tag": "PROP CORE",
        "branch": "PROP",
        "defaultRisk": 0.16,
        "note": "V6 (92001-92010) + 6 vệ tinh V7 sạch (đã thay 92015 Blacklist bằng 92013).",
        "magics": [
            92001, 92002, 92003, 92004, 92005, 92006, 92007, 92008, 92009, 92010,
            92012, 92013, 92017, 92019, 92020, 92022,
        ],
    },
    {
        "id": "P3_PROP_ELITE_6",
        "name": "Martin Luk P3 Prop (6 Bot)",
        "tag": "P3 PROP",
        "branch": "PROP",
        "defaultRisk": 0.16,
        "note": "6 bot Stage-2 VCP + Qullamaggie Flag + Pyramid 2X chuẩn Quỹ (92039-92044).",
        "magics": [92039, 92040, 92041, 92042, 92043, 92044],
    },
    {
        "id": "P3_PERSONAL_9",
        "name": "Martin Luk P3 Personal (9 Bot)",
        "tag": "PERSONAL GROWTH",
        "branch": "PERSONAL",
        "defaultRisk": 0.22,
        "note": "Trọn 9 bot P3 (92039-92047) dành riêng TK Cá Nhân tăng trưởng mạnh.",
        "magics": [92039, 92040, 92041, 92042, 92043, 92044, 92045, 92046, 92047],
    },
    {
        "id": "MASTER_9_ML_PROP",
        "name": "Master 9 Martin Luk 3-Way",
        "tag": "ML3 PROP",
        "branch": "PROP",
        "defaultRisk": 0.18,
        "note": "9 bot Prop Martin Luk 3-Way (92023-25, 92029-34). Lưu ý 92023 hạ solo risk <= 0.30%.",
        "magics": [92023, 92024, 92025, 92029, 92030, 92031, 92032, 92033, 92034],
    },
    {
        "id": "V6_SUPER_10",
        "name": "V6 Super 10 FastPass",
        "tag": "V6 PROP",
        "branch": "PROP",
        "defaultRisk": 0.30,
        "note": "10 bot V6 Zero-Leak (92001-92010), 100% PASS Red-Team.",
        "magics": [92001, 92002, 92003, 92004, 92005, 92006, 92007, 92008, 92009, 92010],
    },
    {
        "id": "V7_ALLWEATHER_5",
        "name": "V7 All-Weather Clean (5 Bot)",
        "tag": "V7 SMOOTH",
        "branch": "PROP",
        "defaultRisk": 0.20,
        "note": "5 bot Nhánh A V7 (92011-92014, 92016) đã loại 92015 Blacklist.",
        "magics": [92011, 92012, 92013, 92014, 92016],
    },
    {
        "id": "INTRADAY_CLEAN_6",
        "name": "Thuần Intraday (6 Bot — Không Qua Tuần)",
        "tag": "STANDARD PROP",
        "branch": "PROP",
        "defaultRisk": 0.25,
        "note": "Chỉ gồm 6 bot đóng trong ngày (0-4% qua tuần) phù hợp TK Quỹ Standard cấm giữ cuối tuần.",
        "magics": [92006, 92008, 92011, 92016, 92020, 92034],
    },
]


def parse_utc(ts_str: str) -> datetime:
    s = ts_str.strip().replace(".", "-")
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M:%SZ"):
        try:
            return datetime.strptime(s, fmt).replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    raise ValueError(f"Unrecognized timestamp: {ts_str}")


def sql_str(val: str) -> str:
    return "'" + str(val).replace("'", "''") + "'"


def main():
    audit = json.loads(AUDIT_JSON.read_text(encoding="utf-8"))
    bots_dict = audit["bots"]

    bots_meta = []
    compact_trades = []
    sql_lines = [
        "-- ===========================================================================",
        "-- BangFx 12M Real M1-Exact Seed (47 Bots: 92001-92047 | Vantage Pure UTC)",
        "-- Generated strictly from audited TradeLog_12M.csv files. Zero synthetic data.",
        "-- ===========================================================================",
        "",
        "INSERT OR REPLACE INTO accounts (",
        "  account_id, alias, branch, broker, server, currency, is_demo,",
        "  initial_balance, balance, equity, margin, free_margin,",
        "  floating_pnl, daily_pnl, daily_dd_pct, max_dd_pct, open_count, last_seen_utc",
        ") VALUES (",
        "  'SANDBOX_12M_VANTAGE', '12M Audited Sandbox (47 Bots)', 'SANDBOX',",
        "  'Vantage Markets', 'Vantage-UTC-12M', 'USD', 1,",
        "  10000.0, 10000.0, 10000.0, 0.0, 10000.0, 0.0, 0.0, 0.0, 0.0, 0, '2026-12-07T23:59:00Z'",
        ");",
        "",
    ]

    reason_vocab = {}
    reason_list = []

    def get_reason_idx(r: str) -> int:
        r = r.strip() or "MANUAL"
        if r not in reason_vocab:
            reason_vocab[r] = len(reason_list)
            reason_list.append(r)
        return reason_vocab[r]

    for magic_str in sorted(bots_dict.keys(), key=int):
        b = bots_dict[magic_str]
        magic = int(b["magic"])
        tl = b["tl"]
        flags_str = "; ".join(b.get("flags", []))
        verdict = b["verdict"]
        if verdict == "FAIL":
            verdict = "FAIL_BLACKLIST"

        # Recommended default risk (cap 92023 at 0.30% per Red-Team recommendation)
        def_risk = float(tl["risk_pct"])
        if magic == 92023 and def_risk > 0.30:
            def_risk = 0.30

        meta = {
            "magic": magic,
            "botId": b["bot_id"],
            "suite": b["suite"],
            "tier": b["tier"],
            "symbol": b["symbol"],
            "tf": b["tf"],
            "setup": b["setup"],
            "exit": b["exit"],
            "defaultRisk": round(def_risk, 3),
            "holdClass": tl["hold_class"],
            "pctWeekend": round(float(tl["pct_weekend"]), 1),
            "medHoldH": round(float(tl["med_hold_h"]), 1),
            "verdict": verdict,
            "flags": b.get("flags", []),
            "stress15Pf": round(float(b.get("stress15_pf", 0.0)), 2),
            "frag15Pf": round(float(b.get("frag15_min_pf", 0.0)), 2),
            "pfIs": round(float(tl["pf_is"]), 2),
            "pfOos": round(float(tl["pf_oos"]), 2),
            "pfEx2": round(float(tl["pf_ex2"]), 2),
            "pfOosEx1": round(float(tl["pf_oos_ex1"]), 2),
            "mcRuin": round(float(tl["mc_ruin"]), 2),
            "avgRr": round(float(tl["avg_rr"]), 2),
        }
        bots_meta.append(meta)

        sql_lines.append(
            f"INSERT OR REPLACE INTO bot_registry "
            f"(magic_number, bot_id, suite, tier, symbol, tf, setup, exit_mode, default_risk_pct, hold_class, verdict, stress15_pf, avg_rr_12m, pf_is, pf_oos, flags) VALUES ("
            f"{magic}, {sql_str(b['bot_id'])}, {sql_str(b['suite'])}, {sql_str(b['tier'])}, "
            f"{sql_str(b['symbol'])}, {sql_str(b['tf'])}, {sql_str(b['setup'])}, {sql_str(b['exit'])}, "
            f"{def_risk:.3f}, {sql_str(tl['hold_class'])}, {sql_str(verdict)}, "
            f"{float(b.get('stress15_pf', 0.0)):.2f}, {float(tl['avg_rr']):.2f}, "
            f"{float(tl['pf_is']):.2f}, {float(tl['pf_oos']):.2f}, {sql_str(flags_str)});"
        )

        # Read real CSV trades
        csv_path = ROOT / tl["csv_rel"]
        with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                seq = row.get("TradeSeq", "0").strip()
                open_dt = parse_utc(row["EntryTimeUTC"])
                close_dt = parse_utc(row["ExitTimeUTC"])
                open_iso = open_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
                close_iso = close_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
                open_ts = int(open_dt.timestamp())
                close_ts = int(close_dt.timestamp())

                dir_str = row["Dir"].strip().upper()
                dir_int = 1 if dir_str == "BUY" else -1
                fill_px = round(float(row.get("FillPrice", 0) or 0), 5)
                exit_px = round(float(row.get("ExitPrice", 0) or 0), 5)
                sl_px = round(float(row.get("OrigSL", 0) or 0), 5)
                tp_px = round(float(row.get("TP", 0) or 0), 5)
                pnl_r = round(float(row.get("PnL_R", 0) or 0), 4)
                risk_ref = round(float(row.get("RiskPct", def_risk) or def_risk), 3)
                reason = (row.get("ExitReason") or "MANUAL").strip()
                period = (row.get("Period_IS_OOS") or "OOS_6M").strip()
                is_oos = 1 if "OOS" in period.upper() else 0

                # Compact array: [magic, seq, openTs, closeTs, dirInt, pnlR, fillPx, exitPx, slPx, tpPx, reasonIdx, isOos]
                compact_trades.append([
                    magic,
                    int(seq) if seq.isdigit() else 0,
                    open_ts,
                    close_ts,
                    dir_int,
                    pnl_r,
                    fill_px,
                    exit_px,
                    sl_px,
                    tp_px,
                    get_reason_idx(reason),
                    is_oos,
                ])

                # Reference $10,000 balance linear PnL for D1 closed_trades row
                net_usd = round(10000.0 * (def_risk / 100.0) * pnl_r, 2)
                pos_id = f"SIM_{magic}_{seq}"
                sql_lines.append(
                    f"INSERT OR REPLACE INTO closed_trades "
                    f"(account_id, position_id, magic_number, symbol, direction, volume, open_time_utc, close_time_utc, "
                    f"open_price, close_price, sl, tp, commission, swap, profit_money, net_pnl_money, r_multiple, r_source, risk_pct_ref, comment, close_reason, is_sandbox) VALUES ("
                    f"'SANDBOX_12M_VANTAGE', {sql_str(pos_id)}, {magic}, {sql_str(b['symbol'])}, {sql_str(dir_str)}, 0.10, "
                    f"{sql_str(open_iso)}, {sql_str(close_iso)}, {fill_px:.5f}, {exit_px:.5f}, {sl_px:.5f}, {tp_px:.5f}, "
                    f"0.0, 0.0, {net_usd:.2f}, {net_usd:.2f}, {pnl_r:.4f}, 'BACKTEST_M1', {def_risk:.3f}, "
                    f"{sql_str(b['bot_id'])}, {sql_str(reason)}, 1);"
                )

    # Sort trades chronologically by closeTs for O(n) single-pass analytics on frontend
    compact_trades.sort(key=lambda x: (x[3], x[2], x[0]))

    bundle = {
        "schemaVersion": "1.0.0",
        "generatedUtc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "Vantage Markets Pure UTC M1-Exact 12M (Warmup 30d excluded, IS 12/2025-06/2026, OOS 06/2026-12/2026)",
        "metricStandard": "AVG_RR_ONLY",
        "initialBalance": 10000,
        "oosSplitTs": int(datetime(2026, 6, 7, 0, 0, tzinfo=timezone.utc).timestamp()),
        "reasons": reason_list,
        "bots": bots_meta,
        "presets": PRESET_COMBOS,
        "tradeFields": ["magic", "seq", "openTs", "closeTs", "dir", "pnlR", "openPx", "closePx", "sl", "tp", "reasonIdx", "isOos"],
        "trades": compact_trades,
    }

    OUT_SQL.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)

    sql_text = "\n".join(sql_lines) + "\n"
    json_text = json.dumps(bundle, ensure_ascii=False, separators=(",", ":"))

    # Strict Zero Max RR / MaxW check
    assert not re.search(r"\bMax\s*RR\b|\bMaxW\b", json_text, re.I), "Found forbidden Max RR / MaxW in JSON!"
    assert not re.search(r"\bMax\s*RR\b|\bMaxW\b", sql_text, re.I), "Found forbidden Max RR / MaxW in SQL!"

    OUT_SQL.write_text(sql_text, encoding="utf-8")
    OUT_JSON.write_text(json_text, encoding="utf-8")

    print(f"[SEED BUILD PASS 100%]")
    print(f"  Bots metadata : {len(bots_meta)} (92001..92047)")
    print(f"  Preset combos : {len(PRESET_COMBOS)}")
    print(f"  Real trades   : {len(compact_trades)}")
    print(f"  D1 SQL file   : {OUT_SQL} ({len(sql_text)/1024:.1f} KB)")
    print(f"  Web JSON file : {OUT_JSON} ({len(json_text)/1024:.1f} KB)")


if __name__ == "__main__":
    main()
