// Plays the app on a real phone, one part at a time: node tests/phone/tour.mjs explore | play | plan | pip | me | friends | arrive | speak | large | offline
// Needs the guest build, the local backend with ALLOW_GUESTS=1, and `adb reverse tcp:3210 tcp:3210`.
import { execFileSync } from "node:child_process";
import { ConvexHttpClient } from "convex/browser";
import { anyApi as api } from "convex/server";
import { adb, audit, crashes, density, inFront, key, look, problems, see, shell, shot, size, sleep, smooth, swipe, tap, type, words } from "./drive.mjs";

const [W, H] = size();
const D = density();
const step = (s) => console.log(`- ${s}`);
const open = async (fresh) => { if (fresh) shell("am", "force-stop", "app.waylore"); shell("am", "start", "-n", "app.waylore/.MainActivity"); await sleep(2500); };
const toCity = async () => { await open(true); await tap(/^Open Bengaluru/, 40); await see(/side quests$/, 40); await sleep(2500); };
const panelTop = () => look().find((n) => /^Show (more|the map)$/.test(n.label))?.y ?? H * 0.6;

const parts = {
  async explore() {
    step("the globe");
    await open(true);
    await see("Where to next?", 40);
    await sleep(2500);
    shot("01-globe");
    audit("globe", D);
    await smooth("globe turning", () => sleep(2500));
    await smooth("globe spun by hand", () => swipe(W * 0.75, H * 0.28, W * 0.25, H * 0.28, 250));
    step("a city by name");
    await tap("City");
    await sleep(900);
    shot("02-keyboard");
    await type("Bengaluru");
    await smooth("flying to the city", async () => { await tap("Explore"); await sleep(3500); });
    await see(/side quests$/, 90);
    await see(/that people write about/, 120);
    await sleep(5000);
    shot("03-city");
    audit("city", D);
    step("cards and panel");
    const y = panelTop() + 130 * D;
    await smooth("swiping cards", async () => { await swipe(W * 0.8, y, W * 0.15, y, 220); await swipe(W * 0.8, y, W * 0.15, y, 220); });
    await sleep(1200);
    shot("04-swiped");
    await smooth("pulling the panel up", () => swipe(W / 2, panelTop() + 20, W / 2, H * 0.12, 300));
    shot("05-list");
    await smooth("scrolling the list", async () => { await swipe(W / 2, H * 0.7, W / 2, H * 0.3, 250); await swipe(W / 2, H * 0.7, W / 2, H * 0.3, 250); });
    shot("06-list-further");
    await key("KEYCODE_BACK");
    await sleep(600);
    if (panelTop() < H * 0.45) problems.push("back did not lower the panel");
    step("filters, tilt, where am I");
    await tap("Eat");
    await sleep(1500);
    shot("07-eat");
    await tap("Events");
    await see(/Events need dates/, 10);
    shot("08-events");
    await tap("All");
    await sleep(1200);
    await tap("Show from above");
    await sleep(1200);
    shot("09-from-above");
    await tap("Show in 3D");
  },
  async play() {
    step("a place");
    await toCity();
    await tap(/^Bangalore Palace, Sight/, 30);
    await sleep(2500);
    shot("10-place");
    audit("place", D);
    step("start the quest");
    await tap(/^(Start quest|Carry on|Go for more)$/);
    await see("Stop", 20);
    await sleep(7000);
    shot("11-on-the-way");
    audit("on the way", D);
    console.log("  says:", words().slice(0, 9).join(" | ").replace(/onto .*?(?=\.|\|)/, "onto …"));
    await tap("Turn spoken directions on", 5).catch(() => console.log("  (no route, so no spoken directions)"));
    await sleep(1500);
    await tap("Cycle", 5).catch(() => {});
    await sleep(3500);
    shot("12-cycling");
    step("check in");
    await tap("Check in from here");
    await see(/Quest done!|Level \d+!|Already counted/, 30);
    await sleep(3200);
    shot("13-reward");
    audit("reward", D);
    await tap("Open the quest log");
    await sleep(2500);
    shot("14-quest-log");
    audit("quest log", D);
  },
  async pip() {
    step("ask Pip by tapping");
    await toCity();
    await tap("Ask Pip");
    await see(/^Ask Pip about/, 10);
    await sleep(800);
    shot("20-pip");
    audit("pip", D);
    await tap(/known for\?$/);
    await see(/^(Listen)$|I don.t know/, 60);
    await sleep(700);
    shot("21-answer");
    await tap("Listen", 4).catch(() => {});
    await see("Stop", 4).catch(() => problems.push("Listen did not start speaking"));
    await tap("Question");
    await sleep(900);
    shot("22-typing");
    await type("How many people visited Vidhana Soudha yesterday");
    await tap("Ask");
    await see(/I don.t know/, 70);
    shot("23-unknown");
    await key("KEYCODE_BACK");
  },
  async plan() {
    step("dates");
    await toCity();
    await tap("Plan a trip");
    await see("When are you going?");
    await tap("Next month");
    await tap(/15 January|January 15/);
    await tap(/16 January|January 16/);
    await sleep(500);
    shot("30-dates");
    audit("dates", D);
    await tap(/^Plan this trip/);
    await see("Crew", 20).catch(() => see("What do you want from this trip?"));
    await sleep(2500);
    shot("31-plan");
    step("wishes");
    await tap("Add your wishes");
    await sleep(900);
    shot("32-wishes");
    audit("wishes", D);
    await tap("gardens");
    await tap("history");
    await swipe(W / 2, H * 0.7, W / 2, H * 0.3);
    await tap("Daily budget");
    await type("2500");
    await sleep(500);
    shot("33-budget");
    await key("KEYCODE_BACK");
    await tap("Save my wishes");
    await see("Your wishes", 15);
    await sleep(800);
    await tap("Make plans");
    await sleep(1500);
    shot("34-building");
    await see("Choose this plan", 90);
    await sleep(4000);
    shot("35-plans");
    audit("plans", D);
    const y = look().find((n) => n.label === "Choose this plan").y;
    await swipe(W * 0.85, y - 60 * D, W * 0.1, y - 60 * D, 220);
    await sleep(2500);
    shot("36-second-plan");
    await swipe(W * 0.15, y - 60 * D, W * 0.9, y - 60 * D, 220);
    await tap("Choose this plan");
    await see(/ done$/, 20);
    await sleep(4500);
    shot("37-main-quest");
    await swipe(W / 2, panelTop() + 20, W / 2, H * 0.12, 300);
    shot("38-days");
    audit("days", D);
    step("story");
    await tap("Story");
    await sleep(2500);
    shot("39-story");
    audit("story", D);
  },
  async me() {
    step("passport, quests, home");
    await open(true);
    await tap("Passport");
    await see("Badges", 15);
    await sleep(2000);
    shot("40-passport");
    audit("passport", D);
    await swipe(W / 2, H * 0.75, W / 2, H * 0.35);
    shot("41-badges");
    await swipe(W / 2, H * 0.75, W / 2, H * 0.35);
    shot("42-name");
    await tap("Quests");
    await see("Quest log", 10);
    await sleep(1500);
    shot("43-quests");
    audit("quests", D);
    await tap("Map");
    await sleep(1500);
    await tap("Back to the globe", 6).catch(() => {});
    await see("Where to next?", 10);
    await sleep(2500);
    shot("44-home-again");
  },
  async arrive() {
    step("walk to a place and check in there");
    const db = new ConvexHttpClient(process.env.CONVEX_URL ?? "http://127.0.0.1:3210");
    const { places } = await db.query(api.cities.get, { key: "bengaluru" });
    const place = places.find((p) => p.name === "Cubbon Park");
    adb("emu", "geo", "fix", "77.5946", "12.9716");
    await toCity();
    const y = panelTop() + 130 * D;
    for (let i = 0; i < 8 && !look().some((n) => /^Cubbon Park, Sight/.test(n.label) && n.x1 >= 0 && n.x2 <= W); i++) await swipe(W * 0.8, y, W * 0.15, y, 250);
    await tap(/^Cubbon Park, Sight/);
    await tap(/^(Start quest|Carry on)$/);
    await see("Stop", 20);
    await sleep(4000);
    // Half way first, so the directions can be seen to move along.
    adb("emu", "geo", "fix", String((77.5946 + place.lng) / 2), String((12.9716 + place.lat) / 2));
    await sleep(6000);
    shot("70-half-way");
    adb("emu", "geo", "fix", String(place.lng), String(place.lat));
    await see("You made it!", 25);
    await sleep(1500);
    shot("71-arrived");
    await tap("Check in");
    await see(/Quest done!|Level \d+!/, 30);
    await sleep(2800);
    shot("72-really-there");
    step("a photo");
    await tap("Add a photo");
    await sleep(3500);
    if (inFront() === "app.waylore") throw new Error("the camera did not open");
    // The camera is another app: its shutter, then its tick.
    const press = async (id) => { for (let i = 0; i < 12; i++) { const n = look().find((x) => id.test(x.label) || id.test(x.text)); if (n) { shell("input", "tap", String(Math.round(n.x)), String(Math.round(n.y))); await sleep(2500); return; } await sleep(700); } throw new Error(`the camera has no ${id}`); };
    if (look().some((n) => /^While using the app$/.test(n.text))) await press(/^While using the app$/);
    await press(/^(Shutter|Take photo)/i);
    await press(/^(Done|OK|Confirm)/i);
    await see(/^Photo saved/, 40);
    shot("73-photo-saved");
    await tap("Open the quest log");
    await see(/ done$/, 15);
    adb("emu", "geo", "fix", "77.5946", "12.9716");
    step("the picture to share");
    await tap("Story");
    await see("Share as a picture", 10);
    await tap("Share as a picture");
    await sleep(5000);
    if (inFront() === "app.waylore") problems.push("the share panel did not open");
    await key("KEYCODE_BACK");
    await sleep(800);
    shot("74-story");
  },
  async speak() {
    step("speaking to Pip");
    await toCity();
    await tap("Ask Pip");
    await tap("Ask by voice");
    await sleep(2500);
    shot("80-listening");
    await tap("Stop recording");
    // The virtual phone hears silence, so what matters is that the app says something sensible and carries on.
    await sleep(14000);
    shot("81-after-silence");
    await key("KEYCODE_BACK");
  },
  async large() {
    step("the largest text");
    shell("settings", "put", "system", "font_scale", "1.5");
    try {
      await toCity();
      shot("90-large-city");
      await tap(/^Bangalore Palace, Sight/, 20);
      await sleep(1500);
      shot("91-large-place");
      await key("KEYCODE_BACK");
      await tap("Passport");
      await see("Badges", 15);
      shot("92-large-passport");
      await tap("Quests");
      await sleep(1500);
      shot("93-large-quests");
      await tap("Ask Pip");
      await sleep(1200);
      shot("94-large-pip");
    } finally {
      shell("settings", "put", "system", "font_scale", "1.0");
    }
  },
  async offline() {
    step("save the city");
    await toCity();
    await swipe(W / 2, panelTop() + 20, W / 2, H * 0.12, 300);
    await tap(/^Save .* for offline$/, 6).catch(() => console.log("  (already saved)"));
    await see("Saved on this phone", 170);
    shot("50-saved");
    await key("KEYCODE_BACK");
    step("no connection");
    // The backend is reached over USB, so cutting that and the radios is what a dead zone looks like.
    adb("reverse", "--remove", "tcp:3210");
    shell("cmd", "connectivity", "airplane-mode", "enable");
    try {
      await open(true);
      await see(/You're offline/, 40);
      await sleep(1500);
      shot("51-offline-home");
      await tap(/^Open Bengaluru/);
      await see(/side quests$/, 15);
      await sleep(4000);
      shot("52-offline-city");
      await tap("Open trip");
      await see(/ done$/, 15);
      await tap("Go");
      await see(/No signal, so no route/, 15);
      shot("53-offline-way");
      await tap("Check in from here");
      await see(/It counts as soon as/, 10);
      shot("54-kept-for-later");
      await tap("Ask Pip");
      await see(/I need a connection/, 8);
      await key("KEYCODE_BACK");
    } finally {
      shell("cmd", "connectivity", "airplane-mode", "disable");
      adb("reverse", "tcp:3210", "tcp:3210");
    }
    step("back online");
    await see(/counted: \+\d+ XP/, 60);
    shot("55-counted");
  },
  async friends() {
    step("a friend joins and appears on the map");
    const db = new ConvexHttpClient(process.env.CONVEX_URL ?? "http://127.0.0.1:3210");
    const guest = "f".repeat(64);
    const trips = JSON.parse(execFileSync(process.execPath, ["node_modules/convex/bin/main.js", "data", "trips", "--limit", "1", "--order", "desc", "--format", "jsonArray"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
    await db.mutation(api.users.save, { guest, name: "Asha" });
    const tripId = await db.mutation(api.trips.join, { guest, inviteCode: trips[0].inviteCode });
    await open(true);
    await tap(/^Carry on with/, 40);
    await see(/ done$/, 15);
    await db.mutation(api.crew.share, { guest, tripId, lat: 12.975, lng: 77.6, start: true });
    await sleep(2500);
    shot("60-friend");
    await swipe(W / 2, panelTop() + 20, W / 2, H * 0.12, 300);
    // Pins are drawn inside the map, so the panel says in words who is there.
    await see(/^Asha is on the map/, 15);
    await tap("Share");
    await see("Your crew can see you", 15);
    const seen = await db.query(api.crew.where, { guest, tripId });
    if (seen.length !== 2) problems.push("the friend cannot see the phone on the map");
    shot("61-sharing");
    await tap("Stop");
    await see("Show your crew where you are", 10);
    if ((await db.query(api.crew.where, { guest, tripId })).length !== 1) problems.push("stopping did not take the phone off the map");
    await db.mutation(api.trips.leave, { guest, tripId });
    step("an invite link opens the app");
    const made = await db.mutation(api.trips.create, { guest, cityKey: "bengaluru", startDate: "2027-02-05", endDate: "2027-02-06" });
    const code = (await db.query(api.trips.get, { guest, tripId: made })).trip.inviteCode;
    shell("am", "start", "-a", "android.intent.action.VIEW", "-d", `app.waylore://app/join/${code}`);
    await see("You're invited", 20);
    await sleep(1500);
    shot("62-invited");
    await tap("Your name");
    await type("Ben");
    await key("KEYCODE_BACK");
    await tap("Join trip");
    await see("Crew", 20);
    shot("63-joined");
    step("leaving");
    await tap("Trip options");
    await tap("Leave the trip");
    await see("Leave this trip?", 5);
    shot("64-leave");
    await tap("Leave the trip");
    await see("Quest log", 15);
    await db.mutation(api.trips.leave, { guest, tripId: made });
  },
};

const part = process.argv[2];
try {
  if (!parts[part]) throw new Error(`choose one of ${Object.keys(parts).join(", ")}`);
  await parts[part]();
} catch (e) {
  problems.push(`stopped: ${e.message}`);
  if (inFront() === "app.waylore") { shot(`failed-${part}`); console.log("  on screen:", words().slice(0, 25).join(" | ").slice(0, 600)); }
}
const crashed = crashes();
if (crashed.length) problems.push(`errors in the log:\n${crashed.join("\n").slice(0, 1500)}`);
console.log(problems.length ? `PROBLEMS\n${problems.join("\n")}` : `No problems: ${part}`);
process.exit(problems.length ? 1 : 0);
