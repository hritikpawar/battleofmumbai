import { THREE, G, rng, V, NOISE, gpuDone } from './common.js';
// Atmosphere + raymarched clouds, baked into a cubemap whenever the time of day changes.
const VS = `void main(){ gl_Position=vec4(position.xy,0.,1.); }`;
const FACE = `uniform int uFace; uniform float uSize; vec3 faceDir(){ vec2 p=gl_FragCoord.xy/uSize*2.-1.; vec3 d;
 if(uFace==0)d=vec3(1.,-p.y,-p.x); else if(uFace==1)d=vec3(-1.,-p.y,p.x); else if(uFace==2)d=vec3(p.x,1.,p.y); else if(uFace==3)d=vec3(p.x,-1.,-p.y); else if(uFace==4)d=vec3(p.x,-p.y,1.); else d=vec3(-p.x,-p.y,-1.); return normalize(d); }`;
const ATM = `
const float Re=6371e3,Ra=6471e3; const vec3 bR=vec3(5.5e-6,13.0e-6,22.4e-6); const vec3 bO=vec3(.65e-6,1.88e-6,.085e-6);
uniform float uMie; vec2 rsi(vec3 o,vec3 d,float r){ float b=dot(d,o),c=dot(o,o)-r*r,h=b*b-c; if(h<0.)return vec2(1e9,-1e9); h=sqrt(h); return vec2(-b-h,-b+h); }
vec3 dens(float h){ return vec3(exp(-h/8000.),exp(-h/1200.),max(0.,1.-abs(h-25000.)/15000.)); }
vec3 ext(vec3 od){ return exp(-(bR*od.x+uMie*1.1*od.y+bO*od.z)); }
vec3 sunT(vec3 p,vec3 s){ if(rsi(p,s,Re-20000.).x>0.&&rsi(p,s,Re-20000.).x<1e8) return vec3(0.); float L=rsi(p,s,Ra).y,ds=L/8.; vec3 od=vec3(0.); for(int i=0;i<8;i++) od+=dens(max(length(p+s*ds*(float(i)+.5))-Re,0.))*ds; return ext(od); }
vec3 atmos(vec3 d,vec3 s){ vec3 o=vec3(0.,Re+300.,0.); float L=rsi(o,d,Ra).y; vec2 g=rsi(o,d,Re); if(g.x>0.&&g.x<1e8) L=min(L,g.x); vec3 od=vec3(0.),R=vec3(0.),M=vec3(0.); float mu=dot(d,s),t0=0.;
 for(int i=0;i<24;i++){ float t1=L*pow(float(i+1)/24.,2.2),ds=t1-t0; vec3 p=o+d*(t0+ds*.5); t0=t1; vec3 r=dens(length(p)-Re)*ds; od+=r; vec3 T=ext(od)*sunT(p,s); R+=T*r.x; M+=T*r.y; }
 float g2=.76*.76; float pR=.0597*(1.+mu*mu), pM=.1194*(1.-g2)*(1.+mu*mu)/((2.+g2)*pow(1.+g2-1.52*mu,1.5));
 vec3 c=22.*(R*bR*pR+M*uMie*pM); vec3 ms=22.*.045*(R*bR+M*uMie*.35); return c+ms; }`;
