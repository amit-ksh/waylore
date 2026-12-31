// Two people play the whole app in Microsoft Edge: one on a desktop, one on an Android phone.
// Checks behaviour, console errors, sideways scrolling and accessibility, and saves what each screen looks like.
// Run it with `npm run test:ui` (see README).
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium, devices } from "playwright-core";

const axe = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const BASE = process.env.APP_URL ?? "http://127.0.0.1:4173";
const OUT = process.env.SHOTS ?? "tests/ui/shots";
const CITY = process.env.CITY ?? "Hampi";
// Where the stand-in puts City Palace, and a street about 800 metres away.
const PALACE = { latitude: 12.9716, longitude: 77.6016 };
const STREET = { latitude: 12.976, longitude: 77.596 };
mkdirSync(OUT, { recursive: true });
const problems = new Set();
const browser = await chromium.launch({ channel: "msedge", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });

async function person(name, screen) {
  const context = await browser.newContext({ ...screen, permissions: ["microphone", "geolocation", "clipboard-read", "clipboard-write"], geolocation: STREET });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("pageerror", (e) => problems.add(`${name} page error: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && problems.add(`${name} console: ${m.text().slice(0, 200)}`));
  return { context, page };
}

/** Looks at a screen: does it scroll sideways, and does axe find anything? Motion is off so nothing is judged mid-fade. */
async function look(page, label) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForTimeout(900);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  if (over > 1) problems.add(`${label}: scrolls sideways by ${over}px`);
  await page.screenshot({ path: `${OUT}/${label}.png` });
  await page.addScriptTag({ content: axe });
  const found = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ["violations"] });
    return r.violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" ; ")}`);
  });
  for (const f of found) problems.add(`${label} a11y ${f}`);
  await page.emulateMedia({ reducedMotion: "no-preference" });
}
const step = (s) => console.log(`- ${s}`);
const button = (page, name, exact = false) => page.getByRole("button", { name, exact });
const quest = (page, name) => page.locator(".quest .open", { hasText: name }).first();

/** Drags with a real touch, as a thumb would. */
async function drag(page, from, to) {
  const cdp = await page.context().newCDPSession(page);
  const point = (k) => [{ x: from[0] + (to[0] - from[0]) * k, y: from[1] + (to[1] - from[1]) * k }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(0) });
  for (let i = 1; i <= 12; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(i / 12) });
    await page.waitForTimeout(12);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(700);
}
const snapOf = (page) => page.locator(".panel").getAttribute("data-snap");

const asha = await person("Asha", { viewport: { width: 1280, height: 860 } });
const ben = await person("Ben", { ...devices["Pixel 7"] });
const a = asha.page;
const b = ben.page;

