/**
 * BangFx Quant Telemetry API — Cloudflare Workers + D1 SQLite (v1.0)
 * Zero-cost serverless ingest & analytics bridge for BangFx_Telemetry_Bridge.mq5
 * Standards:
 *  - Strictly Idempotent upserts keyed by (account_id, position_id)
 *  - Constant-time API key verification (X-API-Key or Authorization: Bearer)
 *  - Strict Avg RR reporting standard
 */

const MAX_BODY_BYTES = 512 * 1024; // 512 KB cap
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQ = 120; // Per isolate per minute per IP
const rateBuckets = new Map();

function isOriginAllowed(origin, allowedList) {
  if (!origin) return false;
  if (allowedList.includes(origin)) return true;
  // Allow localhost / 127.0.0.1 for zero-cost pre-live local testing
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return true;
  // Allow Cloudflare Pages preview subdomains (e.g. https://<hash>.bangfx-quant-workspace.pages.dev)
  for (const allowed of allowedList) {
    try {
      const aUrl = new URL(allowed);
      const oUrl = new URL(origin);
      if (aUrl.protocol === oUrl.protocol && aUrl.hostname.endsWith(".pages.dev") && oUrl.hostname.endsWith("." + aUrl.hostname)) {
        return true;
      }
    } catch { /* ignore */ }
  }
  return false;
}

function corsHeaders(env, request) {
  const configured = (env?.ALLOWED_ORIGIN || "*").trim();
  const origin = request.headers.get("Origin") || "";
  let allowOrigin = configured;
  if (configured !== "*" && origin) {
    const allowedList = configured.split(",").map((s) => s.trim()).filter(Boolean);
    allowOrigin = isOriginAllowed(origin, allowedList) ? origin : allowedList[0];
  }
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-API-Key, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function canonicalSymbol(raw) {
  const u = String(raw ?? "").trim().toUpperCase().slice(0, 24);
  if (!u) return "";
  if (u.includes("XAU") || u.includes("GOLD")) return "XAUUSD";
  if (u.includes("NAS") || u.includes("US100") || u.includes("USTEC") || u.includes("NDX") || u.includes("TECH100")) return "NAS100";
  if (u.startsWith("EURUSD")) return "EURUSD";
  if (u.startsWith("GBPUSD")) return "GBPUSD";
  if (u.startsWith("USDJPY")) return "USDJPY";
  return u;
}

function jsonResp(data, status, env, request) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(env, request),
    },
  });
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

function extractApiKey(request) {
  const xKey = request.headers.get("X-API-Key");
  if (xKey) return xKey.trim();
  const auth = request.headers.get("Authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  return "";
}

function isAuthorized(request, expectedKey) {
  if (!expectedKey || expectedKey.length < 8) return false;
  const supplied = extractApiKey(request);
  return supplied.length > 0 && safeEqual(supplied, expectedKey);
}

function checkRateLimit(request) {
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.start > RATE_WINDOW_MS) {
    bucket = { start: now, count: 0 };
  }
  bucket.count++;
  rateBuckets.set(ip, bucket);
  if (rateBuckets.size > 500) {
    for (const [k, v] of rateBuckets) {
      if (now - v.start > RATE_WINDOW_MS) rateBuckets.delete(k);
    }
  }
  return bucket.count <= RATE_MAX_REQ;
}

async function readJsonBody(request) {
  const cl = Number(request.headers.get("Content-Length") || 0);
  if (cl > MAX_BODY_BYTES) throw new Error("PAYLOAD_TOO_LARGE");
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new Error("PAYLOAD_TOO_LARGE");
  return JSON.parse(text);
}

function num(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v, maxLen = 128) {
  return String(v ?? "").trim().slice(0, maxLen);
}

function nowIsoUtc() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

