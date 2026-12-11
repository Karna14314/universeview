/**
 * Extracted verbatim from _reference/legacy-30k.html lines 24398–24398, 24399–24427.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const GALAXY_PROXY_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const GALAXY_PROXY_FRAGMENT_SHADER = `
precision highp float;

            uniform vec3 uCore; uniform vec3 uArm; uniform float uKind; uniform float uAspect; uniform float uTilt; uniform float uOpacity;
            varying vec2 vUv;
            void main() {
              vec2 p = (vUv - 0.5) * 2.0;
              float c = cos(uTilt), s = sin(uTilt);
              vec2 rp = vec2(p.x * c - p.y * s, p.x * s + p.y * c);
              rp.y /= max(0.2, uAspect);
              float r = length(rp);
              if (r > 1.0) discard;
              float ang = atan(rp.y, rp.x);
              float core = exp(-r * r * 14.0);
              float disk = exp(-r * 3.6);
              float detail = 1.0;
              if (uKind < 0.5) detail = 0.6 + 0.4 * sin(ang * 2.0 - r * 7.5);
              else if (uKind > 3.5) {
                float ring = exp(-pow((r - 0.58) * 10.0, 2.0));
                gl_FragColor = vec4(mix(uCore, uArm, step(0.32, r)), (core * 0.9 + ring * 0.85) * smoothstep(1.0, 0.2, r) * uOpacity);
                return;
              } else if (uKind > 2.5) {
                float d1 = length(rp - vec2(-0.18, 0.05)), d2 = length(rp - vec2(0.18, -0.05));
                core = exp(-d1 * d1 * 22.0) + exp(-d2 * d2 * 22.0);
              } else if (uKind > 1.5) {
                detail = 0.55 + 0.45 * sin(rp.x * 9.0) * cos(rp.y * 8.0);
              }
              vec3 col = mix(uArm * detail, uCore, clamp(core * 1.15, 0.0, 1.0));
              gl_FragColor = vec4(col, (core * 0.95 + disk * detail * 0.55) * smoothstep(1.0, 0.25, r) * uOpacity);
            }
          
`;
