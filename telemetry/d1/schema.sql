-- ============================================================================
-- BangFx Quant Telemetry — Cloudflare D1 SQLite Schema (v1.0)
-- Zero-Cost Production Schema: Idempotent Position Upserts + Multi-Account Live
-- Metric Standard: STRICT Avg RR Only
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Registered MT5 Accounts (Prop Firm / Personal / Demo / 12M Sandbox)
CREATE TABLE IF NOT EXISTS accounts (
  account_id       TEXT PRIMARY KEY,
  alias            TEXT NOT NULL DEFAULT '',
  branch           TEXT NOT NULL DEFAULT 'PROP',        -- PROP | PERSONAL | DEMO | SANDBOX
  broker           TEXT NOT NULL DEFAULT '',
  server           TEXT NOT NULL DEFAULT '',
  currency         TEXT NOT NULL DEFAULT 'USD',
  is_demo          INTEGER NOT NULL DEFAULT 1,
  initial_balance  REAL NOT NULL DEFAULT 10000.0,
  balance          REAL NOT NULL DEFAULT 10000.0,
  equity           REAL NOT NULL DEFAULT 10000.0,
  margin           REAL NOT NULL DEFAULT 0.0,
  free_margin      REAL NOT NULL DEFAULT 10000.0,
  floating_pnl     REAL NOT NULL DEFAULT 0.0,
  daily_pnl        REAL NOT NULL DEFAULT 0.0,
  daily_dd_pct     REAL NOT NULL DEFAULT 0.0,
  max_dd_pct       REAL NOT NULL DEFAULT 0.0,
  open_count       INTEGER NOT NULL DEFAULT 0,
  last_seen_utc    TEXT NOT NULL DEFAULT '',
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- 2. Historical Account Heartbeats (Equity / Daily DD time-series, throttled 1/min)
CREATE TABLE IF NOT EXISTS account_heartbeats (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id       TEXT NOT NULL,
  balance          REAL NOT NULL,
  equity           REAL NOT NULL,
  floating_pnl     REAL NOT NULL DEFAULT 0.0,
  daily_pnl        REAL NOT NULL DEFAULT 0.0,
  daily_dd_pct     REAL NOT NULL DEFAULT 0.0,
  max_dd_pct       REAL NOT NULL DEFAULT 0.0,
  open_count       INTEGER NOT NULL DEFAULT 0,
  timestamp_utc    TEXT NOT NULL,
  FOREIGN KEY (account_id) REFERENCES accounts(account_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_heartbeats_acc_time
  ON account_heartbeats (account_id, timestamp_utc);

-- 3. Live Open Positions Snapshot (Replaced atomically on each Heartbeat)
CREATE TABLE IF NOT EXISTS open_positions (
  account_id       TEXT NOT NULL,
  position_id      TEXT NOT NULL,
  magic_number     INTEGER NOT NULL DEFAULT 0,
  symbol           TEXT NOT NULL,
  direction        TEXT NOT NULL,                       -- BUY | SELL
  volume           REAL NOT NULL DEFAULT 0.0,
  open_time_utc    TEXT NOT NULL,
  open_price       REAL NOT NULL DEFAULT 0.0,
  current_price    REAL NOT NULL DEFAULT 0.0,
  sl               REAL NOT NULL DEFAULT 0.0,
  tp               REAL NOT NULL DEFAULT 0.0,
  floating_pnl     REAL NOT NULL DEFAULT 0.0,
  swap             REAL NOT NULL DEFAULT 0.0,
  comment          TEXT NOT NULL DEFAULT '',
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (account_id, position_id),
  FOREIGN KEY (account_id) REFERENCES accounts(account_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_open_pos_magic
  ON open_positions (account_id, magic_number);

-- 4. Closed Trades Ledger (Strictly Idempotent on (account_id, position_id))
CREATE TABLE IF NOT EXISTS closed_trades (
  account_id       TEXT NOT NULL,
  position_id      TEXT NOT NULL,
  magic_number     INTEGER NOT NULL DEFAULT 0,
  symbol           TEXT NOT NULL,
  direction        TEXT NOT NULL,                       -- BUY | SELL
  volume           REAL NOT NULL DEFAULT 0.0,
  open_time_utc    TEXT NOT NULL,
  close_time_utc   TEXT NOT NULL,
  open_price       REAL NOT NULL DEFAULT 0.0,
  close_price      REAL NOT NULL DEFAULT 0.0,
  sl               REAL NOT NULL DEFAULT 0.0,
  tp               REAL NOT NULL DEFAULT 0.0,
  commission       REAL NOT NULL DEFAULT 0.0,
  swap             REAL NOT NULL DEFAULT 0.0,
  profit_money     REAL NOT NULL DEFAULT 0.0,
  net_pnl_money    REAL NOT NULL DEFAULT 0.0,
  r_multiple       REAL NOT NULL DEFAULT 0.0,
  r_source         TEXT NOT NULL DEFAULT 'IN_ORDER_SL', -- LIVE_CAPTURED | IN_ORDER_SL | BACKTEST_M1 | NONE
  risk_pct_ref     REAL NOT NULL DEFAULT 0.25,
  comment          TEXT NOT NULL DEFAULT '',
  close_reason     TEXT NOT NULL DEFAULT 'MANUAL',      -- SL | TP | TRAIL_SL | BE | PARTIAL_SL_TRAIL | MANUAL | SO
  is_sandbox       INTEGER NOT NULL DEFAULT 0,
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (account_id, position_id),
  FOREIGN KEY (account_id) REFERENCES accounts(account_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_trades_acc_close
  ON closed_trades (account_id, close_time_utc);

CREATE INDEX IF NOT EXISTS idx_trades_magic_close
  ON closed_trades (magic_number, close_time_utc);

CREATE INDEX IF NOT EXISTS idx_trades_symbol
  ON closed_trades (symbol, close_time_utc);

-- 5. Master Bot Registry (47 Audited Bots 92001-92047)
CREATE TABLE IF NOT EXISTS bot_registry (
  magic_number     INTEGER PRIMARY KEY,
  bot_id           TEXT NOT NULL,
  suite            TEXT NOT NULL,                       -- V6 | V7 | ML3 | MLP3
  tier             TEXT NOT NULL,                       -- PROP | PERSONAL
  symbol           TEXT NOT NULL,
  tf               TEXT NOT NULL,
  setup            TEXT NOT NULL,
  exit_mode        TEXT NOT NULL,
  default_risk_pct REAL NOT NULL DEFAULT 0.25,
  hold_class       TEXT NOT NULL DEFAULT 'SWING_WEEKEND', -- INTRADAY | OVERNIGHT | SWING_WEEKEND
  verdict          TEXT NOT NULL DEFAULT 'PASS',        -- PASS | PASS_WARN | FAIL_BLACKLIST
  stress15_pf      REAL NOT NULL DEFAULT 0.0,
  avg_rr_12m       REAL NOT NULL DEFAULT 0.0,
  pf_is            REAL NOT NULL DEFAULT 0.0,
  pf_oos           REAL NOT NULL DEFAULT 0.0,
  flags            TEXT NOT NULL DEFAULT ''
);
