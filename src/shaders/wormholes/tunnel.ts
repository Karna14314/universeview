/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27386–27386, 27387–27387.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const WORMHOLE_TUNNEL_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
`;

export const WORMHOLE_TUNNEL_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; uniform float uProgress; uniform float uOpacity; uniform vec3 uColorA; uniform vec3 uColorB; varying vec2 vUv; void main(){ float ang=vUv.x*6.2831853; float z=vUv.y; float rings=0.5+0.5*sin(z*46.0 - uTime*18.0 + sin(ang*4.0)*0.8); float streaks=pow(0.5+0.5*sin(ang*18.0 + z*14.0 - uTime*8.0), 4.0); float throatGlow=smoothstep(0.0,0.2,z)*(1.0-smoothstep(0.8,1.0,z)); vec3 col=mix(uColorA, uColorB, clamp(uProgress + (1.0-z)*0.35, 0.0, 1.0)); float intensity=(rings*0.55 + streaks*0.85)*throatGlow; gl_FragColor=vec4(col*(0.45+intensity*1.6), intensity*uOpacity); }
`;