try {
  step("the globe, first visit");
  await a.goto(BASE);
  await a.getByRole("heading", { name: "Where to next?" }).waitFor();
  await a.locator(".maplibregl-canvas").waitFor();
  await a.waitForTimeout(2500);
  await look(a, "01-globe-desktop");
  await b.goto(BASE);
  await b.getByRole("heading", { name: "Where to next?" }).waitFor();
  await b.waitForTimeout(2500);
  await look(b, "02-globe-phone");

  step("a city fills with side quests");
  await a.getByLabel("City", { exact: true }).fill(CITY);
  await a.getByLabel("City", { exact: true }).press("Enter");
  await a.getByText("that people write about").waitFor();
  await quest(a, "City Palace").waitFor();
  await a.waitForFunction(() => document.querySelectorAll(".pin").length > 10);
  await a.waitForTimeout(4500);
  await look(a, "03-city-desktop");
  await button(a, "Eat").click();
  await a.waitForFunction(() => [...document.querySelectorAll(".pin")].every((p) => p.classList.contains("food")));
  await button(a, "All", true).click();
  // The camera glides back to frame everything; the best known place must end up in view, clear of the panel.
  await a.waitForFunction(() => {
    const b = document.querySelector('.pin[aria-label^="City Palace, sight"]')?.getBoundingClientRect();
    return b && b.left > document.querySelector(".panel").getBoundingClientRect().right && b.right < innerWidth && b.top > 0 && b.bottom < innerHeight;
  });
  await a.waitForTimeout(1200);
  await a.getByRole("button", { name: /^City Palace, sight/ }).click({ force: true });
  await a.getByText("completed in 1887").waitFor();
  await look(a, "04-place-desktop");

  step("take a side quest, walk there, check in");
  await button(a, /Start quest/).click();
  await a.getByText("Turn right onto Palace Road").waitFor();
  await a.getByText(/^\d+ min, /).waitFor();
  await a.waitForTimeout(1500);
  await look(a, "05-on-the-way-desktop");
  await asha.context.setGeolocation(PALACE);
  await a.getByText("You made it!").waitFor();
  await look(a, "06-arrived-desktop");
  await button(a, /^Check in/).click();
  await a.getByRole("heading", { name: "Quest done!" }).waitFor();
  // 40 for the quest, and always "Finish a quest" or "See a sight" among the day's challenges in some mix.
  await a.locator(".reward").getByText(/\+\d+ XP/).first().waitFor();
  await a.waitForTimeout(2200);
  const won = Number(/\+(\d+) XP/.exec(await a.locator(".reward").innerText())[1]);
  const daily = (await a.locator(".reward").getByText(/Daily challenge, \d+ XP/).allInnerTexts()).reduce((n, t) => n + Number(/(\d+) XP/.exec(t)[1]), 0);
  if (won !== 40 + daily) problems.add(`the reward says ${won} XP, but 40 and ${daily} make ${40 + daily}`);
  await a.getByText("On the spot").waitFor();
  await a.locator("input[type=file]").setInputFiles({ name: "view.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWpVHQAAAABJRU5ErkJggg==", "base64") });
  await a.getByText("Photo saved").waitFor();
  await look(a, "07-reward-desktop");
  await button(a, "Find another quest").click();
  await a.getByRole("button", { name: "City Palace, sight, done" }).waitFor();

  step("save one for later, then turn the adventure into a trip");
  await quest(a, "Green Garden").click();
  await button(a, "Save Green Garden for later").click();
  await a.getByRole("status").getByText("Green Garden saved").waitFor();
  await button(a, "Heart Green Garden, 0").click();
  await button(a, "Heart Green Garden, 1").waitFor();
  await button(a, "Close").click();
  await button(a, "Plan a trip").click();
  await a.getByRole("heading", { name: "When are you going?" }).waitFor();
  await button(a, "Next month").click();
  await a.locator(".cal button:enabled").nth(8).click();
  await a.locator(".cal button:enabled").nth(9).click();
  await a.getByRole("heading", { name: new RegExp(`^${CITY} in `) }).waitFor();
  if (await a.locator(".year button").count() !== 12) problems.add("the year does not show twelve months");
  await a.getByText("Where this comes from").click();
  await look(a, "08-dates-desktop");
  await button(a, /Plan this trip/).click();
  await a.getByRole("heading", { name: "Crew" }).waitFor();
  const tripUrl = a.url().split("?")[0];
  await look(a, "09-plan-desktop");

  step("invite");
  await button(a, "Invite", true).first().click();
  await a.getByRole("status").getByText("Invite link copied").waitFor();
  const invite = await a.evaluate(() => navigator.clipboard.readText());
  await b.goto(invite);
  await b.getByText("You're invited").waitFor();
  await b.getByLabel("Your name").fill("Ben");
  await look(b, "10-join-phone");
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
  await look(b, "11-wishes-phone");
  await button(b, "Save my wishes").click();
  await b.getByText(/900 a day, only you see this/).waitFor();
  if ((await a.locator("body").innerText()).includes("900")) problems.add("Asha can see Ben's budget");
  await look(b, "12-plan-phone");
  await button(a, "Add your wishes").click();
  await button(a, "museums", true).click();
  await button(a, "Save my wishes").click();
  await a.getByText("Everyone is ready").waitFor();

  step("plans, drawn on the map, and voting");
  await button(a, "Make plans").click();
  await button(a, "Lock in").first().waitFor();
  await a.waitForTimeout(2500);
  await look(a, "13-vote-desktop");
  const plans = await a.locator(".plan").allInnerTexts();
  if (!plans.every((t) => t.includes("Green Garden"))) problems.add("a plan leaves out the saved place");
  if (plans.some((t) => t.includes("City Palace"))) problems.add("a plan goes back to a place already visited");
  await button(b, "Vote", true).first().click();
  await button(b, "Your vote").waitFor();
  await b.waitForTimeout(1500);
  await look(b, "14-vote-phone");
  await button(a, "Vote", true).first().click();
  await a.getByText("2 of 2 voted").waitFor();
  await button(a, "Lock in").first().click();

  step("the quest, on both screens");
  await a.locator(".pin.main").first().waitFor();
  await a.waitForTimeout(3000);
  await look(a, "15-quest-desktop");
  await b.goto(`${tripUrl}?tab=quest`);
  await button(b, "Go", true).waitFor();
  await b.waitForTimeout(3500);
  await look(b, "16-quest-phone");

  step("the panel follows a thumb");
  const low = await b.locator(".panel").boundingBox();
  if ((await snapOf(b)) !== "peek") problems.add(`the quest panel starts at ${await snapOf(b)}`);
  await drag(b, [200, low.y + 40], [200, 90]);
  if ((await snapOf(b)) !== "full") problems.add(`dragging up left the panel at ${await snapOf(b)}`);
  await look(b, "17-quest-open-phone");
  await drag(b, [200, 100], [200, 780]);
  if ((await snapOf(b)) !== "peek") problems.add(`dragging down left the panel at ${await snapOf(b)}`);

  await button(b, "Go", true).click();
  await b.locator(".way").waitFor();
  await b.waitForTimeout(2000);
  await look(b, "18-on-the-way-phone");
  // Too far away to check in. Then they get there.
  if (await button(b, /^Check in/).isEnabled()) problems.add("a quest can be finished from afar");
  await b.getByText(/^You can check in within .* from it\.$/).waitFor();
  const goal = await b.evaluate(async (tripId) => {
    const guest = localStorage.getItem("waylore-guest");
    const res = await fetch("http://127.0.0.1:3210/api/query", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: "trips:get", args: { guest, tripId }, format: "json" }) });
    const id = new URL(location.href).searchParams.get("go");
    return (await res.json()).value.quests.find((q) => q._id === id).stop;
  }, new URL(tripUrl).pathname.split("/")[2]);
  await ben.context.setGeolocation({ latitude: goal.lat, longitude: goal.lng });
  await button(b, /^Check in/).click();
  await b.locator(".reward").getByText(/\+\d+ XP/).first().waitFor();
  await look(b, "19-reward-phone");
  await button(b, "Open the quest log").click();
  await b.getByText("1 of ").waitFor();

  step("edit the days together");
  await button(b, "Edit days").click();
  const stops = () => b.locator(".panel section").first().locator("li h3").allInnerTexts();
  const had = await stops();
  await button(b, `Move ${had[0]} later`, true).click();
  await b.waitForFunction((name) => document.querySelector(".panel section li h3")?.textContent !== name, had[0]);
  await look(b, "19a-edit-phone");
  const second = (await stops())[0];
  await button(b, `Change ${second}`, true).click();
  await b.getByText("Move to another day").waitFor();
  await look(b, "19d-change-phone");
  await button(b, /^Swap for /).first().click();
  await b.getByRole("status").getByText("Swapped").waitFor();
  if ((await stops()).includes(second)) problems.add("the swapped place is still there");
  await button(b, "Done", true).click();
  await a.locator(".leg").first().waitFor();

  step("the crew on the map, only when they choose");
  if (await a.locator(".mate").count()) problems.add("Ben is on the map before sharing");
  await button(b, "Share", true).click();
  await b.getByRole("heading", { name: "Your crew can see you" }).waitFor();
  await a.locator('.mate[aria-label="Ben is here"]').waitFor({ state: "attached" });
  await a.getByText("Ben is on the map").waitFor();
  await look(b, "19b-sharing-phone");
  await look(a, "19c-crew-desktop");
  await button(b, "Stop", true).click();
  await a.locator(".mate").waitFor({ state: "detached" });

  step("Pip answers from any screen");
  await button(a, "Ask Pip").click();
  await a.getByRole("heading", { name: /Ask Pip about/ }).waitFor();
  await look(a, "20-pip-desktop");
  await a.getByLabel("Question").fill("When was the palace built?");
  await button(a, "Ask", true).last().click();
  await a.getByText("It was completed in 1887.").waitFor();
  await button(a, "Listen").waitFor();
  await a.getByLabel("Question").fill("Where is the unicorn?");
  await button(a, "Ask", true).last().click();
  await a.getByText("I don't know.").waitFor();
  await look(a, "21-answers-desktop");
  await a.keyboard.press("Escape");
  await button(b, "Ask Pip").click();
  await button(b, "Ask by voice").click();
  await b.waitForTimeout(1200);
  await button(b, "Stop recording").click();
  await b.locator(".quote").last().waitFor();
  await look(b, "22-answer-phone");
  await b.keyboard.press("Escape");

  step("the story, and a picture to share");
  await a.goto(`${tripUrl}?tab=story`);
  await a.getByRole("heading", { name: "What you collected" }).waitFor();
  const [download] = await Promise.all([a.waitForEvent("download"), button(a, "Share as a picture").click()]);
  await download.saveAs(`${OUT}/23-share-card.jpg`);
  await look(a, "24-story-desktop");
  await b.goto(`${tripUrl}?tab=story`);
  await b.getByRole("heading", { name: "What you collected" }).waitFor();
  await look(b, "25-story-phone");

  step("home again, quest log, passport");
  await b.goto(BASE);
  await b.getByText("Carry on").waitFor();
  await b.waitForTimeout(2000);
  await look(b, "26-returning-phone");
  await button(b, "Quests", true).click();
  await b.getByRole("heading", { name: "Quest log" }).waitFor();
  await b.locator(".quest").first().waitFor();
  await look(b, "27-log-phone");
  await button(b, "Passport", true).click();
  await b.getByText(/^Level \d, /).waitFor();
  await b.getByText("1 day in a row").waitFor();
  await b.getByRole("heading", { name: "Today's challenges" }).waitFor();
  await b.getByRole("heading", { name: "City stamps" }).waitFor();
  await look(b, "28-passport-phone");
  await a.goto(`${BASE}/me`);
  await a.getByRole("heading", { name: "Badges" }).waitFor();
  await a.waitForTimeout(2000);
  await look(a, "29-passport-desktop");

  step("leaving and deleting");
  await b.goto(tripUrl);
  await button(b, "Trip options").click();
  await button(b, "Leave the trip").click();
  await look(b, "30-leave-phone");
  await button(b, "Leave the trip").click();
  await b.getByText("Nothing here yet").waitFor();
  await look(b, "31-empty-phone");
  await a.goto(tripUrl);
  await button(a, "Trip options").click();
  await button(a, "Delete the trip").click();
  await button(a, "Delete the trip").click();
  await a.getByText("Nothing here yet").waitFor();

  step("tablet, small phone and dead ends");
  const tab = await person("Tab", { viewport: { width: 820, height: 1100 }, hasTouch: true });
  await tab.page.goto(`${BASE}/explore?city=${CITY}`);
  await quest(tab.page, "City Palace").waitFor();
  await tab.page.waitForTimeout(3500);
  await look(tab.page, "32-city-tablet");
  await tab.page.goto(tripUrl);
  await tab.page.getByRole("heading", { name: "Trip not found" }).waitFor();
  await look(tab.page, "33-no-trip-tablet");
  await tab.page.goto(`${BASE}/join/not-a-real-code`);
  await tab.page.getByRole("heading", { name: "no longer works" }).waitFor();
  await tab.page.goto(`${BASE}/explore?city=nowhere`);
  await tab.page.getByText("No city found with that name").waitFor();
  await look(tab.page, "34-no-city-tablet");
  await b.setViewportSize({ width: 320, height: 640 });
  await b.goto(`${BASE}/explore?city=${CITY}`);
  await quest(b, "City Palace").waitFor();
  await b.waitForTimeout(3000);
  await look(b, "35-city-320");
  await b.goto(BASE);
  await b.getByRole("heading", { level: 1 }).waitFor();
  await look(b, "36-globe-320");
  const lost = await browser.newContext({ ...devices["Pixel 7"] });
  const l = await lost.newPage();
  l.setDefaultTimeout(20_000);
  await l.goto(`${BASE}/explore?city=${CITY}`);
  await quest(l, "City Palace").click();
  await button(l, /Start quest/).click();
  await l.getByText(/I can't see where you are/).waitFor();
  await look(l, "37-no-location-phone");
} catch (e) {
  problems.add(`stopped: ${e.message.split("\n").slice(0, 4).join(" | ")}`);
  await a.screenshot({ path: `${OUT}/failed-a.png` });
  await b.screenshot({ path: `${OUT}/failed-b.png` });
}
await browser.close();
console.log(problems.size ? `PROBLEMS\n${[...problems].join("\n")}` : "No problems found");
process.exit(problems.size ? 1 : 0);
