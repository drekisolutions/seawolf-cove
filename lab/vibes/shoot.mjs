import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)(process.env.USERPROFILE + "/.node_modules/playwright-core");
const dir = fileURLToPath(new URL("./", import.meta.url));
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
for (const [w,h,tag] of [[1440,900,"d"],[390,844,"m"]]) {
  const p = await b.newPage({ viewport:{width:w,height:h} });
  for (const f of ["a-workshop","b-poster","c-deepwater"]) {
    await p.goto(pathToFileURL(dir+f+".html").href, { waitUntil:"networkidle" });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: dir+`${f}-${tag}.png` });
  }
}
await b.close();
