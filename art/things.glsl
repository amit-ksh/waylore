// One toy for each kind of quest, and the things a quest gives you.
#define EYE vec3(-2.3, 2.1, 7.2)
#define MIDDLE vec3(0.0)
#define LENS 5.6
float scene(vec3 p) {
  best = 1e9;
#ifdef TOY_sight
  // a little temple
  near(box(p - vec3(0.0, -0.93, 0.0), vec3(1.10, 0.11, 0.78), 0.05), VIOLET);
  near(box(p - vec3(0.0, -0.72, 0.0), vec3(0.96, 0.11, 0.64), 0.05), LILAC);
  vec3 c = p; c.x = abs(abs(c.x) - 0.47) - 0.235; c.z = abs(c.z) - 0.38; c.y += 0.18;
  near(can(c, 0.115, 0.46, 0.03), WHITE);
  near(box(vec3(c.x, abs(c.y) - 0.41, c.z), vec3(0.155, 0.055, 0.155), 0.03), WHITE);
  near(box(p - vec3(0.0, -0.10, 0.0), vec3(0.62, 0.50, 0.30), 0.04), LILAC * vec3(0.86, 0.82, 0.95));
  near(box(p - vec3(0.0, 0.38, 0.0), vec3(0.98, 0.11, 0.66), 0.05), LILAC);
  vec3 t = p - vec3(0.0, 0.48, 0.0);
  float roof = max(dot(vec2(abs(t.x), t.y), normalize(vec2(0.56, 1.0))) - 0.47, max(-t.y, abs(t.z) - 0.60)) - 0.06;
  near(roof * 0.9, VIOLET);
  near(ball(p - vec3(0.0, 0.70, 0.64), 0.12), SUN);
#endif
#ifdef TOY_food
  // a bowl worth crossing town for
  vec3 b = p - vec3(0.0, 0.05, 0.0);
  float bowl = max(ball(b, 0.98), b.y) ;
  bowl = max(bowl, -ball(b, 0.86)) - 0.035;
  near(bowl, abs(b.y + 0.26) < 0.075 ? WHITE : ORANGE);
  near(can(p - vec3(0.0, -0.93, 0.0), 0.42, 0.09, 0.05), ORANGE * vec3(0.95, 0.85, 0.8));
  near(can(b - vec3(0.0, -0.10, 0.0), 0.88, 0.06, 0.03), vec3(1.0, 0.80, 0.42));
  vec3 e = b - vec3(-0.30, 0.02, 0.36); e.xy = turn(0.35) * e.xy;
  float egghalf = max(egg(e, vec3(0.32, 0.30, 0.27)), e.y - 0.10) - 0.02;
  near(egghalf, length(e.xz) < 0.155 && e.y > 0.07 ? vec3(1.0, 0.66, 0.10) : WHITE);
  near(ball(b - vec3(0.34, 0.06, 0.40), 0.19), RED);
  near(ball(b - vec3(0.02, 0.03, 0.62), 0.12), RED * vec3(1.0, 1.3, 1.1));
  vec3 l = b - vec3(0.05, -0.02, -0.12); l.xy = turn(0.5) * l.xy; near(leaf(l, 0.72), LEAF);
  l = b - vec3(-0.12, -0.02, -0.18); l.xy = turn(-0.45) * l.xy; near(leaf(l, 0.62), LEAF * vec3(1.2, 1.1, 1.0));
  near(rod(b, vec3(0.30, 0.02, -0.05), vec3(1.02, 1.00, -0.40), 0.042), WOOD);
  near(rod(b, vec3(0.46, 0.02, 0.00), vec3(1.18, 0.88, -0.30), 0.042), WOOD);
#endif
#ifdef TOY_activity
  // a hot-air balloon
  vec3 b = p - vec3(0.0, -0.22, 0.0);
  float an = atan(b.x, b.z) / PI * 4.0;
  near(drop(b, 0.24, 0.80, 0.58), fract(an) < 0.5 ? BLUE : WHITE);
  near(ring((b - vec3(0.0, -0.20, 0.0)).xzy, 0.20, 0.045), SUN);
  near(box(p - vec3(0.0, -0.98, 0.0), vec3(0.23, 0.17, 0.23), 0.06), WOOD);
  near(box(p - vec3(0.0, -0.82, 0.0), vec3(0.26, 0.045, 0.26), 0.04), WOOD * 0.8);
  vec3 r = vec3(abs(p.x), p.y, abs(p.z));
  near(rod(r, vec3(0.19, -0.82, 0.19), vec3(0.15, -0.44, 0.13), 0.02), WHITE);
#endif
#ifdef TOY_event
  // a calendar with a star on it
  vec3 q = p; q.xz = turn(0.12) * q.xz;
  near(box(q - vec3(0.0, -0.10, 0.0), vec3(0.86, 0.86, 0.24), 0.16), q.y > 0.32 ? PINK : WHITE);
  vec3 h = vec3(abs(q.x) - 0.42, q.y - 0.76, q.z);
  near(rod(h, vec3(0.0, -0.16, 0.0), vec3(0.0, 0.16, 0.0), 0.075), SUN);
  near(plate(star(q.xy - vec2(0.0, -0.28), 0.40) - 0.03, q.z - 0.25, 0.09, 0.05), PINK);
#endif
#ifdef TOY_coin
  vec3 q = p; q.xz = turn(0.18) * q.xz;
  near(disc(q, 0.98, 0.17, 0.08), SUN);
  near(ring(q - vec3(0.0, 0.0, 0.16), 0.82, 0.055), SUN * vec3(1.0, 0.90, 0.6));
  near(plate(star(q.xy, 0.50) - 0.04, q.z - 0.17, 0.09, 0.05), LIME);
#endif
#ifdef TOY_flag
  near(can(p - vec3(-0.42, -0.95, 0.0), 0.44, 0.10, 0.07), GREEN);
  near(can(p - vec3(-0.42, -0.02, 0.0), 0.062, 0.98, 0.05), WHITE);
  near(ball(p - vec3(-0.42, 1.0, 0.0), 0.11), SUN);
  vec3 g = p - vec3(0.20, 0.50, 0.10 * sin(p.x * 4.2 + 1.2));
  near(box(g, vec3(0.62, 0.38, 0.075), 0.06) * 0.8, LIME);
  near(plate(star(g.xy + vec2(0.02, 0.0), 0.19) - 0.02, g.z - 0.075, 0.03, 0.02) * 0.8, INK * 2.0);
#endif
#ifdef TOY_chest
  vec3 q = p - vec3(0.0, -0.12, 0.0);
  near(box(q - vec3(0.0, -0.40, 0.0), vec3(0.96, 0.44, 0.62), 0.07), WOOD);
  vec3 l = q - vec3(0.0, 0.10, 0.0);
  float lid = max(length(l.yz) - 0.60, max(abs(l.x) - 0.92, -l.y)) - 0.04;
  near(lid, WOOD * vec3(1.05, 0.98, 0.9));
  float strap = max(max(length(l.yz) - 0.66, abs(abs(l.x) - 0.60) - 0.09), -l.y) - 0.03;
  near(strap, SUN);
  vec3 s = q - vec3(0.0, -0.40, 0.0); s.x = abs(s.x) - 0.60;
  near(box(s, vec3(0.115, 0.46, 0.67), 0.04), SUN);
  near(box(q - vec3(0.0, 0.05, 0.0), vec3(1.0, 0.075, 0.67), 0.05), SUN);
  near(box(q - vec3(0.0, 0.0, 0.70), vec3(0.17, 0.20, 0.09), 0.07), LIME);
  near(disc(q - vec3(0.0, 0.02, 0.79), 0.05, 0.02, 0.01), INK);
#endif
#ifdef TOY_compass
  vec3 q = p; q.xz = turn(0.18) * q.xz;
  near(disc(q, 0.98, 0.20, 0.10), GREEN);
  near(disc(q - vec3(0.0, 0.0, 0.14), 0.78, 0.10, 0.04), WHITE);
  near(ring(q - vec3(0.0, 0.0, 0.21), 0.82, 0.05), SUN);
  vec3 n1 = q - vec3(0.0, 0.0, 0.32); n1.xy = turn(-0.62) * n1.xy;
  float needle = plate(dot(abs(n1.xy), normalize(vec2(3.2, 1.0))) - 0.17, n1.z, 0.05, 0.03);
  near(needle, n1.y > 0.0 ? RED : BLUE);
  near(ball(q - vec3(0.0, 0.0, 0.36), 0.085), SUN);
#endif
#ifdef TOY_flame
  // a flame for a streak: a round belly drawn up to a curl
  vec3 q = p - vec3(0.0, -0.42, 0.0);
  q.x += 0.16 * sin(q.y * 2.6) * smoothstep(-0.2, 1.4, q.y);
  float f = melt(drop(q, 0.62, 0.05, 1.42), drop(q - vec3(0.42, 0.02, 0.0), 0.30, 0.03, 0.78), 0.16);
  near(f * 0.8, ORANGE);
  vec3 i = q - vec3(-0.12, -0.12, 0.36);
  near(drop(i, 0.36, 0.04, 0.72) * 0.8, SUN);
#endif
#ifdef TOY_suitcase
  near(box(p - vec3(0.0, -0.14, 0.0), vec3(0.72, 0.80, 0.36), 0.18), ORANGE);
  vec3 s = p - vec3(0.0, -0.14, 0.0); s.x = abs(s.x) - 0.36;
  near(box(s, vec3(0.075, 0.815, 0.375), 0.05), WHITE);
  vec3 h = p - vec3(0.0, 0.72, 0.0); h.x = abs(h.x);
  near(min(rod(h, vec3(0.26, -0.1, 0.0), vec3(0.26, 0.26, 0.0), 0.05), rod(h, vec3(0.0, 0.26, 0.0), vec3(0.26, 0.26, 0.0), 0.06)), INK * 2.4);
  vec3 w = p - vec3(0.0, -0.98, 0.0); w.x = abs(w.x) - 0.46;
  near(disc(w.zyx, 0.13, 0.07, 0.04), INK * 2.4);
  near(disc(p - vec3(0.0, -0.14, 0.36), 0.20, 0.05, 0.03), LIME);
#endif
  return best;
}
vec3 skin(vec3 p, vec3 n, vec3 c) { return c; }
