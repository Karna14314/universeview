/**
 * Blackbody starfield points shader, ported from the legacy deep-space
 * module (vertex lines 23941–23953, fragment 23954–23967): per-star colour,
 * size and twinkle phase attributes, soft core/halo and diffraction spikes
 * on bright stars.
 */
export const STARFIELD_VERTEX_SHADER = /* glsl */ `
precision highp float;
attribute vec3 aColor;
attribute float aSize;
attribute float aPhase;
uniform float uTime;
uniform float uPixelRatio;
varying vec3 vColor;
varying float vAlpha;
varying float vBright;
void main() {
  vColor = aColor;
  vBright = smoothstep(10.0, 26.0, aSize);
  vAlpha = 0.84 + 0.16 * sin(uTime * 1.4 + aPhase);
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * uPixelRatio * (12000.0 / max(1200.0, -mvPos.z)), 1.0, 24.0);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const STARFIELD_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
varying vec3 vColor;
varying float vAlpha;
varying float vBright;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float core = exp(-d * d * 56.0);
  float halo = exp(-d * 10.5) * 0.28;
  float spikeX = exp(-abs(uv.y) * 44.0) * exp(-abs(uv.x) * 8.0);
  float spikeY = exp(-abs(uv.x) * 44.0) * exp(-abs(uv.y) * 8.0);
  float spikes = (spikeX + spikeY) * 0.36 * vBright;
  gl_FragColor = vec4(vColor, (core + halo + spikes) * vAlpha);
}
`;
