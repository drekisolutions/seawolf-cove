import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.USERPROFILE + "/.node_modules/playwright-core");
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
for (const [w, h, t] of [[1440, 900, "d"], [390, 844, "m"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  for (const f of ["shop", "product/key-turner", "custom", "story"]) {
    await p.goto("http://localhost:4600/" + f + ".html", { waitUntil: "networkidle" });
    await p.waitForTimeout(700);
    await p.screenshot({ path: `lab/sub-${t}-${f.replace("/", "-")}.png` });
  }
}
await b.close();
