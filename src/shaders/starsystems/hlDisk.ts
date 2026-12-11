/**
 * Extracted verbatim from _reference/legacy-30k.html lines 25680–25680, 25681–25689.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const HL_DISK_VERTEX_SHADER = `
precision highp float;
varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const HL_DISK_FRAGMENT_SHADER = `
precision highp float;

          uniform float uTime; varying vec3 vPos;
          void main() {
            float r = length(vPos.xy), u = clamp((r - 6.2) / 39.8, 0.0, 1.0), ang = atan(vPos.y, vPos.x);
            float dust = (0.45 + 0.55 * (sin(u * 44.0) * 0.5 + 0.5)) * smoothstep(0.03, 0.06, abs(u - 0.24)) * smoothstep(0.03, 0.06, abs(u - 0.48)) * smoothstep(0.04, 0.07, abs(u - 0.73));
            float fade = smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.75, 1.0, u));
            gl_FragColor = vec4(mix(vec3(1.0, 0.85, 0.55), vec3(0.78, 0.34, 0.16), u), dust * fade * (0.88 + 0.12 * sin(ang * 3.0 - uTime * 1.1 + u * 8.0)) * 0.88);
          }
        
`;
