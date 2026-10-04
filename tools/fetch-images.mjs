// Downloads every product image listed in data/products.json from Etsy's CDN,
// keeps the original in out/products, and writes two WebP sizes to
// assets/products/<slug>/ (n.webp at 1400px, n-s.webp at 640px).
import { readFile, mkdir, writeFile, access } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = JSON.parse(await readFile(path.join(root, "data/products.json"), "utf8"));
const FF = process.env.SCROLLCRAFT_FFMPEG || "ffmpeg";

const url = (ref, size) => {
  const [hash, rest] = ref.split("/");
  const [id, suffix] = rest.split("_");
  return `https://i.etsystatic.com/16610958/r/il/${hash}/${id}/${size}.${id}_${suffix}.jpg`;
};

async function exists(p) { try { await access(p); return true; } catch { return false; } }

async function fetchOne(ref, dest) {
  for (const size of ["il_fullxfull", "il_1588xN", "il_794xN"]) {
    const res = await fetch(url(ref, size));
    if (res.ok && (res.headers.get("content-type") || "").startsWith("image")) {
      await writeFile(dest, Buffer.from(await res.arrayBuffer()));
      return size;
    }
  }
  throw new Error(`no size worked for ${ref}`);
}

for (const p of data.products) {
  const raw = path.join(root, "out/products", p.slug);
  const outDir = path.join(root, "assets/products", p.slug);
  await mkdir(raw, { recursive: true });
  await mkdir(outDir, { recursive: true });
  await Promise.all(p.images.map(async (ref, i) => {
    /* already built (both sizes committed): nothing to fetch, even on a fresh checkout */
    if ((await exists(path.join(outDir, `${i + 1}.webp`))) && (await exists(path.join(outDir, `${i + 1}-s.webp`)))) return;
    const src = path.join(raw, `${i + 1}.jpg`);
    if (!(await exists(src))) {
      const size = await fetchOne(ref, src);
      console.log(`${p.slug} #${i + 1} ${size}`);
    }
    for (const [suffix, w, q] of [["", 1400, 80], ["-s", 640, 76]]) {
      const dest = path.join(outDir, `${i + 1}${suffix}.webp`);
      if (await exists(dest)) continue;
      execFileSync(FF, ["-v", "error", "-y", "-i", src, "-vf", `scale='min(${w},iw)':-2`, "-c:v", "libwebp", "-quality", String(q), dest]);
    }
  }));
}
console.log("done");
