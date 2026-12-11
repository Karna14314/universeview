/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27313–27313, 27314–27314.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const WORMHOLE_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
`;

export const WORMHOLE_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; uniform vec3 uColor; varying vec2 vUv; void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p); float ring=exp(-pow((r-0.62)*14.0,2.0)); float swirl=0.5+0.5*sin(atan(p.y,p.x)*6.0+r*12.0-uTime*2.0); float a=ring*(0.55+0.45*swirl); gl_FragColor=vec4(uColor*a*1.8,a); }
`;
