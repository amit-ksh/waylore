// Paints the world as one flat picture, which the phone app wraps around its globe: node art/globe.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright-core";
import { feature } from "topojson-client";

const world = JSON.parse(readFileSync(createRequire(import.meta.url).resolve("world-atlas/countries-50m.json"), "utf8"));
const land = feature(world, world.objects.land);
const browser = await chromium.launch({ channel: "msedge" });
const page = await browser.newPage();
const url = await page.evaluate(({ land }) => {
  const [w, h] = [2048, 1024];
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const g = c.getContext("2d");
  const at = ([lng, lat]) => [((lng + 180) / 360) * w, ((90 - lat) / 180) * h];
  g.fillStyle = "#8adcf8";
  g.fillRect(0, 0, w, h);
  g.beginPath();
  for (const f of land.features ?? [land]) for (const poly of f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates) for (const ring of poly) {
    // Follow each coast without jumping at the date line, then draw it once on each side.
    let shift = 0;
    const line = ring.map(([lng, lat], i) => { if (i) { const d = lng - ring[i - 1][0]; shift += d > 180 ? -360 : d < -180 ? 360 : 0; } return [lng + shift, lat]; });
    // Antarctica goes all the way round, so it is closed under the pole.
    if (shift) line.push([line.at(-1)[0], -90], [line[0][0], -90]);
    for (const turn of [-360, 0, 360]) { line.forEach(([lng, lat], i) => g[i ? "lineTo" : "moveTo"](...at([lng + turn, lat]))); g.closePath(); }
  }
  g.fillStyle = "#c4e88a";
  g.fill("evenodd");
  g.strokeStyle = "#9fcf62"; g.lineWidth = 1.2; g.stroke();
  return c.toDataURL("image/jpeg", 0.9);
}, { land });
writeFileSync(new URL("../mobile/assets/world.jpg", import.meta.url), Buffer.from(url.split(",")[1], "base64"));
await browser.close();
