// Draws the app icons and splash screens from Pip: node art/icon.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const root = new URL("../", import.meta.url);
const pip = `data:image/webp;base64,${readFileSync(new URL("public/toys/pip.webp", root)).toString("base64")}`;
const lime = "radial-gradient(circle at 50% 38%,#f6ffc4,#d7f64a 72%)";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
/** share: how much of the shorter side Pip takes. */
async function draw(path, w, h, share, background = lime, round = false) {
  const size = Math.round(Math.min(w, h) * share);
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<body style="margin:0;width:${w}px;height:${h}px;display:grid;place-items:center;overflow:hidden;background:${round ? "none" : background}">${round ? `<div style="position:absolute;inset:0;border-radius:50%;background:${background}"></div>` : ""}<img style="position:relative;width:${size}px;height:${size}px" src="${pip}">`);
  await page.evaluate(() => document.images[0].decode());
  writeFileSync(new URL(path, root), await page.screenshot({ omitBackground: true }));
}
/** Redraws a picture at the size it already has. */
const again = async (path, ...rest) => {
  const png = readFileSync(new URL(path, root));
  await draw(path, png.readUInt32BE(16), png.readUInt32BE(20), ...rest);
};

await draw("public/icon-512.png", 512, 512, 0.82);
const res = "android/app/src/main/res/";
if (existsSync(new URL(res, root)))
  for (const dir of readdirSync(new URL(res, root)))
    for (const file of readdirSync(new URL(`${res}${dir}/`, root)).filter((f) => f.endsWith(".png"))) {
      const path = `${res}${dir}/${file}`;
      // Android may cut an adaptive icon down to its middle two thirds.
      if (file === "ic_launcher_foreground.png") await again(path, 0.58, "none");
      else if (file === "ic_launcher_round.png") await again(path, 0.78, lime, true);
      else if (file === "ic_launcher.png") await again(path, 0.82);
      else if (file === "splash.png") await again(path, 0.46);
    }
const ios = "ios/App/App/Assets.xcassets/";
if (existsSync(new URL(ios, root))) {
  await again(`${ios}AppIcon.appiconset/AppIcon-512@2x.png`, 0.82);
  for (const f of readdirSync(new URL(`${ios}Splash.imageset/`, root)).filter((f) => f.endsWith(".png"))) await again(`${ios}Splash.imageset/${f}`, 0.24);
}
await browser.close();
