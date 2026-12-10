// Minimal Supabase client for the server (plain fetch, no SDK).
// Env:
//   SUPABASE_URL          https://<ref>.supabase.co
//   SUPABASE_SECRET_KEY   secret key (sb_secret_...) or legacy service_role JWT. Server only.
export const QUOTE_BUCKET = "quote-files";

export function supabase(env = process.env) {
  const base = (env.SUPABASE_URL || "").replace(/\/$/, "");
  const key = env.SUPABASE_SECRET_KEY || "";
  if (!base || !key) return null;
  const headers = { apikey: key };
  if (key.startsWith("eyJ")) headers.Authorization = `Bearer ${key}`; // legacy JWT key

  async function call(path, { method = "GET", body, prefer, query } = {}) {
    const url = new URL(base + path);
    if (query) for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
    const h = { ...headers };
    if (body !== undefined) h["Content-Type"] = "application/json";
    if (prefer) h.Prefer = prefer;
    const res = await fetch(url, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    const json = text ? JSON.parse(text) : null;
    if (!res.ok) {
      const err = new Error(`supabase ${method} ${path} ${res.status}: ${json?.message || json?.error || text}`.slice(0, 400));
      err.status = res.status;
      err.code = json?.code;
      throw err;
    }
    return json;
  }

  return {
    base,
    /** select rows: query is PostgREST params, e.g. { select: "*", id: "eq.123" } */
    select: (table, query) => call(`/rest/v1/${table}`, { query }),
    one: async (table, query) => (await call(`/rest/v1/${table}`, { query: { ...query, limit: "1" } }))[0] || null,
    insert: (table, rows, { upsertOn, ignoreDuplicates } = {}) =>
      call(`/rest/v1/${table}`, {
        method: "POST",
        body: rows,
        query: upsertOn ? { on_conflict: upsertOn } : undefined,
        prefer: ["return=representation", upsertOn ? `resolution=${ignoreDuplicates ? "ignore" : "merge"}-duplicates` : ""].filter(Boolean).join(","),
      }),
    update: (table, filter, patch) => call(`/rest/v1/${table}`, { method: "PATCH", body: patch, query: filter, prefer: "return=representation" }),
    remove: (table, filter) => call(`/rest/v1/${table}`, { method: "DELETE", query: filter }),
    /** a one-time URL the browser PUTs a file to (valid for 2 hours) */
    async signedUpload(path, bucket = QUOTE_BUCKET) {
      const out = await call(`/storage/v1/object/upload/sign/${bucket}/${path}`, { method: "POST", body: {} });
      return `${base}/storage/v1${out.url}`;
    },
    /** a short-lived link to read a private file */
    async signedDownload(path, seconds = 3600, bucket = QUOTE_BUCKET) {
      const out = await call(`/storage/v1/object/sign/${bucket}/${path}`, { method: "POST", body: { expiresIn: seconds } });
      return `${base}/storage/v1${out.signedURL}`;
    },
    /** short-lived links for many files in one call: Map of path -> url. Missing files are left out. */
    async signedDownloads(bucket, paths, seconds = 3600) {
      const out = await call(`/storage/v1/object/sign/${bucket}`, { method: "POST", body: { expiresIn: seconds, paths } });
      return new Map((out || []).filter((o) => o.signedURL && !o.error).map((o) => [o.path, `${base}/storage/v1${o.signedURL}`]));
    },
  };
}

/** Find a customer by email, creating them if new. Fills in name and phone only when given. */
export async function upsertCustomer(db, { email, name, phone }) {
  const row = { email: String(email).trim().toLowerCase() };
  if (name) row.name = name;
  if (phone) row.phone = phone;
  const [c] = await db.insert("customers", row, { upsertOn: "email" });
  return c;
}

export const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
export const unavailable = () => json(503, { error: "This isn't switched on yet. Please email us instead.", unavailable: true });
