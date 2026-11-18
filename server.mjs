// Local dev server: static files, POST /api/checkout and the web-style API routes in api/.
//   node server.mjs            (reads .env if present, port 4600)
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));

if (existsSync(path.join(root, ".env"))) {
  for (const line of readFileSync(path.join(root, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const { createCheckoutSession } = await import("./lib/checkout.mjs");
const ROUTES = {
  "/api/quote": await import("./lib/quote.mjs"),
  "/api/approve": await import("./lib/approve.mjs"),
  "/api/stripe-webhook": await import("./lib/webhook.mjs"),
  "/api/reviews": await import("./lib/reviews.mjs"),
};
const PORT = Number(process.env.PORT || 4600);
const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript",
  ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg",
  ".svg": "image/svg+xml", ".mp4": "video/mp4", ".ico": "image/x-icon", ".woff2": "font/woff2",
};
const PRIVATE = /^\/(lib|api|tools|out|lab|server\.mjs|\.env)/;

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname === "/api/checkout" && req.method === "POST") {
    let raw = "";
    for await (const chunk of req) { raw += chunk; if (raw.length > 64_000) break; }
    let body = {};
    try { body = JSON.parse(raw || "{}"); } catch { /* falls through as empty */ }
    const { status, json } = await createCheckoutSession(body);
    res.writeHead(status, { "Content-Type": "application/json" });
    return res.end(JSON.stringify(json));
  }
  const mod = ROUTES[url.pathname];
  if (mod) {
    const fn = mod[req.method];
    if (!fn) { res.writeHead(405); return res.end(); }
    const chunks = [];
    if (req.method !== "GET" && req.method !== "HEAD") for await (const c of req) chunks.push(c);
    const request = new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
    const out = await fn(request).catch((e) => { console.error(e); return new Response('{"error":"server error"}', { status: 500 }); });
    res.writeHead(out.status, Object.fromEntries(out.headers));
    return res.end(Buffer.from(await out.arrayBuffer()));
  }
  let p = decodeURIComponent(url.pathname);
  if (PRIVATE.test(p)) { res.writeHead(404); return res.end("Not found"); }
  if (p.endsWith("/")) p += "index.html";
  let file = path.join(root, p);
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
  } catch {
    if (!path.extname(file) && existsSync(file + ".html")) file += ".html";
  }
  try {
    const buf = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(buf);
  } catch {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end("<h1>Not found</h1>");
  }
}).listen(PORT, () => console.log(`Seawolf Cove on http://localhost:${PORT}`));
