import { THREE, MOB, G, V, clamp, lerp, smooth, rng, FOG_FN, NOISE } from './common.js';
import { glowTex } from './jets.js';
// The nuclear burst that ends the campaign: fireball, shock wave, mushroom cloud and the wall of spray running out over the sea.
const R = Math.random, ez = (t, k) => 1 - Math.exp(-t / k);
/** metres the shock front has run after t seconds */
export const front = t => t <= 0 ? 0 : 190 * ez(t, .12) + 372 * t;
const CAP = MOB ? 190 : 330, STEM = MOB ? 60 : 110, SURGE = MOB ? 110 : 190, RING = MOB ? 30 : 60, N = CAP + STEM + SURGE + RING;
const VS = `attribute vec4 a,b; attribute float c; varying vec2 vU; varying vec4 vB; varying vec3 vW; varying float vH,vS,vA; void main(){ vec4 mv=viewMatrix*vec4(a.xyz,1.); float an=b.x*6.283+c; vec2 q=position.xy; vec2 r=vec2(q.x*cos(an)-q.y*sin(an),q.x*sin(an)+q.y*cos(an)); mv.xy+=r*a.w; vH=a.y+dot(viewMatrix[1].xy,r)*a.w; vW=a.xyz+vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x)*r.x*a.w+vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y)*r.y*a.w; vU=q; vB=b; vS=a.w; vA=an; gl_Position=projectionMatrix*mv; }`;
const FS = `varying vec2 vU; varying vec4 vB; varying vec3 vW; varying float vH,vS,vA; uniform sampler2D tP; uniform vec3 uSun,uSunCol,uAmb; uniform float uCore; uniform vec3 uC; ${FOG_FN}
vec3 fire(float h){ return mix(mix(vec3(.16,.012,.002),vec3(1.7,.30,.035),smoothstep(.05,.42,h)),mix(vec3(4.6,1.7,.38),vec3(11.,8.6,5.6),smoothstep(.72,1.25,h)),smoothstep(.38,.8,h))*smoothstep(.02,.20,h); }
void main(){ float r=length(vU); if(r>1.) discard; vec2 o=vec2(floor(vB.x*4.)*.5,floor(fract(vB.x*7.3)*2.)*.5); vec4 n=texture2D(tP,(vU*.5+.5)*.5+o),n2=texture2D(tP,vU*.62+vB.x*3.1); float d=n.a*.62+n2.a*.38;
 float body=smoothstep(1.,.30,r+(.52-d)*.95); float al=body*vB.w*smoothstep(0.,vS*.30+1.,vH); if(al<.004) discard;
 vec3 nn=vec3((n.xy*2.-1.)*.75+(n2.xy*2.-1.)*.55+vU*.85,.55); float c=cos(vA),s=sin(vA); nn=normalize(vec3(nn.x*c-nn.y*s,nn.x*s+nn.y*c,nn.z));
 vec3 sv=(viewMatrix*vec4(uSun,0.)).xyz,up=(viewMatrix*vec4(0.,1.,0.,0.)).xyz,cv=normalize((viewMatrix*vec4(uC-vW,0.)).xyz); float l=max(dot(nn,sv),0.)*.85+.12;
 float cr=smoothstep(.18,.75,d); vec3 alb=mix(vec3(.085,.070,.060),vec3(.60,.575,.55),vB.z)*(.34+.80*cr); vec3 sc=mix(vec3(dot(uSunCol,vec3(.3,.55,.15))),uSunCol,.42)*vec3(1.,.93,.84),am=mix(vec3(dot(uAmb,vec3(.3,.55,.15))),uAmb,.5);
 vec3 col=alb*(sc*l*.34+am*(.55+.45*dot(nn,up))*.95); float g=length(uC-vW); col+=alb*vec3(1.,.50,.20)*uCore*(max(dot(nn,cv),0.)*.8+.2)/(1.+g*g*2.2e-6);
 col+=fire(vB.y*(.30+1.25*(1.-cr))*(1.08-.35*r)); vec4 hz=hazeAt(vW-cameraPosition,cameraPosition); hz.a*=mix(1.,.45,clamp(vB.y,0.,1.)); gl_FragColor=vec4(mix(col,hz.rgb,hz.a)*al,al); }`;
