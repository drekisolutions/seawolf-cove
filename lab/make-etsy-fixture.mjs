// Builds lab/etsy-fixture.json: the shop as Etsy's API would return it, from
// the current catalog, minus one listing (taken down) plus new ones that
// exercise every mapping path. Offline test for tools/etsy-sync.mjs.
import { readFile, writeFile } from "node:fs/promises";
const data = JSON.parse(await readFile(new URL("../data/products.json", import.meta.url), "utf8"));
const sections = [
  { shop_section_id: 11, title: "Organization" }, { shop_section_id: 12, title: "Utility" },
  { shop_section_id: 13, title: "Accessibility" }, { shop_section_id: 14, title: "Custom" },
  { shop_section_id: 15, title: "Garden &amp; Outdoors" },
];
const secOf = { organization: 11, utility: 12, accessibility: 13, custom: 14 };
const money = (c) => ({ amount: c, divisor: 100, currency_code: "USD" });
const img = (hash, id, suf, alt = "") => ({ rank: 1, alt_text: alt, url_fullxfull: `https://i.etsystatic.com/16610958/r/il/${hash}/${id}/il_fullxfull.${id}_${suf}.jpg` });
const offer = (price, qty = 5) => [{ price: money(price), quantity: qty, is_enabled: true, is_deleted: false }];
const pv = (id, name, value) => ({ property_id: id, property_name: name, values: [value] });

const listings = data.products
  .filter((p) => p.slug !== "tape-holder")              // taken down on Etsy
  .map((p) => ({ listing_id: p.id, title: p.name + " | test", description: "x", shop_section_id: secOf[p.category], price: money(p.basePrice || 999), has_variations: p.options.length > 0, images: [], materials: [] }));

listings.push(
  { // new, one variation whose price differs per value
    listing_id: 4600000001, shop_section_id: 11, has_variations: true, price: money(800), materials: ["PLA"],
    title: "Wall Mounted Filament Spool Holder | 3D Printer Storage, Garage Organizer, Workshop Rack",
    description: "Keep your filament spools off the bench and on the wall. 🧵 Holds standard 1 kg spools.\n\nScrews into a stud or uses the included anchors. Printed in PETG for strength.\n\n✅ Made to order in Michigan\n✅ Ships in 3 to 5 days",
    images: [img("a1b2c3", "8700000001", "abcd", "Black spool holder on a pegboard wall"), img("d4e5f6", "8700000002", "efgh")],
    inventory: { products: [
      { is_deleted: false, property_values: [pv(513, "Size", "Single spool")], offerings: offer(800) },
      { is_deleted: false, property_values: [pv(513, "Size", "Double spool")], offerings: offer(1400) },
      { is_deleted: false, property_values: [pv(513, "Size", "Triple spool")], offerings: offer(1900, 0) }, // sold out: dropped
    ] },
  },
  { // new, two variations, price by combination, in a section the site doesn't have yet
    listing_id: 4600000002, shop_section_id: 15, has_variations: true, price: money(600), materials: ["PETG", "UV resistant"],
    title: "Plant Label Stakes, Set of 10 - Garden Markers",
    description: "Weatherproof garden stakes you can write on with a pencil or paint pen. Sized for pots and raised beds.",
    images: [img("0f0f0f", "8700000003", "ijkl", "Ten green plant stakes in a raised bed")],
    inventory: { products: ["Green", "Terracotta"].flatMap((c) => ["Short", "Tall"].map((h) => ({
      is_deleted: false, property_values: [pv(200, "Color", c), pv(100, "Length", h)], offerings: offer(h === "Tall" ? 900 : 600) }))) },
  },
  { // new, no variations
    listing_id: 4600000003, shop_section_id: 12, has_variations: false, price: money(450), materials: [],
    title: "Cord Wrap for Laptop Chargers",
    description: "A small clip that keeps a charger cable wound up in your bag.",
    images: [img("123abc", "8700000004", "mnop")],
  },
  { // custom-work listing: left for a person to add
    listing_id: 4600000004, shop_section_id: 14, has_variations: false, price: money(1000), materials: [],
    title: "Custom Cosplay Prop Printing", description: "Send your files.", images: [img("aaa111", "8700000005", "qrst")],
  },
  { // variations but Etsy returned no inventory: must be skipped, never guessed
    listing_id: 4600000005, shop_section_id: 11, has_variations: true, price: money(500), materials: [],
    title: "Drawer Divider Set", description: "Adjustable dividers.", images: [img("bbb222", "8700000006", "uvwx")],
  },
);
await writeFile(new URL("./etsy-fixture.json", import.meta.url), JSON.stringify({ shop_id: 16610958, sections, listings }, null, 1));
console.log("fixture:", listings.length, "listings");
