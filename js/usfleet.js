import { THREE, G, V, T, clamp, lerp, damp, smooth } from './common.js';
import { assemble, shipMat, deckMat, decalMat, flagMat } from './ships.js';
import { geo } from './usfit.js';
import { ford, fordDeck, FORD, burke, tico, supply, virginia, hawkeye } from './usships.js';
import { Fleet } from './navy.js';
import { lowJet } from './deck.js';
// The enemy at sea: a carrier strike group ten kilometres off Mumbai. Every ship can be hit, set on fire and sunk.
const R = Math.random, rr = k => (R() * 2 - 1) * k, pick = a => a[R() * a.length | 0], a1 = V(), a2 = V(), a3 = V(), lo = {};
// name, painted number, model, x, z, heading, strength
const US = [['USS Gerald R. Ford', null, 'cvn', -11800, 2600, 0, 1250], ['USS Normandy', 'us60', 'cg47', -11450, 500, .03, 480], ['USS Bainbridge', 'us96', 'ddg', -10100, 1650, -.03, 480], ['USS Mahan', 'us72', 'ddg', -10250, 3950, .04, 480], ['USS Winston S. Churchill', 'us81', 'ddg', -12950, 4100, -.02, 480], ['USNS Supply', 'usT-6', 'aoe', -13100, 2050, 0, 420], ['USS Vermont', 'us792', 'ssn', -10900, 5000, .02, 160]];
const MODEL = { cvn: ford, ddg: burke, cg47: tico, aoe: supply, ssn: virginia }, WKO = [-14900, -1000, 6400, 9600];
// the four parts of the Ford that have to be knocked out: name, forward, across, up
const ZONE = [['FORD: CATAPULTS', 62, 0, 21], ['FORD: ISLAND', -57, 28, 33], ['FORD: HANGAR', 4, 26, 12], ['FORD: ENGINES', -136, 0, 11]];
// deck park: kind, forward, across, heading
const PARK = [...[-32, -18, -4, 10, 24, 38].map(f => ['fa18', f, 29.5, .95]), ...[-86, -100, -114].map(f => ['fa18', f, 27, 1.15]), ...[90, 104, 118, 132].map(f => ['fa18', f, 15.5, 1.05]), ['f35', 53, 28.5, .95], ['f35', -62, -33, -1.25], ['f35', -76, -32.5, -1.25], ['fa18', -90, -31, -1.25], ['f35', -128, 24.5, 1.15]];
export class USFleet {
  constructor(g, scene, world) {
    this.g = g; this.s = scene; this.w = world; this.root = new THREE.Group(); scene.add(this.root); this.sh = { tex: { value: null } }; this.wrecks = []; this.ships = []; this.t = 0; const D = {}, dm = decalMat(), fm = flagMat();
    for (const [n, id, k, x, z, a, hp] of US) {
      D[k] ??= MODEL[k](); const mt = shipMat(this.sh); mt.color.setRGB(1.10, .985, 1.02); const o = assemble(D[k], id, mt, dm, fm); o.g.position.set(x, 0, z); o.g.rotation.order = 'YXZ'; o.g.rotation.y = a; this.root.add(o.g); const S = { ...o, n, k, a, L: D[k].L, B: D[k].B, p: V(x, 14, z), mt, fwd: V(-Math.sin(a), 0, -Math.cos(a)), rt: V(Math.cos(a), 0, -Math.sin(a)), ph: R() * 6, name: n.toUpperCase(), sh: n.replace(/US(N)?S /, '').replace('Gerald R. ', '').replace('Winston S. ', ''), ford: k === 'cvn', esc: k === 'ddg' || k === 'cg47', unit: hp, pl: [], cool: R() * 3, mg: R() * 3 }; o.g.updateMatrixWorld();
      if (S.d.fit) { S.fit = new THREE.Mesh(S.d.fg ??= geo(S.d.fit(S.d)), mt); S.g.add(S.fit); }
      S.zones = (S.ford ? ZONE : [[S.name, S.L * (k === 'aoe' ? -.28 : k === 'ssn' ? .21 : .06), 0, k === 'ssn' ? 5 : 14]]).map(([name, f, x_, y], i) => ({ us: 1, S, i, name, f, x: x_, y, p: V(x_, y, -f).applyMatrix4(o.g.matrixWorld), v: V(), r: 5, max: hp, hp })); this.ships.push(S);
      if (S.ford) { this.cv = S; const d = fordDeck(), m = new THREE.Mesh(d.g, S.dk = deckMat(this.sh, d.t, 1)); o.g.add(m); }
    }
    this.pos = V(US[0][3], 0, US[0][4]); this.esc = this.ships.filter(s => s.esc); this.tiles(); this.map = Fleet.wakeMap(US, [], WKO, 1024, 1536); { const x = this.map.c.getContext('2d'); x.globalCompositeOperation = 'multiply'; x.fillStyle = 'rgb(205,255,255)'; x.fillRect(0, 0, this.map.c.width, this.map.c.height); x.globalCompositeOperation = 'source-over'; } world.wkT2.value = this.map.t; world.wkO2.value.copy(this.map.o); this.wkSrc = document.createElement('canvas'); this.wkSrc.width = this.map.c.width; this.wkSrc.height = this.map.c.height; this.wkSrc.getContext('2d').drawImage(this.map.c, 0, 0); this.park(); this.reset(); this.show(false);
  }
  tiles() { Fleet.prototype.tiles.call(this); } bake(r) { Fleet.prototype.bake.call(this, r); }
  get on() { return this.root.visible; }
  show(v) { this.root.visible = v; this.w.wkO2.value.z = v ? this.map.o.z : 0; }
  /** world position of a point on a ship: metres forward, across, up */
  at(S, f, x, y, o = V()) { return o.set(x, y, -f).applyMatrix4(S.g.matrixWorld); }
  // ---- aircraft on the Ford's deck, and the ones that leave it
  park() {
    const S = this.cv, g = this.g, M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); this.pk = [new THREE.Group(), new THREE.Group()]; this.low = {};
    [0, 1].forEach(n => { for (const k of ['fa18', 'f35']) { const L = lowJet(k, g.jd[k], n ? .42 : .17, 1), A = PARK.filter(a => a[0] === k); this.low[k + n] = L; for (const [ge, mt] of [[L.skin, L.mat], [L.rest, L.rest_]]) { const im = new THREE.InstancedMesh(ge, mt, A.length); A.forEach(([, f, x, a], i) => im.setMatrixAt(i, M.compose(V(x, FORD.y + .02 + L.ground, -f), q.setFromEuler(e.set(0, a, 0)), V(1, 1, 1)))); im.frustumCulled = false; this.pk[n].add(im); } } S.g.add(this.pk[n]); });
    const hw = new THREE.InstancedMesh(hawkeye(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: .1 }), 2);[[-143, 23.5, 1.2], [-106, -29, -1.2]].forEach(([f, x, a], i) => hw.setMatrixAt(i, M.compose(V(x, FORD.y + .02, -f), q.setFromEuler(e.set(0, a, 0)), V(1, 1, 1)))); hw.frustumCulled = false; S.g.add(hw); this.hw = hw;
    this.cats = FORD.cats.slice(1).map((c, i) => { const k = i === 1 ? 'f35' : 'fa18', L = lowJet(k, g.jd[k], .17, 1), m = new THREE.Group(); m.add(new THREE.Mesh(L.skin, L.mat), new THREE.Mesh(L.rest, L.rest_)); const fl = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xffa050, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); fl.position.set(0, 0, k === 'f35' ? 7 : 7.6); m.add(fl); S.g.add(m); return { c, m, L, fl, t: -1, k }; }); this.catT = 6;
  }
  /** steam, full reheat, two and a half seconds to flying speed */
  launch(i, force) { const c = this.cats[i ?? (R() * 3 | 0)]; if (!c || c.t >= 0 || this.cv.dead || this.cv.zones[0].hp <= 0 && !force) return null; c.t = 0; c.v = 0; c.s = 0; const l = this.cv.p.distanceTo(this.g.camP); if (l < 5000) this.g.snd.burst({ f0: 300, f1: 1500, t: 3.2, g: .5 * clamp(1.1 - l / 5000, 0, 1), att: .9, delay: l / 1400 }); return c; }
  flyCats(dt) {
    const S = this.cv, g = this.g, near = S.p.distanceTo(g.camP) < 6500; for (const c of this.cats) {
      const [f0, x0, f1, x1] = c.c, len = Math.hypot(f1 - f0, x1 - x0), a = Math.atan2(-(x1 - x0), f1 - f0), wait = 1.7; if (c.t < 0) { c.m.visible = near && !S.dead && !(this.cv.zones[0].hp <= 0); c.m.position.set(x0, FORD.y + .02 + c.L.ground, -f0); c.m.rotation.set(0, a, 0); c.fl.visible = false; continue; }
      c.t += dt; const t = c.t - wait; c.fl.visible = true; c.fl.scale.setScalar(t > 0 ? 7 + R() : 3 + R()); if (t > 0) { c.v = c.s < len ? Math.min(82, c.v + 33 * dt) : c.v + 16 * dt; c.s += c.v * dt; } const u = c.s / len, over = Math.max(0, c.s - len), y = FORD.y + c.L.ground + (over > 0 ? over * .045 + over * over * .00012 : 0); c.m.position.set(lerp(x0, x1, u) - over * over * .00005, y, -lerp(f0, f1, u)); c.m.rotation.set(clamp(over / 260, 0, .20), a, clamp(over / 900, 0, .5), 'YXZ'); if (near && u < 1.05) { this.at(S, lerp(f0, f1, Math.min(1, u)) - 6, lerp(x0, x1, u), FORD.y + .5, a1); for (let k = 0; k < 2; k++) g.fx.p(a1.x + rr(1.4), a1.y, a1.z + rr(3), 3 + rr(2), 1.4, rr(2), 2 + R(), 1.4, 7, 0, .95, .22, .8); } if (c.s > 2600) { c.t = -1; c.s = 0; }
    }
  }
  // ---- being shot at
  reset() { const k = this.g.diff?.hp ?? 1; this.free(); this.said = 0; this.sunk = 0; this.hot = this.open = false; this.map.c.getContext('2d').drawImage(this.wkSrc, 0, 0); this.map.t.needsUpdate = true; for (const S of this.ships) this.raise(S, k); for (const c of this.cats) { c.t = -1; c.s = 0; } }
  raise(S, k = this.g.diff.hp) { S.dead = 0; S.sk = 0; S.kt = 0; S.blown = 0; S.g.visible = true; S.g.position.set(S.p.x, 0, S.p.z); S.g.rotation.set(0, S.a, 0); S.mt.u.uChar.value = 0; for (const z of S.zones) { z.hp = z.max = S.unit * k; z.said = 0; } S.g.updateMatrixWorld(); }
  /** put every fire out and hand its smoke column back */
  free() { const F = this.g.fleet; for (const S of this.ships) { for (const i of S.pl) { F.setPlume(i, V(0, -9999, 0), 0); F.free.push(i); } S.pl.length = 0; } }
  fire(S, p, s) { const F = this.g.fleet; if (!F.free.length || S.pl.length > 4) return; const i = F.free.pop(); S.pl.push(i); F.setPlume(i, p, s); }
  /** ships the player can lock: all of them once the attack is on, before that only those close by */
  targets(L) { if (!this.on) return; const P = this.g.player.pos; for (const S of this.ships) { if (S.dead) continue; const far = S.p.distanceTo(P); if (far > (this.hot ? (!S.ford || this.open || this.g.nuke ? 16000 : 4500) : 5200)) continue; for (const z of S.zones) if (z.hp > 0) L.push(z); } }
  /** share of the carrier still in fighting order */
  get life() { let a = 0, b = 0; for (const z of this.cv.zones) { a += Math.max(0, z.hp); b += z.max; } return a / b; }
  hit(z, d, m = {}) {
    const g = this.g, S = z.S, me = m.own === 'me'; if (S.dead || z.hp <= 0) return; if (m.k === 'heavy') d = S.ford ? Math.max(d * .6, z.max * .55) : Math.max(d, 850 * Math.max(1, g.diff.hp)); /* the carrier takes two heavy weapons in every part */ if (!me && S.ford) d *= .5; if (!me && !(m.own === 'navy')) d *= .7;
    const floor = S.ford && !this.open ? z.max * .4 : !me && !S.ford && (S.esc || g.mode !== 'survival') ? z.max * (this.hot ? .12 : .45) : 0; if (z.hp - d < floor) { if (S.ford && me && !this.said && d > 40) { this.said = 1; g.toast(g.actN === 4 ? 'The Ford is burning, but only the nuclear missile can finish her' : 'The Ford is burning, but her other ships still guard her. Sink them first'); } d = Math.max(0, z.hp - floor); if (d <= 0) return; }
    const was = z.hp; z.hp -= d; if (d > 40) { const p = m.p || z.p; if (was > z.max * .55 && z.hp <= z.max * .55) { this.fire(S, this.at(S, z.f + rr(8), z.x, z.y, V()), S.ford ? .9 : .7); if (me) this.g.radio('VAJRA 2', pick(['Good hit on the ' + S.sh + '! She is burning!', 'Direct hit! Smoke coming from the ' + S.sh + '.']), 1); } g.fx.light(p, 3); } S.mt.u.uChar.value = S.ford ? .35 * (1 - this.life) : .55 * clamp(1 - z.hp / z.max, 0, 1);
    if (z.hp > 0) return; z.hp = 0; const P = this.at(S, z.f, z.x, z.y, V()), l = P.distanceTo(g.camP); g.fx.boom(P, S.ford ? 8 : 6, { debris: 18 }); g.fx.boom(a1.copy(P).add(V(rr(14), 14, rr(20))), 4.5); g.snd.boom(l, 4.5); if (l < 2500) g.shake(2); this.fire(S, P, S.ford ? 1.5 : 1.2); if (me) { g.player.killT = g.player.hitT = g.t + .5; }
    if (S.ford) { const n = S.zones.filter(q => q.hp <= 0).length; g.score += me ? 1500 : 500; g.banner = { s: ['CATAPULTS DESTROYED', 'ISLAND DESTROYED', 'HANGAR DESTROYED', 'ENGINES DESTROYED'][z.i], b: 'USS Gerald R. Ford   ' + n + ' of 4', t: g.t + 2.4, t0: g.t, c: '#ffd35a' }; if (n === 4) this.sink(S, me); } else this.sink(S, me);
  }
  /** her back is broken: she burns, rolls and goes down */
  sink(S, me, quiet) { if (S.dead) return; const g = this.g; S.dead = 1; S.sk = 0; S.kt = 0; S.li = (R() < .5 ? 1 : -1) * (S.ford ? .30 : .55); S.tr = (R() < .5 ? 1 : -1) * (S.ford ? .075 : .16); for (const z of S.zones) z.hp = 0; S.mt.u.uChar.value = S.ford ? .45 : .7; this.sunk++; this.calm(S); if (quiet) { S.sk = 1; S.g.visible = false; return; } S.mine = !!me; if (me) g.shipK++; else g.shipM++; g.shipT = g.t; if (S.ford) { if (g.mode === 'survival') { g.score += 8000; g.banner = { s: 'USS GERALD R. FORD SUNK', b: '+8,000', t: g.t + 4, t0: g.t, c: '#ffd35a' }; } return; } g.score += me ? 2000 : 800; g.banner = { s: S.name + ' SUNK', b: me ? '+2,000' : '', t: g.t + 3, t0: g.t, c: '#ffd35a' }; g.hud.kills.push({ s: S.name + (me ? '  +2000' : ''), t: g.t + 4 }); g.radio(me ? 'VAJRA 2' : 'VIKRANT', S.n + pick([' is finished! She is rolling over.', ' is going down!', ' has broken in two. She is sinking.'])); }
  /** which ships are down and whether the player sank them, for the checkpoint */
  lost() { return this.ships.map((S, i) => S.dead ? [i, S.mine ? 1 : 0] : 0).filter(Boolean); }
  /** put those back on the sea bed and on the score sheet */
  restore(L = []) { for (const [i, me] of L) { const S = this.ships[i]; if (!S || S.dead) continue; this.sink(S, me, 1); S.mine = !!me; if (me) this.g.shipK++; else this.g.shipM++; } }
  /** burning wrecks that stay afloat around the carrier until the last battle is over */
  wreck(S) { return this.g.mode !== 'survival' && (S.k === 'aoe' || S.p.x < -12900 && S.esc || S.p.x > -10150 && S.esc); }
  hulks() { for (const S of this.ships) if (S.dead && this.wreck(S) && !S.g.visible) { S.sk = .3; S.kt = 42 * .3; S.li = S.p.z > 3000 ? -.5 : .5; S.tr = .13; S.g.visible = true; for (const q of [-.2, .15]) this.fire(S, this.at(S, S.L * q, 0, 8, V()), .9); } }
  /** the nuclear shock front reaches the wrecks: thrown over, and gone in seconds */
  blast(near, o) { const g = this.g; for (const S of this.ships) if (!S.ford && S.g.visible && !S.blown && near(S.p)) { S.blown = 1; const s = Math.sign((S.p.x - o.x) * S.rt.x + (S.p.z - o.z) * S.rt.z) || 1; S.li = -s * 1.5; S.r0 = S.g.rotation.z; for (let i = 0; i < 4; i++) { this.at(S, rr(S.L * .4), rr(5), 9, a1); g.fx.boom(a1, 1.3 + R(), { debris: 5, v: V(S.p.x - o.x, 60, S.p.z - o.z).normalize().multiplyScalar(60) }); } g.snd.boom(S.p.distanceTo(g.camP), 5); } }
  /** the carrier is at the centre of it: nothing is left */
  vanish() { const S = this.cv, F = this.g.fleet; this.sink(S, true); S.sk = 1; S.g.visible = false; for (const i of S.pl.splice(0)) { F.setPlume(i, V(0, -9999, 0), 0); F.free.push(i); } }
  /** no way on: her wake fades out of the water map and oil spreads instead */
  calm(S) { const { c, k, t } = this.map, x = c.getContext('2d'); x.save(); x.translate((S.p.x - WKO[0]) * k, (S.p.z - WKO[1]) * k); x.rotate(-S.a); x.scale(k, k); x.globalCompositeOperation = 'multiply'; const w = S.L * (S.ford ? .55 : 2.6); x.fillStyle = 'rgb(0,0,255)'; x.fillRect(-w, -S.L * .7, w * 2, S.L * 8); x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 7; i++) { const u = rr(S.L * .4), v = rr(S.L * .5), q = S.L * (.2 + R() * .3), o = x.createRadialGradient(u, v, 0, u, v, q); o.addColorStop(0, 'rgba(0,140,0,.7)'); o.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = o; x.fillRect(u - q, v - q, 2 * q, 2 * q); } x.restore(); t.needsUpdate = true; }
  /** endless mode: another ship takes the place of one that went down */
  relieve(S) { this.raise(S); for (const i of S.pl.splice(0)) { this.g.fleet.setPlume(i, V(0, -9999, 0), 0); this.g.fleet.free.push(i); } const x = this.map.c.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.drawImage(this.wkSrc, 0, 0); this.map.t.needsUpdate = true; for (const q of this.ships) if (q.dead) this.calm(q); if (S.ford) this.g.radio('CONTROL', 'Another American carrier has come up over the horizon!'); }
  loc(S, p) { const x = p.x - S.p.x, z = p.z - S.p.z; lo.f = x * S.fwd.x + z * S.fwd.z; lo.x = x * S.rt.x + z * S.rt.z; lo.y = p.y - S.g.position.y; return lo; }
  /** the ship whose hull or superstructure holds this point */
  solid(p, m = 0) {
    if (!this.on || p.y > 60 + m) return null; for (const S of this.ships) { if (S.dead && S.sk > .75) continue; const q = this.loc(S, p); if (Math.abs(q.f) > S.L / 2 + m || Math.abs(q.x) > 48 + m) continue; if (S.ford) { const f = clamp(q.f, -167, 167); if (q.y < FORD.y + m && q.x < FORD.sx(f) + m && q.x > -FORD.px(f) - m || q.f > -71 - m && q.f < -43 + m && q.x > 23 - m && q.x < 37 + m && q.y < 45 + m) return S; continue; } if (S.k === 'ssn') { if (Math.abs(q.x) < 5 + m && q.y < 2.5 + m || Math.abs(q.f - 25) < 6 + m && Math.abs(q.x) < 2 + m && q.y < 8 + m) return S; continue; }
      const B = S.B / 2 * (q.f > S.L * .25 ? clamp((S.L * .5 - q.f) / (S.L * .25), 0, 1) ** .6 : 1); if (Math.abs(q.x) < B + m && q.y < (S.k === 'aoe' ? 12 : 8.4) + m || q.f > -S.L * .33 - m && q.f < S.L * .2 + m && Math.abs(q.x) < S.B * .42 + m && q.y < (S.d.top || 20) - 3 + m) return S; } return null;
  }
  /** something hit the ship away from the point it was aimed at */
  struck(S, p, d, m) { let b = 1e9, z = null; for (const q of S.zones) { if (q.hp <= 0) continue; const l = q.p.distanceTo(p); if (l < b) { b = l; z = q; } } if (z) this.g.damage(z, d, m); }
  // ---- every frame
  update(dt) {
    const g = this.g, c = g.camP; if (!this.on) return; this.t += dt; const cv = this.cv, dcv = cv.p.distanceTo(c); this.pk[0].visible = dcv < 520; this.pk[1].visible = dcv >= 520 && dcv < 9000; this.hw.visible = dcv < 6000; this.flyCats(dt); if (!cv.dead && g.state === 'play' && dcv < 7000 && !g.cine) { this.catT -= dt; if (this.catT < 0) { this.catT = 14 + R() * 10; this.launch(); } }
    for (const S of this.ships) {
      if (S.dead && g.mode === 'survival' && (S.kt += S.sk >= 1 ? dt : 0) > (S.ford ? 200 : 140) && S.p.distanceTo(g.player.pos) > 5000) this.relieve(S); if (!S.g.visible) continue; const l = S.p.distanceTo(c); if (S.rad && l < 5000 && !S.dead) S.rad.rotation.y += dt * S.rw * 1.6; if (S.fl) for (const f of S.fl) f.visible = l < (S.ford ? 2600 : 1700); if (S.dec) S.dec.visible = l < (S.ford ? 5000 : 3400); if (S.fit) S.fit.visible = l < (S.ford ? 2200 : 1500);
      if (S.dead) this.going(S, dt, l); else if (l < 6000) { const k = S.ford ? .25 : 1; S.g.rotation.z = Math.sin(this.t * .55 + S.ph) * .011 * k; S.g.rotation.x = Math.sin(this.t * .43 + S.ph * 2) * .005 * k; S.g.position.y = Math.sin(this.t * .5 + S.ph) * .22 * k; }
      if (S.dead) continue; const hurt = S.zones.some(z => z.hp < z.max * .55); if (hurt && l < 7000 && R() < dt * .12) { const z = pick(S.zones), p = this.at(S, z.f + rr(14), z.x * .7 + rr(5), z.y, a1); g.fx.boom(p, 1.2 + R() * 1.6); g.snd.boom(l, 1.2); }
      if (l < 1600 && S.k !== 'ssn' && R() < dt * 18) { const e = S.L * .47, k = R() < .5 ? 1 : -1; this.at(S, e, k * 1.8, 1, a1); g.fx.p(a1.x, 1, a1.z, S.rt.x * k * 5 - S.fwd.x * 6, 3 + R() * 4, S.rt.z * k * 5 - S.fwd.z * 6, 1.2, 1, S.ford ? 8 : 5, 5, 1, .4, .8, -7); } if (l < 1800 && S.d.funnels && R() < dt * 5) { const f = pick(S.d.funnels); this.at(S, f[0], f[1], f[2], a1); g.fx.p(a1.x, a1.y, a1.z, 4 - S.fwd.x * 6, 5, 2 - S.fwd.z * 6, 3.5, 2, 11, 0, .55, .10, .3); }
    }
  }
  going(S, dt, l) {
    const g = this.g, D = S.ford ? 95 : 42; const hk = this.wreck(S) && !S.blown; S.kt = S.blown ? Math.min(D, S.kt + dt * 7) : hk ? Math.min(D * .3, S.kt + dt) : S.kt + dt; S.sk = Math.min(1, S.kt / D); const k = S.sk, e = smooth(0, .7, k), dn = Math.pow(k, 2.2) * (S.ford ? 62 : 46); S.g.rotation.z = S.blown ? S.r0 + (S.li - S.r0) * smooth(.28, .62, k) : S.li * e; S.g.rotation.x = S.tr * (e * .5 + k * k * 1.2); S.g.position.y = -dn; if (k < .8 && l < 9000 && R() < dt * (S.ford ? 1.1 : hk && k > .29 ? .06 : .55) * (1 - k)) { this.at(S, rr(S.L * .38), rr(S.B * .3), S.ford ? 18 : 9, a1); if (a1.y > 1) { const s = 1.2 + R() * (S.ford ? 1.6 : 1.8); g.fx.boom(a1, s, { debris: 3 }); g.snd.boom(a1.distanceTo(g.camP), s); } } if (l < 4000 && k > .25 && R() < dt * 14) { this.at(S, rr(S.L * .48), rr(S.B * .6), 0, a1); g.fx.p(a1.x, .6, a1.z, rr(2), 2 + R() * 5, rr(2), 2.4, 2, 9, 5, 1, .5, .8, -4); }
    if (k >= 1) { S.g.visible = false; const F = g.fleet; for (const i of S.pl.splice(0)) { F.setPlume(i, V(0, -9999, 0), 0); F.free.push(i); } }
  }
}
