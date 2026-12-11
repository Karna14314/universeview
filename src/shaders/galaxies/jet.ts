/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27860–27860, 27861–27861.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const GALAXY_JET_VERTEX_SHADER = `
precision highp float;
varying vec3 vLocal; void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const GALAXY_JET_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; uniform float uOpacity; varying vec3 vLocal; void main() { float along = clamp((vLocal.y - 280.0)/32000.0,0.0,1.0); float knots = 0.65 + 0.35*sin(along*46.0 - uTime*3.5); float fade = smoothstep(0.0,0.04,along)*(1.0-smoothstep(0.45,1.0,along)); gl_FragColor = vec4(mix(vec3(0.85,0.96,1.0), vec3(0.42,0.56,1.0), along)*knots, fade*uOpacity); }
`;
