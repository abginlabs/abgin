// The programs of fog.ts, for WebGL 2. Everything is counted in CSS pixels from the top, and all colors as the photo has
// them.

export const QUAD: string = `#version 300 es
in vec2 at;
out vec2 v;
void main() { v = at * 0.5 + 0.5; gl_Position = vec4(at, 0.0, 1.0); }`;

// The hash counts with whole numbers, so both sides of a cell of the noise come to the same one: with fractions some
// graphics cards draw a line there.
const SHARED = `
uniform sampler2D sharpA, softA, sharpB, softB;
uniform vec4 cropA, cropB;    // where the window lies in the photo: x, y, width, height
uniform vec2 size;            // the window in pixels
uniform vec2 lean;            // the photo moves a little with the pointer
uniform vec3 wave;            // a breath: how far it has come, how far it has gone, and if there is one
uniform vec2 mouth;           // where the breath starts, 0 to 1, from the top

float hash(vec2 p) {
  uvec2 q = uvec2(ivec2(p * 64.0)) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  n = (n ^ (n >> 16)) * 2654435769u;
  return float(n >> 8) / 16777216.0;
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float cloud(vec2 p) { return noise(p) * 0.6 + noise(p * 2.3 + 7.0) * 0.3 + noise(p * 5.1 + 3.0) * 0.1; }

// From the window (0 to 1, from the top) into a photo.
vec2 into(vec4 crop, vec2 p) { return crop.xy + (p + lean) * crop.zw; }

// How far the breath is from here, with a soft, uneven edge.
float reach(vec2 p) {
  vec2 way = (p - mouth) * vec2(size.x / size.y, 1.0);
  return length(way) + (cloud(p * vec2(size.x / size.y, 1.0) * 3.0) - 0.5) * 0.35;
}
// 0 is the photo that was there, 1 the new one. It changes where the breath is thickest.
float turn(vec2 p) { return wave.z < 0.5 ? 0.0 : smoothstep(wave.x - 0.25, wave.x - 0.7, reach(p)); }
`;

export const PANE: string = `#version 300 es
precision highp float;
precision highp int;
in vec2 v;
out vec4 color;
${SHARED}
uniform sampler2D wiped;      // red: a hand, it fogs up again. green: writing, it stays
uniform vec4 fogA, fogB;      // start, bottom, edges, everywhere
uniform vec4 milkA, milkB;
uniform float breath;         // fog over the whole pane
uniform vec4 page;            // the words: their middle and half their size in pixels. Nobody can write where no fog is
uniform float note;           // how much of that fog has come
uniform float side;           // 1: the start is at the left, -1: at the right
uniform float tall;           // 1 when it is higher than wide: the words stand above and below what the photo shows

float settle(vec4 fog, vec2 p) {
  float x = side > 0.0 ? p.x : 1.0 - p.x;
  float start = mix(1.0 - smoothstep(0.12, 0.62, x), 1.0 - smoothstep(0.1, 0.5, p.y), tall);
  float bottom = smoothstep(mix(0.62, 0.42, tall), 1.0, p.y);
  vec2 e = abs(p - 0.5) * 2.0;
  float edge = smoothstep(0.72, 1.12, max(e.x, e.y) * 0.55 + length(e) * 0.45);
  float some = 1.0 - (1.0 - fog.x * start) * (1.0 - fog.y * bottom) * (1.0 - fog.z * edge) * (1.0 - fog.w);
  return some;
}

void main() {
  vec2 p = vec2(v.x, 1.0 - v.y);
  vec2 px = p * size;
  float t = turn(p);
  vec4 milk = mix(milkA, milkB, t);

  // Fog.
  float drift = cloud(p * vec2(size.x / size.y, 1.0) * 2.2 + 11.0);
  float fog = mix(settle(fogA, p), settle(fogB, p), t);
  fog = clamp(fog * (0.8 + drift * 0.42), 0.0, 1.0);
  fog = max(fog, breath * (0.82 + drift * 0.2));
  vec2 off = max(abs(px - page.xy) - page.zw * 0.5, 0.0) / (page.zw * 0.5 + max(90.0, page.w));
  fog = max(fog, note * (0.7 + drift * 0.3) * smoothstep(1.0, 0.1, length(off) + (drift - 0.5) * 0.5));

  // What a finger wiped off. Water stands along the edge of a stroke, so it bends the light there.
  vec2 one = 1.5 / size;
  vec2 marks = texture(wiped, v).rg;
  float gone = max(marks.r, marks.g);
  vec2 l = texture(wiped, v - vec2(one.x, 0)).rg, r = texture(wiped, v + vec2(one.x, 0)).rg;
  vec2 d = texture(wiped, v - vec2(0, one.y)).rg, u = texture(wiped, v + vec2(0, one.y)).rg;
  vec2 slope = vec2(max(l.r, l.g) - max(r.r, r.g), max(u.r, u.g) - max(d.r, d.g));
  float there = fog;
  fog *= 1.0 - smoothstep(0.12, 0.72, gone);

  // The fog is many small beads. Each one shows the room behind it upside down.
  // Two loose grids at odd angles, so nobody sees rows.
  vec2 inside = vec2(0.0);
  float bead = 0.0;
  for (int i = 0; i < 2; i++) {
    float a = i == 0 ? 0.62 : 2.17;
    vec2 cell = mat2(cos(a), sin(a), -sin(a), cos(a)) * px / (i == 0 ? 6.3 : 4.1);
    vec2 id = floor(cell);
    vec2 at = fract(cell) - 0.5 - (vec2(hash(id + 1.3), hash(id + 9.1)) - 0.5) * 0.62;
    float r0 = 0.08 + 0.3 * hash(id + 4.7);
    float b = smoothstep(r0, r0 - 0.16, length(at)) * (i == 0 ? 1.0 : 0.7) * step(0.35, hash(id + 2.9));
    if (b > bead) { bead = b; inside = mat2(cos(a), -sin(a), sin(a), cos(a)) * at; }
  }

  vec2 bend = slope * there * 0.02 + inside * bead * fog * vec2(-0.05);
  vec2 q = p + bend;
  vec3 clear = mix(texture(sharpA, into(cropA, q)).rgb, texture(sharpB, into(cropB, q)).rgb, t);
  vec3 soft = mix(texture(softA, into(cropA, q)).rgb, texture(softB, into(cropB, q)).rgb, t);
  vec3 misty = mix(soft, milk.rgb, milk.a);
  misty += (drift - 0.45) * 0.05;
  misty += bead * (0.045 * (inside.y < 0.0 ? -0.6 : 1.0)) * (0.35 + dot(soft, vec3(0.6)));

  vec3 c = mix(clear, misty, fog);
  float rim = clamp(dot(slope, normalize(vec2(0.6, -1.0))), -1.0, 1.0) * there;
  c += rim * 0.1;
  c += (hash(px + 0.5) - 0.5) / 160.0;
  color = vec4(c, 1.0);
}`;

