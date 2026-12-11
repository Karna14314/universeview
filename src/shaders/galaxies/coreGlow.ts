/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27683–27683, 27684–27693.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const GALAXY_CORE_GLOW_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const GALAXY_CORE_GLOW_FRAGMENT_SHADER = `
precision highp float;

            uniform vec3 uCoreColor; uniform float uOpacity; varying vec2 vUv;
            void main() {
              vec2 p = (vUv - 0.5) * 2.0;
              float r = length(p);
              if (r > 1.0) discard;
              float glow = (exp(-r * r * 11.0) * 0.72 + exp(-r * r * 3.4) * 0.28) * smoothstep(1.0, 0.16, r);
              gl_FragColor = vec4(uCoreColor, glow * uOpacity);
            }
          
`;
