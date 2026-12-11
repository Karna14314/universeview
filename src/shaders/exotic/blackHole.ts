/**
 * Extracted verbatim from _reference/legacy-30k.html lines 26040–26040, 26041–26062, 26075–26075, 26076–26088.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const BH_LENS_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const BH_LENS_FRAGMENT_SHADER = `
precision highp float;

            uniform float uTime; uniform vec3 uColA; uniform vec3 uColB; uniform float uDoppler; uniform float uArched;
            varying vec2 vUv;
            void main() {
              vec2 p = (vUv - 0.5) * 2.0;
              float r = length(p);
              if (r > 1.0) discard;
              float photonRing = exp(-pow((r - 0.255) * 44.0, 2.0)) * 1.35;
              float secondaryRing = exp(-pow((r - 0.295) * 26.0, 2.0)) * 0.65;
              float archWeight = uArched > 0.5 ? (0.25 + 0.95 * pow(abs(p.y / max(0.01, r)), 1.6)) : (0.38 + 0.62 * pow(abs(p.y / max(0.01, r)), 2.0));
              float lensingArc = exp(-pow((r - 0.36) * (uArched > 0.5 ? 7.5 : 10.5), 2.0)) * archWeight;
              float outerGlow = exp(-r * 5.4) * 0.26 * smoothstep(0.22, 0.38, r);
              float edgeFeather = smoothstep(0.96, 0.42, r);
              float side = p.x / max(0.14, r);
              float beam = pow(clamp(1.0 + uDoppler * side, 0.35, 2.2), 1.45);
              float shimmer = 0.90 + 0.10 * sin(atan(p.y, p.x) * 7.0 - uTime * 2.4);
              vec3 baseCol = mix(uColA, uColB, smoothstep(0.24, 0.46, r));
              vec3 shifted = mix(baseCol * vec3(1.18, 0.72, 0.55), baseCol * vec3(0.88, 0.98, 1.30), side * 0.5 + 0.5);
              float alpha = clamp((photonRing + secondaryRing + lensingArc + outerGlow) * shimmer * beam * smoothstep(0.225, 0.252, r) * edgeFeather, 0.0, 0.96);
              gl_FragColor = vec4(shifted * (1.0 + photonRing * 0.45), alpha);
            }
          
`;

export const BH_DISK_VERTEX_SHADER = `
precision highp float;
varying vec3 vLocal; void main() { vLocal = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const BH_DISK_FRAGMENT_SHADER = `
precision highp float;

            uniform float uTime; uniform float uInnerR; uniform float uSpanR;
            uniform vec3 uInnerCol; uniform vec3 uMidCol; uniform vec3 uOuterCol; uniform float uDoppler;
            varying vec3 vLocal;
            void main() {
              float r = length(vLocal.xy), normR = clamp((r - uInnerR) / uSpanR, 0.0, 1.0), ang = atan(vLocal.y, vLocal.x);
              float bands = 0.45 + 0.55 * ((sin(ang * 4.0 + normR * 18.0 - uTime * 2.5) * 0.5 + 0.5) * 0.65 + (sin(ang * 7.0 - normR * 26.0 - uTime * 3.2) * 0.5 + 0.5) * 0.35);
              float edgeFade = smoothstep(0.0, 0.12, normR) * (1.0 - smoothstep(0.55, 1.0, normR));
              float dopp = 1.0 + uDoppler * cos(ang + 0.4);
              vec3 col = normR < 0.35 ? mix(uInnerCol, uMidCol, normR / 0.35) : mix(uMidCol, uOuterCol, (normR - 0.35) / 0.65);
              gl_FragColor = vec4(col * (0.9 + bands * 0.6) * dopp, clamp(edgeFade * bands * 0.94, 0.0, 1.0));
            }
          
`;
