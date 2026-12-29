// Walks two people through the whole app in Microsoft Edge and saves screenshots.
// Needs the stubbed backend (see README), `node tests/e2e/stub.mjs` and `npx vite --port 5173`.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium, devices } from "playwright-core";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const audited = new Set();

const BASE = process.env.APP_URL ?? "http://localhost:5173";
const OUT = process.env.SHOTS ?? "tests/ui/shots";
const problems = [];
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});

async function person(name, screen) {
  const context = await browser.newContext({ ...screen, permissions: ["microphone", "geolocation"], geolocation: { latitude: 0, longitude: 0 } });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (e) => problems.push(`${name} page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.push(`${name} console: ${m.text().slice(0, 200)}`));
  return { context, page };
}

async function shot(page, label) {
  for (let y = 0; y < (await page.evaluate(() => document.documentElement.scrollHeight)); y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(80);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(2200);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (overflow > 1) problems.push(`${label}: page scrolls sideways by ${overflow}px`);
  await page.screenshot({ path: `${OUT}/${label}.png`, fullPage: true });
  await audit(page, label);
}

/** Accessibility check. Motion is switched off first, so half-faded text is not judged. */
async function audit(page, label) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(400);
  await page.addScriptTag({ content: axe });
  const found = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ["violations"] });
    return r.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" ; ")}`);
  });
  for (const f of found) if (!audited.has(f)) (audited.add(f), problems.push(`${label} a11y ${f}`));
  await page.emulateMedia({ reducedMotion: "no-preference" });
}
const step = (s) => console.log(`- ${s}`);

const asha = await person("Asha", { viewport: { width: 1280, height: 850 } });
// An Android phone with touch, not just a narrow window.
const ben = await person("Ben", devices["Pixel 7"]);
const a = asha.page;
const b = ben.page;

