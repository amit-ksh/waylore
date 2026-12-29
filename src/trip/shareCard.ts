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

/** Draws the trip as a 1080 by 1350 picture made only of real photos and real numbers. */
export async function drawCard(input: { title: string; dates: string; stats: [string, string][]; photos: Picture[] }): Promise<Blob> {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1350 });
  const g = canvas.getContext("2d")!;
  await document.fonts.ready;
  const font = (weight: number, size: number) => (g.font = `${weight} ${size}px "Plus Jakarta Sans Variable", sans-serif`);
  g.fillStyle = "#2c5a41";
  g.fillRect(0, 0, 1080, 1350);
  const images = (await Promise.all(input.photos.slice(0, 4).map((p) => (p ? load(p.url) : null)))).filter((i) => i !== null);
  const [lead, ...rest] = images;
  if (lead) cover(g, lead, 0, 0, 1080, rest.length ? 880 : 1350);
  rest.forEach((img, i) => cover(g, img, (1080 / rest.length) * i + (i ? 4 : 0), 884, 1080 / rest.length - (i ? 4 : 0), 466));
  const shade = g.createLinearGradient(0, 480, 0, 1350);
  shade.addColorStop(0, "rgba(6,16,10,0)");
  shade.addColorStop(0.55, "rgba(6,16,10,.78)");
  shade.addColorStop(1, "rgba(6,16,10,.92)");
  g.fillStyle = shade;
  g.fillRect(0, 480, 1080, 870);

  g.fillStyle = "#fff";
  let size = 92;
  while (font(600, size) && g.measureText(input.title).width > 940 && size > 48) size -= 4;
  g.fillText(input.title, 70, 1010);
  font(500, 38);
  g.fillText(input.dates, 70, 1068);
  input.stats.forEach(([value, label], i) => {
    const x = 70 + i * 310;
    g.fillStyle = "#fbd437";
    font(600, 80);
    g.fillText(value, x, 1205);
    g.fillStyle = "#fff";
    font(500, 30);
    g.fillText(label, x, 1252);
  });
  g.textAlign = "right";
  font(600, 34);
  g.fillText("waylore", 1010, 1068);
  return await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("Could not draw the picture"))), "image/jpeg", 0.9));
}