async function handleHeartbeat(request, env) {
  const body = await readJsonBody(request);
  const accountId = str(body.account_id, 64);
  if (!accountId) return jsonResp({ ok: false, error: "account_id is required" }, 400, env, request);

  const alias = str(body.alias || accountId, 80);
  const branch = ["PROP", "PERSONAL", "DEMO", "SANDBOX"].includes(String(body.branch || "").toUpperCase())
    ? String(body.branch).toUpperCase()
    : "PROP";
  const broker = str(body.broker, 100);
  const server = str(body.server, 100);
  const currency = str(body.currency || "USD", 12);
  const isDemo = body.is_demo ? 1 : 0;
  const balance = num(body.balance, 0);
  const equity = num(body.equity, balance);
  const margin = num(body.margin, 0);
  const freeMargin = num(body.free_margin, equity);
  const floatingPnl = num(body.floating_pnl, 0);
  const dailyPnl = num(body.daily_pnl, 0);
  const dailyDdPct = Math.max(0, num(body.daily_dd_pct, 0));
  const maxDdPct = Math.max(0, num(body.max_dd_pct, 0));
  const positions = Array.isArray(body.open_positions) ? body.open_positions.slice(0, 200) : [];
  const openCount = positions.length || Math.max(0, Math.trunc(num(body.open_count, 0)));
  const tsUtc = str(body.timestamp_utc, 32) || nowIsoUtc();

  const stmts = [];

  // 1. Upsert account snapshot (preserve initial_balance once recorded)
  stmts.push(
    env.DB.prepare(
      `INSERT INTO accounts (
        account_id, alias, branch, broker, server, currency, is_demo,
        initial_balance, balance, equity, margin, free_margin,
        floating_pnl, daily_pnl, daily_dd_pct, max_dd_pct, open_count, last_seen_utc, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(account_id) DO UPDATE SET
        alias = excluded.alias,
        branch = excluded.branch,
        broker = excluded.broker,
        server = excluded.server,
        currency = excluded.currency,
        is_demo = excluded.is_demo,
        balance = excluded.balance,
        equity = excluded.equity,
        margin = excluded.margin,
        free_margin = excluded.free_margin,
        floating_pnl = excluded.floating_pnl,
        daily_pnl = excluded.daily_pnl,
        daily_dd_pct = excluded.daily_dd_pct,
        max_dd_pct = CASE WHEN excluded.max_dd_pct > accounts.max_dd_pct THEN excluded.max_dd_pct ELSE accounts.max_dd_pct END,
        open_count = excluded.open_count,
        last_seen_utc = excluded.last_seen_utc,
        updated_at = excluded.updated_at`
    ).bind(
      accountId, alias, branch, broker, server, currency, isDemo,
      balance > 0 ? balance : 10000, balance, equity, margin, freeMargin,
      floatingPnl, dailyPnl, dailyDdPct, maxDdPct, openCount, tsUtc, nowIsoUtc()
    )
  );

  // 2. Throttle heartbeat log to max ~1 row/minute (slice YYYY-MM-DDTHH:MM) to keep D1 tiny
  const lastHb = await env.DB.prepare(
    `SELECT timestamp_utc FROM account_heartbeats WHERE account_id = ? ORDER BY id DESC LIMIT 1`
  ).bind(accountId).first();
  const curMinKey = tsUtc.slice(0, 16);
  const lastMinKey = lastHb?.timestamp_utc ? String(lastHb.timestamp_utc).slice(0, 16) : "";
  if (curMinKey !== lastMinKey) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO account_heartbeats (
          account_id, balance, equity, floating_pnl, daily_pnl, daily_dd_pct, max_dd_pct, open_count, timestamp_utc
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(accountId, balance, equity, floatingPnl, dailyPnl, dailyDdPct, maxDdPct, openCount, tsUtc)
    );
  }

  // 3. Replace open positions snapshot atomically
  stmts.push(env.DB.prepare(`DELETE FROM open_positions WHERE account_id = ?`).bind(accountId));
  for (const p of positions) {
    const posId = str(p.position_id, 64);
    if (!posId) continue;
    stmts.push(
      env.DB.prepare(
        `INSERT INTO open_positions (
          account_id, position_id, magic_number, symbol, direction, volume,
          open_time_utc, open_price, current_price, sl, tp, floating_pnl, swap, comment, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        accountId, posId, Math.trunc(num(p.magic_number, 0)),
        canonicalSymbol(p.symbol),
        String(p.direction || "BUY").toUpperCase() === "SELL" ? "SELL" : "BUY",
        num(p.volume, 0), str(p.open_time_utc, 32), num(p.open_price, 0), num(p.current_price, 0),
        num(p.sl, 0), num(p.tp, 0), num(p.floating_pnl, 0), num(p.swap, 0),
        str(p.comment, 128), nowIsoUtc()
      )
    );
  }

  await env.DB.batch(stmts);
  return jsonResp({ ok: true, account_id: accountId, open_positions_synced: positions.length, ts_utc: tsUtc }, 200, env, request);
}

async function handleTradesIngest(request, env) {
  const body = await readJsonBody(request);
  const accountId = str(body.account_id, 64);
  const trades = Array.isArray(body.trades) ? body.trades : [];
  if (!accountId) return jsonResp({ ok: false, error: "account_id is required" }, 400, env, request);
  if (trades.length === 0) return jsonResp({ ok: true, upserted: 0 }, 200, env, request);
  if (trades.length > 250) return jsonResp({ ok: false, error: "Max 250 trades per batch" }, 400, env, request);

  // Ensure account row exists even if trades arrive before first heartbeat
  const stmts = [
    env.DB.prepare(
      `INSERT OR IGNORE INTO accounts (account_id, alias, branch, last_seen_utc) VALUES (?, ?, 'PROP', ?)`
    ).bind(accountId, accountId, nowIsoUtc()),
  ];

  let validCount = 0;
  for (const t of trades) {
    const posId = str(t.position_id, 64);
    const symbol = canonicalSymbol(t.symbol);
    const openTime = str(t.open_time_utc, 32);
    const closeTime = str(t.close_time_utc, 32);
    if (!posId || !symbol || !closeTime) continue;

    const dir = String(t.direction || "BUY").toUpperCase() === "SELL" ? "SELL" : "BUY";
    const profitMoney = num(t.profit_money, 0);
    const comm = num(t.commission, 0);
    const swap = num(t.swap, 0);
    const netPnl = t.net_pnl_money !== undefined ? num(t.net_pnl_money, 0) : profitMoney + comm + swap;

    stmts.push(
      env.DB.prepare(
        `INSERT INTO closed_trades (
          account_id, position_id, magic_number, symbol, direction, volume,
          open_time_utc, close_time_utc, open_price, close_price, sl, tp,
          commission, swap, profit_money, net_pnl_money, r_multiple, r_source,
          risk_pct_ref, comment, close_reason, is_sandbox, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
        ON CONFLICT(account_id, position_id) DO UPDATE SET
          magic_number = excluded.magic_number,
          close_time_utc = excluded.close_time_utc,
          close_price = excluded.close_price,
          sl = CASE WHEN excluded.sl > 0 THEN excluded.sl ELSE closed_trades.sl END,
          tp = CASE WHEN excluded.tp > 0 THEN excluded.tp ELSE closed_trades.tp END,
          commission = excluded.commission,
          swap = excluded.swap,
          profit_money = excluded.profit_money,
          net_pnl_money = excluded.net_pnl_money,
          r_multiple = CASE WHEN excluded.r_source = 'LIVE_CAPTURED' OR closed_trades.r_source = 'NONE' THEN excluded.r_multiple ELSE closed_trades.r_multiple END,
          r_source = CASE WHEN excluded.r_source = 'LIVE_CAPTURED' OR closed_trades.r_source = 'NONE' THEN excluded.r_source ELSE closed_trades.r_source END,
          close_reason = excluded.close_reason,
          updated_at = excluded.updated_at`
      ).bind(
        accountId, posId, Math.trunc(num(t.magic_number, 0)), symbol, dir, num(t.volume, 0),
        openTime || closeTime, closeTime, num(t.open_price, 0), num(t.close_price, 0),
        num(t.sl, 0), num(t.tp, 0), comm, swap, profitMoney, netPnl,
        num(t.r_multiple, 0), str(t.r_source || "IN_ORDER_SL", 24),
        num(t.risk_pct_ref, 0.25), str(t.comment, 128), str(t.close_reason || "MANUAL", 32),
        nowIsoUtc()
      )
    );
    validCount++;
  }

  await env.DB.batch(stmts);
  return jsonResp({ ok: true, account_id: accountId, upserted: validCount }, 200, env, request);
}

async function handleGetAccounts(request, env) {
  const { results } = await env.DB.prepare(
    `SELECT a.*,
            (SELECT COUNT(*) FROM closed_trades ct WHERE ct.account_id = a.account_id) AS closed_count,
            (SELECT COALESCE(SUM(ct.net_pnl_money), 0) FROM closed_trades ct WHERE ct.account_id = a.account_id) AS total_closed_pnl
     FROM accounts a
     ORDER BY a.branch ASC, a.last_seen_utc DESC`
  ).all();
  return jsonResp({ ok: true, accounts: results || [] }, 200, env, request);
}

async function handleGetRegistry(request, env) {
  const { results } = await env.DB.prepare(
    `SELECT * FROM bot_registry ORDER BY magic_number ASC`
  ).all();
  return jsonResp({ ok: true, bots: results || [] }, 200, env, request);
}

async function handleGetPositions(request, env, url) {
  const accId = url.searchParams.get("account_id");
  let res;
  if (accId && accId !== "ALL") {
    res = await env.DB.prepare(
      `SELECT * FROM open_positions WHERE account_id = ? ORDER BY open_time_utc DESC`
    ).bind(accId).all();
  } else {
    res = await env.DB.prepare(`SELECT * FROM open_positions ORDER BY open_time_utc DESC LIMIT 300`).all();
  }
  return jsonResp({ ok: true, positions: res.results || [] }, 200, env, request);
}

async function handleGetTrades(request, env, url) {
  const where = [];
  const params = [];

  const accId = url.searchParams.get("account_id");
  if (accId && accId !== "ALL") {
    where.push("ct.account_id = ?");
    params.push(accId);
  }
  const magic = url.searchParams.get("magic");
  if (magic) {
    const magics = magic.split(",").map((x) => Number(x.trim())).filter((n) => Number.isFinite(n));
    if (magics.length > 0) {
      where.push(`ct.magic_number IN (${magics.map(() => "?").join(",")})`);
      params.push(...magics);
    }
  }
  const symbol = url.searchParams.get("symbol");
  if (symbol && symbol !== "ALL") {
    where.push("ct.symbol = ?");
    params.push(canonicalSymbol(symbol));
  }
  const direction = url.searchParams.get("direction");
  if (direction === "BUY" || direction === "SELL") {
    where.push("ct.direction = ?");
    params.push(direction);
  }
  const fromUtc = url.searchParams.get("from");
  if (fromUtc) {
    where.push("ct.close_time_utc >= ?");
    params.push(fromUtc);
  }
  const toUtc = url.searchParams.get("to");
  if (toUtc) {
    where.push("ct.close_time_utc <= ?");
    params.push(toUtc);
  }
  const includeSandbox = url.searchParams.get("include_sandbox");
  if (includeSandbox === "0" || includeSandbox === "false") {
    where.push("ct.is_sandbox = 0");
  }

  const limit = Math.min(10000, Math.max(1, Number(url.searchParams.get("limit") || 5000)));
  const sql = `
    SELECT ct.*, br.bot_id, br.suite, br.tier, br.tf, br.setup, br.hold_class, br.verdict
    FROM closed_trades ct
    LEFT JOIN bot_registry br ON br.magic_number = ct.magic_number
    ${where.length ? "WHERE " + where.join(" AND ") : ""}
    ORDER BY ct.close_time_utc ASC
    LIMIT ?
  `;
  params.push(limit);

  const { results } = await env.DB.prepare(sql).bind(...params).all();
  const rows = results || [];

  // Compute strict Avg RR summary
  let grossWin = 0, grossLoss = 0, winCount = 0, lossCount = 0, winRSum = 0, lossRSum = 0;
  for (const r of rows) {
    const p = Number(r.net_pnl_money || 0);
    const rv = Number(r.r_multiple || 0);
    if (p > 0) {
      grossWin += p;
      winCount++;
      winRSum += rv;
    } else if (p < 0) {
      grossLoss += Math.abs(p);
      lossCount++;
      lossRSum += Math.abs(rv);
    }
  }
  const total = rows.length;
  const avgWinR = winCount > 0 ? winRSum / winCount : 0;
  const avgLossR = lossCount > 0 ? lossRSum / lossCount : 1;
  const avgRr = lossCount > 0 && avgLossR > 0 ? avgWinR / avgLossR : avgWinR;
  const pf = grossLoss > 0 ? grossWin / grossLoss : (grossWin > 0 ? 99 : 0);

  return jsonResp({
    ok: true,
    count: total,
    summary: {
      trades: total,
      winrate_pct: total > 0 ? Number(((winCount / total) * 100).toFixed(2)) : 0,
      profit_factor: Number(pf.toFixed(2)),
      avg_rr: Number(avgRr.toFixed(2)),
      net_pnl_money: Number((grossWin - grossLoss).toFixed(2)),
    },
    trades: rows,
  }, 200, env, request);
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(env, request) });
    }
    if (!checkRateLimit(request)) {
      return jsonResp({ ok: false, error: "RATE_LIMIT_EXCEEDED" }, 429, env, request);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+/g, "/").replace(/\/+$/, "") || "/";
    const requireReadAuth = String(env?.REQUIRE_READ_AUTH || "false").toLowerCase() === "true";

    try {
      if (request.method === "GET" && (path === "/" || path === "/api/health")) {
        return jsonResp({
          ok: true,
          service: "bangfx-telemetry-worker",
          version: "1.1.0",
          metric_standard: "AVG_RR_ONLY",
          require_read_auth: requireReadAuth,
          time_utc: nowIsoUtc(),
        }, 200, env, request);
      }

      // Write endpoints strictly protected by INGEST_API_KEY
      if (request.method === "POST" && (path === "/api/ingest/heartbeat" || path === "/api/ingest/trades")) {
        if (!isAuthorized(request, env?.INGEST_API_KEY)) {
          return jsonResp({ ok: false, error: "UNAUTHORIZED" }, 401, env, request);
        }
        if (path === "/api/ingest/heartbeat") return await handleHeartbeat(request, env);
        return await handleTradesIngest(request, env);
      }

      // Optional read authentication when REQUIRE_READ_AUTH = "true"
      if (requireReadAuth) {
        const expectedRead = env?.READ_API_KEY || env?.INGEST_API_KEY;
        if (!isAuthorized(request, expectedRead)) {
          return jsonResp({ ok: false, error: "UNAUTHORIZED" }, 401, env, request);
        }
      }

      if (request.method === "GET") {
        if (path === "/api/accounts") return await handleGetAccounts(request, env);
        if (path === "/api/registry") return await handleGetRegistry(request, env);
        if (path === "/api/positions") return await handleGetPositions(request, env, url);
        if (path === "/api/trades") return await handleGetTrades(request, env, url);
      }

      return jsonResp({ ok: false, error: "NOT_FOUND", path }, 404, env, request);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const code = msg === "PAYLOAD_TOO_LARGE" ? 413 : msg.includes("JSON") ? 400 : 500;
      return jsonResp({ ok: false, error: msg }, code, env, request);
    }
  },
};
