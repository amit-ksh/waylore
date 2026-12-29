// Waylore's toys: Pip the map pin, and one toy for each kind of quest.
// Every shape is a distance field, so parts melt together like soft vinyl. render.mjs draws them.
precision highp float;
uniform vec2 size;
uniform vec2 jitter;

const float PI = 3.14159265;

// --- shapes ---
float ball(vec3 p, float r) { return length(p) - r; }
float egg(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.0) / b; }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float rod(vec3 p, vec3 a, vec3 b, float r) { vec3 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r; }
float ring(vec3 p, float R, float r) { return length(vec2(length(p.xy) - R, p.z)) - r; }
float disc(vec3 p, float R, float h, float r) { vec2 d = vec2(length(p.xy) - R + r, abs(p.z) - h + r); return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - r; }
float can(vec3 p, float R, float h, float r) { return disc(p.xzy, R, h, r); }
float drop(vec3 p, float r1, float r2, float h) { // a round cone standing on the origin
  float b = (r1 - r2) / h, a = sqrt(1.0 - b * b);
  vec2 q = vec2(length(p.xz), p.y);
  float k = dot(q, vec2(-b, a));
  if (k < 0.0) return length(q) - r1;
  if (k > a * h) return length(q - vec2(0.0, h)) - r2;
  return dot(q, vec2(a, b)) - r1;
}
float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
mat2 turn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float star(vec2 p, float r) { // five points
  const vec2 k1 = vec2(0.809016994, -0.587785252), k2 = vec2(-0.809016994, -0.587785252);
  p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x); p.y -= r;
  vec2 ba = 0.52 * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
float plate(float flat2, float z, float h, float r) { vec2 w = vec2(flat2 + r, abs(z) - h + r); return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r; }
float leaf(vec3 p, float len) { // lies along +y, folded down the middle
  p.y -= len * 0.5;
  p.z += abs(p.x) * 0.45;
  float w = 0.30 * len * 2.0 * (1.0 - 0.35 * p.y / len);
  return egg(p, vec3(w * 0.62, len * 0.56, 0.085)) * 0.55; // the fold stretches space, so step carefully
}

// --- colours ---
const vec3 SUN = vec3(1.0, 0.845, 0.22), LEAF = vec3(0.36, 0.80, 0.22), ORANGE = vec3(1.0, 0.47, 0.16), WHITE = vec3(0.985, 0.975, 0.95), INK = vec3(0.055, 0.065, 0.06);
const vec3 VIOLET = vec3(0.55, 0.42, 0.98), LILAC = vec3(0.80, 0.73, 1.0), BLUE = vec3(0.20, 0.62, 1.0), PINK = vec3(1.0, 0.36, 0.58), LIME = vec3(0.80, 0.94, 0.20), RED = vec3(0.97, 0.28, 0.25), WOOD = vec3(0.80, 0.52, 0.29), GREEN = vec3(0.12, 0.72, 0.42);

vec3 paint; // colour of the nearest part, set by near()
float best;
bool casting = false; // true while working out shadows
void near(float d, vec3 c) { if (d < best) { best = d; paint = c; } }

// SCENE goes here

vec2 march(vec3 ro, vec3 rd) {
  float t = 0.0;
  for (int i = 0; i < 160; i++) {
    float d = scene(ro + rd * t);
    if (d < 0.0007) return vec2(t, 1.0);
    t += d * 0.8;
    if (t > 12.0) break;
  }
  return vec2(t, 0.0);
}
vec3 normal(vec3 p) {
  vec2 e = vec2(0.0012, 0.0);
  return normalize(vec3(scene(p + e.xyy) - scene(p - e.xyy), scene(p + e.yxy) - scene(p - e.yxy), scene(p + e.yyx) - scene(p - e.yyx)));
}
float shade(vec3 p, vec3 l) {
  casting = true;
  float s = 1.0, t = 0.04;
  for (int i = 0; i < 90; i++) { float h = scene(p + l * t); s = min(s, 5.0 * h / t); t += clamp(h * 0.6, 0.012, 0.09); if (s < 0.0 || t > 2.6) break; }
  casting = false;
  s = clamp(s, 0.0, 1.0);
  return s * s * (3.0 - 2.0 * s);
}
float hollow(vec3 p, vec3 n) {
  float o = 0.0, w = 1.0;
  for (int i = 1; i <= 5; i++) { float h = 0.07 * float(i); o += (h - scene(p + n * h)) * w; w *= 0.72; }
  return clamp(1.0 - 1.15 * o, 0.0, 1.0);
}

void main() {
  vec2 uv = (gl_FragCoord.xy + jitter - 0.5 * size) / size.y * 2.0;
  vec3 ro = EYE;
  vec3 f = normalize(MIDDLE - ro), r = normalize(cross(f, vec3(0.0, 1.0, 0.0))), u = cross(r, f);
  vec3 rd = normalize(uv.x * r + uv.y * u + LENS * f);
  vec2 hit = march(ro, rd);
  if (hit.y < 0.5) { gl_FragColor = vec4(0.0); return; }
  vec3 p = ro + rd * hit.x;
  vec3 n = normal(p);
  best = 1e9; scene(p);
  vec3 c = pow(skin(p, n, paint), vec3(2.2));

  vec3 key = normalize(vec3(-0.55, 0.95, 0.85));
  float k = clamp((dot(n, key) + 0.28) / 1.28, 0.0, 1.0) * mix(0.35, 1.0, shade(p + n * 0.01, key));
  float o = hollow(p, n);
  float sky = 0.5 + 0.5 * n.y;
  float side = clamp(dot(n, normalize(vec3(0.9, 0.15, 0.35))), 0.0, 1.0);
  float edge = pow(1.0 - clamp(dot(n, -rd), 0.0, 1.0), 3.0);
  // Light passes a little way into vinyl, so shadows keep their colour instead of going grey.
  vec3 deep = c * c * 0.75 + c * 0.25;
  vec3 col = mix(deep * 0.55, c, k) * (0.72 + 0.42 * k);
  col += c * (0.26 * sky * o + 0.10 * side);
  col *= mix(0.62, 1.0, o);
  col += (0.20 * edge * sky + 0.05 * edge) * mix(vec3(1.0), c, 0.35);
  vec3 h1 = normalize(key - rd);
  col += 0.26 * pow(max(dot(n, h1), 0.0), 42.0) + 0.10 * pow(max(dot(n, h1), 0.0), 9.0) * 0.5;
  col = col / (1.0 + max(col - 0.82, 0.0) * 0.55);
  gl_FragColor = vec4(pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);
}
