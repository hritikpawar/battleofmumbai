import { THREE, patch, load, NOISE, CITY_SHADOW, GLOW } from './common.js';
// Models built in Blender (tools/bl): 16 bytes a vertex, with baked ambient occlusion and a material number per vertex.
export async function loadModel(url) {
  const buf = await load(url), n = new Uint32Array(buf, 0, 1)[0], H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n, out = { meta: H.meta };
  for (const p of H.parts) {
    const u = new Uint16Array(buf, o + p.o, p.nv * 8), b = new Uint8Array(buf, o + p.o, p.nv * 16), s = new Int8Array(buf, o + p.o, p.nv * 16), P = new Float32Array(p.nv * 3), N = new Int8Array(p.nv * 4), C = new Uint8Array(p.nv * 4), A = new Uint8Array(p.nv * 4);
    for (let i = 0; i < p.nv; i++) { const j = i * 16; for (let k = 0; k < 3; k++) { P[i * 3 + k] = p.lo[k] + u[i * 8 + k] * p.sc[k]; N[i * 4 + k] = s[j + 8 + k]; C[i * 4 + k] = b[j + 12 + k]; } A[i * 4] = b[j + 6]; A[i * 4 + 1] = b[j + 7]; A[i * 4 + 2] = b[j + 15]; }
    const g = new THREE.BufferGeometry(), at = (n, a, z, m) => { const q = new THREE.InterleavedBuffer(a, 4); g.setAttribute(n, new THREE.InterleavedBufferAttribute(q, z, 0, m)); }; g.setAttribute('position', new THREE.BufferAttribute(P, 3)); at('normal', N, 3, true); at('rgb', C, 3, true); at('ma', A, 3, false);
    const io = o + p.o + p.nv * 16; g.setIndex(new THREE.BufferAttribute(p.big ? new Uint32Array(buf.slice(io, io + p.ni * 4)) : new Uint16Array(buf.slice(io, io + p.ni * 2)), 1)); out[p.n] = g;
  }
  return out;
}
const WV = 'varying vec3 vWp;', WM = 'vWp=(modelMatrix*vec4(position,1.)).xyz;';
/** carved stone, rubble basalt, clay tile, window glass, painted domes and metal in one material */
export function heritage(shlit) {
  return patch(new THREE.MeshStandardMaterial({ roughness: .85, envMapIntensity: .7 }), {
    key: 'heritage', vpars: `attribute vec3 rgb; attribute vec3 ma; varying vec3 vC,vLp,vLn; varying vec2 vMA; ${WV}`, vmain: `${WM} vC=rgb*(rgb*(rgb*.305306+.682171)+.012523); vMA=vec2(ma.x,ma.y/255.); vLp=position; vLn=normal;`,
    fpars: `uniform float uNight; varying vec3 vC,vLp,vLn; varying vec2 vMA; ${WV} float hR,hG,sA; vec3 sN; ${NOISE}${CITY_SHADOW}${GLOW}`,
    normal: 'normal=normalize(normal+(viewMatrix*vec4(sN,0.)).xyz);',
    color: `{ vec3 k=vC,N=normalize(vLn),p=vLp; float m=floor(vMA.x+.5),ao=vMA.y,d=length(vWp-cameraPosition); sA=ao*ao*.35+ao*.65; sN=vec3(0.); hR=.86; hG=0.; vec2 q=abs(N.y)>.72?p.xz:vec2(abs(N.x)>abs(N.z)?p.z:p.x,p.y); float px=fwidth(q.x)+fwidth(q.y);
      float soot=vn(vec2(q.x*1.3,p.y*.12)),big=fbm(q*.22+7.),fine=fbm(q*2.3);
      if(m<.5||m>4.5&&m<5.5){ // dressed stone in courses; carving keeps the tone but not the joints
        float j=0.,b=.5; if(m<.5&&abs(N.y)<.72){ float cy=q.y/.52,r=floor(cy); vec2 f=vec2(q.x/1.15+h21(vec2(r,3.)),cy); b=h21(floor(f)); f=fract(f); j=1.-smoothstep(0.,.045+px,min(f.x,1.-f.x)*1.15)*smoothstep(0.,.045+px,min(f.y,1.-f.y)*.52); j*=smoothstep(.5,.06,px); b=mix(.5,b,smoothstep(.9,.1,px)); }
        k*=(.80+.34*b)*(1.-.42*j)*(.82+.36*fine); k*=mix(vec3(1.06,1.,.90),vec3(.94,.97,1.03),big);
        float up=smoothstep(.35,.9,N.y),wet=smoothstep(.52,.86,soot)*smoothstep(.2,.8,big); k=mix(k,k*vec3(.42,.40,.39),clamp(wet*.62+up*.55+(1.-ao)*.35*soot,0.,.85)); }
      else if(m<1.5){ // rough basalt blocks with pale pointing
        float cy=q.y/.34,r=floor(cy); vec2 f=vec2(q.x/.62+h21(vec2(r,5.)),cy); float b=h21(floor(f)); f=fract(f); float j=1.-smoothstep(.01,.05+px,min(f.x,1.-f.x)*.62)*smoothstep(.01,.05+px,min(f.y,1.-f.y)*.34); float nr=smoothstep(.35,.05,px); k*=mix(1.,.62+.76*b,nr)*(.8+.4*fine); k=mix(k,vec3(.20,.19,.165),j*.55*nr+.06*(1.-nr)); k=mix(k,k*vec3(1.25,1.08,.86),smoothstep(.75,1.,b)*nr*.6); }
      else if(m<2.5){ float t=fract(q.x*2.6),c=fract((abs(N.y)>.72?q.y:p.y*1.2)*2.2); float nr=smoothstep(.5,.08,px); k*=(.74+.5*vn(floor(vec2(q.x*2.6,q.y*2.2))*1.7))*(1.-.38*nr*(1.-smoothstep(0.,.16,c)))*(1.-.25*nr*abs(t-.5)); k=mix(k,k*vec3(.5,.52,.5),smoothstep(.5,.9,soot)*.5); hR=.8; }
      else if(m<3.5){ hG=1.; hR=.12; float w=h21(floor(vec2(q.x/2.2,p.y/3.6))+3.); k=k*(.6+.9*w); if(uNight>.03&&w>.42) k+=0.; }
      else if(m<4.5){ k*=.86+.28*fbm(vec2(atan(p.z,p.x)*3.,p.y*.8)); hR=.55; }
      else if(m<6.5){ k*=(.88+.2*fine)*(1.-.30*smoothstep(.55,.9,soot)); k=mix(k,k*vec3(.80,.76,.66),(1.-ao)*.5); hR=.7; }
      else { hR=.38; hG=.4; }
      if(m!=3.&&d<260.){ float e=.35*smoothstep(260.,60.,d); sN=(vec3(vn(p.yz*7.),vn(p.xz*7.+3.),vn(p.xy*7.+9.))-.5)*e*(m<1.5?1.5:.6); }
      diffuseColor.rgb=k; }`,
    rough: 'roughnessFactor=hR;', metal: 'metalnessFactor=hG>.3&&hG<.9?.75:0.;',
    emis: `if(hG>.9&&uNight>.03){ float w=h21(floor(vec2((abs(vLn.x)>abs(vLn.z)?vLp.z:vLp.x)/2.2,vLp.y/3.6))+3.); totalEmissiveRadiance+=step(.38,w)*mix(vec3(1.,.55,.2),vec3(1.,.78,.5),fract(w*7.))*uNight*(.5+.9*w); } totalEmissiveRadiance+=vC*vec3(1.,.72,.40)*uNight*.30*smoothstep(26.,0.,vLp.y)*step(hG,.5)*vMA.y;`,
    light: shlit + ' reflectedLight.indirectDiffuse*=sA; reflectedLight.indirectSpecular*=sA*sA; reflectedLight.directDiffuse*=smoothstep(.05,.5,vMA.y);' });
}
