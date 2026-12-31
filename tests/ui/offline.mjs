// Saves a city, cuts the connection, reopens the app and plays on. Run by `npm run test:ui`.
import { chromium, devices } from "playwright-core";

const BASE = process.env.APP_URL ?? "http://127.0.0.1:4173";
const OUT = process.env.SHOTS ?? "tests/ui/shots";
const problems = [];
const browser = await chromium.launch({ channel: "msedge" });
const context = await browser.newContext({ ...devices["Pixel 7"], permissions: ["geolocation"], geolocation: { latitude: 12.976, longitude: 77.596 } });
const p = await context.newPage();
p.setDefaultTimeout(25_000);
p.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
const button = (name, exact = false) => p.getByRole("button", { name, exact });
try {
  await p.goto(`${BASE}/explore?city=Hampi`);
  await p.getByText("that people write about").waitFor();
  await p.locator(".quest .open", { hasText: "City Palace" }).first().click();
  await button(/Save City Palace/).click();
  await p.getByRole("status").getByText("saved").waitFor();
  await button("Close").click();
  await button("Show more").click();
  await button("Save", true).click();
  await p.getByRole("heading", { name: "Saved on this device" }).waitFor({ timeout: 60_000 });
  const kept = await p.evaluate(async () => {
    const all = (await Promise.all(["waylore-saved", "waylore-app"].map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)))).flat();
    return { tiles: all.filter((u) => u.endsWith(".pbf") && u.includes("/planet/")).length, app: all.filter((u) => u.includes("/assets/")).length };
  });
  console.log(`- saved ${kept.tiles} pieces of map and ${kept.app} app files`);
  if (kept.tiles < 60 || kept.app < 8) problems.push(`too little was saved: ${JSON.stringify(kept)}`);
  await p.waitForTimeout(500);

  await context.setOffline(true);
  await p.goto(BASE);
  await p.getByText("Your saved cities still work").waitFor();
  await p.screenshot({ path: `${OUT}/40-offline-home.png` });
  await button("Open Hampi").click();
  await p.locator(".quest .open", { hasText: "City Palace" }).first().waitFor();
  await p.waitForFunction(() => document.querySelectorAll(".pin").length > 10);
  await p.waitForTimeout(3500);
  await p.screenshot({ path: `${OUT}/41-offline-city.png` });
  await p.locator(".quest .open", { hasText: "City Palace" }).first().click();
  await button(/Carry on/).click();
  if (await button(/^Check in/).isEnabled()) problems.push("a quest can be finished from afar without a connection");
  await context.setGeolocation({ latitude: 12.9716, longitude: 77.6016 });
  await button(/^Check in/).click();
  await p.getByRole("status").getByText("back online").waitFor();

  await context.setOffline(false);
  await p.getByRole("status").getByText(/City Palace counted: \+\d+ XP/).waitFor({ timeout: 45_000 });
  console.log("- a check-in made offline was counted later");
} catch (e) {
  problems.push(`stopped: ${e.message.split("\n").slice(0, 3).join(" | ")}`);
  await p.screenshot({ path: `${OUT}/failed-offline.png` });
}
await browser.close();
console.log(problems.length ? `PROBLEMS\n${problems.join("\n")}` : "No problems offline");
process.exit(problems.length ? 1 : 0);