/** A drop: a small lens that shows the room upside down, with light from above. */
export const DROP_POINTS: string = `#version 300 es
in vec4 drop;                 // x, y, radius in pixels, how long it is drawn out
uniform vec2 pane;
uniform float ratio;
out vec3 shape;
out vec2 middle;
void main() {
  middle = drop.xy / pane;
  shape = vec3(drop.z, drop.w, drop.z * 2.0 * (1.0 + drop.w) + 3.0);
  gl_Position = vec4(middle.x * 2.0 - 1.0, 1.0 - middle.y * 2.0, 0.0, 1.0);
  gl_PointSize = shape.z * ratio;
}`;

export const DROP: string = `#version 300 es
precision highp float;
precision highp int;
in vec3 shape;
in vec2 middle;
out vec4 color;
${SHARED}
void main() {
  vec2 q = (gl_PointCoord - 0.5) * shape.z;
  float radius = shape.x;
  // Drawn out upwards: the round end is below.
  float up = q.y < 0.0 ? 1.0 + shape.y * 1.6 : 1.0;
  float thin = q.y < 0.0 ? 1.0 - shape.y * 0.35 * smoothstep(0.0, radius * up, -q.y) : 1.0;
  vec2 n = vec2(q.x / (radius * thin), q.y / (radius * up));
  float far = length(n);
  float edge = smoothstep(1.0, 1.0 - 1.6 / radius, far);
  if (edge <= 0.0) discard;
  vec2 p = middle + q / size;
  float t = turn(p);
  vec2 look = p - n * far * vec2(0.09, 0.14) - n * 0.02;
  vec3 c = mix(texture(sharpA, into(cropA, look)).rgb, texture(sharpB, into(cropB, look)).rgb, t);
  c = c * (1.12 - 0.5 * smoothstep(0.55, 1.0, far) * smoothstep(0.5, -0.9, n.y)) + 0.02;
  c += smoothstep(0.42, 0.0, length(n - vec2(-0.32, -0.42))) * 0.6;
  c += smoothstep(0.75, 1.0, far) * smoothstep(0.1, 1.0, n.y) * 0.22;
  color = vec4(c, 1.0) * edge;
}`;

/** One touch of a finger on the map of what is wiped off. */
export const TOUCH_POINTS: string = `#version 300 es
in vec3 touch;
uniform vec2 pane;
uniform float ratio;
void main() {
  vec2 p = touch.xy / pane;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
  gl_PointSize = max(2.0, touch.z * 2.0 * ratio);
}`;

export const TOUCH: string = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 kind;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  color = vec4(kind * smoothstep(1.0, 0.45, d), 0.0, 1.0);
}`;

export const PLAIN: string = `#version 300 es
precision mediump float;
uniform vec4 fill;
out vec4 color;
void main() { color = fill; }`;
