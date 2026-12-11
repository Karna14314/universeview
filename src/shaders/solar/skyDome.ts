/**
 * Deep-space dome backdrop, ported from the legacy deep-space module
 * (vertex lines 23819–23825, fragment 23826–23842): zenith/horizon gradient
 * with a tilted galactic dust band and warm dust rift.
 */
export const SKY_DOME_VERTEX_SHADER = /* glsl */ `
precision highp float;
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SKY_DOME_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
uniform vec3 uColorZenith;
uniform vec3 uColorHorizon;
uniform vec3 uColorBand;
uniform vec3 uColorWarm;
varying vec3 vDir;
void main() {
  float y = vDir.y * 0.5 + 0.5;
  float bandPlane = vDir.y * 0.88 + vDir.x * 0.34 - vDir.z * 0.32;
  float galacticBand = exp(-pow(bandPlane * 3.8, 2.0));
  float dustRift = smoothstep(0.18, 0.82, sin(vDir.x * 7.0 + vDir.z * 5.0) * 0.5 + 0.5);
  vec3 col = mix(uColorZenith, uColorHorizon, smoothstep(0.15, 0.85, y));
  col = mix(col, uColorBand, galacticBand * (0.55 - dustRift * 0.18));
  col = mix(col, uColorWarm, galacticBand * dustRift * 0.28);
  gl_FragColor = vec4(col, 1.0);
}
`;
