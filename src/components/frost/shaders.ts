// Fullscreen halftone background, drawn behind the 3D scene.
// A slow, folding field of cyan (domain-warped noise) printed as dots on a
// rotated grid: small pale dots where it is thin, deep blue where it is dense,
// with a little pink caught in the folds. Densest around the focus point.

export const bgVert = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const bgFrag = /* glsl */ `
varying vec2 vUv;
uniform vec2 uRes;      // drawing buffer, device px
uniform float uCell;    // dot pitch, device px
uniform float uTime;
uniform vec2 uFocus;    // 0..1 of the screen
uniform float uFocusR;  // in screen heights
uniform float uGlow;    // 0..1, how much of the field is showing
uniform vec3 uBg;
uniform vec3 uLight;
uniform vec3 uCyan;
uniform vec3 uDeep;
uniform vec3 uPink;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = p * 2.02 + 17.3;
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 px = vUv * uRes;
  const float ang = 0.3;
  mat2 rot = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  mat2 inv = mat2(cos(ang), sin(ang), -sin(ang), cos(ang));
  vec2 q = rot * px / uCell;
  vec2 cell = floor(q) + 0.5;
  vec2 local = q - cell;
  vec2 c = (inv * (cell * uCell)) / uRes.y; // cell centre, in screen heights

  // folding bands: noise warped by noise, drifting slowly
  float t = uTime * 0.035;
  vec2 w = vec2(fbm(c * 1.1 + vec2(t, 0.0)), fbm(c * 1.1 + vec2(4.1, -t)));
  float band = fbm(c * 1.3 + w * 1.8 + vec2(-t * 0.6, t * 0.4));
  float field = smoothstep(0.36, 0.78, band);

  vec2 focus = vec2(uFocus.x * uRes.x / uRes.y, uFocus.y);
  float d = length(c - focus) / max(uFocusR, 0.0001);
  float near = exp(-d * d * 1.4);
  float f = clamp(field * (0.12 + 0.95 * near) * uGlow, 0.0, 1.0);

  float r = 0.64 * sqrt(f);
  float aa = 1.2 / uCell;
  float dotMask = (1.0 - smoothstep(r - aa, r + aa, length(local))) * step(0.025, f);

  vec3 ramp = mix(uLight, uCyan, smoothstep(0.05, 0.5, f));
  ramp = mix(ramp, uDeep, smoothstep(0.62, 1.0, f));
  // pink caught where the folds turn
  float fold = smoothstep(0.62, 0.7, w.x) * smoothstep(0.3, 0.7, f);
  ramp = mix(ramp, uPink, fold * 0.55);

  vec3 col = mix(uBg, ramp, dotMask);
  col += (hash(px + fract(uTime) * 91.0) - 0.5) * 0.01; // fine paper grain
  gl_FragColor = vec4(col, 1.0);
}
`;
