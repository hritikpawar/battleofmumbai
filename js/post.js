import { THREE, G } from './common.js';
// HDR frame -> bloom pyramid -> filmic grade. Handles dynamic resolution.
const VS = `varying vec2 v; void main(){ v=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const mk = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 v; ${f}`, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
export class Post {
  constructor(r) {
    this.r = r; this.scale = 1; this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q); this.c = new THREE.Camera(); this.expo = 1; this.samples = 4;
    this.down = mk(`uniform sampler2D t; uniform vec2 p; uniform float th; vec3 s(vec2 o){ return min(texture2D(t,v+o*p).rgb,vec3(60.)); } void main(){ vec3 c=s(vec2(0.))*4.+s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)); c/=8.; if(th>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(th,th*3.,l); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, p: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = mk(`uniform sampler2D t; uniform vec2 p; uniform float k; vec3 s(vec2 o){ return texture2D(t,v+o*p).rgb; } void main(){ vec3 c=(s(vec2(-1.,0.))+s(vec2(1.,0.))+s(vec2(0.,-1.))+s(vec2(0.,1.)))*2.+s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.))+s(vec2(0.))*4.; gl_FragColor=vec4(c/16.*k,1.); }`, { t: { value: null }, p: { value: new THREE.Vector2() }, k: { value: 1 } }); this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.out = mk(`uniform sampler2D t,b; uniform vec2 p; uniform float e,time,hurt,g,sat,fade,blur,sharp; uniform vec2 sunP; uniform float sunK; uniform vec3 sunC;
    vec3 aces(vec3 x){ x=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*x; vec3 a=x*(x+.0245786)-.000090537,q=x*(.983729*x+.432951)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/q),0.,1.); }
    float h(vec2 q){ return fract(sin(dot(q,vec2(12.9898,78.233))+time)*43758.5453); }
    float lu(vec3 c){ return dot(c/(1.+c),vec3(.3,.6,.1)); }
    void main(){ vec2 c=v-.5; float r2=dot(c,c); vec3 col;
     #ifdef FX
      vec3 m=texture2D(t,v).rgb; vec3 nw=texture2D(t,v+vec2(-p.x,-p.y)).rgb,ne=texture2D(t,v+vec2(p.x,-p.y)).rgb,sw=texture2D(t,v+vec2(-p.x,p.y)).rgb,se=texture2D(t,v+p).rgb; float a=lu(nw),b2=lu(ne),c2=lu(sw),d=lu(se),mm=lu(m); vec2 dir=vec2(-((a+b2)-(c2+d)),(a+c2)-(b2+d)); float rd=max((a+b2+c2+d)*.03,.008); dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+rd),-6.,6.)*p; vec3 A=.5*(texture2D(t,v+dir*(1./3.-.5)).rgb+texture2D(t,v+dir*(2./3.-.5)).rgb); vec3 B=A*.5+.25*(texture2D(t,v-dir*.5).rgb+texture2D(t,v+dir*.5).rgb); float lb=lu(B),lo=min(mm,min(min(a,b2),min(c2,d))),hi=max(mm,max(max(a,b2),max(c2,d))); col=(lb<lo||lb>hi)?A:B;
     #else
      col=texture2D(t,v).rgb;
     #endif
     if(sharp>.001){ vec3 n1=texture2D(t,v+vec2(0.,p.y)).rgb,n2=texture2D(t,v-vec2(0.,p.y)).rgb,n3=texture2D(t,v+vec2(p.x,0.)).rgb,n4=texture2D(t,v-vec2(p.x,0.)).rgb; vec3 lo3=min(col,min(min(n1,n2),min(n3,n4))),hi3=max(col,max(max(n1,n2),max(n3,n4))); col=clamp(col+(col-(n1+n2+n3+n4)*.25)*sharp,lo3*.92,hi3*1.08); }
     if(blur>.002){ vec3 s=col; for(int i=1;i<5;i++) s+=texture2D(t,.5+c*(1.-blur*r2*float(i)*.5)).rgb; col=s/5.; }
     vec3 bl=texture2D(b,v).rgb; col=col+bl*.035; vec2 as=vec2(p.y/p.x,1.);
     if(sunK>.001){ vec2 d=(v-sunP)*as; float l=length(d); float f=.10/(1.+l*l*90.)+.018/(.02+abs(d.y)*14.)*exp(-abs(d.x)*3.); vec2 gp=(v-.5)*as+(sunP-.5)*as*.55; f+=.05*smoothstep(.10,.07,length(gp))*smoothstep(.02,.09,length(gp)); gp=(v-.5)*as+(sunP-.5)*as*.9; f+=.035*smoothstep(.045,.03,length(gp)); col+=sunC*f*sunK; }
     col*=e*(1.-r2*.34); col=aces(col*1.25); float l=dot(col,vec3(.2126,.7152,.0722)); col=max(mix(vec3(l),col,sat),0.); col=pow(col,vec3(1./2.2)); col=mix(col,col*col*(3.-2.*col),.18);
     col=mix(col,vec3(.55,.02,.0)*(.35+l),clamp(hurt*r2*3.2,0.,.85)); col=mix(col,vec3(dot(col,vec3(.33)))*.12,g*smoothstep(.02,.32,r2+g*.12)); col+=(h(v*917.)-.5)*.006; col*=fade; gl_FragColor=vec4(col,1.); }`, { t: { value: null }, b: { value: null }, p: { value: new THREE.Vector2() }, e: { value: 1 }, time: G.uTime, hurt: { value: 0 }, g: { value: 0 }, sharp: { value: .55 }, sat: { value: 1.12 }, fade: { value: 1 }, blur: { value: 0 }, sunP: { value: new THREE.Vector2() }, sunK: { value: 0 }, sunC: { value: new THREE.Color(1, .8, .5) } });
  }
  size(w, h, scale, samples) {
    this.scale = scale; const W = Math.max(2, Math.round(w * scale)), H = Math.max(2, Math.round(h * scale)); if (this.W === W && this.H === H && this.samples === samples && this.rt) return; this.W = W; this.H = H;
    this.rt?.dispose(); this.b?.forEach(x => x.dispose()); this.samples = samples; const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
    this.rt = new THREE.WebGLRenderTarget(W, H, { ...o, samples, depthBuffer: true }); this.rt.depthTexture = null; this.b = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < 6 && b > 4; i++) { this.b.push(new THREE.WebGLRenderTarget(a, b, { ...o, depthBuffer: false })); a >>= 1; b >>= 1; }
    this.out.defines = samples ? {} : { FX: 1 }; this.out.needsUpdate = true;
  }
  pass(m, t) { this.q.material = m; this.r.setRenderTarget(t); this.r.render(this.s, this.c); }
  finish() {
    const r = this.r, ac = r.autoClear; r.autoClear = false; let src = this.rt; const d = this.down.uniforms, u = this.up.uniforms;
    this.b.forEach((b, i) => { d.t.value = src.texture; d.p.value.set(1 / src.width, 1 / src.height); d.th.value = i ? 0 : .9 / this.expo; this.pass(this.down, b); src = b; });
    for (let i = this.b.length - 1; i > 0; i--) { const s = this.b[i]; u.t.value = s.texture; u.p.value.set(1 / s.width, 1 / s.height); u.k.value = .95; this.pass(this.up, this.b[i - 1]); }
    const o = this.out.uniforms; o.t.value = this.rt.texture; o.b.value = this.b[0].texture; o.p.value.set(1 / this.W, 1 / this.H); o.e.value = this.expo; this.pass(this.out, null); r.autoClear = ac;
  }
}
