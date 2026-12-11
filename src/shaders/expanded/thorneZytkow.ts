/**
 * Extracted verbatim from _reference/legacy-30k.html lines 28212–28212, 28213–28213.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const TZYTKOW_VERTEX_SHADER = `
precision highp float;
varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.0); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }
`;

export const TZYTKOW_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ float rim=pow(1.0-abs(dot(normalize(vN),normalize(vV))), 1.7); float conv=0.6+0.4*sin(vP.x*0.35+uTime)*cos(vP.y*0.35-uTime*0.8); vec3 col=mix(vec3(0.85,0.20,0.08), vec3(1.0,0.58,0.22), conv); gl_FragColor=vec4(col, clamp((0.16+rim*0.62)*0.72,0.0,0.88)); }
`;
