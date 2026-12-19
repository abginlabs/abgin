// GLSL ES 3.00 sources of the WebGL 2 optical backend (D-74). The math matches the CPU references in shape.ts and
// optics.ts: the signed distance of up to MAX_SHAPES rounded boxes with per-corner radii and circular or superellipse
// corners, combined by a polynomial smooth union (D-76) that leaves an individual shape's field unchanged, bevel
// profile h(t) = 1 - (1 - t)^2, Snell refraction toward the backdrop plane (D-52), lens magnification about the
// shapes' centers, and a bound on the displacement. Per-shape material values (tint, label, adaptation) are blended
// with the shapes' weights in the field, so a merged group has one continuous tint and one rim.
// Scattering is approximate: a mipmap level for the blur radius plus a ring of taps (5 in `balanced`, 13 in
// `ultra`), not an exact Gaussian. Colors are composited in sRGB-encoded space, as browsers composite the CSS
// tint. Output modes: 0 = material, 1 = backdrop (refraction and scattering only), 2 = encoded displacement.
// A text surface (D-112) replaces the shapes with the distance field of its letters (uField); its gradient comes from
// central differences, which shrink to zero on a stroke's center line, so refraction fades there instead of jumping.

export const VERTEX_SHADER = `#version 300 es
in vec2 aCorner;
uniform vec2 uSize;
out vec2 vPos;
void main() {
  // Surface-local device pixels, y down; the viewport covers exactly the surface.
  vPos = aCorner * uSize;
  gl_Position = vec4(aCorner.x * 2.0 - 1.0, 1.0 - aCorner.y * 2.0, 0.0, 1.0);
}`;

/**
 * The fragment shader for up to `maxShapes` shapes. The single-shape program avoids shape loops. In benchmarks
 * the group program took about twice as long to compile, so the backend compiles it only when a group needs it
 * (D-76).
 */
