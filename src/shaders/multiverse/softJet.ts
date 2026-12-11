/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27108–27108, 27109–27109.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const SOFT_JET_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; varying vec3 vNormal; varying vec3 vViewPos; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vViewPos=-mv.xyz; vNormal=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv; }
`;

export const SOFT_JET_FRAGMENT_SHADER = `
precision highp float;
uniform vec3 uColor; uniform float uOpacity; uniform float uBipolar; varying vec2 vUv; varying vec3 vNormal; varying vec3 vViewPos; void main(){ float along=1.0-vUv.y; float coneFade=smoothstep(0.0,0.12,along)*(1.0-smoothstep(0.35,1.0,along)); float biFade=pow(sin(clamp(vUv.y,0.0,1.0)*3.14159265), 1.4); float fade=mix(coneFade, biFade, uBipolar); float rim=pow(abs(dot(normalize(vNormal), normalize(vViewPos))), 1.35); float a=fade*rim*uOpacity; gl_FragColor=vec4(uColor*(0.7+0.5*rim), a); }
`;