const SKY = `precision highp float; precision highp sampler3D; ${FACE} ${ATM} ${NOISE}
uniform vec3 uSunD; uniform float uClouds,uCover,uNightK,uCir; uniform sampler3D uN; uniform vec3 uGlowC;
float remap(float x,float a,float b){ return clamp((x-a)/(b-a),0.,1.); }
const float B0=1500.,B1=3300.;
float cloud(vec3 p,bool hi){ float h=(p.y-B0)/(B1-B0); if(h<0.||h>1.) return 0.; vec4 n=texture(uN,p*vec3(1.,1.6,1.)/9000.); float cov=fbm(p.xz/11000.+3.7)*1.35; cov=smoothstep(1.-uCover,1.35-uCover,cov+.15);
 float shape=remap(h,0.,.12)*remap(1.-h,0.,.75); float d=remap(n.r*shape,1.-cov*.86,1.); if(d<=0.||!hi) return d; vec4 e=texture(uN,p/1500.); vec4 e2=texture(uN,p/420.); d=remap(d,(e.g*.62+e2.g*.38)*.55*(1.-d),1.); return d; }
float hg(float m,float g){ float k=1.+g*g-2.*g*m; return (1.-g*g)/(12.566*k*sqrt(k)); }
void main(){ vec3 d=faceDir(); vec3 s=normalize(uSunD); vec3 dd=d; dd.y=max(d.y,.012); dd=normalize(dd); vec3 col=atmos(dd,s);
 vec3 night=mix(vec3(.010,.014,.030),vec3(.0022,.0038,.011),clamp(d.y*2.,0.,1.))+vec3(.060,.034,.016)*exp(-max(d.y,0.)*9.)*.55; col+=night*uNightK;
 if(uClouds>.5){
  if(uNightK>.3){ vec3 q=d*220.; vec3 id=floor(q); float r=h21(id.xy+id.z*17.3); vec3 f=fract(q)-.5; col+=vec3(.9,.95,1.)*step(.992,r)*smoothstep(.28,.0,length(f))*(r-.992)*90.*smoothstep(.05,.4,d.y)*uNightK; }
  float mu=dot(d,s); vec3 T=sunT(vec3(0.,Re+300.,0.),s); col+=T*smoothstep(.99992,.999965,mu)*160.; 
  if(d.y>.008){
   // high cirrus sheet
   { float t=8200./(d.y+.055); vec2 q=d.xz*t/5200.; float w=fbm(q*vec2(.55,1.9)+fbm(q*1.3)*1.4); float c=smoothstep(.46,.92,w*1.25)*.62*smoothstep(.02,.14,d.y); vec3 Tc=sunT(vec3(0.,Re+8500.,0.),s); vec3 lit=Tc*(1.4*hg(mu,.55)*3.+.32)*3.6+col*.7+uGlowC*.05; col=mix(col,lit,c*.72*uCir); }
   // cumulus raymarch
   float t0=B0/(d.y+.012),t1=min(B1/(d.y+.012),t0+16000.); if(t0<62000.){ float n=72.,ds=(t1-t0)/n,t=t0+ds*h21(gl_FragCoord.xy); float tr=1.; vec3 L=vec3(0.); vec3 Tc=sunT(vec3(0.,Re+2600.,0.),s)*20.; vec3 amb=atmos(vec3(0.,1.,0.),s)*2.0+atmos(normalize(vec3(-s.x,.25,-s.z)),s)*1.1+night*4.*uNightK;
     float ph=mix(hg(mu,.72),hg(mu,-.18),.42)+.10; float far=0.;
     for(int i=0;i<72;i++){ vec3 p=d*t; float c=cloud(p,true); if(c>.002){ float od=0.; float sl=110.; vec3 q=p; for(int j=0;j<5;j++){ q+=max(s,vec3(-1.,.035,-1.))*sl; od+=cloud(q,j<2)*sl; sl*=1.7; } 
        float e=c*.0125; float a=1.-exp(-e*ds); float bt=exp(-od*.0105)*.75+exp(-od*.0024)*.25; float pw=1.-exp(-c*7.); float hh=(p.y-B0)/(B1-B0); vec3 S=Tc*ph*bt*mix(.55,1.,pw)+amb*(.35+.75*hh)*.62+uGlowC*(.25*(1.-hh)); L+=tr*a*S; far+=tr*a*t; tr*=1.-a; if(tr<.015) break; } t+=ds; }
     float al=1.-tr; if(al>.001){ far/=al; float hz=1.-exp(-far*2.6e-5); L=mix(L,col*al,hz); col=col*tr+L; } } }
 }
 
 { float sl=dot(col,vec3(.2126,.7152,.0722)); col=max(mix(vec3(sl),col,mix(1.32,.72,uNightK)),0.); } gl_FragColor=vec4(min(col,vec3(400.)),1.); }`;
