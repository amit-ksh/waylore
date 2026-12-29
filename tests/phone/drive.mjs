// Drives the installed app on a phone over USB, by what is on screen: node tests/phone/drive.mjs <script.mjs>
// It taps only inside Waylore, and takes pictures only while Waylore is in front.
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";

const ADB = process.env.ADB ?? "adb";
const APP = "app.waylore";
const OUT = process.env.SHOTS ?? "tests/phone/shots";
mkdirSync(OUT, { recursive: true });
export const adb = (...args) => execFileSync(ADB, args, { encoding: "utf8", maxBuffer: 64e6, stdio: ["ignore", "pipe", "pipe"] });
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const problems = [];
export const shell = (...a) => adb("shell", ...a);
export const inFront = () => /mCurrentFocus=.*?([\w.]+)\/[\w.]+/.exec(shell("dumpsys", "window"))?.[1];

/** Everything on screen, from Android's own accessibility tree. */
export function look() {
  let xml = "";
  for (let i = 0; i < 4 && !xml.includes("<node"); i++) {
    try { xml = adb("exec-out", "uiautomator", "dump", "/dev/tty"); } catch {}
  }
  const nodes = [...xml.matchAll(/<node ([^>]*)>/g)].map(([, a]) => {
    const get = (k) => (new RegExp(`(?:^| )${k}="([^"]*)"`).exec(a)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&#10;/g, " ");
    const [x1, y1, x2, y2] = (get("bounds").match(/-?\d+/g) ?? []).map(Number);
    return { pkg: get("package"), text: get("text"), label: get("content-desc"), type: get("class"), click: get("clickable") === "true", on: get("enabled") !== "false", x: (x1 + x2) / 2, y: (y1 + y2) / 2, w: x2 - x1, h: y2 - y1, x1, y1, x2, y2 };
  });
  return nodes;
}
const match = (n, what) => (what instanceof RegExp ? what.test(n.label) || what.test(n.text) : n.label === what || n.text === what);
export const words = () => look().filter((n) => n.pkg === APP).map((n) => n.text || n.label).filter(Boolean);
export async function see(what, seconds = 25) {
  const until = Date.now() + seconds * 1000;
  for (;;) {
    const hit = look().find((n) => n.pkg === APP && match(n, what) && n.w > 0 && n.h > 0);
    if (hit) return hit;
    if (Date.now() > until) throw new Error(`never saw ${what}`);
    await sleep(500);
  }
}
export async function tap(what, seconds = 20) {
  const until = Date.now() + seconds * 1000;
  for (;;) {
    const all = look().filter((n) => n.pkg === APP && match(n, what) && n.w > 0 && n.h > 0 && n.on);
    const hit = all.find((n) => n.click) ?? all[0];
    if (hit) {
      shell("input", "tap", String(Math.round(hit.x)), String(Math.round(hit.y)));
      await sleep(700);
      return hit;
    }
    if (Date.now() > until) throw new Error(`nothing to tap: ${what}`);
    await sleep(500);
  }
}
export async function type(text) {
  shell("input", "text", text.replace(/ /g, "%s"));
  await sleep(400);
}
export async function swipe(x1, y1, x2, y2, ms = 300) {
  shell("input", "swipe", ...[x1, y1, x2, y2, ms].map((n) => String(Math.round(n))));
  await sleep(900);
}
export const key = async (code) => { shell("input", "keyevent", code); await sleep(700); };
export function shot(name) {
  if (inFront() !== APP) return problems.push(`${name}: Waylore was not in front, so no picture was taken`);
  writeFileSync(`${OUT}/${name}.png`, execFileSync(ADB, ["exec-out", "screencap", "-p"], { maxBuffer: 64e6 }));
}
/** Frames drawn while something moves, as Android itself counted them. */
export async function smooth(label, act) {
  shell("dumpsys", "gfxinfo", APP, "reset");
  await act();
  const t = shell("dumpsys", "gfxinfo", APP);
  const n = (re) => Number(re.exec(t)?.[1] ?? NaN);
  console.log(`  ${label}: ${n(/Total frames rendered: (\d+)/)} frames, ${/Janky frames: \d+ \(([\d.]+%)\)/.exec(t)?.[1]} late, 90% within ${n(/90th percentile: (\d+)ms/)} ms`);
}
/** Buttons too small to hit, and buttons with no name for a screen reader. */
export function audit(name, density) {
  const nodes = look().filter((n) => n.pkg === APP && n.click && n.w > 0 && n.h > 0);
  for (const n of nodes) {
    const [w, h] = [n.w / density, n.h / density];
    if (!n.label && !n.text) problems.push(`${name}: a button at ${Math.round(n.x)},${Math.round(n.y)} has no name`);
    else if (Math.min(w, h) < 24 && !/OpenStreetMap/.test(n.label || n.text)) problems.push(`${name}: "${n.label || n.text}" is only ${Math.round(w)} by ${Math.round(h)}`);
  }
}
export const crashes = () => adb("logcat", "-d", "-v", "brief", "ReactNativeJS:E", "AndroidRuntime:E", "*:S").split("\n").filter((l) => l.includes("E/")).slice(-12);
export const density = () => Number(/(\d+)\s*$/.exec(shell("wm", "density").trim().split("\n").at(-1))[1]) / 160;
export const size = () => /(\d+)x(\d+)/.exec(shell("wm", "size")).slice(1).map(Number);
