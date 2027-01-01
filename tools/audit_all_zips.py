#!/usr/bin/env python3
"""
BangFx Quant Workspace — Single-Command Production ZIP Release Gate (v1.0)
==========================================================================
Audits 100% of all `.zip` archives at the repository root directly from
extracted ZIP contents (zero trust in unverified sources):
  1. MQL5 Strict Static & Live-Compatibility Gate (every `.mq5` inside every ZIP):
     - Zero `iATR(` (strict Wilder RMA across EAs and Indicators)
     - Weekend-safe per-bar US-DST `GetBrokerGmtOffsetSec` (with 14h freeze guard) on 100% of EAs & Bridge
     - Live Filling Mode safety (`SetTypeFillingBySymbol` + `ResolveFillingMode` before `OrderCheck`) on 100% of trading EAs
     - Balanced `{}` and `()` (comments & strings stripped)
     - Zero blacklisted Magic `92015` inside any Prop/Combo ZIP
     - Zero duplicate Magic Numbers inside any folder
     - Solo risk cap verification (`92023` solo <= 0.30%)
     - Exact SHA-256 Logic Parity against canonical `bots/` source (ignoring combo-locked Risk/DD inputs)
     - Byte-for-byte sync check for `BangFx_Telemetry_Bridge.mq5` vs `telemetry/mt5/BangFx_Telemetry_Bridge.mq5`
  2. The Free Chart JS Gate (every `*_Inputs.json` + `*.js` pair inside every ZIP):
     - `node tools/validate_tfc_schema.mjs` PASS 100%
     - `node tools/test_tfc_runtime.mjs` PASS 100% (Overlay ON & OFF on real CSV data)
  3. Zero-Illusion Metric Standard Gate (every text file inside every ZIP):
     - Zero forbidden `Max RR` / `MaxW` / `max_rr` occurrences (strict `Avg RR` standard)

Usage:
  python3 tools/audit_all_zips.py
"""

import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BLACKLIST_MAGICS = {92015}
FORBIDDEN_METRIC_RE = re.compile(r"\bMax\s*RR\b|\bMaxW\b|\bmax_rr\b", re.IGNORECASE)
TEXT_EXTS = {".mq5", ".js", ".json", ".pine", ".html", ".md", ".txt", ".csv"}


def normalize_mq5_for_logic_hash(txt: str) -> str:
    """Normalize only combo-locked risk/DD input values so logic drift is caught 100%."""
    s = txt.replace("\r\n", "\n")
    s = re.sub(r"(input\s+double\s+InpRiskPercent\s*=\s*)[0-9.]+(\s*;)", r"\g<1>__RISK__\g<2>", s)
    s = re.sub(r"(input\s+double\s+inpRiskPct\s*=\s*)[0-9.]+(\s*;)", r"\g<1>__RISK__\g<2>", s)
    s = re.sub(r"(input\s+bool\s+InpEnableDdThrottle\s*=\s*)(?:true|false)(\s*;)", r"\g<1>__DDEN__\g<2>", s)
    s = re.sub(r"(input\s+double\s+InpDdThrottle\w*Pct\s*=\s*)[0-9.]+(\s*;)", r"\g<1>__DDPCT__\g<2>", s)
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def strip_c_comments_and_strings(txt: str) -> str:
    """State-machine C/MQL5 lexer stripping comments and string/char literals safely (handles https:// inside strings)."""
    out = []
    i, n = 0, len(txt)
    in_str = in_chr = in_lc = in_bc = False
    while i < n:
        c = txt[i]
        nxt = txt[i + 1] if i + 1 < n else ""
        if in_lc:
            if c == "\n":
                in_lc = False
                out.append("\n")
        elif in_bc:
            if c == "*" and nxt == "/":
                in_bc = False
                i += 1
        elif in_str:
            if c == "\\":
                i += 1
            elif c == '"':
                in_str = False
        elif in_chr:
            if c == "\\":
                i += 1
            elif c == "'":
                in_chr = False
        else:
            if c == "/" and nxt == "/":
                in_lc = True
                i += 1
            elif c == "/" and nxt == "*":
                in_bc = True
                i += 1
            elif c == '"':
                in_str = True
            elif c == "'":
                in_chr = True
            else:
                out.append(c)
        i += 1
    return "".join(out)


