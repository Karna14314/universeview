/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27143–27143, 27144–27144.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const TON_DISK_VERTEX_SHADER = `
precision highp float;
varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
`;

export const TON_DISK_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; varying vec3 vP; void main(){ float r=length(vP.xy); float rn=clamp((r-44.0)/140.0,0.0,1.0); float ang=atan(vP.y,vP.x); float swirl=0.55+0.45*sin(ang*5.0 - rn*16.0 - uTime*2.4); float edge=smoothstep(0.0,0.12,rn)*(1.0-smoothstep(0.55,1.0,rn)); vec3 col=mix(vec3(1.0,0.92,0.72), vec3(0.95,0.42,0.10), rn); gl_FragColor=vec4(col*swirl, edge*0.85); }
`;
