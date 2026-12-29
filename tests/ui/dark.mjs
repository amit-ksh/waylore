// Screenshots the landing page and a city in dark mode. Same servers as walk.mjs.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");

const OUT = process.env.SHOTS ?? "tests/ui/shots";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: "dark", reducedMotion: "reduce" });
const problems = [];
async function audit(label) {
  await page.addScriptTag({ content: axe });
  const found = await page.evaluate(async () => (await window.axe.run(document)).violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" ; ")}`));
  problems.push(...found.map((f) => `${label} ${f}`));
}
await page.goto("http://localhost:5173");
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/dark-landing.png` });
await audit("landing");
await page.goto(`http://localhost:5173/explore?city=${process.env.CITY ?? "Bengaluru"}`);
await page.getByRole("heading", { name: "City Palace" }).waitFor();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/dark-explore.png` });
await audit("explore");
await browser.close();
console.log(problems.length ? problems.join("\n") : "No accessibility violations in dark mode");
