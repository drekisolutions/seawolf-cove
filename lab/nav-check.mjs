import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.USERPROFILE + "/.node_modules/playwright-core");
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const page = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errs = []; page.on("pageerror", (e) => errs.push(e.message));
for (const p of ["/", "/shop.html", "/product/pill-popper.html"]) {
  await page.goto("http://localhost:4600" + p, { waitUntil: "networkidle" });
  await page.mouse.move(100, 40); for (let x = 100; x < 1000; x += 40) await page.mouse.move(x, 40);
  const r = await page.evaluate(() => ({ canvas: !!document.querySelector(".wave-nav canvas"), split: document.querySelectorAll(".wave-nav .ch").length, links: [...document.querySelectorAll(".wave-nav__links a")].map((a) => a.textContent) }));
  console.log(p, JSON.stringify(r));
}
await page.screenshot({ path: "lab/interact/nav-calm.png", clip: { x: 0, y: 0, width: 1440, height: 90 } });
console.log("errors:", errs.length ? errs : "none");
await b.close();
