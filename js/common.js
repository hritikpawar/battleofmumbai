import * as THREE from '../lib/three.module.min.js';
export { THREE };
/** phones and tablets get touch controls and smaller textures (add ?mobile to the address to try it on a computer) */
const UA = navigator.userAgent, MQ = q => matchMedia(q).matches;
export const MOB = /[?&]mobile/.test(location.search) || /Android|iPhone|iPad|iPod|Mobile/i.test(UA) || /Macintosh/.test(UA) && navigator.maxTouchPoints > 1 || MQ('(pointer:coarse)') && !MQ('(any-pointer:fine)');
/** a data file, unpacked if it is stored packed; a phone's connection may drop, so try three times */
export async function load(url) { for (let n = 0; ; n++) try { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const b = await r.arrayBuffer(), u = new Uint8Array(b, 0, 2); return u[0] === 31 && u[1] === 139 ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b; } catch (e) { if (n > 1) throw e; await new Promise(q => setTimeout(q, 700 * (n + 1))); } }
/** a painted texture at half its size on a phone */
export const fit = c => { if (!MOB) return c; const d = document.createElement('canvas'); d.width = c.width >> 1; d.height = c.height >> 1; const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, d.width, d.height); c.width = c.height = 0; return d; };
// ---- shared state read by every shader in the game ----
export const G = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(.3, .35, .4) }, uHaze: { value: null }, uSkyMap: { value: null },
  uFogD: { value: 4.2e-5 }, uFogH: { value: 1100 }, uNight: { value: 0 },
  uCity: { value: null }, uCityM: { value: new THREE.Matrix4() }, uCityOn: { value: 0 }, uTopo: { value: null }, uTopoR: { value: new THREE.Vector4(0, 0, 0, 0) }, tWC: { value: null }, tWN: { value: null },
  uFlashPos: { value: new THREE.Vector4(0, 0, 0, 0) }, uFlashCol: { value: new THREE.Color(1, .6, .3) },
  uGlowPos: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlowCol: { value: new THREE.Color(.2, .9, 1) }
};
export const FOG_FN = `
uniform samplerCube uHaze; uniform float uFogD,uFogH;
vec4 hazeAt(vec3 rel, vec3 cam){ float d=length(rel); vec3 w=rel/max(d,1e-3); float k=w.y/uFogH*d;
  float inte=abs(k)<1e-3?1.:(1.-exp(-clamp(k,-20.,20.)))/k; float a=uFogD*exp(-max(cam.y,0.)/uFogH)*d*inte;
  return vec4(textureCube(uHaze,vec3(w.x,max(w.y,.012),w.z)).rgb,1.-exp(-a)); }`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vFogView;
#endif`;
C.fog_vertex = `#ifdef USE_FOG
vFogView = mvPosition.xyz;
#endif`;
C.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vFogView; ${FOG_FN}
#endif`;
C.fog_fragment = `#ifdef USE_FOG
{ vec3 rel=(vec4(vFogView,0.)*viewMatrix).xyz; vec4 hz=hazeAt(rel,cameraPosition);
#ifdef FOG_ADD
 gl_FragColor.rgb*=1.-hz.a;
#else
 gl_FragColor.rgb=mix(gl_FragColor.rgb,hz.rgb,hz.a);
#endif
}
#endif`;
THREE.Material.prototype.onBeforeCompile = function (s) { Object.assign(s.uniforms, G); };
/** patch a built-in material: {vpars,vmain,fpars,color,rough,emis,normal,light,uniforms} */
export function patch(m, o) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, o.uniforms || {});
    let v = s.vertexShader, f = s.fragmentShader;
    v = v.replace('#include <common>', '#include <common>\n' + (o.vpars || ''));
    v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + (o.vmain || ''));
    f = f.replace('#include <common>', '#include <common>\n' + (o.fpars || ''));
    if (o.color) f = f.replace('#include <color_fragment>', '#include <color_fragment>\n' + o.color);
    if (o.rough) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.rough);
    if (o.metal) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + o.metal);
    if (o.normal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.normal);
    if (o.emis) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + o.emis);
    if (o.light) f = f.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + o.light);
    if (o.end) f = f.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + o.end);
    s.vertexShader = v; s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => o.key; return m;
}
// large static shadow map of the city, sampled by ground, roads, buildings and trees
export const CITY_SHADOW = `
uniform sampler2D uCity,uTopo; uniform mat4 uCityM; uniform float uCityOn; uniform vec4 uTopoR; uniform vec3 uSunCol; uniform highp sampler2DArray tWC,tWN;
// how much sky a point sees, from blurred maps of the height of everything around it: streets go dark, towers stay bright
float cityAO(vec3 p,vec3 n){ if(uTopoR.z<=0.) return 1.; vec2 u=(p.xz+n.xz*7.-uTopoR.xy)*uTopoR.zw; if(u.x<.004||u.x>.996||u.y<.004||u.y>.996) return 1.; vec2 h=texture2D(uTopo,u).rg*400.; float a=max(h.x-p.y-1.,0.)/11.,b=max(h.y-p.y-2.,0.)/34.; return .16+.84*inversesqrt((1.+a*a)*(1.+b*b)); }
float cityShadow(vec3 wp){ if(uCityOn<.5) return 1.; vec3 q=(uCityM*vec4(wp,1.)).xyz*.5+.5; if(q.x<.002||q.x>.998||q.y<.002||q.y>.998) return 1.;
  vec2 sz=vec2(textureSize(uCity,0)),p=q.xy*sz-.5,f=fract(p),o=(floor(p)+.5)/sz,t=1./sz; float z=q.z-.0006; // four taps, weighted by position, so the edges are smooth instead of stepped
  vec4 s=step(vec4(z),vec4(texture2D(uCity,o).r,texture2D(uCity,o+vec2(t.x,0.)).r,texture2D(uCity,o+vec2(0.,t.y)).r,texture2D(uCity,o+t).r)); return smoothstep(0.,1.,mix(mix(s.x,s.y,f.x),mix(s.z,s.w,f.x),f.y)); }`;