try {
  step("landing");
  await a.goto(BASE);
  await shot(a, "01-landing-desktop");
  await b.goto(BASE);
  await shot(b, "02-landing-phone");

  step("explore a city");
  await a.fill("input[name=city]", process.env.CITY ?? "Bengaluru");
  await a.press("input[name=city]", "Enter");
  await a.getByRole("heading", { name: "City Palace" }).waitFor();
  await a.getByText("example.org").first().waitFor();
  await shot(a, "03-explore-desktop");

  step("add places");
  const add = (title) => a.locator("li", { has: a.getByRole("heading", { name: title, exact: true }) }).getByRole("button", { name: "Add" });
  await add("City Palace").click();
  await a.getByRole("button", { name: "Added" }).first().waitFor();
  await a.getByRole("button", { name: "Heart Dosa Corner" }).click();
  await a.getByRole("button", { name: "Open trip" }).click();

  step("invite");
  await a.getByRole("heading", { name: "Invite your crew" }).waitFor();
  const invite = await a.getByLabel("Invite link").inputValue();
  const tripUrl = a.url().split("?")[0];
  await shot(a, "04-crew-desktop");

  step("friend joins");
  await b.goto(invite);
  await b.getByLabel("Your name").fill("Ben");
  await shot(b, "05-join-phone");
  await b.getByRole("button", { name: "Join trip" }).click();
  await b.getByRole("heading", { name: "Crew" }).first().waitFor();
  await a.getByText("Ben", { exact: false }).first().waitFor();

  step("friend speaks wishes");
  await b.getByRole("button", { name: "Add your wishes" }).click();
  await b.getByRole("button", { name: "Start recording" }).click();
  await b.waitForTimeout(1200);
  await b.getByRole("button", { name: "Stop recording" }).click();
  await b.getByText("We heard").waitFor();
  await b.getByRole("spinbutton").fill("900");
  await shot(b, "06-wishes-phone");
  await b.getByRole("button", { name: "Save my wishes" }).click();
  await b.getByText("The organiser makes the plans.").waitFor();

  step("organiser types wishes");
  await a.goto(`${tripUrl}?tab=wishes`);
  await a.getByRole("button", { name: "museums", exact: true }).click();
  await a.getByRole("spinbutton").fill("5000");
  await shot(a, "07-wishes-desktop");
  await a.getByRole("button", { name: "Save my wishes" }).click();

  step("plans and votes");
  await a.getByRole("button", { name: "Make plans" }).click();
  await a.getByRole("button", { name: "Lock in" }).first().waitFor();
  await shot(a, "08-plans-desktop");
  await b.getByRole("button", { name: "Vote" }).first().click();
  await b.getByRole("button", { name: "Your vote" }).waitFor();
  await shot(b, "09-plans-phone");
  await a.getByRole("button", { name: "Vote" }).first().click();
  await a.getByText("2 of 2 voted").waitFor();
  await a.getByRole("button", { name: "Lock in" }).first().click();

  step("quests and check-in");
  await a.getByRole("group", { name: /Sketch map/ }).waitFor();
  await shot(a, "10-quests-desktop");
  await b.goto(`${tripUrl}?tab=quests`);
  await b.getByRole("button", { name: "Check in" }).click();
  await b.getByText(/Marked visited · \+/).waitFor();
  await shot(b, "11-checkin-phone");
  // Now stand at the stop: the link to the map carries its coordinates.
  const href = await a.getByRole("link", { name: "Open in maps" }).getAttribute("href");
  const [, lat, lng] = /mlat=([\d.-]+)&mlon=([\d.-]+)/.exec(href);
  await asha.context.setGeolocation({ latitude: Number(lat), longitude: Number(lng) });
  await a.locator("input[type=file]").setInputFiles({ name: "view.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpVHQAAAABJRU5ErkJggg==", "base64") });
  await a.getByRole("button", { name: "Check in" }).click();
  await a.getByText(/Verified here · \+/).waitFor();
  await shot(a, "12-verified-desktop");

  step("guide");
  await a.getByRole("button", { name: "Ask", exact: true }).click();
  await a.getByText("It was completed in 1887.").waitFor();
  await shot(a, "13-guide-desktop");

  step("trip card and list");
  await a.goto(`${tripUrl}?tab=card`);
  await a.getByRole("heading", { name: "What you collected" }).waitFor();
  await shot(a, "14-card-desktop");
  await b.goto(`${tripUrl}?tab=card`);
  await b.getByRole("heading", { name: "What you collected" }).waitFor();
  await shot(b, "15-card-phone");
  await b.goto(`${BASE}/trips`);
  await b.getByRole("heading", { name: "Your trips" }).waitFor();
  await shot(b, "16-trips-phone");

  step("tablet, errors and empty states");
  const tab = await person("Tab", { viewport: { width: 820, height: 1100 }, hasTouch: true });
  await tab.page.goto(`${BASE}/explore?city=${process.env.CITY ?? "Bengaluru"}`);
  await tab.page.getByRole("heading", { name: "City Palace" }).waitFor();
  await shot(tab.page, "17-explore-tablet");
  await tab.page.goto(tripUrl);
  await tab.page.getByText("you are not on it").waitFor();
  await tab.page.goto(`${BASE}/join/not-a-real-code`);
  await tab.page.getByText("no longer works").waitFor();
  await tab.page.goto(`${BASE}/explore?city=nowhere`);
  await tab.page.getByText("No city found").waitFor();
  await shot(tab.page, "18-nocity-tablet");
  await b.goto(`${BASE}/explore?city=${process.env.CITY ?? "Bengaluru"}`);
  await b.getByRole("heading", { name: "City Palace" }).waitFor();
  await shot(b, "19-explore-phone");

  step("smallest phones");
  await b.setViewportSize({ width: 320, height: 640 });
  await shot(b, "20-explore-320");
  for (const view of ["crew", "wishes", "plans", "quests", "card"]) {
    await b.goto(`${tripUrl}?tab=${view}`);
    await b.getByRole("navigation", { name: "Trip" }).waitFor();
    await shot(b, `21-${view}-320`);
  }
  await b.goto(BASE);
  await shot(b, "22-landing-320");
} catch (e) {
  problems.push(`stopped: ${e.message.split("\n").slice(0, 4).join(" | ")}`);
  await a.screenshot({ path: `${OUT}/failed-a.png` });
  await b.screenshot({ path: `${OUT}/failed-b.png` });
}
await browser.close();
console.log(problems.length ? `PROBLEMS\n${problems.join("\n")}` : "No problems found");
process.exit(problems.length ? 1 : 0);
