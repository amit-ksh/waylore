// Runs the end-to-end or browser tests against a real local backend, with stand-ins for the outside services.
//   node tests/run.mjs e2e | ui [walk | offline]
// Starts what it needs, puts every setting back afterwards, and clears the local test data.
import { execFileSync, spawn } from "node:child_process";
import { startStub } from "./e2e/stub.mjs";

const what = process.argv[2];
const node = process.execPath;
const convexBin = "node_modules/convex/bin/main.js";
const convex = (...args) => execFileSync(node, [convexBin, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
const up = async (url) => { for (let i = 0; i < 90; i++) { try { await fetch(url); return; } catch { await new Promise((r) => setTimeout(r, 1000)); } } throw new Error(`${url} did not start`); };
const running = [];
const start = (args, env = {}) => { const p = spawn(node, args, { stdio: "ignore", env: { ...process.env, ...env } }); running.push(p); return p; };

let failed = false;
let ready = false;
try {
  // The backend answers before this version's functions are in it, so wait until it says they are.
  let installed = Promise.resolve();
  try { await fetch("http://127.0.0.1:3210/version"); } catch {
    const dev = spawn(node, [convexBin, "dev"], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, CONVEX_AGENT_MODE: "anonymous" } });
    running.push(dev);
    installed = new Promise((done, fail) => {
      let said = "";
      const hear = (chunk) => { if ((said += chunk).includes("functions ready")) done(); };
      dev.stdout.on("data", hear);
      dev.stderr.on("data", hear);
      dev.on("exit", () => fail(new Error(`the backend stopped: ${said.slice(-400)}`)));
      setTimeout(() => fail(new Error(`the backend was not ready in two minutes: ${said.slice(-400)}`)), 120_000).unref();
    });
    installed.catch(() => {});
  }
  await up("http://127.0.0.1:3210/version");
  await installed;
  const stub = await startStub();
  const had = convex("env", "list");
  convex("env", "set", "SERVICES_STUB_URL", "http://127.0.0.1:4599");
  convex("env", "set", "ALLOW_GUESTS", "1");
  for (const key of ["GEOAPIFY_API_KEY", "FIRECRAWL_API_KEY", "FIREWORKS_API_KEY", "ASSEMBLYAI_API_KEY"]) if (!had.includes(key)) convex("env", "set", key, "stub");
  ready = true;
  await new Promise((r) => setTimeout(r, 6000));
  convex("run", "testing:reset");

  const run = (args, env = {}) => new Promise((done) => spawn(node, args, { stdio: "inherit", env: { ...process.env, ...env } }).on("exit", (code) => done(code === 0)));
  if (what === "ui") {
    if (!(await run(["node_modules/vite/bin/vite.js", "build", "--outDir", "dist-test", "--logLevel", "warn"], { VITE_GUEST_ONLY: "1", VITE_SENTRY_DSN: "" }))) throw new Error("build failed");
    start(["node_modules/vite/bin/vite.js", "preview", "--outDir", "dist-test", "--port", "4173", "--strictPort", "--host", "127.0.0.1"]);
    await up("http://127.0.0.1:4173");
    // Two scripts that share nothing but the city, so they can run side by side.
    failed = (await Promise.all((process.argv[3] ? [process.argv[3]] : ["walk", "offline"]).map((name) => run([`tests/ui/${name}.mjs`])))).includes(false);
  } else failed = !(await run(["node_modules/vitest/vitest.mjs", "run", "tests/e2e", "--testTimeout=60000", "--hookTimeout=60000"]));
  stub.close();
} catch (e) {
  console.error(e.message);
  failed = true;
} finally {
  if (ready) {
    // Stubbed data and settings must not be there when real keys are used.
    try { convex("run", "testing:reset"); } catch {}
    for (const key of ["SERVICES_STUB_URL", "ALLOW_GUESTS"]) try { convex("env", "remove", key); } catch {}
  }
  for (const p of running) p.kill();
}
process.exit(failed ? 1 : 0);