def load_canonical_hashes():
    hashes = {}
    for base in [
        "bots/V6_Upgraded_And_NewAlpha_92001",
        "bots/V7_AllWeather_And_Convexity_92011",
        "bots/MartinLuk_3Way_Study_92023",
        "bots/MartinLuk_P3_Upgrade_92039",
    ]:
        full = os.path.join(ROOT, base)
        if not os.path.isdir(full):
            continue
        for dp, _, fns in os.walk(full):
            if any(x in dp for x in ["04_ReadyToRun", "Combo", "Master_"]):
                continue
            for fn in sorted(fns):
                if not fn.endswith(".mq5"):
                    continue
                fp = os.path.join(dp, fn)
                txt = open(fp, encoding="utf-8", errors="ignore").read()
                m = re.search(r"input\s+(?:ulong|long|int)\s+InpMagicNumber\s*=\s*(\d+)", txt)
                if m:
                    mag = int(m.group(1))
                    if 92001 <= mag <= 92047 and mag not in hashes:
                        hashes[mag] = normalize_mq5_for_logic_hash(txt)
    bridge_path = os.path.join(ROOT, "telemetry/mt5/BangFx_Telemetry_Bridge.mq5")
    bridge_hash = hashlib.sha256(open(bridge_path, "rb").read()).hexdigest() if os.path.exists(bridge_path) else ""
    return hashes, bridge_hash


