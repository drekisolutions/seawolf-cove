// Vercel serverless entry. Same logic as the local server in server.mjs.
import { createCheckoutSession } from "../lib/checkout.mjs";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed" });
  }
  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body;
  const { status, json } = await createCheckoutSession(body);
  res.status(status).json(json);
}
