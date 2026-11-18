// Vercel function: Stripe webhook -> orders. Logic in lib/webhook.mjs.
import * as lib from "../lib/webhook.mjs";
export const POST = (request) => lib.POST(request);
