/**
 * Sun core + corona shaders, ported from the legacy `createStar`
 * (core vertex lines 25201–25210, core fragment 25211–25249, corona vertex
 * line 25263, corona fragment 25264–25292): fbm granulation, magnetic
 * sunspots, quadratic limb darkening (u1=0.52, u2=0.24), chromosphere rim,
 * and a camera-facing streamer/diffraction corona billboard.
 */
export const SUN_CORE_VERTEX_SHADER = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vPos;
varying vec3 vViewDir;
void main() {
  vPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vViewDir = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

export const SUN_CORE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uColorCore;
uniform vec3 uColorEdge;
uniform float uFreq;
uniform float uSpotAmt;
varying vec3 vNormal;
varying vec3 vPos;
varying vec3 vViewDir;

float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float noise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
    mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
float fbm(vec3 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.05 + 1.3; a *= 0.5; }
  return s;
}
void main() {
  vec3 nPos = normalize(vPos);
  vec3 p = nPos * uFreq + vec3(uTime * 0.07, -uTime * 0.05, uTime * 0.04);
  float gran = fbm(p) * 0.65 + fbm(p * 2.4) * 0.35;
  float spots = smoothstep(0.68, 0.84, fbm(nPos * 2.2 - vec3(0.0, uTime * 0.02, 0.0))) * uSpotAmt;

  // Physical Quadratic Limb Darkening: I(mu) = 1 - u1*(1-mu) - u2*(1-mu)^2
  float mu = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
  float limb = 1.0 - 0.52 * (1.0 - mu) - 0.24 * pow(1.0 - mu, 2.0);

  vec3 hotCenter = uColorCore * 1.32;
  vec3 warmLimb = uColorEdge * 0.92;
  vec3 col = mix(warmLimb, hotCenter, clamp(limb * 0.72 + gran * 0.34, 0.0, 1.0));
  col *= (1.0 - spots * 0.68) * (0.90 + gran * 0.32);

  // Subtle chromosphere rim brightening at grazing angle
  float chromo = pow(1.0 - mu, 4.0) * 0.45;
  col += uColorEdge * chromo;
  gl_FragColor = vec4(col, 1.0);
}
`;

export const SUN_CORONA_VERTEX_SHADER = /* glsl */ `
precision highp float;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SUN_CORONA_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uColorCore;
uniform vec3 uColorCorona;
uniform float uSpikeGain;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y);
}
void main() {
  vec2 p = (vUv - 0.5) * 2.0;
  float r = length(p);
  if (r > 1.0) discard;
  float ang = atan(p.y, p.x);

  // Radial distance matched to sphere radius: sphere covers r ~ 1/3.2 = 0.3125
  float radialFade = exp(-max(0.0, r - 0.28) * 5.2) * smoothstep(1.0, 0.36, r);
  float streamers = 0.68 + 0.32 * noise(vec2(ang * 5.5, r * 3.0 - uTime * 0.25))
                  + 0.18 * sin(ang * 9.0 + uTime * 0.4);

  // Subtle optical diffraction rays
  float sx = exp(-abs(p.y) * 34.0) * exp(-abs(p.x) * 3.4);
  float sy = exp(-abs(p.x) * 34.0) * exp(-abs(p.y) * 3.4);
  float spikes = (sx + sy) * uSpikeGain * smoothstep(1.0, 0.25, r);

  vec3 col = mix(uColorCorona, uColorCore, exp(-max(0.0, r - 0.28) * 9.0));
  float alpha = clamp(radialFade * streamers * 0.72 + spikes, 0.0, 0.95);
  gl_FragColor = vec4(col, alpha);
}
`;
