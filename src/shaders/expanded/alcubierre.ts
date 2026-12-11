/**
 * Extracted verbatim from _reference/legacy-30k.html lines 28188–28188, 28189–28189.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const ALCUBIERRE_VERTEX_SHADER = `
precision highp float;
varying vec3 vPos; varying vec3 vN; varying vec3 vV; void main() { vPos = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }
`;

export const ALCUBIERRE_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; varying vec3 vPos; varying vec3 vN; varying vec3 vV; void main() { float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.8); float metric = smoothstep(-28.0, 28.0, vPos.z); float waves = 0.65 + 0.35 * sin(vPos.z * 0.45 - uTime * 3.8); vec3 col = mix(vec3(0.95, 0.35, 0.45), vec3(0.28, 0.88, 1.0), metric); gl_FragColor = vec4(col * waves, clamp((0.12 + rim * 0.85) * 0.75, 0.0, 0.92)); }
`;
