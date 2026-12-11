/**
 * Layered 5-octave fbm nebula billboards, ported from the legacy deep-space
 * module (`nebulaVert` line 23974, `nebulaShaderFrag` lines 23975–24008):
 * domain-warped filaments with a dark-dust variant.
 */
export const NEBULA_VERTEX_SHADER = /* glsl */ `
precision highp float;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const NEBULA_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uSeed;
uniform float uTime;
uniform float uOpacity;
uniform float uIsDark;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = rot * p * 2.05; a *= 0.5; }
  return v;
}
void main() {
  vec2 centered = (vUv - 0.5) * 2.0;
  float falloff = smoothstep(1.0, 0.08, length(centered));
  vec2 q = centered * 2.2 + vec2(uSeed * 3.1, uSeed * 1.7);
  float n1 = fbm(q + vec2(uTime * 0.008, -uTime * 0.005));
  float n2 = fbm(q * 1.8 - n1 * 1.4);
  float filaments = smoothstep(0.28, 0.88, n2) * falloff;
  if (uIsDark > 0.5) {
    gl_FragColor = vec4(0.01, 0.02, 0.04, filaments * uOpacity);
  } else {
    vec3 col = mix(uColorA, uColorB, smoothstep(0.2, 0.85, n1));
    gl_FragColor = vec4(col * (0.8 + n2 * 0.6), filaments * uOpacity);
  }
}
`;
