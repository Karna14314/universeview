/**
 * Extracted verbatim from _reference/legacy-30k.html lines 26234–26243, 26244–26277, 26312–26312, 26313–26313.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const MT_WORMHOLE_VERTEX_SHADER = `
precision highp float;

          varying vec3 vNormal; varying vec3 vViewDir; varying vec3 vWorldPos;
          void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewDir = normalize(-mv.xyz);
            vWorldPos = position;
            gl_Position = projectionMatrix * mv;
          }
        
`;

export const MT_WORMHOLE_FRAGMENT_SHADER = `
precision highp float;

          uniform float uTime; varying vec3 vNormal; varying vec3 vViewDir; varying vec3 vWorldPos;
          float hash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
          float starsLayer(vec3 dir, float scale) {
            vec3 gv = fract(dir * scale) - 0.5;
            vec3 id = floor(dir * scale);
            float h = hash(id);
            float d = length(gv - (vec3(h, fract(h * 17.3), fract(h * 53.7)) - 0.5) * 0.55);
            return smoothstep(0.24, 0.02, d) * smoothstep(0.62, 0.99, h);
          }
          void main() {
            vec3 n = normalize(vNormal), v = normalize(vViewDir);
            float ndv = clamp(dot(n, v), 0.0, 1.0);
            float bend = pow(1.0 - ndv, 1.65);
            vec3 refr = refract(-v, n, 0.62);
            vec3 refl = reflect(-v, n);
            vec3 d = normalize(mix(refr, refl, bend * 0.78));

            // Lensed distant galaxy & nebular band visible through the throat
            float galPlane = exp(-abs(d.y * 0.85 + d.x * 0.42 + sin(d.z * 3.0) * 0.12) * 5.2);
            float swirl = 0.5 + 0.5 * sin(atan(d.y, d.x) * 4.0 + length(d.xy) * 8.0 - uTime * 0.35);
            vec3 neb = mix(vec3(0.015, 0.035, 0.09), vec3(0.18, 0.58, 0.85), galPlane * 0.72)
                     + vec3(0.55, 0.38, 0.92) * galPlane * swirl * 0.45;

            float s1 = starsLayer(d, 11.0) * 1.4;
            float s2 = starsLayer(d + vec3(1.7), 23.0) * 0.95;
            vec3 otherSide = neb + vec3(1.0, 0.95, 0.85) * (s1 + s2);

            float einsteinRing = pow(1.0 - ndv, 3.6);
            float caustic = exp(-pow(ndv - 0.24, 2.0) * 32.0) * 0.45;
            vec3 col = mix(otherSide, vec3(0.52, 0.96, 1.0), clamp(einsteinRing * 0.95 + caustic, 0.0, 1.0));
            gl_FragColor = vec4(col, 1.0);
          }
        
`;

export const EXOTIC_TUNNEL_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const EXOTIC_TUNNEL_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; varying vec2 vUv; void main() { float twist = vUv.x*25.13+vUv.y*10.0-uTime*2.5; float a = ((sin(twist)*0.5+0.5)*0.55+(sin(vUv.y*28.0-uTime*3.2)*0.5+0.5)*0.45)*(1.0-vUv.y*0.3)*0.65; gl_FragColor = vec4(mix(vec3(0.3,0.91,0.88), vec3(0.55,0.42,1.0), vUv.y), clamp(a,0.0,0.85)); }
`;
