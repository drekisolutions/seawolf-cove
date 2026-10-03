import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.USERPROFILE + "/.node_modules/playwright-core");
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
for (const [w, h, t] of [[1440, 900, "d"], [390, 844, "m"], [360, 640, "s"]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto("http://localhost:4600/", { waitUntil: "networkidle" });
  for (const q of [0.12, 0.46, 0.85]) {
    await p.evaluate((q) => { const el = document.querySelector("#ship"); const top = el.getBoundingClientRect().top + scrollY; scrollTo(0, top + q * (el.offsetHeight - innerHeight)); }, q);
    await p.waitForTimeout(900);
    await p.screenshot({ path: `lab/ship-${t}-${q}.png` });
  }
}
await b.close();