export const fragmentShader = (maxShapes: number): string => `#version 300 es
precision highp float;
precision highp int;
in vec2 vPos;
out vec4 outColor;

#define MAX_SHAPES ${maxShapes}

uniform sampler2D uSource;
uniform vec2 uSize;          // layer size, device px
uniform vec4 uRegion;        // the layer's rectangle in source px: x, y, width, height
uniform vec4 uVisible;       // visible image bounds in source px: x0, y0, x1, y1
uniform vec2 uNatural;       // source size in source px
uniform float uTexelScale;   // texels per source px (below 1 when a large source was downscaled)
uniform float uBevel, uThickness, uIor, uMaxShift, uLens, uBlur, uDispersion;  // lengths in device px
uniform int uTaps;           // 1, 5 (balanced), or 13 (ultra)
uniform float uSaturation, uBrightness, uSpecular, uRim, uEdge;
uniform vec2 uLight;         // unit vector toward the light, y down
uniform float uMinContrast;  // 0 disables the legibility floor; the target is per shape (uShapeB.z)
uniform int uMode;
uniform vec4 uVisibleUv;     // visible image bounds in texture coordinates: x0, y0, x1, y1

// Shapes (D-76), in layer device px. Material values are per shape and blended by the field's weights.
uniform int uShapeCount;               // 1 to MAX_SHAPES
uniform vec4 uShapeBox[MAX_SHAPES];    // center x, y; half width, half height
uniform vec4 uShapeRadii[MAX_SHAPES];  // top-left, top-right, bottom-right, bottom-left
uniform vec4 uShapeFill[MAX_SHAPES];   // design fill: straight sRGB color and alpha
uniform vec4 uShapeA[MAX_SHAPES];      // corner exponent, label luminance, base alpha (D-75), dim
uniform vec4 uShapeB[MAX_SHAPES];      // edge light scale, scattering scale (D-75), contrast target, glow (D-79)
uniform float uMergeK;                 // smooth-union radius, device px; 0: plain union
uniform float uMergeP;                 // smooth-union exponent (2 to 6)
uniform vec3 uPointer;                 // pointer x, y and light radius in layer device px; radius 0: none (D-79)
uniform sampler2D uField;              // text (D-112): signed distance to the letters in layer device px, negative inside
uniform float uFieldStep;              // step of the field's gradient in layer device px; 0: no text, the shapes above

float weights[MAX_SHAPES];

float srgbLum(vec3 c) {
  vec3 l = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
  return dot(l, vec3(0.2126, 0.7152, 0.0722));
}
bool legible(vec3 c, float label, float target) {
  float a = srgbLum(c);
  return (max(a, label) + 0.05) / (min(a, label) + 0.05) >= target;
}

// One corner's curve: signed distance (x) and normal (yz, toward the corner) at the offset q from the curve's center
// toward the corner, both components positive. Circular corners give the exact distance; superellipse corners the
// first-order estimate (L - r) / |grad L| of the p-norm L.
vec3 cornerField(vec2 q, float r, float e) {
  if (e == 2.0) {
    float l = length(q);
    return vec3(l - r, q / l);
  }
  float l = pow(pow(q.x, e) + pow(q.y, e), 1.0 / e);
  if (l <= 0.0) return vec3(-r, 1.0, 0.0);
  vec2 grad = pow(q / l, vec2(e - 1.0));
  float len = length(grad);
  return vec3((l - r) / len, grad / len);
}

// Signed distance (x) and outward normal (yz) of shape i for every radius CSS allows (D-77): the box cut by each
// corner's curve inside that corner's square. Adjacent squares never overlap; opposite ones can, when a radius passes
// the center line. Inside a square its curve replaces the corner's two edges; the nearest bound counts.
vec3 shapeField(int i, vec2 p) {
  vec4 box = uShapeBox[i];
  vec4 rr = uShapeRadii[i];
  float e = uShapeA[i].x;
  vec2 d = p - box.xy;
  vec4 edges = vec4(-d.x, d.x, -d.y, d.y) - box.zzww;  // left, right, top, bottom
  vec2 qtl = edges.xz + rr.x;
  vec2 qtr = edges.yz + rr.y;
  vec2 qbr = edges.yw + rr.z;
  vec2 qbl = edges.xw + rr.w;
  bool tl = min(qtl.x, qtl.y) > 0.0;
  bool tr = min(qtr.x, qtr.y) > 0.0;
  bool br = min(qbr.x, qbr.y) > 0.0;
  bool bl = min(qbl.x, qbl.y) > 0.0;
  vec3 f = vec3(-1e9, 0.0, 0.0);
  if (!tl && !bl) f = vec3(edges.x, -1.0, 0.0);
  if (!tr && !br && edges.y >= f.x) f = vec3(edges.y, 1.0, 0.0);
  if (!tl && !tr && edges.z >= f.x) f = vec3(edges.z, 0.0, -1.0);
  if (!bl && !br && edges.w >= f.x) f = vec3(edges.w, 0.0, 1.0);
  if (tl || tr) {
    vec3 c = cornerField(tl ? qtl : qtr, tl ? rr.x : rr.y, e);
    if (c.x >= f.x) f = vec3(c.x, tl ? -c.y : c.y, -c.z);
  }
  if (bl || br) {
    vec3 c = cornerField(bl ? qbl : qbr, bl ? rr.w : rr.z, e);
    if (c.x >= f.x) f = vec3(c.x, bl ? -c.y : c.y, c.z);
  }
  return f;
}

// The field of all shapes: a left fold of the polynomial smooth minimum f(h) = h^p / (2p) (shape.ts, sceneField).
// Fills weights[] with each shape's share. The gradient is the weighted sum of the normals (shorter than 1 where a
// junction blends two of them), which fades refraction and highlights smoothly across a junction.
vec3 textField(vec2 p) {
  vec2 texel = 1.0 / uSize;
  vec2 e = vec2(uFieldStep, 0.0);
  float d = texture(uField, p * texel).r;
  float gx = texture(uField, (p + e) * texel).r - texture(uField, (p - e) * texel).r;
  float gy = texture(uField, (p + e.yx) * texel).r - texture(uField, (p - e.yx) * texel).r;
  return vec3(d, vec2(gx, gy) / (2.0 * uFieldStep));
}

vec3 scene(vec2 p) {
  if (uFieldStep > 0.0) {
    weights[0] = 1.0;
    return textField(p);
  }
  vec3 acc = shapeField(0, p);
  weights[0] = 1.0;
  for (int i = 1; i < MAX_SHAPES; i++) {
    if (i >= uShapeCount) break;
    vec3 f = shapeField(i, p);
    float share;
    float dist;
    if (uMergeK > 0.0) {
      float h = max(uMergeK - abs(acc.x - f.x), 0.0) / uMergeK;
      float fp = 0.5 * pow(h, uMergeP - 1.0);
      dist = min(acc.x, f.x) - uMergeK * pow(h, uMergeP) / (2.0 * uMergeP);
      share = acc.x <= f.x ? 1.0 - fp : fp;
    } else {
      dist = min(acc.x, f.x);
      share = acc.x <= f.x ? 1.0 : 0.0;
    }
    for (int j = 0; j < MAX_SHAPES; j++) {
      if (j >= i) break;
      weights[j] *= share;
    }
    weights[i] = 1.0 - share;
    acc = vec3(dist, acc.yz * share + f.yz * (1.0 - share));
  }
  return acc;
}

vec2 rimOffset(float d, vec2 g, float ior) {
  float depth = -d;
  if (depth <= 0.0 || depth >= uBevel || uBevel <= 0.0 || uThickness <= 0.0 || ior <= 1.0) return vec2(0.0);
  float t = depth / uBevel;
  float slope = uThickness * 2.0 * (1.0 - t) / uBevel;
  vec3 n = normalize(vec3(slope * g, 1.0));
  vec3 r = refract(vec3(0.0, 0.0, -1.0), n, 1.0 / ior);
  float height = uThickness * (1.0 - (1.0 - t) * (1.0 - t));
  return r.xy / max(-r.z, 1e-3) * height;
}

vec2 displacement(float d, vec2 g, vec2 p, vec2 center, float ior) {
  vec2 v = rimOffset(d, g, ior) + (p - center) * (1.0 / (1.0 + 0.5 * uLens) - 1.0);
  float m = length(v);
  if (m > uMaxShift && m > 0.0) v *= uMaxShift / m;
  return v;
}

vec2 sourceUv(vec2 p, vec2 disp) {
  vec2 src = uRegion.xy + (p + disp) * (uRegion.zw / uSize);
  src = clamp(src, uVisible.xy + 0.5, max(uVisible.zw - 0.5, uVisible.xy + 0.5));
  return src / uNatural;
}

// Keeps a scattering tap, and the texels its mipmap level averages, inside the visible image: an object-fit crop
// must not leak pixels the page does not show (D-75). The inset is 1.5 texels of the coarser level in use.
vec2 inside(vec2 uv, float lod, vec2 texel) {
  vec2 inset = texel * 1.5 * exp2(ceil(lod));
  vec2 lo = uVisibleUv.xy + inset;
  return clamp(uv, lo, max(uVisibleUv.zw - inset, lo));
}

vec4 scatter(vec2 uv, float blur) {
  float radius = blur * (uRegion.z / uSize.x) * uTexelScale;  // blur radius in texels
  if (radius < 0.5) return textureLod(uSource, uv, 0.0);
  // The mip level averages about the blur radius; the taps smooth the box edges of that level. Ultra uses a
  // finer level and two rings, so thin high-contrast lines do not leave a tap pattern.
  bool ultra = uTaps >= 13;
  float lod = log2(max(radius * (ultra ? 0.6 : 1.0), 1.0));
  vec2 texel = 1.0 / vec2(textureSize(uSource, 0));
  vec4 sum = textureLod(uSource, inside(uv, lod, texel), lod) * 2.0;
  float weight = 2.0;
  if (uTaps >= 5) {
    float r = ultra ? 0.4 : 0.5;
    for (int i = 0; i < 4; i++) {
      float a = 0.7853982 + float(i) * 1.5707963;
      sum += textureLod(uSource, inside(uv + vec2(cos(a), sin(a)) * radius * r * texel, lod, texel), lod);
    }
    weight += 4.0;
  }
  if (ultra) {
    for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.7853982;
      sum += textureLod(uSource, inside(uv + vec2(cos(a), sin(a)) * radius * 0.85 * texel, lod, texel), lod) * 0.75;
    }
    weight += 6.0;
  }
  return sum / weight;
}

void main() {
  // Exact pixel centers keep nearest-edge ties consistent across atlas viewports.
  vec2 pixel = floor(vPos) + vec2(0.5);
  vec3 f = scene(pixel);
  float d = f.x;
  vec2 g = f.yz;
  // The distance over the gradient length gives a correct edge width at junctions; one shape keeps the exact
  // Phase 04 coverage (its gradient is a unit vector).
  float coverage = clamp(0.5 - (uShapeCount > 1 ? d / max(length(g), 0.25) : d), 0.0, 1.0);
  // Every pixel is written (no discard), so the shared canvas needs no clear between surfaces.
  if (coverage <= 0.0) { outColor = vec4(0.0); return; }
  // Per-pixel material: the shapes' values blended by their weights.
  vec4 fill = vec4(0.0);
  vec2 center = vec2(0.0);
  float baseAlpha = 0.0, dim = 0.0, lightScale = 0.0, blurScale = 0.0, glow = 0.0;
  for (int i = 0; i < MAX_SHAPES; i++) {
    if (i >= uShapeCount) break;
    float w = weights[i];
    fill += uShapeFill[i] * w;
    center += uShapeBox[i].xy * w;
    baseAlpha += uShapeA[i].z * w;
    dim += uShapeA[i].w * w;
    lightScale += uShapeB[i].x * w;
    blurScale += uShapeB[i].y * w;
    glow += uShapeB[i].w * w;
  }
  float blur = uBlur * blurScale;
  vec2 disp = displacement(d, g, pixel, center, uIor);
  if (uMode == 2) {
    outColor = vec4(uMaxShift > 0.0 ? disp / (2.0 * uMaxShift) + 0.5 : vec2(0.5), 0.5, 1.0);
    return;
  }
  vec4 src;
  if (uDispersion > 0.0) {
    vec4 green = scatter(sourceUv(pixel, disp), blur);
    float red = scatter(sourceUv(pixel, displacement(d, g, pixel, center, uIor * (1.0 - 0.03 * uDispersion))), blur).r;
    float blue = scatter(sourceUv(pixel, displacement(d, g, pixel, center, uIor * (1.0 + 0.03 * uDispersion))), blur).b;
    src = vec4(red, green.g, blue, green.a);
  } else {
    src = scatter(sourceUv(pixel, disp), blur);
  }
  // Textures are premultiplied; colors below are straight.
  vec3 col = src.a > 0.0 ? clamp(src.rgb / src.a, 0.0, 1.0) : vec3(0.0);
  if (uMode == 1) { outColor = vec4(col, 1.0) * src.a * coverage; return; }

  float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
  vec3 base = clamp(mix(vec3(luma), col, uSaturation) * uBrightness, 0.0, 1.0) * (1.0 - dim);
  float depth = -d;
  float rimZone = clamp(1.0 - depth / max(uBevel, 1.0), 0.0, 1.0);
  float facing = max(dot(g, uLight), 0.0);
  float spec = uSpecular * pow(facing, 6.0) * rimZone * rimZone;
  float rim = uRim * (1.0 - smoothstep(0.0, uEdge + 1.0, depth));
  // Interaction light (D-79): the rim and the highlight brighten and the surface lifts a little, most around the pointer.
  // It is part of the light the legibility floor attenuates.
  float spot = 0.0;
  if (uPointer.z > 0.0) {
    vec2 to = (pixel - uPointer.xy) / uPointer.z;
    spot = exp(-dot(to, to));
  }
  vec3 light = vec3(spec + rim * 0.6) * lightScale * (1.0 + 0.8 * glow) + vec3(glow * (0.06 + 0.18 * spot));
  float a = clamp(baseAlpha, 0.0, 1.0);
  vec3 c = clamp(mix(base, fill.rgb, a) + light, 0.0, 1.0);
  // Legibility floor (D-58): a pixel that would fall below the label contrast target gets only the extra tint
  // it needs; if the lighting alone breaks the target at full tint, the lighting is attenuated first. The rim
  // line (uEdge + 1 px) is exempt: labels never sit there.
  // In a group each contributing shape's floor is computed against its own label and target, and the results are
  // blended by the shapes' weights, so the tint stays continuous across a junction between different colors.
  if (uMinContrast > 0.0 && depth > uEdge + 1.0) {
    float aSum = 0.0, kSum = 0.0;
    for (int s = 0; s < MAX_SHAPES; s++) {
      if (s >= uShapeCount) break;
      float w = weights[s];
      if (w <= 0.0) continue;
      float label = uShapeA[s].y;
      float goal = uShapeB[s].z;
      float ks = 1.0;
      float as = a;
      if (!legible(c, label, goal)) {
        if (!legible(clamp(fill.rgb + light, 0.0, 1.0), label, goal)) {
          float lo = 0.0, hi = 1.0;
          for (int i = 0; i < 10; i++) {
            float m = 0.5 * (lo + hi);
            if (legible(clamp(fill.rgb + light * m, 0.0, 1.0), label, goal)) lo = m; else hi = m;
          }
          ks = lo;
        }
        float lo = a, hi = 1.0;
        for (int i = 0; i < 10; i++) {
          float m = 0.5 * (lo + hi);
          if (legible(clamp(mix(base, fill.rgb, m) + light * ks, 0.0, 1.0), label, goal)) hi = m; else lo = m;
        }
        as = hi;
      }
      aSum += w * as;
      kSum += w * ks;
    }
    a = aSum;
    c = clamp(mix(base, fill.rgb, a) + light * kSum, 0.0, 1.0);
  }
  float alpha = coverage * (src.a + (1.0 - src.a) * a);
  outColor = vec4(c * alpha, alpha);
}`;
