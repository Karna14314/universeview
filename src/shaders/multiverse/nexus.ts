/**
 * Extracted verbatim from _reference/legacy-30k.html lines 27264–27264, 27265–27265.
 * `precision highp float;` prepended per AGENTS.md Rule 3 (legacy relied on
 * three.js's injected precision).
 */

export const NEXUS_VERTEX_SHADER = `
precision highp float;
varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }
`;

export const NEXUS_FRAGMENT_SHADER = `
precision highp float;
uniform float uTime; varying vec2 vUv; void main(){ vec2 p=(vUv-0.5)*2.0; float r=length(p); if(r>1.0) discard; float strata=0.5+0.5*sin(r*18.0-uTime*2.4+atan(p.y,p.x)*4.0); vec3 colA=vec3(0.22,0.74,0.97); vec3 colB=vec3(0.91,0.47,0.98); vec3 colC=vec3(0.98,0.82,0.38); vec3 col=mix(mix(colA,colB,strata), colC, smoothstep(0.55,0.95,r)*0.5); float alpha=(1.0-r)*(0.32+0.42*strata); gl_FragColor=vec4(col, alpha); }
`;
