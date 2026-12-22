import { THREE, G, V, clamp, damp, smooth, FOG_FN, NOISE } from './common.js';
import { surfaceY } from './world.js';
// High-speed air: the vapour cone at Mach 1, the ring when the shock breaks away, spray under a low pass, and streaks past the canopy.
export const soundSpeed = h => 340 - clamp(h, 0, 11000) * .0041;
const HEAD = `uniform vec3 uSun,uSunCol,uAmb; uniform float uTime,k; ${FOG_FN}${NOISE}`;
const cloth = o => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, ...o });
const CVS = `varying vec2 u; varying vec3 vN,vW; void main(){ u=uv; vN=normalize(mat3(modelMatrix)*normal); vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
// u.x runs round the cone, u.y from nose to rim. Dense just before the rim, torn into streaks, gone at once behind it.
const CFS = `varying vec2 u; varying vec3 vN,vW; uniform float seed; ${HEAD} void main(){ float a=u.x*6.2832,t=u.y; vec3 v=normalize(cameraPosition-vW); float gz=1.-abs(dot(normalize(vN),v));
 vec2 c=vec2(cos(a),sin(a)); float n=vn(c*5.+vec2(t*2.-uTime*9.,seed))*.55+vn(c*14.+vec2(uTime*13.,t*5.-uTime*22.))*.3+vn(vec2(a*22.,t*3.-uTime*30.))*.15;
 float edge=1.-(n-.5)*.26; float f=smoothstep(.02,.55,t)*smoothstep(edge,edge-.24,t); f*=.30+.95*pow(t,1.6); f*=smoothstep(.12,.72,n+t*.35)*(.62+.55*gz);
 float al=clamp(f*k*.92,0.,.86); float l=.5+.5*dot(normalize(vN)*sign(dot(vN,v)),uSun); vec3 col=uSunCol*(.12+.16*l)+uAmb*.95; vec4 hz=hazeAt(vW-cameraPosition,cameraPosition); gl_FragColor=vec4(mix(col,hz.rgb,hz.a),al); }`;
const RFS = `varying vec2 u; varying vec3 vN,vW; uniform float seed; ${HEAD} void main(){ vec2 q=u*2.-1.; float r=length(q),a=atan(q.y,q.x); float n=vn(vec2(cos(a),sin(a))*7.+seed)*.6+vn(vec2(cos(a),sin(a))*23.+uTime*3.)*.4; float w=.05+.13*(1.-k); float f=exp(-pow((r-.86+(n-.5)*.10)/w,2.))+.22*smoothstep(.2,.86,r)*smoothstep(.95,.8,r)*n; float al=clamp(f*(.35+.8*n)*k*1.15,0.,.9); if(al<.004) discard; vec3 col=uSunCol*.24+uAmb; vec4 hz=hazeAt(vW-cameraPosition,cameraPosition); gl_FragColor=vec4(mix(col,hz.rgb,hz.a),al); }`;
const cache = {};
function cone(R0, R1, L, bow) { return cache[[R0, R1, L, bow]] ??= (() => { const P = []; for (let i = 0; i <= 26; i++) { const t = i / 26; P.push(new THREE.Vector2(R0 + (R1 - R0) * Math.pow(t, bow), (t - .5) * L)); } const g = new THREE.LatheGeometry(P, 72); g.rotateX(Math.PI / 2); return g; })(); }
let ringG;
export class Sonic {
  constructor(g, jet) {
    this.g = g; const big = jet.kind === 'su30', mk = (geo, z, s) => { const m = new THREE.Mesh(geo, cloth({ uniforms: { ...G, k: { value: 0 }, seed: { value: Math.random() * 40 } }, vertexShader: CVS, fragmentShader: CFS })); m.position.z = z; m.visible = false; m.renderOrder = 7; m.frustumCulled = false; m.userData.s = s; jet.g.add(m); return m; };
    this.cones = big ? [mk(cone(1.1, 7.4, 6.4, .74), 2.6, 1), mk(cone(.7, 2.5, 2.6, .8), -4.9, .55), mk(cone(1.6, 4.4, 2.6, .8), 7.8, .5)] : [mk(cone(.8, 4.7, 4.4, .74), 1.7, 1), mk(cone(.45, 1.7, 1.8, .8), -3.4, .55), mk(cone(1.0, 2.7, 1.7, .8), 4.9, .5)];
    this.big = big; this.k = 0; this.rings = []; this.sp = 0;
  }
  reset() { this.k = 0; for (const c of this.cones) c.visible = false; for (const r of this.rings) this.g.scene.remove(r.m); this.rings.length = 0; }
  dispose() { this.reset(); for (const c of this.cones) c.material.dispose(); }
  /** the shock detaches: a ring of condensation bursts outward */
  ring(p, v, s = 1) { const m = new THREE.Mesh(ringG ??= new THREE.PlaneGeometry(2, 2), cloth({ uniforms: { ...G, k: { value: 1 }, seed: { value: Math.random() * 40 } }, vertexShader: CVS, fragmentShader: RFS })); m.position.copy(p); m.quaternion.setFromUnitVectors(V(0, 0, 1), v.clone().normalize()); m.renderOrder = 7; m.frustumCulled = false; this.g.scene.add(m); this.rings.push({ m, t: 0, s, v: v.clone().multiplyScalar(.80) }); }
  update(dt, M, vel, pos, agl) {
    const want = Math.exp(-(((M - 1.0) / (M > 1 ? .085 : .055)) ** 2)) * smooth(9000, 5200, pos.y); this.k = damp(this.k, want, want > this.k ? 7 : 5, dt); const t = G.uTime.value, fl = .86 + .14 * Math.sin(t * 31) * Math.sin(t * 17.3), sup = smooth(1.08, 1.5, M);
    this.cones.forEach((c, i) => { const k = this.k * c.userData.s * fl * 1.25; c.visible = k > .012; if (!c.visible) return; c.material.uniforms.k.value = k; const g = 1 + (1 - this.k) * .18; c.scale.set(g, g, 1 + .12 * Math.sin(t * 23 + i * 2)); });
    for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.t += dt; const k = r.t / .85; if (k >= 1) { this.g.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); continue; } r.m.position.addScaledVector(r.v, dt); r.m.scale.setScalar((5 + 78 * (1 - (1 - k) ** 2.2)) * r.s); r.m.material.uniforms.k.value = (1 - k) ** 1.5; }
    // a fast, low pass tears the sea into a rooster tail
    const V_ = vel.length(); if (agl < 95 && V_ > 190 && surfaceY(pos.x, pos.z) < .5) { const s = Math.min(1, (1 - agl / 95) * 1.5) * smooth(190, 340, V_), fx = this.g.fx; this.sp += dt * 210 * s; while (this.sp > 1) { this.sp--; const b = -16 + Math.random() * 30, x = pos.x - vel.x / V_ * b, z = pos.z - vel.z / V_ * b, sd = Math.random() < .5 ? 1 : -1, w = (this.big ? 5 : 3.4) * (.5 + Math.random()); const nx = -vel.z / V_ * sd, nz = vel.x / V_ * sd; fx.p(x + nx * w, .4, z + nz * w, vel.x * .55 + nx * (5 + Math.random() * 12), (7 + Math.random() * 17) * (.5 + s), vel.z * .55 + nz * (5 + Math.random() * 12), .8 + Math.random() * 1.1, .5, 3 + 4.5 * s * (.5 + Math.random()), 5, 1, (.20 * s + .05) * (.5 + Math.random()), 1.1, -12); } } else this.sp = 0;
    this.sup = sup;
  }
}
/** thin streaks of haze that rush past the camera: speed you can see at height */
export class Streaks {
  constructor(scene) {
    const n = 150, g = new THREE.InstancedBufferGeometry(), R = Math.random, s = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) s[i] = R(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('s', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = n;
    this.m = new THREE.Mesh(g, cloth({ uniforms: { ...G, k: { value: 0 }, v: { value: V(0, 0, -1) }, off: { value: V() } }, vertexShader: `attribute vec4 s; uniform vec3 v,off; uniform float k; varying vec2 u; varying float f; void main(){ float L=220.; vec3 b=mod(s.xyz*L-off,L)-L*.5; vec3 d=normalize(v); vec3 p=cameraPosition+b; float ln=length(v)*.030*(.6+s.w); p+=d*ln*(position.y-.5); vec3 e=normalize(cross(d,cameraPosition-p)+1e-4); float D=length(cameraPosition-p); vec3 ax=b-d*dot(b,d); f=smoothstep(110.,60.,length(b))*smoothstep(10.,34.,length(ax)); p+=e*position.x*max(.035,D*.0006); u=position.xy; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `uniform float k; uniform vec3 uSunCol,uAmb; varying vec2 u; varying float f; void main(){ float a=(1.-u.x*u.x)*smoothstep(0.,.5,u.y)*smoothstep(1.,.5,u.y)*f*k; gl_FragColor=vec4(uSunCol*.25+uAmb,a); }` })); this.m.frustumCulled = false; this.m.renderOrder = 9; this.m.visible = false; scene.add(this.m); this.k = 0;
  }
  update(dt, k, vel) { this.k = damp(this.k, k, 3, dt); this.m.visible = this.k > .01; const o = this.m.material.uniforms; o.off.value.addScaledVector(vel, dt); for (const c of 'xyz') o.off.value[c] %= 220; if (vel.lengthSq() > 1) o.v.value.copy(vel); o.k.value = this.k * .34; }
}
