// Draws the home-screen icon from Pip: node art/icon.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const pip = readFileSync(new URL("../public/toys/pip.webp", import.meta.url)).toString("base64");
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 512, height: 512 } });
await page.setContent(`<body style="margin:0;width:512px;height:512px;overflow:hidden;background:radial-gradient(circle at 50% 38%,#f6ffc4,#d7f64a 72%)"><img style="position:absolute;left:46px;top:54px;width:420px" src="data:image/webp;base64,${pip}">`);
await page.waitForTimeout(300);
writeFileSync(new URL("../public/icon-512.png", import.meta.url), await page.screenshot());
await browser.close();