// explosions light the world cheaply through these
export const GLOW = `uniform vec4 uFlashPos,uGlowPos; uniform vec3 uFlashCol,uGlowCol;
vec3 worldGlow(vec3 p,vec3 n){ vec3 a=uFlashPos.xyz-p; float d=dot(a,a); vec3 r=uFlashCol*uFlashPos.w*max(dot(n,a)*inversesqrt(d+1.)*.8+.2,0.)/(1.+d*.00004)*.6;
 a=uGlowPos.xyz-p; d=dot(a,a); r+=uGlowCol*uGlowPos.w*max(dot(n,a)*inversesqrt(d+1.)*.8+.2,0.)/(1.+d*2e-7); return r; }`;
export const NOISE = `
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.03+7.1)*.25+vn(p*4.1+3.7)*.125+vn(p*8.3+1.9)*.0625; }`;
// wait until the graphics chip has finished what it was given: long queues can make a laptop driver reset itself
export const gpuDone = r => { const gl = r.getContext(), f = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (!f) return Promise.resolve(); const t0 = performance.now(); return new Promise(ok => { const c = new MessageChannel(), go = () => { const s = gl.isContextLost() ? gl.CONDITION_SATISFIED : gl.clientWaitSync(f, 0, 0); if (s !== gl.TIMEOUT_EXPIRED || performance.now() - t0 > 4000) { gl.deleteSync(f); c.port1.close(); ok(); } else setTimeout(go, 2); }; c.port1.onmessage = go; c.port2.postMessage(0); }); };
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// map projection, same constants as tools/build_map.py
export const LAT0 = 18.94, LON0 = 72.82, KX = 111320 * Math.cos(LAT0 * Math.PI / 180), KZ = 110650;
export const geo = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
export function merge(list) { // [{g,m?}] geometries with position/normal(/uv) into one indexed geometry
  let nv = 0, ni = 0; list = list.map(e => e.isBufferGeometry ? { g: e } : e);
  for (const { g } of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = new Float32Array(nv * 2), K = new Float32Array(nv * 3).fill(1), I = new Uint32Array(ni); let v = 0, i = 0; const a = V(), nm = new THREE.Matrix3();
  for (const { g, m, c } of list) {
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, k = p.count; if (m) nm.getNormalMatrix(m); const col = c && new THREE.Color(c), flip = m && m.determinant() < 0;
    for (let j = 0; j < k; j++) { a.fromBufferAttribute(p, j); if (m) a.applyMatrix4(m); a.toArray(P, (v + j) * 3); a.fromBufferAttribute(n, j); if (m) a.applyMatrix3(nm).normalize(); a.toArray(N, (v + j) * 3); if (u) { U[(v + j) * 2] = u.getX(j); U[(v + j) * 2 + 1] = u.getY(j); } if (col) col.toArray(K, (v + j) * 3); }
    const c0 = g.index ? g.index.count : k; for (let j = 0; j < c0; j++) I[i + j] = (g.index ? g.index.getX(j) : j) + v; if (flip) for (let j = 0; j < c0; j += 3) { const t = I[i + j]; I[i + j] = I[i + j + 1]; I[i + j + 1] = t; } v += k; i += c0;
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 3)); o.setAttribute('uv', new THREE.BufferAttribute(U, 2)); o.setAttribute('color', new THREE.BufferAttribute(K, 3)); o.setIndex(new THREE.BufferAttribute(I, 1)); return o;
}
export const T = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
