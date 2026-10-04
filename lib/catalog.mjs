// Server-side price authority. The browser sends { slug, options, qty } and
// this module decides what it costs. Nothing priced by the client is trusted.
import data from "../data/products.json" with { type: "json" };
const bySlug = new Map(data.products.map((p) => [p.slug, p]));

export const MAX_QTY = 25;
export const MAX_LINES = 20;

export function getProduct(slug) {
  return bySlug.get(slug) || null;
}

/**
 * Resolve one cart line. Returns { product, selections, unitAmount, label }
 * or throws an Error with a message safe to show the shopper.
 */
export function resolveLine(line) {
  const product = getProduct(String(line?.slug || ""));
  if (!product || product.hidden) throw new Error("One of the items in your bag is no longer available.");

  const qty = Number.parseInt(line.qty, 10);
  if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
    throw new Error(`Quantity for ${product.name} must be between 1 and ${MAX_QTY}.`);
  }

  const chosen = line.options && typeof line.options === "object" ? line.options : {};
  const selections = [];
  let unitAmount = product.basePrice ?? null;

  for (const opt of product.options) {
    const value = chosen[opt.key];
    const match = opt.values.find((v) => v.value === value);
    if (!match) throw new Error(`Please choose a ${opt.label.toLowerCase()} for ${product.name}.`);
    selections.push({ key: opt.key, label: opt.label, value: match.value });
    if (typeof match.price === "number") unitAmount = match.price;
  }

  if (product.priceMatrix) {
    const key = product.options.map((o) => chosen[o.key]).join("|");
    unitAmount = product.priceMatrix[key];
  }

  if (!Number.isInteger(unitAmount) || unitAmount <= 0) {
    throw new Error(`${product.name} could not be priced. Please contact us.`);
  }

  const label = selections.map((s) => `${s.label}: ${s.value}`).join(", ");
  return { product, selections, unitAmount, qty, label };
}

export function publicCatalog() {
  return data;
}
