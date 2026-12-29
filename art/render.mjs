// Draws every toy to a transparent WebP: node art/render.mjs [name ...]
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const base = read("toys.glsl");
const pip = read("pip.glsl");
const things = read("things.glsl");
const SIZE_OF = (name) => (name.startsWith("pip") ? 640 : 320);

const pose = (o) => {
  const p = { ARM_L: "vec3(-0.70, -0.66, 0.16)", ARM_R: "vec3(0.70, -0.66, 0.16)", LEAN: "0.0", HOP: "0.0", STRIDE: "0.0", FACE: 0, MOUTH: 0, HOLD: 0, LOOK: "vec2(0.0)", ...o };
  return Object.entries(p).map(([k, v]) => `#define ${k} ${v}`).join("\n") + "\n" + pip;
};
const toys = {
  pip: pose({}),
  "pip-wave": pose({ ARM_R: "vec3(0.92, 0.14, 0.20)", LEAN: "-0.05", MOUTH: 1 }),
  "pip-cheer": pose({ ARM_L: "vec3(-0.90, 0.24, 0.16)", ARM_R: "vec3(0.90, 0.24, 0.16)", FACE: 1, MOUTH: 1 }),
  "pip-think": pose({ ARM_R: "vec3(0.34, -0.20, 0.86)", LEAN: "0.07", LOOK: "vec2(0.045, 0.055)", MOUTH: 2 }),
  "pip-search": pose({ ARM_R: "vec3(0.74, -0.30, 0.42)", LEAN: "-0.06", HOLD: 1, LOOK: "vec2(0.04, -0.01)" }),
  "pip-walk": pose({ ARM_L: "vec3(-0.66, -0.58, 0.40)", ARM_R: "vec3(0.80, -0.22, 0.24)", LEAN: "-0.07", STRIDE: "0.17", HOLD: 2 }),
  "pip-sleep": pose({ LEAN: "0.13", FACE: 2, MOUTH: 2 }),
  "pip-oops": pose({ ARM_L: "vec3(-0.30, -0.22, 0.88)", LEAN: "0.05", LOOK: "vec2(-0.02, -0.02)", MOUTH: 3 }),
  ...Object.fromEntries(["sight", "food", "activity", "event", "coin", "flag", "chest", "compass", "suitcase", "flame"].map((n) => [n, `#define TOY_${n}\n${things}`])),
};

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(toys);
const out = new URL("../public/toys/", import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
for (const name of names) {
  const SIZE = SIZE_OF(name);
  const code = base.replace("// SCENE goes here", toys[name]);
  const url = await page.evaluate(async ({ code, SIZE, frame }) => {
    const big = SIZE * 2;
    const c = Object.assign(document.createElement("canvas"), { width: big, height: big });
    const gl = c.getContext("webgl", { alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, make(gl.VERTEX_SHADER, "attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }"));
    gl.attachShader(prog, make(gl.FRAGMENT_SHADER, code));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(gl.getUniformLocation(prog, "size"), big, big);
    gl.enable(gl.SCISSOR_TEST);
    const px = new Uint8Array(4); const step = big / 8;
    for (let y = 0; y < big; y += step) for (let x = 0; x < big; x += step) { gl.scissor(x, y, step, step); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
    const half = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
    const g = half.getContext("2d"); g.imageSmoothingQuality = "high";
    if (frame) g.drawImage(c, 0, 0, SIZE, SIZE);
    else {
      g.drawImage(c, 0, 0, SIZE, SIZE);
      const d = g.getImageData(0, 0, SIZE, SIZE).data; let l = SIZE, r = 0, t = SIZE, b = 0;
      for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 8) { const x = n % SIZE, y = (n / SIZE) | 0; l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
      const side = Math.max(r - l, b - t) * 1.04, k = big / SIZE;
      g.clearRect(0, 0, SIZE, SIZE);
      g.drawImage(c, ((l + r - side) / 2) * k, ((t + b - side) / 2) * k, side * k, side * k, 0, 0, SIZE, SIZE);
    }
    return half.toDataURL("image/webp", 0.92);
  }, { code, SIZE, frame: name.startsWith("pip") }).catch((e) => { console.log(name, "failed:", e.message.slice(0, 600)); return null; });
  if (url) { const data = Buffer.from(url.split(",")[1], "base64"); writeFileSync(new URL(`${name}.webp`, out), data); console.log(name, `${Math.round(data.length / 1024)} KB`); }
}
await browser.close();
