/**
 * Extracted verbatim from _reference/legacy-30k.html lines 26375–26375, 26376–26393, 26477–26477, 26478–26478, 26517–26527, 26528–26537, 26571–26571, 26572–26583.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const EINSTEIN_RING_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const EINSTEIN_RING_FRAGMENT_SHADER = `
precision highp float;

          uniform float uTime; uniform float uAlign; varying vec2 vUv;
          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r > 1.0) discard;
            float ang = atan(p.y, p.x);
            float eRadius = 0.42;
            float arcMask = 0.45 + 0.55 * pow(abs(sin(ang + uTime * 0.35)), 1.6 - 1.3 * uAlign);
            float ring = exp(-pow((r - eRadius) * 20.0, 2.0)) * arcMask;
            float secondary = exp(-pow((r - 0.31) * 26.0, 2.0)) * 0.42 * uAlign;
            float halo = exp(-r * 4.5) * 0.25 * smoothstep(0.95, 0.25, r);
            float shimmer = 0.86 + 0.14 * sin(ang * 8.0 - uTime * 2.1);
            vec3 col = mix(vec3(0.42, 0.92, 1.0), vec3(0.75, 0.58, 1.0), smoothstep(0.28, 0.52, r));
            float a = clamp((ring + secondary + halo) * shimmer * smoothstep(0.96, 0.45, r), 0.0, 0.95);
            gl_FragColor = vec4(col, a);
          }
        
`;

export const OUTER_GLOW_VERTEX_SHADER = `
precision highp float;
varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const OUTER_GLOW_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; uniform float uTwist; varying vec3 vPos; void main() { float r = length(vPos.xy), u = clamp((r - 48.0)/50.0,0.0,1.0), ang = atan(vPos.y, vPos.x); float arms = sin(ang*2.0 - u*12.0*uTwist + uTime*1.9)*0.5+0.5; float fade = smoothstep(0.0,0.16,u)*(1.0-smoothstep(0.58,1.0,u)); gl_FragColor = vec4(mix(vec3(0.3,0.92,0.88), vec3(0.68,0.4,1.0), u)*(0.7+arms*0.8), fade*arms*0.82); }
`;

export const PRISM_VERTEX_SHADER = `
precision highp float;

          varying vec3 vN; varying vec3 vV; varying float vSeed;
          void main() {
            vec4 worldPos = instanceMatrix * vec4(position, 1.0);
            vec4 mv = modelViewMatrix * worldPos;
            vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
            vV = normalize(-mv.xyz);
            vSeed = instanceMatrix[3][0] * 0.07 + instanceMatrix[3][1] * 0.11 + instanceMatrix[3][2] * 0.13;
            gl_Position = projectionMatrix * mv;
          }
        
`;

export const PRISM_FRAGMENT_SHADER = `
precision highp float;

          uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vSeed;
          void main() {
            float fresnel = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.75);
            float tint = 0.5 + 0.5 * sin(vSeed + uTime * 0.8);
            vec3 col = mix(vec3(0.30, 0.91, 0.88), vec3(0.58, 0.42, 1.0), tint);
            col = mix(col, vec3(0.95, 0.82, 0.45), fresnel * 0.35);
            gl_FragColor = vec4(col, clamp(0.24 + fresnel * 0.70, 0.0, 0.92));
          }
        
`;

export const VM_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;

export const VM_FRAGMENT_SHADER = `
precision highp float;

            uniform float uTime; uniform float uSeed; varying vec2 vUv;
            float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
            float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
            void main() {
              vec2 p = (vUv - 0.5) * 2.0; float r = length(p); if (r > 1.0) discard;
              float q = n(p * 3.2 + vec2(uTime * 0.08, uSeed)) * 0.65 + n(p * 6.5 - uTime * 0.05) * 0.35;
              float a = smoothstep(0.95, 0.14, r) * smoothstep(0.24, 0.85, q) * 0.36;
              vec3 c = mix(vec3(0.08, 0.74, 0.68), vec3(0.54, 0.28, 0.92), q);
              gl_FragColor = vec4(c, a);
            }
          
`;
