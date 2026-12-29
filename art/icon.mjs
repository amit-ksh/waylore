// Draws the app icons and splash screens from Pip: node art/icon.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const root = new URL("../", import.meta.url);
const pip = `data:image/webp;base64,${readFileSync(new URL("public/toys/pip.webp", root)).toString("base64")}`;
const lime = "radial-gradient(circle at 50% 38%,#f6ffc4,#d7f64a 72%)";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
/** share: how much of the shorter side Pip takes. */
async function draw(path, w, h, share, background = lime) {
  const size = Math.round(Math.min(w, h) * share);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<body style="margin:0;width:${w}px;height:${h}px;display:grid;place-items:center;overflow:hidden;background:${background}"><img style="position:relative;width:${size}px;height:${size}px" src="${pip}">`);
  await page.evaluate(() => document.images[0].decode());
  writeFileSync(new URL(path, root), await page.screenshot({ omitBackground: true }));
}
await draw("public/icon-512.png", 512, 512, 0.82);
// The phone app: the icon, its front layer (Android keeps only the middle two thirds) and the splash picture.
await draw("mobile/assets/icon.png", 1024, 1024, 0.82);
await draw("mobile/assets/icon-front.png", 1024, 1024, 0.56, "none");
await draw("mobile/assets/splash.png", 512, 512, 1, "none");
await browser.close();
