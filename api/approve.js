// Vercel function: customer quote approval. Logic in lib/approve.mjs.
import * as lib from "../lib/approve.mjs";
export const GET = (request) => lib.GET(request);
export const POST = (request) => lib.POST(request);
