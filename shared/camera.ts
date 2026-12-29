// Where the camera goes, worked out the same way for the website's map and the phone's.
export type Point = { lat: number; lng: number };
/** The camera that shows every point inside the space the panels leave free, allowing for tilt and tall pins. */
export function framing(screen: { width: number; height: number }, points: Point[], inset: { left: number; bottom: number; top: number }, pitch: number, bearing: number, closest: number) {
  const x = (p: Point) => (p.lng + 180) / 360;
  const y = (p: Point) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360)) / (2 * Math.PI);
  const turn = (-bearing * Math.PI) / 180;
  const flat = points.map((p) => ({ x: x(p) * Math.cos(turn) - y(p) * Math.sin(turn), y: x(p) * Math.sin(turn) + y(p) * Math.cos(turn) }));
  const [l, r] = [Math.min(...flat.map((p) => p.x)), Math.max(...flat.map((p) => p.x))];
  const [t, b] = [Math.min(...flat.map((p) => p.y)), Math.max(...flat.map((p) => p.y))];
  const w = Math.max(120, screen.width - inset.left - 84);
  const h = Math.max(120, screen.height - inset.top - inset.bottom - 104);
  // Tilted, the ground below the middle comes closer and spreads out, and the ground above shrinks away.
  // The library's camera stands 1.5 screens from the middle, which gives how much ground fits each way.
  const far = 1.5 * screen.height;
  const [sin, cos] = [Math.sin((pitch * Math.PI) / 180), Math.cos((pitch * Math.PI) / 180)];
  const below = (far * h) / 2 / (far * cos + (h / 2) * sin);
  const above = (far * h) / 2 / (far * cos - (h / 2) * sin);
  const spread = far / (far - below * sin);
  const scale = Math.min(512 * 2 ** closest, (below + above) / Math.max(1e-9, b - t), w / spread / Math.max(1e-9, r - l));
  const zoom = Math.log2(scale / 512);
  // Pins stand above their spot, so aim a little higher.
  const mid = { x: (l + r) / 2, y: t + ((b - t) * above) / (below + above) - 22 / (scale * cos) };
  const at = { x: mid.x * Math.cos(-turn) - mid.y * Math.sin(-turn), y: mid.x * Math.sin(-turn) + mid.y * Math.cos(-turn) };
  return { center: [at.x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * at.y))) * 180) / Math.PI] as [number, number], zoom, pitch, bearing };
}

/** A circle on the ground, for how close a check-in must be. */
export function circle(at: { lat: number; lng: number }, radius: number) {
  const ring = Array.from({ length: 49 }, (_, i) => {
    const a = (i / 48) * 2 * Math.PI;
    return [at.lng + ((radius / 111_320) * Math.cos(a)) / Math.cos((at.lat * Math.PI) / 180), at.lat + (radius / 110_540) * Math.sin(a)];
  });
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [ring] } };
}
