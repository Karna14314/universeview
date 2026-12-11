/**
 * Planet atmosphere fresnel shell, ported verbatim from the legacy
 * `createAtmosphereMaterial` (vertex lines 24941–24950, fragment
 * 24951–24960): BackSide additive shell, pow-3.1 fresnel, dayside-weighted
 * twilight tint. Rendered on a sphere scaled 1.12x the planet radius.
 */
export const ATMOSPHERE_VERTEX_SHADER = /* glsl */ `
precision highp float;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vViewDir;
void main() {
  vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  vViewDir = normalize(-mvPos.xyz);
  gl_Position = projectionMatrix * mvPos;
}
`;

export const ATMOSPHERE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;
uniform vec3 uColor;
uniform float uIntensity;
uniform vec3 uSunDir;
varying vec3 vNormal;
varying vec3 vWorldNormal;
varying vec3 vViewDir;
void main() {
  float fresnel = pow(clamp(1.0 + dot(vNormal, vViewDir), 0.0, 1.0), 3.1);
  float daySide = smoothstep(-0.35, 0.45, dot(vWorldNormal, normalize(uSunDir)));
  vec3 twilight = mix(uColor * vec3(1.15, 0.62, 0.45), uColor, smoothstep(0.0, 0.55, daySide));
  gl_FragColor = vec4(twilight, fresnel * uIntensity * (0.14 + 0.86 * daySide));
}
`;
