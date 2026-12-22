import { V, clamp } from './common.js';
import { Missile } from './player.js';
// Air defence of the strike group: SM-2s straight up out of the launch cells, five-inch shells bursting further out,
// and Phalanx guns for whatever comes close. Every escort that goes down thins it out.
const R = Math.random, rr = k => (R() * 2 - 1) * k, pick = a => a[R() * a.length | 0], a1 = V(), a2 = V(), a3 = V(), RANGE = 6200;
const SM2 = { mesh: 'bvr', scale: 1.7, v: 640, acc: 230, turn: .98, life: 13, dmg: 36, r: 9, boom: 1.6 }, KILLER = { ...SM2, turn: 3.2, life: 15, dmg: 999, boom: 1.6 };
const GUN = { ddg: [50, 0, 11.5], cg47: [59, 0, 12] }, CIWS = { cvn: [[-136, 1], [78, 1], [-136, -1], [78, -1]], ddg: [[-34, 0], [27.6, 0]], cg47: [[-9, 1], [-9, -1]], aoe: [[-50, 1], [-50, -1]] };
export class Defence {
  constructor(g) { this.g = g; this.t = 0; this.beams = []; this.reset(); }
  reset() { this.cd = 5; this.cm = 3; this.al = 6; this.warn = 0; this.lk = null; this.told = 0; this.n = 0; for (const S of this.g.us?.ships || []) S.brst = 0; }
  get on() { const g = this.g; return g.us.on && !g.cine && !g.hold; }
  /** a missile leaves the deck of ship S for target T */
  launch(S, T, w = SM2, o = {}) { const g = this.g, v = S.d.vls2 && R() < .5 ? S.d.vls2 : S.d.vls || [S.L * .36, 18, 19], p = g.us.at(S, v[0] + rr(3), v[1] + rr(2), v[2] + 1.5, V()), l = p.distanceTo(g.camP), m = new Missile(g, { p, v: V(0, 46, 0), dir: V(0, 1, 0), w, tgt: T, foe: true, sam: 1, drop: .05, ...o }); g.missiles.push(m); for (let i = 0; i < 16; i++) { const a = R() * 6.28, q = 10 * (.3 + R()); g.fx.p(p.x, p.y - 1, p.z, Math.cos(a) * q, 1 + R() * 7, Math.sin(a) * q, 4 + R() * 4, 3, 11 + R() * 9, 0, 1.75, .7, 1.0, .3, R() * .5); } g.fx.p(p.x, p.y, p.z, 0, 4, 0, .5, 9, 16, 2, 0, 1.6); g.fx.light(p, 1.8); g.snd.sam?.(l); return m; }
  /** the nearest ship still able to fire */
  near(p, cells) { let B = null, m = 1e9; for (const S of this.g.us.ships) { if (S.dead || S.k === 'ssn' || cells && !S.esc && !S.ford) continue; const l = S.p.distanceTo(p) * (S.ford && cells ? 1.6 : 1); if (l < m) { m = l; B = S; } } return B && { S: B, l: B.p.distanceTo(p) }; }
  update(dt) {
    const g = this.g, P = g.player, U = g.us; this.t += dt; this.warn = 0; if (!U.on) return; if (!this.on) { this.lk = null; return; } const up = !P.dead && !P.ground && P.jet.g.visible, N = up && this.near(P.pos, 1);
    if (this.lk) { // radar lock, then launch
      const k = this.lk; k.t -= dt; this.warn = k.fired ? 2 : 1; if (!up || k.S.dead) this.lk = null; else if (k.t < 0) { if (k.fired) { this.lk = null; this.warn = 0; } else { k.fired = 1; k.t = 1.3; this.launch(k.S, P); if (g.diff.mis > 2 || U.hot && g.diff.mis > 1 && R() < .3) this.launch(k.S, P, { ...SM2, turn: .8 }); if (this.n++ < 2 || R() < .25) g.radio('VAJRA 2', pick(['SAM launch! Break hard, and use your flares!', 'Missile coming up from the ' + k.S.sh + '! Turn into it!', 'Standard missile in the air! Dive and turn!']), this.n > 2); } }
    } else if (N && N.l < RANGE && !(P.auto && P.gear)) { this.cd -= dt * clamp(1.3 - (N.l - 1500) / 6000, .6, 1.3); if (this.cd < 0 && g.missiles.filter(m => m.foe && m.tgt === P).length < g.diff.mis + 1) { this.cd = (7 + R() * 3.5) * g.diff.spawn * (1 + U.esc.filter(s => s.dead).length * .30); this.lk = { S: N.S, t: 1.1 * g.diff.laser, fired: 0 }; g.snd.charge?.(); } } else this.cd = Math.max(this.cd, 2);
    // knocking down BrahMos, and firing at the other aircraft
    this.cm -= dt; if (this.cm < 0) { this.cm = .5; for (const m of g.fleet.msl) if (m.b && !m.mark && m.t > 4) { const n = this.near(m.p); if (!n || n.l > 2400) continue; m.mark = 1; if (R() < .36 * (U.esc.filter(s => !s.dead).length + 1) / 5) { m.shot = 1; this.hose(n.S, m.p, 14); } break; } }
    this.al -= dt; if (this.al < 0) { this.al = 9 + R() * 6; const A = [...g.squad.list, ...g.wings].filter(a => (a.hp > 0 || a.live) && a.p && a.jet.g.visible), a = A.length && pick(A), n = a && this.near(a.p, 1); if (n && n.l < 4200) { const sure = a.st === 'fight' && g.squad.t > 70 && R() < .3; this.launch(n.S, sure ? a : { p: a.p.clone().add(V(rr(160), 180, rr(160))), v: a.v.clone(), hp: 1, r: 2 }, sure ? KILLER : { ...SM2, life: 7 }, { doom: sure ? 1 : 0, miss: sure ? 0 : 1 }); } }
    if (!up) return; let hot = 0; for (const S of U.ships) {
      if (S.dead || S.k === 'ssn') continue; const l = S.p.distanceTo(P.pos), cam = S.p.distanceTo(g.camP);
      const G_ = GUN[S.k]; S.mg -= dt; if (G_ && S.mg < 0 && l > 1300 && l < 5000) { S.mg = (1.5 + R() * 1.6) * g.diff.spawn; const o = U.at(S, G_[0], G_[1], G_[2], a1), d = a2.subVectors(P.pos, o).normalize(); o.addScaledVector(d, 7); g.fx.p(o.x, o.y, o.z, d.x * 20, d.y * 20, d.z * 20, .13, 2.6, 7, 1, 1, 1.2); g.fx.p(o.x, o.y, o.z, d.x * 14, 3, d.z * 14, 1.8, 1.6, 9, 0, .7, .5, 1); if (cam < 4500) g.snd.burst({ f0: 1500, f1: 80, t: .5, g: .3 * clamp(1.05 - cam / 4500, 0, 1), delay: cam / 1200 }); const p = a3.copy(P.pos).addScaledVector(P.vel, .5).add(a1.set(rr(110), rr(70), rr(110))), q = p.distanceTo(P.pos); g.fx.p(p.x, p.y, p.z, 0, 0, 0, .16, 6, 15, 1, 1, 1.3, 0, 0, .4); g.fx.p(p.x, p.y, p.z, 3, 1, 1, 6 + R() * 3, 6, 19 + R() * 8, 0, .03, .85, 1.2, 0, .4); if (q < 75) { g.shake(.5); if (R() < .35) P.hurt(4, p); } }
      if (hot > 1 || l > 1750) continue; S.cool -= dt; if (S.cool > 0) continue; hot++; if (!(S.brst > 0)) { S.brst = 26 + (R() * 18 | 0); if (cam < 3000) g.snd.brrt?.(clamp(1.05 - cam / 3000, .05, 1)); } S.brst--; S.cool = S.brst > 0 ? .06 : (1.3 + R() * 1.6) * g.diff.spawn; this.hose(S, P.pos, 1, P.vel);
    }
  }
  /** tracer from the Phalanx mount that bears best */
  hose(S, p, n, v) { const g = this.g, L = CIWS[S.k]; if (!L) return; let b = -9, m = L[0]; const s = Math.sign((p.x - S.p.x) * S.rt.x + (p.z - S.p.z) * S.rt.z); for (const q of L) { const k = q[1] * s + (R() * .3); if (k > b) { b = k; m = q; } } const X = S.ford ? (m[1] > 0 ? 38 : 41) : S.k === 'aoe' ? 11 : 6.6, o = g.us.at(S, m[0], m[1] * X, S.ford ? 18 : S.k === 'aoe' ? 25 : 17, V()); for (let i = 0; i < n; i++) { const d = a2.copy(p); if (v) d.addScaledVector(v, d.distanceTo(o) / 1000); d.sub(o).normalize(); const j = g.diff.spread * (v ? .9 : .5); d.x += rr(j); d.y += rr(j); d.z += rr(j); g.bullet(a3.copy(o).addScaledVector(d, 4 + i * 26), d.clone().multiplyScalar(1000), 'foe', 2.2, 3); } g.fx.p(o.x, o.y, o.z, 0, 0, 0, .06, 1.6, 3.4, 1, 1, 1.2); }
}
