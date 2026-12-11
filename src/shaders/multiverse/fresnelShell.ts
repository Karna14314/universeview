/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27193–27193, 27194–27194.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const FRESNEL_SHELL_VERTEX_SHADER = `
precision highp float;
varying vec3 vN; varying vec3 vV; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.0); vV=-mv.xyz; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*mv; }
`;

export const FRESNEL_SHELL_FRAGMENT_SHADER = `
precision highp float;
uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV; void main(){ float ndv=abs(dot(normalize(vN), normalize(vV))); float rim=pow(1.0-ndv, 2.2); gl_FragColor=vec4(uColor*(0.8+0.6*rim), (0.06+rim*0.94)*uOpacity); }
`;
