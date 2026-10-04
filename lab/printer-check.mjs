// Is the printer in the hero actually printing? Screens over time + video state.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.USERPROFILE + "/.node_modules/playwright-core");
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
for (const [w, h, t] of [[1440, 900, "d"], [390, 844, "m"]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  await p.goto("http://localhost:4600/", { waitUntil: "networkidle" });
  for (const s of [1, 5, 10.5, 13.5, 16]) {
    await p.waitForTimeout(s * 1000 - (p._t || 0)); p._t = s * 1000;
    const st = await p.evaluate(() => { const v = document.querySelector(".bench__live"); return { t: +v.currentTime.toFixed(1), on: v.classList.contains("is-on"), paused: v.paused, src: v.currentSrc.split("/").pop() }; });
    console.log(t, s + "s", JSON.stringify(st));
    await p.screenshot({ path: `lab/printer-${t}-${s}.png` });
  }
  console.log(t, "errors:", errs);
  await ctx.close();
}
await b.close();
