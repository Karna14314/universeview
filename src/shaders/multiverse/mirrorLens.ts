/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27208–27208, 27209–27209.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const MIRROR_LENS_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
`;

export const MIRROR_LENS_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; varying vec2 vUv; void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p); if(r>1.0) discard; float swirl=sin(r*14.0-uTime*1.8+atan(p.y,p.x)*3.0)*0.5+0.5; vec3 col=mix(vec3(0.08,0.03,0.16), vec3(0.98,0.68,0.22), swirl*(1.0-r*0.5)); gl_FragColor=vec4(col, 0.72*(1.0-r*0.35)); }
`;
