/**
 * Extracted verbatim from _reference/legacy-30k.html lines 24237–24245, 24246–24255.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const NAMED_STAR_VERTEX_SHADER = `
precision highp float;

          attribute vec3 aColor; attribute float aSize; uniform float uPixelRatio;
          varying vec3 vColor;
          void main() {
            vColor = aColor;
            gl_PointSize = aSize * uPixelRatio;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        
`;

export const NAMED_STAR_FRAGMENT_SHADER = `
precision highp float;

          varying vec3 vColor;
          void main() {
            vec2 uv = gl_PointCoord - 0.5; float d = length(uv);
            if (d > 0.5) discard;
            float core = exp(-d * d * 42.0);
            float halo = exp(-d * 8.5) * 0.35;
            gl_FragColor = vec4(vColor, core + halo);
          }
        
`;
