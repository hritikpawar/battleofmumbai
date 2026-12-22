import { THREE, V, G } from './common.js';
import { Jet } from './jets.js';
import { VK } from './ships.js';
// Light versions of the two jets: parked on Vikrant's deck, and standing in for friendly jets seen from far away.
const cache = {};
function cluster(list, cell, ao) { // [{g,m,c}] -> one simplified mesh; corners with different facings stay apart so thin wings survive
  const map = new Map(), P = [], N = [], C = [], A = [], K = [], I = [], p = V(), n = V(), nm = new THREE.Matrix3(), col = new THREE.Color();
  for (const { g, m, c } of list) { const gp = g.attributes.position, gn = g.attributes.normal, gc = c ? null : g.attributes.color, ga = g.attributes.ao, k = gp.count, id = new Int32Array(k); nm.getNormalMatrix(m); if (c) col.copy(c);
    for (let i = 0; i < k; i++) { p.fromBufferAttribute(gp, i).applyMatrix4(m); n.set(gn.getX(i), gn.getY(i), gn.getZ(i)).applyMatrix3(nm).normalize(); const o = (n.x > 0 ? 1 : 0) + (n.y > 0 ? 2 : 0) + (n.z > 0 ? 4 : 0), key = (((Math.floor(p.x / cell) + 512) * 1024 + Math.floor(p.y / cell) + 512) * 1024 + Math.floor(p.z / cell) + 512) * 8 + o; let q = map.get(key); if (q == null) { q = K.length; map.set(key, q); K.push(0); P.push(0, 0, 0); N.push(0, 0, 0); C.push(0, 0, 0); A.push(0); } K[q]++; P[q * 3] += p.x; P[q * 3 + 1] += p.y; P[q * 3 + 2] += p.z; N[q * 3] += n.x; N[q * 3 + 1] += n.y; N[q * 3 + 2] += n.z; if (gc) col.setRGB(gc.getX(i), gc.getY(i), gc.getZ(i)); C[q * 3] += col.r; C[q * 3 + 1] += col.g; C[q * 3 + 2] += col.b; A[q] += ga ? ga.getX(i) : 1; id[i] = q; }
    const ix = g.index, ni = ix ? ix.count : k, fl = m.determinant() < 0; for (let i = 0; i < ni; i += 3) { const a = id[ix ? ix.getX(i) : i], b = id[ix ? ix.getX(i + 1) : i + 1], d = id[ix ? ix.getX(i + 2) : i + 2]; if (a !== b && b !== d && a !== d) fl ? I.push(a, d, b) : I.push(a, b, d); } }
  for (let i = 0; i < K.length; i++) { const k = 1 / K[i]; for (let j = 0; j < 3; j++) { P[i * 3 + j] *= k; C[i * 3 + j] *= k; } A[i] *= k; const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let j = 0; j < 3; j++) N[i * 3 + j] /= l; }
  const g = new THREE.BufferGeometry(), f = (a, s) => new THREE.Float32BufferAttribute(a, s); g.setAttribute('position', f(P, 3)); g.setAttribute('normal', f(N, 3)); if (ao) g.setAttribute('ao', f(A, 1)); else g.setAttribute('color', f(C, 3)); g.setIndex(I); return g;
}
let rest;
/** {skin, rest, mat} geometry for a jet at a given coarseness */
export function lowJet(kind, data, cell, gear) {
  const id = kind + cell + (gear ? 'g' : ''); if (cache[id]) return cache[id]; const J = new Jet(kind, data), sk = [], rs = []; J.arm(J.info.ir, J.info.bvr, 0); J.gearK = 1; J.ctl.gear = 1; J.update(.01, 0); J.g.updateMatrixWorld(true); const dark = new THREE.Color('#0e1416'), noz = new THREE.Color('#33373a');
  const go = (o, skip) => { if (!o.visible || (skip && J.legs.some(l => l.h === o))) return; if (o.isMesh && o.material.isMeshStandardMaterial) { const e = { g: o.geometry, m: o.matrixWorld.clone() }; if (o.material === J.skin) sk.push(e); else if (o === J.glass) rs.push({ ...e, c: dark }); else if (o.material === J.noz) rs.push({ ...e, c: noz }); else rs.push(o.material.vertexColors && o.geometry.attributes.color ? e : { ...e, c: o.material.color }); } for (const c of o.children) go(c, skip); }; go(J.g, !gear);
  rest ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .15 }); return cache[id] = { skin: cluster(sk, cell, 1), rest: cluster(rs, cell), mat: J.skin, rest_: rest, ground: J.ground };
}
/** swap a distant friendly jet for its light version; flames and lights stay */
export function lod(J, data, l) { const far = l > 300; if (far === !!J.isFar) return; J.isFar = far; if (!J.lowG) { const L = lowJet(J.kind, data, J.kind === 'su30' ? .26 : .19); J.lowG = new THREE.Group(); J.lowG.add(new THREE.Mesh(L.skin, L.mat), new THREE.Mesh(L.rest, L.rest_)); J.g.add(J.lowG); J.full = new THREE.Group(); const keep = J.air.children.filter(c => !c.isSprite && !J.fl.includes(c)); J.full.add(...keep); J.air.add(J.full); } J.lowG.visible = far; J.full.visible = !far; }
/** the deck park */
export class Park {
  constructor(g, S) {
    const at = VK.park; this.S = S; this.o = [new THREE.Group(), new THREE.Group()]; const M = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion();
    [0, 1].forEach(n => { for (const k of ['tejas', 'su30']) { if (!at.some(a => a[0] === k)) continue; const L = lowJet(k, g.jd[k], (k === 'su30' ? .13 : .09) * (n ? 2.4 : 1), 1), A = at.filter(a => a[0] === k); for (const [ge, mt] of [[L.skin, L.mat], [L.rest, L.rest_]]) { const im = new THREE.InstancedMesh(ge, mt, A.length); A.forEach(([, f, x, a], i) => { im.setMatrixAt(i, M.compose(V(x, VK.deckY(f) + L.ground, -f), q.setFromEuler(e.set(0, a, 0)), V(1, 1, 1))); }); im.frustumCulled = false; this.o[n].add(im); } } S.g.add(this.o[n]); });
  }
  update(c) { const l = this.S.p.distanceTo(c); this.o[0].visible = l < 420; this.o[1].visible = l >= 420 && l < 3800; }
}
