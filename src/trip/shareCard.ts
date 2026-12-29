import type { Picture } from "../ui";

const load = (url: string) =>
  new Promise<HTMLImageElement | null>((done) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = url;
  });

/** Fills a box with an image, cropped from its centre. */
function cover(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const s = Math.max(w / img.width, h / img.height);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  g.drawImage(img, x + (w - img.width * s) / 2, y + (h - img.height * s) / 2, img.width * s, img.height * s);
  g.restore();
}

/** Draws the trip as a 1080 by 1350 picture made only of real photos and real numbers, with Pip on top. */
export async function drawCard(input: { title: string; dates: string; stats: [string, string][]; photos: Picture[] }): Promise<Blob> {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1350 });
  const g = canvas.getContext("2d")!;
  await document.fonts.load('800 80px "Gabarito Variable"');
  const font = (weight: number, size: number) => (g.font = `${weight} ${size}px "Gabarito Variable", sans-serif`);
  g.fillStyle = "#d7f64a";
  g.fillRect(0, 0, 1080, 1350);
  const [pip, ...loaded] = await Promise.all([load("/toys/pip-cheer.webp"), ...input.photos.slice(0, 4).map((p) => (p ? load(p.url) : null))]);
  const [lead, ...rest] = loaded.filter((i) => i !== null);

  // The photos sit in one rounded frame, the first one large.
  g.save();
  g.beginPath();
  g.roundRect(44, 44, 992, 800, 56);
  g.clip();
  g.fillStyle = "#10130f";
  g.fillRect(44, 44, 992, 800);
  if (lead) cover(g, lead, 44, 44, 992, rest.length ? 560 : 800);
  const w = 992 / Math.max(1, rest.length);
  rest.forEach((img, i) => cover(g, img, 44 + w * i + (i ? 8 : 0), 612, w - (i ? 8 : 0), 232));
  g.restore();
  if (pip) g.drawImage(pip, 716, 690, 350, 350);

  g.fillStyle = "#10130f";
  let size = 96;
  while (font(800, size) && g.measureText(input.title).width > 640 && size > 48) size -= 4;
  g.fillText(input.title, 60, 958);
  font(600, 40);
  g.fillText(input.dates, 60, 1014);
  g.beginPath();
  g.roundRect(44, 1066, 992, 176, 44);
  g.fill();
  input.stats.forEach(([value, label], i) => {
    const x = 88 + i * 318;
    g.fillStyle = "#d7f64a";
    font(800, 78);
    g.fillText(value, x, 1156);
    g.fillStyle = "#fff";
    font(600, 32);
    g.fillText(label, x, 1204);
  });
  g.fillStyle = "#10130f";
  font(800, 44);
  g.fillText("waylore", 60, 1312);
  g.textAlign = "right";
  font(600, 30);
  g.fillText("The map that plays like a game", 1020, 1310);
  return await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("Could not draw the picture"))), "image/jpeg", 0.9));
}
