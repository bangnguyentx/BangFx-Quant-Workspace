/**
 * Live MT5 Cloudflare Worker API Client + Local Settings Store (v3.0)
 * Default theme: Crisp Light Editorial ("light").
 */
const STORAGE_KEY = "bangfx_telemetry_settings_v3";

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
    // Migrate workerUrl/apiKey cleanly from v2/v1 without forcing dark theme
    const prevRaw = localStorage.getItem("bangfx_telemetry_settings_v2") || localStorage.getItem("bangfx_telemetry_settings_v1");
    if (prevRaw) {
      const prev = JSON.parse(prevRaw);
      return {
        workerUrl: prev.workerUrl || "",
        apiKey: prev.apiKey || "",
        theme: "light",
        mode: prev.mode || "SANDBOX",
      };
    }
  } catch { /* ignore */ }
  return {
    workerUrl: "",
    apiKey: "",
    theme: "light",
    mode: "SANDBOX",
  };
}

export function saveSettings(partial) {
  const merged = { ...loadSettings(), ...partial };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch { /* ignore */ }
  return merged;
}

async function apiFetch(baseUrl, path, apiKey) {
  const cleanBase = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!cleanBase) throw new Error("Chưa cấu hình URL Cloudflare Worker.");
  const headers = { Accept: "application/json" };
  if (apiKey) {
    headers["X-API-Key"] = apiKey.trim();
    headers["Authorization"] = `Bearer ${apiKey.trim()}`;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  const t0 = performance.now();
  try {
    const res = await fetch(`${cleanBase}${path}`, { headers, signal: ctrl.signal });
    const ms = Math.round(performance.now() - t0);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return { data: json, ms };
  } finally {
    clearTimeout(timer);
  }
}

export async function testWorkerConnection(workerUrl, apiKey) {
  const { data, ms } = await apiFetch(workerUrl, "/api/health", apiKey);
  if (data?.require_read_auth) {
    // Verify API key against a protected read endpoint so wrong keys fail loudly instead of false green!
    const authCheck = await apiFetch(workerUrl, "/api/accounts", apiKey);
    return {
      ok: Boolean(data?.ok && authCheck.data?.ok),
      ms: Math.max(ms, authCheck.ms),
      service: data?.service || "worker",
      timeUtc: data?.time_utc || "",
      authVerified: true,
    };
  }
  return { ok: Boolean(data?.ok), ms, service: data?.service || "worker", timeUtc: data?.time_utc || "", authVerified: false };
}

export async function fetchLiveTelemetry(workerUrl, apiKey) {
  const [accRes, posRes, trRes] = await Promise.all([
    apiFetch(workerUrl, "/api/accounts", apiKey),
    apiFetch(workerUrl, "/api/positions", apiKey),
    apiFetch(workerUrl, "/api/trades?include_sandbox=0&limit=8000", apiKey),
  ]);
  return {
    accounts: accRes.data.accounts || [],
    positions: posRes.data.positions || [],
    trades: trRes.data.trades || [],
    latencyMs: Math.max(accRes.ms, posRes.ms, trRes.ms),
  };
}
