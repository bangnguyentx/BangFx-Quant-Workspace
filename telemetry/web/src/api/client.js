/**
 * Live MT5 Cloudflare Worker API Client + Local Settings Store
 */
const STORAGE_KEY = "bangfx_telemetry_settings_v1";
const CUSTOM_COMBOS_KEY = "bangfx_custom_combos_v1";

export function loadSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return {
    workerUrl: "",
    apiKey: "",
    theme: "dark",
    mode: "SANDBOX", // SANDBOX | LIVE
  };
}

export function saveSettings(partial) {
  const merged = { ...loadSettings(), ...partial };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch { /* ignore */ }
  return merged;
}

export function loadSavedCombos() {
  try {
    const raw = localStorage.getItem(CUSTOM_COMBOS_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return [];
}

export function saveCustomCombo(combo) {
  const list = loadSavedCombos().filter((c) => c.id !== combo.id);
  list.unshift(combo);
  try {
    localStorage.setItem(CUSTOM_COMBOS_KEY, JSON.stringify(list.slice(0, 12)));
  } catch { /* ignore */ }
  return list;
}

export function deleteCustomCombo(id) {
  const list = loadSavedCombos().filter((c) => c.id !== id);
  try {
    localStorage.setItem(CUSTOM_COMBOS_KEY, JSON.stringify(list));
  } catch { /* ignore */ }
  return list;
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
  return { ok: Boolean(data?.ok), ms, service: data?.service || "worker", timeUtc: data?.time_utc || "" };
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
