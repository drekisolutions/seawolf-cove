// Vercel function: product reviews. Logic in lib/reviews.mjs.
import * as lib from "../lib/reviews.mjs";
export const GET = (request) => lib.GET(request);
export const POST = (request) => lib.POST(request);
