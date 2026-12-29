// Plays the app on a real phone, one part at a time: node tests/phone/tour.mjs explore | play | plan | pip | me | offline
// Needs the guest build, the local backend with ALLOW_GUESTS=1, and `adb reverse tcp:3210 tcp:3210`.
import { audit, crashes, density, inFront, key, look, problems, see, shell, shot, size, sleep, smooth, swipe, tap, type, words } from "./drive.mjs";

const [W, H] = size();
const D = density();
const step = (s) => console.log(`- ${s}`);
const open = async (path = "") => { shell("am", "start", "-n", "app.waylore/.MainActivity"); await sleep(path ? 1500 : 2500); };
const panelTop = () => look().find((n) => /^Show (more|the map)$/.test(n.label))?.y ?? H * 0.6;

const parts = {
  async explore() {
    step("the globe");
    await open();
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
    await open();
    await tap(/^Bangalore Palace, Sight/, 30).catch(async () => { await tap("Map"); await tap(/^(Open|Bengaluru)/); await tap(/^Bangalore Palace, Sight/, 40); });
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
    await open();
    await tap("Ask Pip");
    await see(/^Ask Pip about/, 10);
    await sleep(800);
    shot("20-pip");
    audit("pip", D);
    await tap(/known for\?$/);
    await see(/^(Listen)$|I don't know/, 60);
    await sleep(700);
    shot("21-answer");
    await tap("Listen", 4).catch(() => {});
    await see("Stop", 4).catch(() => problems.push("Listen did not start speaking"));
    await tap("Question");
    await sleep(900);
    shot("22-typing");
    await type("How many people visited Vidhana Soudha yesterday");
    await tap("Ask");
    await see(/I don't know/, 70);
    shot("23-unknown");
    await key("KEYCODE_BACK");
  },
  async plan() {
    step("dates");
    await open();
    if (!look().some((n) => /^(Plan a trip|Open trip)$/.test(n.label))) { await tap("Map"); await sleep(1500); }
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
    await open();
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
  async offline() {
    step("save the city");
    await open();
    if (!look().some((n) => /side quests$/.test(n.text))) { await tap("Map"); await sleep(1500); await tap(/^Open Bengaluru/, 5).catch(() => {}); }
    await tap("All");
    await swipe(W / 2, panelTop() + 20, W / 2, H * 0.12, 300);
    await tap(/^Save .* for offline$/);
    await see("Saved on this phone", 170);
    shot("50-saved");
    await key("KEYCODE_BACK");
    step("no connection");
    // The backend is reached over USB, so cutting that and the radios is what a dead zone looks like.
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