export class Nuke {
  constructor(g) {
    this.g = g; this.t = -1; this.o = V(); this.root = new THREE.Group(); this.root.visible = false; g.scene.add(this.root); const rnd = rng(77), geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; }; this.A = at('a', 4); this.B = at('b', 4); this.C = at('c', 1); geo.instanceCount = 0;
    const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation }; this.u = { ...G, tP: g.fx.m.material.uniforms.tP, uCore: { value: 0 }, uC: { value: V() } };
    this.m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VS, fragmentShader: FS, ...blend })); this.m.frustumCulled = false; this.m.renderOrder = 7; this.root.add(this.m); this.L = [...Array(N)].map((_, i) => ({ k: i < CAP ? 0 : i < CAP + STEM ? 1 : i < CAP + STEM + SURGE ? 2 : 3, p: rnd() * 6.283, q: rnd() * 6.283, r: Math.sqrt(rnd()), s: rnd(), w: rnd() * 2 - 1, x: 0, y: 0, z: 0, S: 1, h: 0, a: 0, b: .3, d: 0 })); this.o2 = this.L.slice();
    // the first second: a ball too bright to look at
    this.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 6), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, uTime: G.uTime }, vertexShader: `uniform float t; varying vec3 n,v,p; ${NOISE} void main(){ p=position; vec3 q=position*(1.+(vn(position.xy*4.+t)+vn(position.yz*4.-t)-1.)*.10); vec4 w=modelMatrix*vec4(q,1.); n=normalize(position); v=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }`, fragmentShader: `uniform float t; varying vec3 n,v,p; ${NOISE} void main(){ float f=max(dot(n,v),0.),q=vn(p.xy*6.+t*1.3)*.5+vn(p.yz*9.-t*1.7)*.5; float h=clamp(1.35-t*.42+(q-.5)*(.25+t*.35),0.,1.5); vec3 c=mix(vec3(2.6,.5,.06),vec3(26.,19.,12.),smoothstep(.25,1.1,h)); float a=smoothstep(.0,.42,f)*smoothstep(3.1,1.1,t+(.5-q)*.8); gl_FragColor=vec4(c*a,a); }`, ...blend })); this.ball.renderOrder = 8; this.root.add(this.ball);
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: 0xffc890, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false })); this.halo.renderOrder = 9; this.root.add(this.halo);
    // shock wave: a skin of squeezed, misty air, and the white line it draws on the sea
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 56, 24, 0, 6.2832, 0, 1.62), new THREE.ShaderMaterial({ uniforms: { ...G, k: { value: 0 } }, side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: 'varying vec3 n,vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; n=normalize(position); gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `uniform float k; uniform vec3 uSunCol,uAmb; varying vec3 n,vW; ${FOG_FN} void main(){ vec3 v=normalize(cameraPosition-vW); float f=1.-abs(dot(n,v)); float a=(pow(f,3.2)*.85+.035)*k; vec4 hz=hazeAt(vW-cameraPosition,cameraPosition); gl_FragColor=vec4(mix(uSunCol*.30+uAmb*1.25,hz.rgb,hz.a),a*(1.-hz.a*.6)); }` })); this.dome.renderOrder = 9; this.root.add(this.dome);
    this.sea = new THREE.Mesh(new THREE.RingGeometry(.80, 1.01, 128, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...G, k: { value: 0 } }, transparent: true, depthWrite: false, vertexShader: 'varying vec3 p,vW; void main(){ p=position; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: `uniform float k; uniform vec3 uSunCol,uAmb; varying vec3 p,vW; ${FOG_FN}${NOISE} void main(){ float r=length(p.xz),q=smoothstep(.80,.985,r)*smoothstep(1.01,.995,r); float a=q*k*(.55+.6*vn(vW.xz*.03)); vec4 hz=hazeAt(vW-cameraPosition,cameraPosition); gl_FragColor=vec4(mix(uSunCol*.25+uAmb,hz.rgb,hz.a),clamp(a,0.,1.)); }` })); this.sea.renderOrder = 6; this.root.add(this.sea);
  }
  get on() { return this.t >= 0; }
  start(p) { this.o.copy(p).setY(0); this.t = 0; this.hit = new Set(); this.root.visible = true; this.g.white = 1.05; this.update(1e-4); }
  clear() { this.t = -1; this.root.visible = false; G.uGlowPos.value.w = 0; }
  /** where the cloud stands t seconds after the burst: height of the cap, its radius, and how thick the ring of it is */
  shape(t) { return { H: 60 + 330 * ez(t, 2.4) + 1950 * ez(t, 14), m: 40 + 640 * ez(t, 12), r: 215 * ez(t, .22) + 330 * ez(t, 11) }; }
  update(dt) {
    if (this.t < 0) return; this.t += dt; const t = this.t, o = this.o, { H, m, r } = this.shape(t), cam = this.g.cam.position, S = front(t); if (t > 130) return this.clear();
    const heat = 1.25 * Math.exp(-t / 2.8) + .74 * Math.exp(-t / 17), gone = 1 - smooth(75, 128, t), roll = 7.5 * ez(t, 11); let n = 0;
    for (const e of this.L) {
      if (e.k === 0) { // the cap: air rushing up the middle, over the top and down the outside
        const th = e.q - roll * (1.15 - e.r * .5), q = r * (.30 + .74 * e.r), c = Math.cos(th), s = Math.sin(th), rho = Math.abs(m + q * c); e.x = Math.cos(e.p) * rho; e.z = Math.sin(e.p) * rho; e.y = H + q * s * (s > 0 ? .86 : .62); e.S = r * (.40 + .24 * e.s); e.h = heat * (1.18 - e.r * .62 - .34 * Math.max(0, s) - .22 * Math.max(0, c) * e.r); e.b = clamp(.16 + .30 * s * e.r + .24 * smooth(3, 18, t) + e.w * .12, 0, 1); e.a = .96 * smooth(.25, 1.1, t) * gone; e.d = e.w * .05 * t;
      } else if (e.k === 1) { // the stem feeding it
        const u = (e.s + t * .045) % 1, w = (58 + 96 * ez(t, 9)) * (1 + 2.1 * (1 - u) ** 5 + .55 * u ** 4), q = w * e.r; e.x = Math.cos(e.p + t * .12) * q; e.z = Math.sin(e.p + t * .12) * q; e.y = 20 + u * Math.max(0, H - r * .35); e.S = w * (.78 + .4 * Math.abs(e.w)); e.h = heat * .78 * (.45 + .6 * u) * (1.1 - e.r * .7); e.b = clamp(.16 + .22 * smooth(3, 16, t) + e.w * .10, 0, 1); e.a = .92 * smooth(.6, 2.0, t) * smooth(0, .05, u) * smooth(1, .93, u) * gone; e.d = e.w * .09 * t;
      } else if (e.k === 2) { // the wall of spray and steam running out along the water
        const Rb = 130 + 2150 * ez(t, 9.5), q = Rb * (.42 + .58 * e.r), sz = (46 + 165 * ez(t, 8)) * (.6 + .8 * e.s); e.x = Math.cos(e.p) * q; e.z = Math.sin(e.p) * q; e.y = sz * .38 * (.7 + .8 * Math.abs(e.w)); e.S = sz; e.h = .5 * Math.exp(-t / 1.6) * (1.2 - e.r); e.b = .62 + e.w * .12; e.a = .95 * smooth(.35, 1.6, t) * (1 - smooth(24, 62, t)); e.d = e.w * .06 * t;
      } else { // the thin white collar of cloud that forms around the cap
        const Rr = (m + r) * (1.02 + .10 * e.w), z = H + r * (.10 + .10 * Math.sin(e.p * 3)); e.x = Math.cos(e.p) * Rr; e.z = Math.sin(e.p) * Rr; e.y = z; e.S = r * .34 * (.6 + e.s); e.h = 0; e.b = 1; e.a = .30 * smooth(4, 8, t) * (1 - smooth(17, 32, t)); e.d = e.w * .03 * t;
      }
      e.x += o.x + e.y * .00004 * t * t; e.z += o.z; e.D = (e.x - cam.x) ** 2 + (e.y - cam.y) ** 2 + (e.z - cam.z) ** 2;
    }
    this.o2.sort((a, b) => b.D - a.D); const A = this.A.array, B = this.B.array, C = this.C.array; for (const e of this.o2) { if (e.a < .01 || e.D < e.S * e.S * .5) continue; const i = n * 4; A[i] = e.x; A[i + 1] = e.y; A[i + 2] = e.z; A[i + 3] = e.S; B[i] = e.s; B[i + 1] = Math.max(0, e.h); B[i + 2] = e.b; B[i + 3] = e.a; C[n++] = e.d; } this.m.geometry.instanceCount = n; for (const a of [this.A, this.B, this.C]) a.needsUpdate = true;
    this.u.uC.value.set(o.x, H - r * .1, o.z); this.u.uCore.value = 8 * Math.exp(-t / 2.4) + 1.5 * Math.exp(-t / 12);
    this.ball.visible = t < 3.6; this.ball.material.uniforms.t.value = t; this.ball.position.set(o.x, lerp(40, H, smooth(.2, 3, t)), o.z); this.ball.scale.setScalar(300 * ez(t, .16) + 45 * t);
    const hk = 1.5 * Math.exp(-t / 1.1) + .34 * Math.exp(-t / 9); this.halo.position.set(o.x, H, o.z); this.halo.scale.setScalar(2600 + 900 * Math.min(t, 8)); this.halo.material.opacity = clamp(hk, 0, 1); this.halo.visible = hk > .01;
    this.dome.visible = this.sea.visible = t < 14; this.dome.position.copy(o); this.dome.scale.setScalar(S); this.dome.material.uniforms.k.value = .9 * smooth(.05, .4, t) * Math.exp(-t / 3.2); this.sea.position.copy(o).setY(1.6); this.sea.scale.set(S, 1, S); this.sea.material.uniforms.k.value = 1.1 * Math.exp(-t / 5);
    const L = 34 * Math.exp(-t / .7) + 7 * Math.exp(-t / 3.4) + 1.3 * Math.exp(-t / 16); G.uGlowPos.value.set(o.x, Math.max(180, H), o.z, L); G.uGlowCol.value.setRGB(1, lerp(.86, .42, smooth(.3, 6, t)), lerp(.68, .14, smooth(.2, 5, t))); this.wave(S);
  }
  /** everything the shock front runs over */
  wave(S) {
    const g = this.g, o = this.o, fx = g.fx, near = p => Math.hypot(p.x - o.x, p.z - o.z) < S; if (S < 6500) { for (const e of g.enemies) if (e.hp > 0 && !this.hit.has(e) && near(e.p)) { this.hit.add(e); e.hurt(g, 1e6); fx.boom(e.p, 2, { debris: 5 }); if (e.c) { g.kills++; g.killT = g.t; } } for (const m of g.missiles) if (near(m.p)) m.kill(g, .6); g.us.blast(near, o); }
    if (S < 5200 && R() < .8) { const a = R() * 6.283, x = o.x + Math.cos(a) * S, z = o.z + Math.sin(a) * S; if (Math.hypot(x - g.cam.position.x, z - g.cam.position.z) < 1500) for (let i = 0; i < 4; i++) fx.p(x + (R() - .5) * 60, 2, z + (R() - .5) * 60, Math.cos(a) * 60, 14 + R() * 26, Math.sin(a) * 60, 2.4, 6, 30, 0, 1, .4, .6, -9); }
    const P = g.cam.position; if (!this.hit.has('cam') && Math.hypot(P.x - o.x, P.y - o.y, P.z - o.z) < S) { this.hit.add('cam'); const k = clamp(1.25 - S / 9000, .25, 1); g.shake(9 * k); g.snd.nuke?.(k); }
  }
}
