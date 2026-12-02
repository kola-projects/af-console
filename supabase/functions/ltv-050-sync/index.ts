// [0066] ltv-050-sync — job đồng bộ dữ liệu cho trang "LTV report" (app 050 GBA Emulator).
//
// Được gọi bởi public.cron_fire() (pg_cron hằng ngày, hoặc nút "Chạy ngay" trên trang Cron jobs) qua pg_net,
// kèm header x-cron-secret (đối chiếu Vault). Body: { run_id, job_key }. Trả 202 ngay rồi chạy nền
// (EdgeRuntime.waitUntil); tiến độ + input/output/lỗi ghi vào cron_runs qua RPC cron_run_update.
//
// Ba bước, độc lập (một bước lỗi không chặn bước khác; ga4/adjust lỗi ⇒ run=error, bdash lỗi KHÔNG fail run):
//   1. GA4 Data API runReport — cohort (firstSessionDate × date × countryId × country),
//      metric newUsers/totalRevenue/totalAdRevenue → ltv_ingest_ga4 (upsert theo khoá).
//      Xác thực bằng service-account JWT RS256 ký bằng WebCrypto (không cần thư viện Google).
//   2. Adjust Report Service — chi tiêu + lượt cài trả phí theo day × country_code → ltv_ingest_spend
//      (source=adjust_direct). Đây là NGUỒN chi-theo-nước cho 3 view.
//   3. bdash get_app_metrics — chi tiêu TOÀN APP theo ngày → ltv_ingest_spend (country_code='ALL',
//      source=bdash_app_metrics). DỰ PHÒNG, không dùng trong view.
//
// Secret trong Vault: ltv_ga4_sa_json, ltv_adjust_token, bdash_mcp_url, bdash_mcp_token, afc_cron_secret.
// Config 050 (property id, adjust app_token, bdash app_id, cohort_start) để trong input (cron_jobs.params)
// với mặc định cứng cho 050.
//
// Input (cron_runs.input — mặc định lấy từ cron_jobs.params, "Chạy ngay" có thể ghi đè):
//   app_code ("050") · recent_days (7) · ga4_property_id · adjust_app_token · bdash_app_id · cohort_start
//   date_from / date_to — ghi đè khoảng ngày (backfill), YYYY-MM-DD theo GMT+7
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";

const UA_BROWSER =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const TZ_OFFSET_MS = 7 * 3600 * 1000; // GMT+7
const DEFAULTS = {
  app_code: "050",
  recent_days: 7,
  ga4_property_id: "488898847",
  adjust_app_token: "w5oewlfblurk",
  bdash_app_id: "com.worldquiz.delta_emulator.gba.emulator",
  cohort_start: "2026-06-02",
};

type Step = { name: string; status: "ok" | "error"; ms: number; note: string };
type Json = Record<string, unknown>;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

/** Ngày theo GMT+7, lùi `back` ngày, dạng YYYY-MM-DD. */
function dayVN(back = 0): string {
  return new Date(Date.now() + TZ_OFFSET_MS - back * 86400000).toISOString().slice(0, 10);
}
const isDay = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : Number(v) || 0);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const addDays = (ymd: string, d: number) =>
  new Date(new Date(ymd + "T00:00:00Z").getTime() + d * 86400000).toISOString().slice(0, 10);
const ymdCompact = (ymd: string) => ymd.replace(/-/g, "");

async function vault(admin: SupabaseClient, name: string): Promise<string> {
  const { data, error } = await admin.rpc("afc_vault_get", { p_name: name });
  if (error) throw new Error(`Vault ${name}: ${error.message}`);
  if (!data) throw new Error(`Vault thiếu secret ${name}`);
  return data as string;
}

// ---------------------------------------------------------------- base64url + GA4 JWT (RS256, WebCrypto)
function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function pemToDer(pem: string): ArrayBuffer {
  const b64 = pem.replace(/-----BEGIN [^-]+-----/, "").replace(/-----END [^-]+-----/, "").replace(/\s+/g, "");
  const bin = atob(b64);
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf.buffer;
}

