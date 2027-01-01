/**
 * Smoke test for BangFx Telemetry Worker (zero external deps, runs on Node 22+)
 * Verifies:
 *  - GET /api/health
 *  - 401 rejection on unauthenticated /api/ingest/*
 *  - POST /api/ingest/heartbeat + atomic open_positions replacement
 *  - POST /api/ingest/trades idempotent upsert (duplicate position_id does NOT duplicate rows)
 *  - GET /api/accounts, /api/positions, /api/trades (strict avg_rr, ZERO max_rr)
 */
import assert from "node:assert/strict";
import worker from "../src/index.js";

function createMockD1() {
  const accounts = new Map();
  const heartbeats = [];
  const openPositions = new Map(); // key: `${acc}|${pos}`
  const closedTrades = new Map();  // key: `${acc}|${pos}`
  const registry = [
    { magic_number: 92039, bot_id: "P3_PROP_01", suite: "MLP3", tier: "PROP", symbol: "XAUUSD", tf: "M5", setup: "P3_M2_Qulla_Staircase_Flag", exit_mode: "PYRAMID_2X_D1EMA9", default_risk_pct: 0.30, hold_class: "SWING_WEEKEND", verdict: "PASS", stress15_pf: 4.97, avg_rr_12m: 4.90, pf_is: 5.5, pf_oos: 4.9, flags: "" },
  ];

  function makeStmt(sql, params = []) {
    return {
      sql,
      params,
      bind(...args) {
        return makeStmt(sql, args);
      },
      async first() {
        if (sql.includes("FROM account_heartbeats")) {
          const acc = params[0];
          const rows = heartbeats.filter((h) => h.account_id === acc);
          return rows.length ? rows[rows.length - 1] : null;
        }
        return null;
      },
      async all() {
        if (sql.includes("FROM accounts")) {
          const list = Array.from(accounts.values()).map((a) => {
            const cts = Array.from(closedTrades.values()).filter((t) => t.account_id === a.account_id);
            return {
              ...a,
              closed_count: cts.length,
              total_closed_pnl: cts.reduce((s, x) => s + x.net_pnl_money, 0),
            };
          });
          return { results: list };
        }
        if (sql.includes("FROM bot_registry")) {
          return { results: registry };
        }
        if (sql.includes("FROM open_positions")) {
          let rows = Array.from(openPositions.values());
          if (sql.includes("WHERE account_id = ?")) rows = rows.filter((p) => p.account_id === params[0]);
          return { results: rows };
        }
        if (sql.includes("FROM closed_trades")) {
          let rows = Array.from(closedTrades.values());
          if (sql.includes("ct.account_id = ?")) rows = rows.filter((r) => r.account_id === params[0]);
          rows = rows.map((r) => {
            const br = registry.find((b) => b.magic_number === r.magic_number) || {};
            return { ...r, bot_id: br.bot_id || "", suite: br.suite || "", tier: br.tier || "" };
          });
          rows.sort((a, b) => a.close_time_utc.localeCompare(b.close_time_utc));
          return { results: rows };
        }
        return { results: [] };
      },
      runSync() {
        if (sql.includes("INSERT INTO accounts")) {
          const [account_id, alias, branch, broker, server, currency, is_demo, initial_balance, balance, equity, margin, free_margin, floating_pnl, daily_pnl, daily_dd_pct, max_dd_pct, open_count, last_seen_utc, updated_at] = params;
          const prev = accounts.get(account_id);
          accounts.set(account_id, {
            account_id, alias, branch, broker, server, currency, is_demo,
            initial_balance: prev ? prev.initial_balance : initial_balance,
            balance, equity, margin, free_margin, floating_pnl, daily_pnl, daily_dd_pct,
            max_dd_pct: prev ? Math.max(prev.max_dd_pct, max_dd_pct) : max_dd_pct,
            open_count, last_seen_utc, updated_at,
          });
        } else if (sql.includes("INSERT OR IGNORE INTO accounts")) {
          const [account_id, alias, last_seen_utc] = params;
          if (!accounts.has(account_id)) {
            accounts.set(account_id, { account_id, alias, branch: "PROP", balance: 10000, equity: 10000, last_seen_utc });
          }
        } else if (sql.includes("INSERT INTO account_heartbeats")) {
          const [account_id, balance, equity, floating_pnl, daily_pnl, daily_dd_pct, max_dd_pct, open_count, timestamp_utc] = params;
          heartbeats.push({ account_id, balance, equity, floating_pnl, daily_pnl, daily_dd_pct, max_dd_pct, open_count, timestamp_utc });
        } else if (sql.includes("DELETE FROM open_positions")) {
          const acc = params[0];
          for (const k of Array.from(openPositions.keys())) {
            if (k.startsWith(acc + "|")) openPositions.delete(k);
          }
        } else if (sql.includes("INSERT INTO open_positions")) {
          const [account_id, position_id, magic_number, symbol, direction, volume, open_time_utc, open_price, current_price, sl, tp, floating_pnl, swap, comment, updated_at] = params;
          openPositions.set(`${account_id}|${position_id}`, {
            account_id, position_id, magic_number, symbol, direction, volume, open_time_utc, open_price, current_price, sl, tp, floating_pnl, swap, comment, updated_at,
          });
        } else if (sql.includes("INSERT INTO closed_trades")) {
          const [account_id, position_id, magic_number, symbol, direction, volume, open_time_utc, close_time_utc, open_price, close_price, sl, tp, commission, swap, profit_money, net_pnl_money, r_multiple, r_source, risk_pct_ref, comment, close_reason, updated_at] = params;
          closedTrades.set(`${account_id}|${position_id}`, {
            account_id, position_id, magic_number, symbol, direction, volume, open_time_utc, close_time_utc, open_price, close_price, sl, tp, commission, swap, profit_money, net_pnl_money, r_multiple, r_source, risk_pct_ref, comment, close_reason, updated_at,
          });
        }
      },
    };
  }

  return {
    prepare(sql) {
      return makeStmt(sql);
    },
    async batch(stmts) {
      for (const s of stmts) s.runSync();
      return stmts.map(() => ({ success: true }));
    },
  };
}