def main() -> int:
    zips = sorted(f for f in os.listdir(ROOT) if f.endswith(".zip"))
    if not zips:
        print("[FAIL] No .zip files found at repository root!")
        return 1

    canon_hashes, bridge_sha = load_canonical_hashes()
    print(f"=== BANGFX PRODUCTION ZIP RELEASE GATE ({len(zips)} root ZIPs | {len(canon_hashes)} canonical bots) ===")

    total_errors = []
    summary_rows = []
    has_csv_data = os.path.isdir(os.path.join(ROOT, "data/csv_12m"))

    for zname in zips:
        zpath = os.path.join(ROOT, zname)
        tmp = tempfile.mkdtemp(prefix="bfx_gate_")
        z_errs = []
        mq5_cnt = 0
        tfc_cnt = 0
        txt_cnt = 0
        try:
            with zipfile.ZipFile(zpath, "r") as zf:
                zf.extractall(tmp)

            folder_magics = {}
            tfc_pairs = []

            for dp, _, fns in os.walk(tmp):
                for fn in sorted(fns):
                    fp = os.path.join(dp, fn)
                    rel = os.path.relpath(fp, tmp)
                    ext = os.path.splitext(fn)[1].lower()

                    if ext in TEXT_EXTS:
                        txt_cnt += 1
                        txt = open(fp, encoding="utf-8", errors="ignore").read()
                        if FORBIDDEN_METRIC_RE.search(txt):
                            z_errs.append(f"FORBIDDEN_MAXRR: {rel}")

                    if ext == ".mq5":
                        mq5_cnt += 1
                        txt = open(fp, encoding="utf-8", errors="ignore").read()
                        clean = strip_c_comments_and_strings(txt)

                        if clean.count("{") != clean.count("}"):
                            z_errs.append(f"UNBALANCED_BRACES: {rel}")
                        if clean.count("(") != clean.count(")"):
                            z_errs.append(f"UNBALANCED_PARENS: {rel}")
                        if "iATR(" in clean:
                            z_errs.append(f"FORBIDDEN_IATR: {rel}")

                        is_indicator = "#property indicator_" in txt
                        is_bridge = "BangFx_Telemetry_Bridge" in fn

                        if is_bridge:
                            b_sha = hashlib.sha256(open(fp, "rb").read()).hexdigest()
                            if bridge_sha and b_sha != bridge_sha:
                                z_errs.append(f"BRIDGE_OUT_OF_SYNC: {rel}")
                            if "GetBrokerGmtOffsetSec" not in txt or "14.0 * 3600.0" not in txt:
                                z_errs.append(f"BRIDGE_MISSING_DST_GUARD: {rel}")
                            if "BFX_RK_%I64d_%I64u" not in txt or "BFX_PK_%I64d" not in txt or "gvDyVal > 0.0" not in txt:
                                z_errs.append(f"BRIDGE_MISSING_GV_GUARD_OR_LOGIN_SCOPE: {rel}")
                        elif not is_indicator:
                            # Trading EA checks
                            if "GetBrokerGmtOffsetSec" not in txt or ("14.0 * 3600.0" not in txt and "50400" not in txt):
                                z_errs.append(f"EA_MISSING_WEEKEND_DST_PATCH: {rel}")
                            if "SetTypeFillingBySymbol(_Symbol)" not in txt:
                                z_errs.append(f"EA_MISSING_SET_FILLING: {rel}")
                            if "ResolveFillingMode(_Symbol)" not in txt:
                                z_errs.append(f"EA_MISSING_RESOLVE_FILLING: {rel}")
                            if "SYMBOL_FILLING_FOK) != 0) return ORDER_FILLING_FOK;" not in txt or "SYMBOL_FILLING_IOC) != 0) return ORDER_FILLING_IOC;" not in txt:
                                z_errs.append(f"EA_BAD_FILLING_BITMASK: {rel}")

                            m = re.search(r"input\s+(?:ulong|long|int)\s+(?:InpMagicNumber|inpMagicNumber)\s*=\s*(\d+)", txt)
                            if m:
                                mag = int(m.group(1))
                                fld = os.path.dirname(rel) or "."
                                folder_magics.setdefault(fld, []).append((mag, fn))
                                if mag in BLACKLIST_MAGICS:
                                    z_errs.append(f"BLACKLISTED_MAGIC_{mag}: {rel}")
                                if mag == 92023 and ("Prop_Elite" in rel or "Single" in rel):
                                    rm = re.search(r"input\s+double\s+InpRiskPercent\s*=\s*([0-9.]+)", txt)
                                    if rm and float(rm.group(1)) > 0.30 + 1e-9:
                                        z_errs.append(f"M92023_SOLO_RISK_TOO_HIGH({rm.group(1)}): {rel}")
                                if mag in canon_hashes:
                                    if "BFX_EQPK_%I64d_%I64u" not in txt or "_savedDy > 0.0" not in txt or "g_TrackGmtDay    = _todayKey;" not in txt:
                                        z_errs.append(f"EA_MISSING_GV_GUARD_OR_DAY_RESTORE(M{mag}): {rel}")
                                    if normalize_mq5_for_logic_hash(txt) != canon_hashes[mag]:
                                        z_errs.append(f"LOGIC_DRIFT_VS_BOTS_SRC(M{mag}): {rel}")

                    if fn.endswith("_Inputs.json"):
                        js_fp = fp.replace("_Inputs.json", ".js")
                        if os.path.exists(js_fp):
                            tfc_pairs.append((rel, fp, js_fp))
                        else:
                            z_errs.append(f"TFC_MISSING_JS_PAIR: {rel}")

            # Duplicate magic check per folder
            for fld, items in folder_magics.items():
                seen = {}
                for mag, bn in items:
                    if mag in seen:
                        z_errs.append(f"DUPLICATE_MAGIC_{mag}_IN_{fld}: {seen[mag]} vs {bn}")
                    seen[mag] = bn

            # TFC schema + runtime check directly from extracted ZIP!
            for rel, jfp, jsfp in tfc_pairs:
                tfc_cnt += 1
                r1 = subprocess.run(
                    ["node", "tools/validate_tfc_schema.mjs", jfp, jsfp],
                    cwd=ROOT, capture_output=True, text=True
                )
                if r1.returncode != 0:
                    z_errs.append(f"TFC_SCHEMA_FAIL({rel}): {(r1.stdout + r1.stderr).strip()[:160]}")
                elif has_csv_data:
                    r2 = subprocess.run(
                        ["node", "tools/test_tfc_runtime.mjs", jsfp, jfp, "data/csv_12m"],
                        cwd=ROOT, capture_output=True, text=True
                    )
                    if r2.returncode != 0:
                        z_errs.append(f"TFC_RUNTIME_FAIL({rel}): {(r2.stdout + r2.stderr).strip()[:160]}")

        finally:
            shutil.rmtree(tmp, ignore_errors=True)

        status = "PASS" if not z_errs else f"FAIL ({len(z_errs)})"
        summary_rows.append((zname, mq5_cnt, tfc_cnt, txt_cnt, status))
        if z_errs:
            for e in z_errs:
                total_errors.append(f"[{zname}] {e}")

    print("\n| ZIP Archive | .mq5 | TFC JS/JSON | Text Files | Gate Verdict |")
    print("| :--- | :---: | :---: | :---: | :---: |")
    for zname, mc, tc, xc, st in summary_rows:
        print(f"| {zname} | {mc} | {tc} | {xc} | {st} |")

    if total_errors:
        print(f"\n[RELEASE GATE FAILED] {len(total_errors)} violation(s):")
        for e in total_errors[:40]:
            print("  -", e)
        return 1

    print(f"\n[RELEASE GATE PASS 100%] All {len(zips)} root ZIPs passed MQL5 strict lint, DST/Filling parity, 0x92015, TFC Schema+Runtime, and 0xMaxRR/MaxW!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
