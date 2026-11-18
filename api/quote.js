// Vercel function: custom quote requests. Logic in lib/quote.mjs.
// Wrapped so Vercel's second argument (a context object) isn't mistaken for the env.
import * as lib from "../lib/quote.mjs";
export const POST = (request) => lib.POST(request);