let GA4_TOKEN: { val: string; exp: number } | null = null;
async function ga4AccessToken(saJson: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (GA4_TOKEN && now < GA4_TOKEN.exp - 120) return GA4_TOKEN.val;
  const k = JSON.parse(saJson) as { client_email: string; private_key: string };
  const enc = new TextEncoder();
  const header = b64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claim = b64url(enc.encode(JSON.stringify({
    iss: k.client_email, scope: "https://www.googleapis.com/auth/analytics.readonly",
    aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  })));
  const seg = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    "pkcs8", pemToDer(k.private_key), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(seg)));
  const assertion = `${seg}.${b64url(sig)}`;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`GA4 oauth ${r.status}: ${txt.slice(0, 300)}`);
  const j = JSON.parse(txt) as { access_token: string; expires_in?: number };
  GA4_TOKEN = { val: j.access_token, exp: now + (j.expires_in ?? 3600) };
  return GA4_TOKEN.val;
}

async function ga4RunReport(token: string, propertyId: string, body: Json): Promise<Json[]> {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`;
  const out: Json[] = [];
  let offset = 0;
  for (;;) {
    const b = { ...body, offset, limit: 100000 };
    let resp: Json | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      const r = await fetch(url, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(b),
      });
      const txt = await r.text();
      if (r.ok) { resp = JSON.parse(txt); break; }
      if ([429, 500, 503].includes(r.status) && attempt < 3) { await sleep(2 ** attempt * 1000); continue; }
      throw new Error(`GA4 ${r.status}: ${txt.slice(0, 300)}`);
    }
    const rows = (resp!.rows as Json[]) ?? [];
    out.push(...rows);
    const total = num(resp!.rowCount);
    offset += rows.length;
    if (!rows.length || offset >= total) return out;
  }
}

// ---------------------------------------------------------------- bước 1: GA4 cohort
async function stepGa4(admin: SupabaseClient, appCode: string, propertyId: string, saJson: string,
                       firstStart: string, dateFrom: string, dateTo: string) {
  const token = await ga4AccessToken(saJson);
  const days: string[] = [];
  for (let d = firstStart; d <= dateTo; d = addDays(d, 1)) days.push(ymdCompact(d));
  const body: Json = {
    dateRanges: [{ startDate: dateFrom, endDate: dateTo }],
    dimensions: [{ name: "firstSessionDate" }, { name: "date" }, { name: "countryId" }, { name: "country" }],
    metrics: [{ name: "newUsers" }, { name: "totalRevenue" }, { name: "totalAdRevenue" }],
    dimensionFilter: { filter: { fieldName: "firstSessionDate", inListFilter: { values: days } } },
    keepEmptyRows: false, returnPropertyQuota: false,
  };
  const rows = await ga4RunReport(token, propertyId, body);
  const out = rows.map((x) => {
    const dv = (x.dimensionValues as { value: string }[]).map((v) => v.value);
    const mv = (x.metricValues as { value: string }[]).map((v) => v.value);
    const [fsd, dt, cc, cn] = dv;
    return {
      install_date: `${fsd.slice(0, 4)}-${fsd.slice(4, 6)}-${fsd.slice(6)}`,
      event_date: `${dt.slice(0, 4)}-${dt.slice(4, 6)}-${dt.slice(6)}`,
      country_code: (cc || "ZZ").toUpperCase(), country_name: cn || null,
      new_users: Math.round(num(mv[0])), revenue: num(mv[1]), ad_revenue: num(mv[2]),
    };
  });
  let inserted = 0;
  for (let i = 0; i < out.length; i += 2000) {
    const { data, error } = await admin.rpc("ltv_ingest_ga4", { p_app_code: appCode, p_rows: out.slice(i, i + 2000) });
    if (error) throw new Error(`ltv_ingest_ga4: ${error.message}`);
    inserted += num(data);
  }
  return { first_start: firstStart, date: [dateFrom, dateTo], ga4_rows: out.length, upserted: inserted };
}

// ---------------------------------------------------------------- bước 2: Adjust chi theo nước
async function stepAdjust(admin: SupabaseClient, appCode: string, appToken: string, token: string,
                          from: string, to: string) {
  const base = "https://dash.adjust.com/control-center/reports-service/report";
  const rowsAll: Json[] = [];
  for (let a = from; a <= to; a = addDays(a, 1)) {
    const b = addDays(a, 29) <= to ? addDays(a, 29) : to;
    const qs = new URLSearchParams({
      app_token__in: appToken, dimensions: "day,country_code", metrics: "cost,paid_installs,installs",
      date_period: `${a}:${b}`, ad_spend_mode: "network", utc_offset: "+07:00",
    });
    let data: Json | null = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const r = await fetch(`${base}?${qs}`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "User-Agent": UA_BROWSER },
        });
        const txt = await r.text();
        if (!r.ok) throw new Error(`HTTP ${r.status} ${txt.slice(0, 200)}`);
        data = JSON.parse(txt); break;
      } catch (e) {
        if (attempt === 3) throw e;
        await sleep((attempt + 1) * 2000);
      }
    }
    for (const row of (data!.rows as Json[]) ?? []) {
      const cc = String(row.country_code ?? "").toUpperCase();
      if (!cc || cc === "UNKNOWN") continue;
      rowsAll.push({
        spend_date: row.day, country_code: cc, cost: Math.round(num(row.cost) * 10000) / 10000,
        paid_installs: Math.round(num(row.paid_installs)), source: "adjust_direct",
      });
    }
    a = b;
  }
  let inserted = 0;
  for (let i = 0; i < rowsAll.length; i += 2000) {
    const { data, error } = await admin.rpc("ltv_ingest_spend", { p_app_code: appCode, p_rows: rowsAll.slice(i, i + 2000) });
    if (error) throw new Error(`ltv_ingest_spend(adjust): ${error.message}`);
    inserted += num(data);
  }
  return { date: [from, to], spend_rows: rowsAll.length, upserted: inserted };
}

// ---------------------------------------------------------------- bước 3: bdash toàn app (dự phòng)
async function mcpCall(url: string, token: string, tool: string, args: Json): Promise<Json> {
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: token.startsWith("Bearer") ? token : `Bearer ${token}`,
      "Content-Type": "application/json", Accept: "application/json, text/event-stream", "User-Agent": UA_BROWSER },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: tool, arguments: args } }),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`HTTP ${r.status} ${text.slice(0, 200)}`);
  let rpc: Json | null = null;
  if ((r.headers.get("content-type") ?? "").includes("event-stream")) {
    for (const line of text.split("\n")) if (line.startsWith("data:")) { try { rpc = JSON.parse(line.slice(5).trim()); } catch { /* bỏ */ } }
  } else rpc = JSON.parse(text);
  if (!rpc) throw new Error("phản hồi MCP rỗng");
  if (rpc.error) throw new Error(`MCP error ${JSON.stringify(rpc.error).slice(0, 200)}`);
  const inner = (rpc.result as { content?: { text?: string }[] })?.content?.[0]?.text ?? "";
  return JSON.parse(inner) as Json;
}

async function stepBdash(admin: SupabaseClient, appCode: string, appId: string, from: string, to: string) {
  const [url, token] = await Promise.all([vault(admin, "bdash_mcp_url"), vault(admin, "bdash_mcp_token")]);
  const d = await mcpCall(url, token, "get_app_metrics", { app_id: appId, start_date: from, end_date: to, summary: true });
  const byDay = new Map<string, { cost: number; inst: number }>();
  for (const ns of (d.network_spends as Json[]) ?? []) {
    const day = String(ns.date ?? "");
    if (!isDay(day)) continue;
    const cur = byDay.get(day) ?? { cost: 0, inst: 0 };
    cur.cost += num(ns.cost); cur.inst += num(ns.installs);
    byDay.set(day, cur);
  }
  const rows = [...byDay.entries()].map(([day, v]) => ({
    spend_date: day, country_code: "ALL", cost: Math.round(v.cost * 10000) / 10000,
    paid_installs: Math.round(v.inst), source: "bdash_app_metrics",
  }));
  if (!rows.length) return { date: [from, to], spend_rows: 0, upserted: 0 };
  const { data, error } = await admin.rpc("ltv_ingest_spend", { p_app_code: appCode, p_rows: rows });
  if (error) throw new Error(`ltv_ingest_spend(bdash): ${error.message}`);
  return { date: [from, to], spend_rows: rows.length, upserted: num(data) };
}

function stepKey(name: string): string {
  if (name.startsWith("ga4")) return "ga4";
  if (name.startsWith("adjust")) return "adjust";
  return "bdash";
}

// ---------------------------------------------------------------- điều phối
async function execute(admin: SupabaseClient, runId: number, input: Json) {
  const steps: Step[] = [];
  const output: Json = {};
  const report = async (status: string, error: string | null = null, final = false) => {
    const { error: e } = await admin.rpc("cron_run_update", {
      p_run_id: runId, p_status: status, p_steps: steps, p_output: final ? output : null, p_error: error });
    if (e) console.error("cron_run_update:", e.message);
  };
  const run = async (name: string, key: string, fn: () => Promise<Json>, fatal = true) => {
    const t0 = Date.now();
    try {
      const out = await fn();
      output[key] = out;
      steps.push({ name, status: "ok", ms: Date.now() - t0, note: JSON.stringify(out).slice(0, 400) });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      output[key] = { error: msg, fatal };
      steps.push({ name, status: "error", ms: Date.now() - t0, note: msg.slice(0, 600) });
    }
    await report("running");
  };

  try {
    const cfg = { ...DEFAULTS, ...input };
    const appCode = String(cfg.app_code);
    const to = isDay(cfg.date_to) ? (cfg.date_to as string) : dayVN(1); // mặc định: hôm qua GMT+7 (ngày đã đóng)
    const explicitFrom = isDay(cfg.date_from) ? (cfg.date_from as string) : null;
    const recent = Math.max(0, num(cfg.recent_days));
    const from = explicitFrom ?? addDays(to, -recent);
    const cohortStart = isDay(cfg.cohort_start) ? (cfg.cohort_start as string) : DEFAULTS.cohort_start;
    if (from > to) throw new Error(`Khoảng ngày sai: from ${from} sau to ${to}.`);
    output.window = { app_code: appCode, mode: explicitFrom ? "backfill" : "daily", ga4: [from, to], spend: [from, to], cohort_start: cohortStart };
    await report("running");

    const saJson = await vault(admin, "ltv_ga4_sa_json");
    const adjustToken = await vault(admin, "ltv_adjust_token");

    await run("ga4.runReport", "ga4", () => stepGa4(admin, appCode, String(cfg.ga4_property_id), saJson, cohortStart, from, to));
    await run("adjust.report", "adjust", () => stepAdjust(admin, appCode, String(cfg.adjust_app_token), adjustToken, from, to));
    await run("bdash.get_app_metrics", "bdash", () => stepBdash(admin, appCode, String(cfg.bdash_app_id), from, to), false);

    // bdash (fatal=false) lỗi KHÔNG làm fail run; chỉ ga4/adjust mới chặn.
    const failed = steps.filter((s) => s.status === "error" && (output[stepKey(s.name)] as Json)?.fatal !== false);
    if (failed.length) {
      output.failed_steps = failed.map((s) => s.name);
      await report("error", failed.map((s) => `${s.name}: ${s.note}`).join(" · "), true);
    } else {
      await report("success", null, true);
    }
  } catch (e) {
    await report("error", e instanceof Error ? e.message : String(e), true);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Chỉ nhận POST" }, 405);
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  let expected: string;
  try {
    expected = await vault(admin, "afc_cron_secret");
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
  if ((req.headers.get("x-cron-secret") ?? "") !== expected) return json({ error: "Sai cron secret" }, 401);

  const body = await req.json().catch(() => ({})) as { run_id?: number };
  const runId = Number(body.run_id);
  if (!runId) return json({ error: "Thiếu run_id" }, 400);

  const { data: rn, error } = await admin.from("cron_runs").select("id, status, input").eq("id", runId).maybeSingle();
  if (error || !rn) return json({ error: `Không thấy cron_runs #${runId}` }, 404);
  if (rn.status !== "queued") return json({ error: `Lần chạy #${runId} đang ở trạng thái ${rn.status}` }, 409);

  EdgeRuntime.waitUntil(execute(admin, runId, (rn.input ?? {}) as Json));
  return json({ ok: true, run_id: runId }, 202);
});
