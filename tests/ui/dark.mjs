// Screenshots the landing page and a city in dark mode. Same servers as walk.mjs.
import { chromium } from "playwright-core";

const OUT = process.env.SHOTS ?? "tests/ui/shots";
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
await page.goto("http://localhost:5173");
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}/dark-landing.png` });
await page.goto(`http://localhost:5173/explore?city=${process.env.CITY ?? "Bengaluru"}`);
await page.getByRole("heading", { name: "City Palace" }).waitFor();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/dark-explore.png` });
await browser.close();