const env = {
  DB: createMockD1(),
  INGEST_API_KEY: "test_secret_key_123456",
  ALLOWED_ORIGIN: "*",
  REQUIRE_READ_AUTH: "false",
};

async function call(path, opts = {}) {
  const req = new Request(`https://worker.test${path}`, opts);
  const res = await worker.fetch(req, env);
  const body = res.status === 204 ? null : await res.json();
  return { status: res.status, body };
}

// 1. Health
const h = await call("/api/health");
assert.equal(h.status, 200);
assert.equal(h.body.ok, true);
assert.equal(h.body.metric_standard, "AVG_RR_ONLY");

// 2. Reject unauthenticated ingest
const unauth = await call("/api/ingest/heartbeat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ account_id: "MT5_1" }),
});
assert.equal(unauth.status, 401);

// 3. Authorized heartbeat with 1 open position
const hb = await call("/api/ingest/heartbeat", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-API-Key": env.INGEST_API_KEY },
  body: JSON.stringify({
    account_id: "MT5_1001",
    alias: "FTMO 100K Swing",
    branch: "PROP",
    broker: "Vantage",
    server: "Vantage-Live",
    currency: "USD",
    is_demo: false,
    balance: 100500,
    equity: 100820,
    floating_pnl: 320,
    daily_pnl: 820,
    daily_dd_pct: 0,
    max_dd_pct: 1.25,
    timestamp_utc: "2026-12-28T10:15:00Z",
    open_positions: [{
      position_id: "POS_99",
      magic_number: 92039,
      symbol: "XAUUSD",
      direction: "BUY",
      volume: 0.4,
      open_time_utc: "2026-12-28T09:00:00Z",
      open_price: 4310.5,
      current_price: 4318.5,
      sl: 4302.0,
      tp: 4360.0,
      floating_pnl: 320.0,
      swap: 0,
      comment: "P3_PROP_01",
    }],
  }),
});
assert.equal(hb.status, 200);
assert.equal(hb.body.open_positions_synced, 1);

