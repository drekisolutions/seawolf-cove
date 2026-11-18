// Custom quote requests.
// POST /api/quote  { name, email, phone, type, idea, have[], size, qty, date, material, color,
//                    files: [{ name, size, type }], website (honeypot), t (ms the form was open) }
// -> { number, uploads: [{ name, url }] }
// The browser then PUTs each file straight to Supabase Storage with its one-time URL,
// so large STL files never pass through the website's functions.
import { supabase, upsertCustomer, json, unavailable } from "./supabase.mjs";

export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
const EXT = /\.(jpe?g|png|webp|heic|heif|gif|pdf|stl|3mf|obj|step|stp|f3d|skp|dxf|svg|txt|zip)$/i;
const TYPES = ["Custom creation or gift", "Replacement part or problem solver", "Design and prototyping", "Print my STL file", "Something else"];

const str = (v, max) => String(v ?? "").trim().slice(0, max);
const kindOf = (name) =>
  /\.(jpe?g|png|webp|heic|heif|gif)$/i.test(name) ? "photo" : /\.(stl|3mf|obj|step|stp|f3d|skp)$/i.test(name) ? "model" : /\.(pdf|txt|dxf|svg)$/i.test(name) ? "document" : "other";
export const safeName = (name) => str(name, 120).replace(/[^\w.\-]+/g, "_").replace(/^_+/, "") || "file";

export function validateQuote(b) {
  const q = {
    name: str(b.name, 120), email: str(b.email, 200).toLowerCase(), phone: str(b.phone, 40),
    project_type: TYPES.includes(b.type) ? b.type : "Something else",
    idea: str(b.idea, 5000), measurements: str(b.size, 1000) || null,
    quantity: Math.min(Math.max(Number.parseInt(b.qty, 10) || 1, 1), 10000),
    material: str(b.material, 100) || null, color: str(b.color, 100) || null,
    needed_by: /^\d{4}-\d{2}-\d{2}$/.test(b.date || "") ? b.date : null,
    have: (Array.isArray(b.have) ? b.have : []).map((h) => str(h, 60)).filter(Boolean).slice(0, 10),
  };
  if (!q.name) return { error: "Please add your name." };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(q.email)) return { error: "Please check your email address." };
  if (q.idea.length < 5) return { error: "Please tell us a little about your idea." };
  const files = Array.isArray(b.files) ? b.files : [];
  if (files.length > MAX_FILES) return { error: `Please send up to ${MAX_FILES} files. You can email more later.` };
  for (const f of files) {
    if (!EXT.test(String(f?.name || ""))) return { error: `${str(f?.name, 80) || "A file"} isn't a type we can open. Photos, PDFs, STL, 3MF, OBJ and STEP files work.` };
    if (!(Number(f.size) > 0) || Number(f.size) > MAX_FILE_BYTES) return { error: `${str(f.name, 80)} is over 50 MB. Please email it or send a link.` };
  }
  return { q, files };
}

export async function POST(request, env = process.env) {
  let b;
  try { b = await request.json(); } catch { return json(400, { error: "Something went wrong sending the form. Please try again." }); }
  // Bots fill the hidden field or submit instantly. Pretend it worked.
  if (b.website || (Number(b.t) > 0 && Number(b.t) < 2500)) return json(200, { number: "Q-0", uploads: [] });

  const v = validateQuote(b);
  if (v.error) return json(400, { error: v.error });
  const db = supabase(env);
  if (!db) return unavailable();

  try {
    const customer = await upsertCustomer(db, v.q);
    const { name, email, phone, ...fields } = v.q;
    const [quote] = await db.insert("quotes", { ...fields, customer_id: customer.id, source: "website" });
    const uploads = [];
    const rows = [];
    for (const [i, f] of v.files.entries()) {
      const path = `${quote.id}/${i + 1}-${safeName(f.name)}`;
      uploads.push({ name: str(f.name, 200), url: await db.signedUpload(path) });
      rows.push({ quote_id: quote.id, path, name: str(f.name, 200), mime: str(f.type, 100) || null, size_bytes: Number(f.size), kind: kindOf(f.name) });
    }
    if (rows.length) await db.insert("quote_files", rows);
    await db.insert("quote_messages", { quote_id: quote.id, author: "system", body: "Request received from the website." });
    return json(200, { number: quote.number, uploads });
  } catch (err) {
    console.error("quote failed", err.message);
    return json(502, { error: "We couldn't save your request just now. Please try again, or email us.", unavailable: true });
  }
}
