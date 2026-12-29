// Pip: a map pin who came to life. ARM_L, ARM_R, LEAN, HOP, STRIDE, FACE and HOLD choose the pose.
#define EYE vec3(0.70, 0.62, 7.4)
#define MIDDLE vec3(0.0, 0.19, 0.0)
#define LENS 4.7
vec3 stand(vec3 p) { p.y -= HOP; p.xy = turn(LEAN) * p.xy; return p; }
float torso(vec3 p) { return drop(p - vec3(0.0, -0.80, 0.0), 0.33, 0.80, 1.08) * 0.96; }
float scene(vec3 q) {
  best = 1e9;
  vec3 p = stand(q);
  float d = torso(p);
  d = melt(d, rod(p, vec3(-0.50, -0.36, 0.06), ARM_L, 0.115), 0.12);
  d = melt(d, rod(p, vec3(0.50, -0.36, 0.06), ARM_R, 0.115), 0.12);
  d = melt(d, egg(p - vec3(-0.21, -1.10, 0.10 + STRIDE), vec3(0.165, 0.12, 0.21)), 0.09);
  d = melt(d, egg(p - vec3(0.21, -1.10, 0.10 - STRIDE), vec3(0.165, 0.12, 0.21)), 0.09);
  near(d, SUN);
  // sprout: thin leaves cast a jagged shadow, so they cast none
  if (!casting) {
  near(rod(p, vec3(0.0, 1.02, 0.0), vec3(0.02, 1.20, 0.0), 0.035), LEAF * 0.85);
  vec3 a = p - vec3(0.01, 1.17, 0.0); a.xy = turn(0.95) * a.xy; a.yz = turn(-0.35) * a.yz;
  near(leaf(a, 0.52), LEAF);
  vec3 b = p - vec3(0.02, 1.17, 0.0); b.xy = turn(-1.05) * b.xy; b.yz = turn(-0.30) * b.yz;
  near(leaf(b, 0.38), LEAF * vec3(1.18, 1.10, 1.0));
  }
  // explorer's scarf, hugging the taper
  vec3 s = p - vec3(0.0, -0.46, 0.0);
  s.yz = turn(0.10) * s.yz;
  float R = 0.535;
  near(length(vec2(length(s.xz) - R, s.y * 0.72)) - 0.085, ORANGE);
  vec3 kn = p - vec3(0.30, -0.53, 0.50);
  near(egg(kn, vec3(0.095, 0.085, 0.075)), ORANGE * vec3(1.0, 0.88, 0.8));
  vec3 t1 = kn - vec3(0.045, -0.15, 0.0); t1.xy = turn(0.25) * t1.xy;
  near(box(t1, vec3(0.062, 0.13, 0.026), 0.024), ORANGE);
  vec3 t2 = kn - vec3(-0.075, -0.13, 0.015); t2.xy = turn(-0.35) * t2.xy;
  near(box(t2, vec3(0.055, 0.11, 0.026), 0.024), ORANGE * vec3(1.0, 1.08, 1.1));
#if HOLD == 1
  // magnifying glass
  vec3 m = p - ARM_R - vec3(0.12, 0.34, 0.16); m.xy = turn(-0.35) * m.xy;
  near(ring(m, 0.27, 0.048), INK * 2.2);
  near(rod(m, vec3(0.0, -0.30, 0.0), vec3(0.0, -0.56, 0.0), 0.055), ORANGE);
  near(disc(m, 0.25, 0.016, 0.01), vec3(0.72, 0.90, 1.0));
#elif HOLD == 2
  // little flag
  vec3 m = p - ARM_R;
  near(rod(m, vec3(0.0, -0.18, 0.10), vec3(0.10, 0.78, 0.10), 0.026), WHITE);
  vec3 g = m - vec3(0.32, 0.60, 0.10 + 0.045 * sin(m.x * 9.0)); g.xy = turn(0.10) * g.xy;
  near(box(g, vec3(0.24, 0.15, 0.022), 0.02), LIME);
#endif
  return best;
}
float arc(vec2 p, float r, float w, float a) { // a smile when a > 0, a frown when a < 0
  p.y *= sign(a); float an = atan(p.x, -p.y);
  float d = abs(length(p) - r) - w;
  float lim = abs(a);
  vec2 e = r * vec2(sin(lim), -cos(lim));
  return abs(an) < lim ? d : min(length(p - e), length(p - e * vec2(-1.0, 1.0))) - w;
}
vec3 ink(vec3 c, float d, vec3 i) { return mix(i, c, smoothstep(-0.004, 0.006, d)); }
vec3 skin(vec3 q, vec3 n, vec3 c) {
  vec3 p = stand(q);
  if (abs(torso(p)) > 0.012 || p.z < 0.0 || c.b > 0.35 || c.r < 0.9 || c.g < 0.7) return c;
  c = mix(c, vec3(1.0, 0.90, 0.42), smoothstep(-0.2, -1.0, p.y) * 0.5);
  // cheeks
  for (int s = -1; s <= 1; s += 2) { vec2 k = (p.xy - vec2(0.46 * float(s), 0.03)) / vec2(0.145, 0.10); c = mix(c, vec3(1.0, 0.56, 0.32), 0.85 * smoothstep(1.15, 0.45, length(k))); }
  for (int s = -1; s <= 1; s += 2) {
    vec2 e = p.xy - vec2(0.285 * float(s), 0.19) - LOOK;
#if FACE == 0
    c = ink(c, (length(e / vec2(0.074, 0.094)) - 1.0) * 0.075, INK);
    c = ink(c, length(e - vec2(-0.022, 0.034)) - 0.024, WHITE);
    c = ink(c, length(e - vec2(0.026, -0.030)) - 0.011, WHITE);
#elif FACE == 1
    c = ink(c, arc(e + vec2(0.0, 0.055), 0.085, 0.024, -1.15), INK);
#elif FACE == 2
    c = ink(c, arc(e - vec2(0.0, 0.055), 0.085, 0.021, 1.05), INK);
#endif
  }
  vec2 m = p.xy - vec2(0.0, 0.085) - LOOK * 0.5;
#if MOUTH == 0
  c = ink(c, arc(m, 0.105, 0.019, 0.95), INK);
#elif MOUTH == 1
  float o = max(length((m + vec2(0.0, 0.02)) / vec2(0.135, 0.155)) - 1.0, (m.y + 0.02) / 0.13) * 0.13;
  c = ink(c, o - 0.012, INK);
  c = ink(c, max(o + 0.012, length(m + vec2(0.0, 0.155)) - 0.085), vec3(1.0, 0.42, 0.40));
#elif MOUTH == 2
  c = ink(c, length((m + vec2(0.0, 0.085)) / vec2(0.036, 0.042)) * 0.04 - 0.04, INK);
#elif MOUTH == 3
  c = ink(c, arc(m + vec2(0.0, 0.17), 0.085, 0.019, -0.95), INK);
#endif
  return c;
}
