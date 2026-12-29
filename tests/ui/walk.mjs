// Two people use the whole app in Microsoft Edge: one on a desktop, one on an Android phone in dark mode.
// Checks behaviour, console errors, sideways scrolling and accessibility, and saves what each screen looks like.
// Run it with `npm run test:ui` (see README).
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium, devices } from "playwright-core";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.env.APP_URL ?? "http://localhost:4173";
const OUT = process.env.SHOTS ?? "tests/ui/shots";
const CITY = process.env.CITY ?? "Hampi";
mkdirSync(OUT, { recursive: true });
const problems = new Set();
const browser = await chromium.launch({ channel: "msedge", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-gl=swiftshader"] });

async function person(name, screen) {
  const context = await browser.newContext({ ...screen, permissions: ["microphone", "geolocation", "clipboard-read", "clipboard-write"], geolocation: { latitude: 0, longitude: 0 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("pageerror", (e) => problems.add(`${name} page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.add(`${name} console: ${m.text().slice(0, 200)}`));
  return { context, page };
}

/** Looks at a screen: does it scroll sideways, and does axe find anything? Motion is off so nothing is judged mid-fade. */
async function look(page, label) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(700);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 1) problems.add(`${label}: scrolls sideways by ${over}px`);
  await page.screenshot({ path: `${OUT}/${label}.png` });
  await page.addScriptTag({ content: axe });
  const found = await page.evaluate(async () => {
    // The map library draws its own credit line.
    const r = await window.axe.run({ exclude: [[".maplibregl-control-container"]] }, { resultTypes: ["violations"] });
    return r.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" ; ")}`);
  });
  for (const f of found) problems.add(`${label} a11y ${f}`);
  await page.emulateMedia({ reducedMotion: "no-preference" });
}
const step = (s) => console.log(`- ${s}`);
const button = (page, name, exact = false) => page.getByRole("button", { name, exact });

const asha = await person("Asha", { viewport: { width: 1280, height: 860 } });
const ben = await person("Ben", { ...devices["Pixel 7"], colorScheme: "dark" });
const a = asha.page;
const b = ben.page;

try {
  step("home, first visit");
  await a.goto(BASE);
  await a.getByRole("heading", { name: "How it works" }).waitFor();
  await look(a, "01-home-desktop");
  await b.goto(BASE);
  await b.getByRole("heading", { level: 1 }).waitFor();
  await look(b, "02-home-phone");

  step("a city, with photos and quoted ideas");
  await a.getByLabel("City").fill(CITY);
  await a.getByLabel("City").press("Enter");
  await a.getByText("ideas from the web").waitFor();
  await a.locator(".shot h3", { hasText: "City Palace" }).waitFor();
  await look(a, "03-city-desktop");
  await a.locator(".shot .open", { hasText: "City Palace" }).click();
  await a.getByRole("dialog").getByText("completed in 1887").waitFor();
  await look(a, "04-place-desktop");
  await a.keyboard.press("Escape");
  await a.getByRole("dialog").waitFor({ state: "hidden" });

  step("the first place asks for dates, then starts the trip");
  await button(a, "Add Green Garden").click();
  await a.getByRole("heading", { name: "When are you going?" }).waitFor();
  await button(a, "Next month").click();
  await a.locator(".cal button:enabled").nth(8).click();
  await a.locator(".cal button:enabled").nth(9).click();
  await look(a, "05-dates-desktop");
  await button(a, /Start the trip/).click();
  await a.getByRole("status").getByText("Green Garden added").waitFor();
  await button(a, "Add City Palace").click();
  await a.getByRole("status").getByText("City Palace added").waitFor();
  await button(a, "Undo").click();
  await button(a, "Add City Palace").waitFor();
  await a.getByRole("heading", { name: "On your dates" }).waitFor();
  await a.getByText("Winter Flower Fair").first().waitFor();
  await a.locator(".shot .open", { hasText: "City Palace" }).click();
  await button(a, "Heart City Palace").click();
  await a.getByRole("button", { name: "Heart City Palace, 1" }).waitFor();
  await a.keyboard.press("Escape");
  await button(a, "Open trip").click();
  await a.getByRole("heading", { name: "Crew" }).waitFor();
  const tripUrl = a.url().split("?")[0];
  await look(a, "06-plan-desktop");

  step("invite");
  await button(a, "Invite", true).first().click();
  await a.getByRole("status").getByText("Invite link copied").waitFor();
  const invite = await a.evaluate(() => navigator.clipboard.readText());
  await b.goto(invite);
  await b.getByText("You're invited").waitFor();
  await b.getByLabel("Your name").fill("Ben");
  await look(b, "07-join-phone");
  await button(b, "Join trip").click();
  await b.getByRole("heading", { name: "Ben (you)" }).waitFor();
  await a.getByRole("heading", { name: "Ben", exact: true }).waitFor();

  step("wishes by voice, budget kept private");
  await button(b, "Add your wishes").click();
  await button(b, "Start recording").click();
  await b.waitForTimeout(1200);
  await button(b, "Stop recording").click();
  await b.getByText("We heard").waitFor();
  await b.getByRole("spinbutton").fill("900");
  await look(b, "08-wishes-phone");
  await button(b, "Save my wishes").click();
  await b.getByText(/900 a day, only you see this/).waitFor();
  if ((await a.locator("body").innerText()).includes("900")) problems.add("Asha can see Ben's budget");
  await look(b, "09-plan-phone");
  await button(a, "Add your wishes").click();
  await button(a, "museums", true).click();
  await button(a, "Save my wishes").click();
  await a.getByRole("heading", { name: "Everyone is ready" }).waitFor();

  step("plans and voting");
  await button(a, "Make plans").click();
  await button(a, "Lock in").first().waitFor();
  await look(a, "10-vote-desktop");
  if (!(await a.locator(".plan").allInnerTexts()).every((t) => t.includes("Green Garden"))) problems.add("a plan leaves out the picked place");
  await button(b, "Vote", true).first().click();
  await button(b, "Your vote").waitFor();
  await look(b, "11-vote-phone");
  await button(a, "Vote", true).first().click();
  await a.getByText("2 of 2 voted").waitFor();
  await button(a, "Lock in").first().click();

  step("the quest");
  await a.locator(".maplibregl-canvas").waitFor();
  await a.locator(".pin").first().waitFor();
  await a.waitForTimeout(3000);
  await look(a, "12-quest-desktop");
  await b.goto(`${tripUrl}?tab=quest`);
  await button(b, "Check in").click();
  await b.getByText("Marked visited").waitFor();
  await look(b, "13-checkin-phone");
  // Now stand at the stop: the directions link carries its position.
  const href = await a.getByRole("link", { name: "Directions" }).getAttribute("href");
  const [lat, lng] = /destination=([\d.,-]+)/.exec(href)[1].split(",").map(Number);
  await asha.context.setGeolocation({ latitude: lat, longitude: lng });
  await a.locator("input[type=file]").setInputFiles({ name: "view.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpVHQAAAABJRU5ErkJggg==", "base64") });
  await button(a, "Check in").click();
  await a.getByText("+100 points").waitFor();
  await a.getByAltText(/Taken by/).waitFor();
  await look(a, "14-verified-desktop");

  step("the guide, from any screen");
  await button(a, "Ask the guide").click();
  await a.getByRole("heading", { name: /Ask about/ }).waitFor();
  await look(a, "15-guide-desktop");
  await a.getByLabel("Question").fill("When was the palace built?");
  await button(a, "Ask", true).last().click();
  await a.getByText("It was completed in 1887.").waitFor();
  await a.getByLabel("Question").fill("Where is the unicorn?");
  await button(a, "Ask", true).last().click();
  await a.getByText("I don't know.").waitFor();
  await look(a, "16-answers-desktop");
  await a.keyboard.press("Escape");
  await button(b, "Ask the guide").click();
  await button(b, "Ask by voice").click();
  await b.waitForTimeout(1200);
  await button(b, "Stop recording").click();
  await b.locator(".quote").last().waitFor();
  await look(b, "17-guide-phone");
  await b.keyboard.press("Escape");

  step("the story, and a picture to share");
  await a.goto(`${tripUrl}?tab=story`);
  await a.getByRole("heading", { name: "What you collected" }).waitFor();
  const [download] = await Promise.all([a.waitForEvent("download"), button(a, "Share as a picture").click()]);
  await download.saveAs(`${OUT}/18-share-card.jpg`);
  await look(a, "19-story-desktop");
  await b.goto(`${tripUrl}?tab=story`);
  await b.getByRole("heading", { name: "What you collected" }).waitFor();
  await look(b, "20-story-phone");

  step("home again, trips, you");
  await b.goto(BASE);
  await b.getByRole("heading", { name: "Next stop" }).waitFor();
  await look(b, "21-home-returning-phone");
  await button(b, "You", true).click();
  await b.getByRole("heading", { name: "Newcomer" }).waitFor();
  await look(b, "22-you-phone");
  await b.keyboard.press("Escape");
  await b.goto(`${BASE}/trips`);
  await b.locator(".shot").first().waitFor();
  await look(b, "23-trips-phone");

  step("leaving and deleting");
  await b.goto(tripUrl);
  await button(b, "Trip options").click();
  await button(b, "Leave the trip").click();
  await look(b, "24-leave-phone");
  await button(b, "Leave the trip").click();
  await b.getByRole("heading", { name: "No trips yet" }).waitFor();
  await look(b, "25-empty-phone");
  await a.goto(tripUrl);
  await button(a, "Trip options").click();
  await button(a, "Delete the trip").click();
  await button(a, "Delete the trip").click();
  await a.getByRole("heading", { name: "No trips yet" }).waitFor();

  step("tablet, small phone and dead ends");
  const tab = await person("Tab", { viewport: { width: 820, height: 1100 }, hasTouch: true });
  await tab.page.goto(`${BASE}/explore?city=${CITY}`);
  await tab.page.locator(".shot h3", { hasText: "City Palace" }).waitFor();
  await look(tab.page, "26-city-tablet");
  await tab.page.goto(tripUrl);
  await tab.page.getByRole("heading", { name: "Trip not found" }).waitFor();
  await look(tab.page, "27-no-trip-tablet");
  await tab.page.goto(`${BASE}/join/not-a-real-code`);
  await tab.page.getByRole("heading", { name: "no longer works" }).waitFor();
  await tab.page.goto(`${BASE}/explore?city=nowhere`);
  await tab.page.getByRole("heading", { name: /Nothing found/ }).waitFor();
  await look(tab.page, "28-no-city-tablet");
  await b.setViewportSize({ width: 320, height: 640 });
  await b.goto(`${BASE}/explore?city=${CITY}`);
  await b.locator(".shot h3", { hasText: "City Palace" }).waitFor();
  await look(b, "29-city-320");
  await b.goto(BASE);
  await b.getByRole("heading", { level: 1 }).waitFor();
  await look(b, "30-home-320");
} catch (e) {
  problems.add(`stopped: ${e.message.split("\n").slice(0, 4).join(" | ")}`);
  await a.screenshot({ path: `${OUT}/failed-a.png` });
  await b.screenshot({ path: `${OUT}/failed-b.png` });
}
await browser.close();
console.log(problems.size ? `PROBLEMS\n${[...problems].join("\n")}` : "No problems found");
process.exit(problems.size ? 1 : 0);