function noise3D() { // tileable Perlin-ish/Worley noise, 64^3 RG
  const n = 64, R = rng(7), D = new Uint8Array(n * n * n * 4), W = [4, 8, 16].map(c => { const p = new Float32Array(c * c * c * 3); for (let i = 0; i < p.length; i++) p[i] = R(); return [c, p]; });
  const lat = [8, 16].map(c => { const p = new Float32Array(c * c * c); for (let i = 0; i < p.length; i++) p[i] = R(); return [c, p]; });
  const wor = ([c, P], x, y, z) => { const s = c / n, X = x * s, Y = y * s, Z = z * s, ix = X | 0, iy = Y | 0, iz = Z | 0; let m = 9; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let e = -1; e < 2; e++) { const i = (((ix + a + c) % c) + ((iy + b + c) % c) * c + ((iz + e + c) % c) * c * c) * 3, dx = ix + a + P[i] - X, dy = iy + b + P[i + 1] - Y, dz = iz + e + P[i + 2] - Z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } return 1 - Math.min(1, Math.sqrt(m)); };
  const val = ([c, P], x, y, z) => { const s = c / n; let X = x * s, Y = y * s, Z = z * s; const i = X | 0, j = Y | 0, k = Z | 0; X -= i; Y -= j; Z -= k; X = X * X * (3 - 2 * X); Y = Y * Y * (3 - 2 * Y); Z = Z * Z * (3 - 2 * Z); const g = (a, b, d) => P[(a % c) + (b % c) * c + (d % c) * c * c], l = (a, b, t) => a + (b - a) * t; return l(l(l(g(i, j, k), g(i + 1, j, k), X), l(g(i, j + 1, k), g(i + 1, j + 1, k), X), Y), l(l(g(i, j, k + 1), g(i + 1, j, k + 1), X), l(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), X), Y), Z); };
  let o = 0; for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const w = wor(W[0], x, y, z), w2 = wor(W[1], x, y, z), w3 = wor(W[2], x, y, z), p = val(lat[0], x, y, z) * .65 + val(lat[1], x, y, z) * .35; const f = w * .62 + w2 * .26 + w3 * .12; D[o++] = 255 * Math.min(1, Math.max(0, (p * .55 + f * .75) - .12)); D[o++] = 255 * (1 - (w2 * .6 + w3 * .4)); D[o++] = 255 * p; D[o++] = 255; }
  const t = new THREE.Data3DTexture(D, n, n, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t;
}
export const TOD = { // clean, washed air: low aerosol, long visibility. Sun azimuths suit a December day in Mumbai
  clear: { el: 41, az: 206, mie: .9e-6, cover: .31, cir: .16, fog: 1.1e-5, night: 0, expo: .46, sun: 1, amb: 1.1 },
  clouds: { el: 36, az: 218, mie: 1.2e-6, cover: .56, cir: .45, fog: 1.2e-5, night: 0, expo: .50, sun: 1, amb: 1.1 },
  golden: { el: 12, az: 240, mie: 2.2e-6, cover: .38, cir: .5, fog: 1.1e-5, night: 0, expo: .74, sun: 1, amb: 1.05 },
  sunset: { el: 4.4, az: 246, mie: 3.6e-6, cover: .42, cir: .8, fog: 1.4e-5, night: .22, expo: .98, sun: 1.1, amb: 1.2 },
  dusk: { el: -3.0, az: 248, mie: 3.0e-6, cover: .40, cir: .7, fog: 1.3e-5, night: 1, expo: 3.1, sun: 0, amb: 1.9 }
};
export class Sky {
  constructor(renderer, scene, size = 768) {
    this.r = renderer; this.scene = scene; this.size = size;
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false };
    this.cube = new THREE.WebGLCubeRenderTarget(size, o); this.haze = new THREE.WebGLCubeRenderTarget(64, { ...o, minFilter: THREE.LinearFilter, generateMipmaps: false });
    this.u = { uFace: { value: 0 }, uSize: { value: size }, uMie: { value: 6e-6 }, uSunD: { value: V(0, 1, 0) }, uClouds: { value: 1 }, uCover: { value: .5 }, uCir: { value: .5 }, uNightK: { value: 0 }, uN: { value: noise3D() }, uGlowC: { value: new THREE.Color(0, 0, 0) } };
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: SKY, uniforms: this.u, depthTest: false, depthWrite: false })); this.q.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.q); this.cam = new THREE.Camera();
    this.small = new THREE.WebGLCubeRenderTarget(256, { ...o, minFilter: THREE.LinearFilter, generateMipmaps: false }); this.sq = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `${FACE} uniform samplerCube t; void main(){ gl_FragColor=vec4(textureLod(t,faceDir(),2.).rgb,1.); }`, uniforms: { uFace: this.u.uFace, uSize: { value: 256 }, t: { value: this.cube.texture } }, depthTest: false, depthWrite: false }); // the light on surfaces needs only a small copy of the sky
    this.pm = new THREE.PMREMGenerator(renderer); G.uHaze.value = this.haze.texture; G.uSkyMap.value = this.cube.texture;
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(1024, 1024); Object.assign(this.sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 160 }); this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .11; scene.add(this.sun, this.sun.target);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uSkyMap: G.uSkyMap }, vertexShader: `varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`, fragmentShader: `varying vec3 d; uniform samplerCube uSkyMap; void main(){ gl_FragColor=vec4(textureCube(uSkyMap,d).rgb,1.); }` })); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome);
    scene.fog = new THREE.FogExp2(0, 1e-5);
  }
  dir(el, az) { const e = el * Math.PI / 180, a = az * Math.PI / 180; return V(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); }
  async set(name, progress, glow) {
    const p = typeof name === 'string' ? TOD[name] : name, u = this.u, r = this.r, d = this.dir(p.el, p.az); this.p = p; u.uSunD.value.copy(d); u.uMie.value = p.mie; u.uCover.value = p.cover; u.uCir.value = p.cir ?? .7; u.uNightK.value = p.night; if (glow) u.uGlowC.value.copy(glow); else u.uGlowC.value.setRGB(0, 0, 0);
    const old = r.getRenderTarget();
    u.uClouds.value = 0; u.uSize.value = 64; for (let f = 0; f < 6; f++) { u.uFace.value = f; r.setRenderTarget(this.haze, f); r.render(this.qs, this.cam); }
    u.uClouds.value = 1; u.uSize.value = this.size; const N = 8, s = this.size / N; let k = 0; this.cube.texture.generateMipmaps = false;
    for (let f = 0; f < 6; f++) { u.uFace.value = f; if (f === 5) this.cube.texture.generateMipmaps = false; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { this.cube.scissorTest = true; this.cube.scissor.set(x * s, y * s, s, s); this.cube.viewport.set(0, 0, this.size, this.size); r.setRenderTarget(this.cube, f); r.autoClear = false; r.render(this.qs, this.cam); if (++k % 6 === 0) { r.setRenderTarget(old); r.autoClear = true; if (progress && k % 12 === 0) progress(k / (N * N * 6)); await gpuDone(r); } } }
    this.cube.scissorTest = false; r.autoClear = true; this.cube.texture.generateMipmaps = true; const gl = r.getContext(); r.setRenderTarget(null); gl.bindTexture(gl.TEXTURE_CUBE_MAP, r.properties.get(this.cube.texture).__webglTexture); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); r.state.unbindTexture(); r.state.reset();
    r.setRenderTarget(old); if (this.env) this.env.dispose(); { const m = this.q.material; this.q.material = this.sq; for (let f = 0; f < 6; f++) { u.uFace.value = f; r.setRenderTarget(this.small, f); r.render(this.qs, this.cam); } this.q.material = m; r.setRenderTarget(old); } this.env = this.pm.fromCubemap(this.small.texture); await gpuDone(r); this.scene.environment = this.env.texture; this.scene.environmentIntensity = 1;
    // sunlight colour from the same extinction model
    const od = [0, 0, 0], Re = 6371e3, el = Math.max(p.el, .2) * Math.PI / 180; let y = Re + 300, x = 0; const L = Math.sqrt((Re + 1e5) ** 2 - (y * Math.cos(el)) ** 2) - y * Math.sin(el), ds = L / 64; for (let i = 0; i < 64; i++) { const t = (i + .5) * ds, h = Math.hypot(Math.cos(el) * t, y + Math.sin(el) * t) - Re; od[0] += Math.exp(-h / 8000) * ds; od[1] += Math.exp(-h / 1200) * ds; od[2] += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * ds; }
    const bR = [5.5e-6, 13e-6, 22.4e-6], bO = [.65e-6, 1.88e-6, .085e-6], c = bR.map((b, i) => Math.exp(-(b * od[0] + p.mie * 1.1 * od[1] + bO[i] * od[2]))); const k2 = 15 * p.sun;
    if (p.sun > 0) { this.sun.color.setRGB(c[0], c[1], c[2]); this.sun.intensity = k2; G.uSun.value.copy(d); } else { const m = this.dir(38, 120); G.uSun.value.copy(m); this.sun.color.setRGB(.55, .7, 1); this.sun.intensity = .34; }
    G.uSunCol.value.copy(this.sun.color).multiplyScalar(this.sun.intensity); G.uFogD.value = p.fog; G.uNight.value = p.night > .5 ? 1 : p.night > 0 ? .55 : 0;
    const buf = new Uint16Array(4), get = (f, X, Y) => { r.readRenderTargetPixels(this.haze, X, Y, 1, 1, buf, f); return [0, 1, 2].map(i => THREE.DataUtils.fromHalfFloat(buf[i])); }; const up = get(2, 32, 32), h = get(0, 32, 24), h2 = get(1, 32, 24); G.uAmb.value.setRGB(...[0, 1, 2].map(i => (up[i] * .55 + (h[i] + h2[i]) * .22) * 1.0 * p.amb)); G.uAmb.value.r += .004; r.setRenderTarget(old);
  }
  follow(p) { const s = this.sun; s.target.position.copy(p); s.position.copy(p).addScaledVector(G.uSun.value, 80); }
}