// 4. Ingest 2 closed trades TWICE -> idempotent count must stay 2!
const tradeBatch = {
  account_id: "MT5_1001",
  trades: [
    { position_id: "P1", magic_number: 92039, symbol: "XAUUSD", direction: "BUY", volume: 0.3, open_time_utc: "2026-12-20T08:00:00Z", close_time_utc: "2026-12-20T15:00:00Z", open_price: 4280, close_price: 4312, sl: 4270, tp: 4350, commission: -2.1, swap: 0, profit_money: 960, net_pnl_money: 957.9, r_multiple: 3.19, r_source: "LIVE_CAPTURED", close_reason: "TRAIL_SL" },
    { position_id: "P2", magic_number: 92039, symbol: "XAUUSD", direction: "BUY", volume: 0.3, open_time_utc: "2026-12-21T08:00:00Z", close_time_utc: "2026-12-21T10:00:00Z", open_price: 4300, close_price: 4290, sl: 4290, tp: 4370, commission: -2.1, swap: 0, profit_money: -300, net_pnl_money: -302.1, r_multiple: -1.01, r_source: "LIVE_CAPTURED", close_reason: "SL" },
  ],
};
const t1 = await call("/api/ingest/trades", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.INGEST_API_KEY}` }, body: JSON.stringify(tradeBatch) });
const t2 = await call("/api/ingest/trades", { method: "POST", headers: { "Content-Type": "application/json", "X-API-Key": env.INGEST_API_KEY }, body: JSON.stringify(tradeBatch) });
assert.equal(t1.status, 200);
assert.equal(t2.status, 200);

// 5. Query trades & verify idempotency + strict avg_rr (NO max_rr!)
const q = await call("/api/trades?account_id=MT5_1001");
assert.equal(q.status, 200);
assert.equal(q.body.count, 2);
assert.equal("max_rr" in q.body.summary, false);
assert.ok(q.body.summary.avg_rr > 3.0);

const accs = await call("/api/accounts");
assert.equal(accs.body.accounts.length, 1);
assert.equal(accs.body.accounts[0].closed_count, 2);

const pos = await call("/api/positions?account_id=MT5_1001");
assert.equal(pos.body.positions.length, 1);

// 6. Verify broker symbol suffix normalization (XAUUSDm -> XAUUSD, US100.cash -> NAS100) + double-slash tolerance
const hb2 = await call("//api/ingest/heartbeat", {
  method: "POST",
  headers: { "Content-Type": "application/json", "X-API-Key": env.INGEST_API_KEY },
  body: JSON.stringify({
    account_id: "MT5_1001",
    balance: 100500,
    equity: 100500,
    open_positions: [{
      position_id: "POS_SFX",
      magic_number: 92040,
      symbol: "US100.cash",
      direction: "BUY",
      volume: 1.0,
      open_time_utc: "2026-12-28T14:00:00Z",
      open_price: 21500,
      current_price: 21520,
      sl: 21450,
      tp: 21900,
    }],
  }),
});
assert.equal(hb2.status, 200);
const pos2 = await call("/api/positions?account_id=MT5_1001");
assert.equal(pos2.body.positions[0].symbol, "NAS100");

// 7. Verify REQUIRE_READ_AUTH = "true" & Cloudflare Preview + localhost CORS
const authEnv = {
  ...env,
  REQUIRE_READ_AUTH: "true",
  ALLOWED_ORIGIN: "https://bangfx-quant-workspace.pages.dev",
};
const hAuthRes = await worker.fetch(new Request("https://worker.test/api/health", {
  headers: { Origin: "https://preview123.bangfx-quant-workspace.pages.dev" },
}), authEnv);
const hAuthBody = await hAuthRes.json();
assert.equal(hAuthRes.status, 200);
assert.equal(hAuthBody.require_read_auth, true);
assert.equal(hAuthRes.headers.get("Access-Control-Allow-Origin"), "https://preview123.bangfx-quant-workspace.pages.dev");

const accNoKey = await worker.fetch(new Request("https://worker.test/api/accounts"), authEnv);
assert.equal(accNoKey.status, 401);
const accWithKey = await worker.fetch(new Request("https://worker.test/api/accounts", {
  headers: { "X-API-Key": authEnv.INGEST_API_KEY, Origin: "http://localhost:5173" },
}), authEnv);
assert.equal(accWithKey.status, 200);
assert.equal(accWithKey.headers.get("Access-Control-Allow-Origin"), "http://localhost:5173");

console.log("[WORKER SMOKE TEST PASS 100%]", q.body.summary);
