/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27025–27025, 27026–27026.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const EXPANSION_EINSTEIN_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
`;

export const EXPANSION_EINSTEIN_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; varying vec2 vUv; void main(){ vec2 p=(vUv-.5)*2.; float r=length(p); float ring=exp(-pow((r-.5)*18.,2.)); float a=ring*(.6+.4*sin(uTime)); gl_FragColor=vec4(.6,.9,1.,a); }
`;
