import { THREE, V, clamp, patch, NOISE } from './common.js';
import { Jet, JETS, loadJet } from './jets.js';
import { lod } from './deck.js';
import { b2, chopper } from './uscraft.js';
// The aircraft of the strike group: Super Hornets, F-35Cs, and the B-52s that come up from Diego Garcia.
// Jets are pooled: a new bandit takes over the airframe of one that is gone, so nothing is built in mid-battle.
export const TYPES = {
  fa18: { jet: 'fa18', r: 13, hp: 48, spd: 232, turn: 1.36, score: 150, name: 'F/A-18E' },
  f35: { jet: 'f35', r: 14, hp: 170, cap: .7, spd: 268, turn: 1.62, score: 450, sk: 10, name: 'F-35C' },
  strike: { jet: 'fa18', r: 15, hp: 120, spd: 200, turn: .80, score: 350, sk: 8, name: 'F/A-18E STRIKE', tank: 1 },
  b52: { r: 34, hp: 950, spd: 98, turn: .13, score: 1500, name: 'B-52H' },
  b2: { r: 24, hp: 480, spd: 128, turn: .17, score: 2000, name: 'B-2 SPIRIT' },
  ch47: { r: 13, hp: 95, spd: 68, turn: .8, score: 400, name: 'CH-47 CHINOOK', helo: 1 },
  ah64: { r: 11, hp: 70, spd: 74, turn: 1, score: 300, name: 'AH-64 APACHE', helo: 1 }
};
const data = {}, pool = { fa18: [], f35: [], b52: [], b2: [], ch47: [], ah64: [] }; let bMat, dMat, dGeo;
export async function loadUS() { for (const k of ['fa18', 'f35', 'b52']) data[k] = await loadJet(k); }
export function stock(n) { for (const k in n) while (pool[k].length < n[k]) pool[k].push(make(k)); }
const make = k => k === 'b52' ? bomber() : k === 'b2' ? b2() : TYPES[k]?.helo ? chopper(k) : new Jet(k, data[k]);
function bomber() {
  bMat ??= patch(new THREE.MeshStandardMaterial({ color: 0x5a6166, roughness: .62, metalness: .05, envMapIntensity: .8 }), { key: 'b52', vpars: 'attribute float ao; varying vec3 vP,vNm; varying float vAO;', vmain: 'vP=position; vNm=normal; vAO=ao;', fpars: `varying vec3 vP,vNm; varying float vAO; ${NOISE}`, color: `{ float s=vP.z+23.5; vec3 n=abs(normalize(vNm)); vec2 q=n.y>.6?vP.xz:vP.zy; float a=fbm(q*.35)+.5*fbm(q*2.1); diffuseColor.rgb*=.78+.30*a; float d=length(fwidth(q)); vec2 g=abs(fract(q/vec2(n.y>.6?1.9:2.6,n.y>.6?2.4:.95))-.5); float l=max(smoothstep(.485,.5,g.x),smoothstep(.48,.5,g.y))*(1.-smoothstep(.04,.18,d)); diffuseColor.rgb*=1.-.30*l; if(s<4.2&&abs(vP.x)<1.7){ float w=step(1.35,s)*step(s,2.9)*step(.52,vP.y)*step(vP.y,1.04)*step(.10,abs(fract(s*1.7+abs(vP.x)*.9)-.0)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.008,.011,.013),w); float r=1.-smoothstep(1.15,1.3,s); diffuseColor.rgb*=1.-.35*r; } if(abs(vP.x)>8.8&&vP.y<.4) diffuseColor.rgb*=mix(1.,.55,smoothstep(.2,.9,fract(vP.z*.09))); }`, light: 'reflectedLight.indirectDiffuse*=vAO;' });
  if (!dMat) { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'), k = '#23282b'; x.fillStyle = k; x.font = '700 92px Arial Narrow, Arial, sans-serif'; x.textBaseline = 'middle'; x.fillText('USAF', 6, 68); x.translate(388, 64); x.beginPath(); x.arc(0, 0, 40, 0, 7); x.fill(); x.fillRect(-84, -11, 168, 22); x.fillStyle = '#7b8388'; x.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 15 : 38; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; dMat = new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); dGeo = new THREE.PlaneGeometry(7.2, 1.8); }
  const g = new THREE.Group(); for (const p of data.b52.parts) g.add(new THREE.Mesh(p.g, bMat)); for (const k of [1, -1]) { const m = new THREE.Mesh(dGeo, dMat); m.position.set(k * 1.53, .3, -9); m.rotation.y = k * Math.PI / 2; g.add(m); } return { g, big: 1 };
}
export class Craft {
  constructor(kind) { const t = this.t = TYPES[kind]; this.kind = kind; this.g = new THREE.Group(); this.key = t.jet || kind; const J = this.J = pool[this.key].pop() || make(this.key); J.g.position.set(0, 0, 0); J.g.quaternion.identity(); J.g.visible = true; this.g.add(J.g); if (t.jet) { J.gearK = 0; J.ctl.gear = 0; J.ctl.flap = J.ctl.y = J.ctl.p = J.ctl.r = 0; J.arm(J.info.ir, J.info.bvr, 0); J.update(.01, 0); } }
  /** `l` metres from the camera; bank, pull: what the pilot is doing with the stick */
  update(dt, t, thr, l, bank = 0, pull = 0) { const J = this.J; if (J.big) { J.upd?.(dt, l); return; } lod(J, data[this.key], l); const c = J.ctl; c.thr = clamp(thr, 0, 1); c.ab = thr > 1.1 ? 1 : 0; c.r = clamp(bank, -1, 1); c.p = clamp(pull, -1, 1); c.al = pull * .2; if (l < 2500) J.update(dt, t); }
  shoot() { const J = this.J; return J.take && (J.take('ir') || J.take('bvr')); }
  free() { if (!this.J) return; this.g.remove(this.J.g); pool[this.key].push(this.J); this.J = null; }
}
