import { clamp } from './common.js';
import { WPN } from './player.js';
// Controls for phones and tablets: a stick under the left thumb, a power lever on the left edge, weapons under the right thumb.
const $ = s => document.querySelector(s), KIND = ['ir', 'bvr', 'heavy'], WORD = { J: 'SKIP', L: 'LAND', K: 'LAND', E: 'SUPPORT', G: 'GEAR', Enter: 'FINISH' };
/** the same hints without a keyboard */
export const words = s => !s ? s : s
  .replace(/L\s+lands on INS Vikrant\.\s+K\s+lands at the air base/, 'LAND brings you down by itself')
  .replace('Left click fires the gun.  Right click launches a missile on a steady LOCK tone.   E  calls support', 'Hold GUN to fire.  Tap the missile when it turns red')
  .replace('Hold  W  to open the throttle', 'Slide POWER to the top').replace(', and  SHIFT  for afterburner', '')
  .replace(/Pull up: .*/, m => /↑/.test(m) && !/↓/.test(m) ? 'Push the stick up to climb' : 'Pull the stick down to climb')
  .replace('Press  L  to land on INS Vikrant, or  J  to skip to final approach', 'Tap LAND to land by itself, or SKIP to go to the final approach')
  .replace(/Raise the landing gear: .*/, 'Tap GEAR to raise the wheels').replace(/Lower the landing gear: .*/, 'Tap GEAR to lower the wheels').replace('Hold  S  or  B  to brake', 'Pull POWER down to brake')
  .replace(/\.\s+[LK]\s+lands automatically/, '.   LAND lands by itself').replace('HOLD S TO SLOW DOWN', 'PULL POWER DOWN').replace('.   J  skips the flight', '.   SKIP to jump ahead')
  .replace('Press L for INS Vikrant or K for the air base to rearm', 'Tap LAND to rearm').replace('  [Z]', '').replace(' [F]', '').replace('L  lands you on INS Vikrant,  K  at the air base', 'Tap LAND to rearm and refuel')
  .replace(/\b([Pp])ress\s+(J|L|K|E|Enter)\b/g, (m, p, k) => (p === 'P' ? 'Tap ' : 'tap ') + WORD[k]).replace(/\bor\s+(J|L|K|Enter)\s+to\b/g, (m, k) => 'or ' + WORD[k] + ' to').replace(/PRESS\s+E/, 'READY');
export class Touch {
  constructor(g) {
    this.g = g; this.t = 0; this.last = {}; const I = this.I = g.input; I.touch = true; I.sx = I.sy = 0; document.body.classList.add('touch');
    const on = (e, f) => { for (const n in f) e.addEventListener(n, v => { v.preventDefault(); f[n](v); }); };
    // buttons: held for as long as the finger is down
    for (const b of document.querySelectorAll('#touch button')) { const k = b.dataset.k; let id = null; const up = v => { if (id !== v.pointerId) return; id = null; b.classList.remove('down'); if (k) I.k.delete(k); }; on(b, { pointerdown: v => { id = v.pointerId; try { b.setPointerCapture(id); } catch (e) { } b.classList.add('down'); if (b.dataset.c) I.wheel = 1; else { const c = k === 'KeyL' && g.nearBase().id !== 'cv' ? 'KeyK' : k; I.k.add(k); I.hit.add(c); } }, pointerup: up, pointercancel: up, lostpointercapture: up }); }
    // the stick appears where the thumb lands
    const z = $('#stick'), base = $('#stick i'), knob = $('#stick b'); let sid = null, ox = 0, oy = 0, R = 60; const curve = v => { const a = Math.max(0, Math.abs(v) - .07) / .93; return Math.sign(v) * Math.min(1, a ** 1.35); };
    const move = v => { if (v.pointerId !== sid) return; let x = v.clientX - ox, y = v.clientY - oy; const l = Math.hypot(x, y); if (l > R) { const k = 1 - R / l; ox += x * k; oy += y * k; x *= R / l; y *= R / l; place(); } knob.style.transform = `translate(${x}px,${y}px)`; I.sx = curve(x / R); I.sy = curve(y / R); };
    const place = () => { const q = z.getBoundingClientRect(); base.style.left = knob.style.left = ox - q.left + 'px'; base.style.top = knob.style.top = oy - q.top + 'px'; };
    const end = v => { if (v.pointerId !== sid) return; this.letGo(); }; this.letGo = () => { sid = null; I.sx = I.sy = 0; z.classList.remove('on'); knob.style.transform = base.style.left = base.style.top = knob.style.left = knob.style.top = ''; };
    on(z, { pointerdown: v => { if (sid !== null) return; sid = v.pointerId; try { z.setPointerCapture(sid); } catch (e) { } R = base.offsetWidth / 2; ox = v.clientX; oy = v.clientY; z.classList.add('on'); place(); move(v); }, pointermove: move, pointerup: end, pointercancel: end, lostpointercapture: end });
    // the power lever: the top of its travel lights the afterburner, the bottom is the brake
    const L = this.lev = $('#lever'); let lid = null; const set = v => { if (v.pointerId !== lid) return; this.held = v; const q = L.getBoundingClientRect(), k = clamp(1 - (v.clientY - q.top - 14) / (q.height - 28), 0, 1); I.abT = k > .88; I.thrT = clamp(k / .84, 0, 1); I.brT = k < .03; }; const off = v => { if (v.pointerId !== lid) return; lid = null; this.held = null; I.brT = false; }; this.setLever = set;
    on(L, { pointerdown: v => { if (lid !== null) return; lid = v.pointerId; this.held = v; try { L.setPointerCapture(lid); } catch (e) { } set(v); }, pointermove: set, pointerup: off, pointercancel: off, lostpointercapture: off });
    $('#skip').addEventListener('pointerdown', e => { e.preventDefault(); I.hit.add('Enter'); });
    for (const n of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(n, e => e.preventDefault(), { passive: false });
    const awake = async () => { try { if (g.state === 'play' && !document.hidden && (!this.wl || this.wl.released)) this.wl = await navigator.wakeLock?.request('screen'); } catch (e) { } }; this.awake = awake; document.addEventListener('visibilitychange', awake);
    // the phone's back gesture pauses the battle instead of leaving it
    addEventListener('popstate', () => { if (g.state === 'play') { this.guard = false; g.pause(); } });
    $('#skip').textContent = 'Tap here to skip';
  }
  reset() { this.letGo(); this.held = null; this.I.thrT = null; this.I.abT = this.I.brT = false; }
  /** whole screen, lying on its side, screen kept on; phones that do not allow it simply carry on */
  async wide() { this.awake(); if (!this.guard) { this.guard = true; try { history.pushState({ fly: 1 }, ''); } catch (e) { } } const d = document.documentElement; try { if (!document.fullscreenElement && !document.webkitFullscreenElement) await (d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen?.()); } catch (e) { } try { await screen.orientation?.lock?.('landscape'); } catch (e) { } }
  put(id, k, v, f) { const key = id + k; if (this.last[key] === v) return; this.last[key] = v; f($(id), v); }
  text(id, v) { this.put(id, 't', v, (e, v) => e.textContent = v); }
  show(id, v) { this.put(id, 'h', !v, (e, v) => e.hidden = v); }
  hot(id, v) { this.put(id, 'c', !!v, (e, v) => e.classList.toggle('hot', v)); }
  update(dt) {
    const g = this.g, P = g.player, I = this.I; I.thrNow = P.throttle; if (P.auto || P.dead || g.cine || g.hold) { I.abT = I.brT = false; I.thrT = null; this.was = true; } else if (this.was) { this.was = false; if (this.held) this.setLever(this.held); /* a finger already on the lever counts as soon as you have the jet */ } this.t -= dt; if (this.t > 0) return; this.t = .08;
    const k = KIND[P.sel], air = !P.ground && !P.dead; this.put('#lever', 'p', Math.round((I.abT ? 1 : P.throttle * .84) * 100), (e, v) => e.style.setProperty('--p', v / 100)); this.hot('#lever', P.ab > .3);
    this.text('#t-msl span', k === 'heavy' ? P.info.eng > 1 ? 'BRAHMOS' : 'HAMMER' : WPN[k].name); this.text('#t-msl b', P[k]); this.hot('#t-msl', air && P.lock >= 1 && P[k] > 0); this.text('#t-gun b', P.gun); this.hot('#t-gun', P.inGun); this.text('#t-flr b', P.flares); this.hot('#t-flr', P.warnM && !(P.inE < 2.6)); this.hot('#t-roll', P.inE < 2.6 && P.warnM && air);
    const s = g.squad.status; this.show('#t-sup', air && !P.auto && !(g.landing || g.finishOK && g.mode !== 'free')); this.text('#t-sup b', s === null ? 'WITH YOU' : s.startsWith('PRESS') ? 'READY' : s.replace('READY IN ', '')); this.hot('#t-sup', s && s.startsWith('PRESS') && g.enemies.length > 2);
    this.show('#t-land', air && !g.cine); this.text('#t-land', P.auto ? 'Stop landing' : 'Land'); this.hot('#t-land', !P.auto && (g.need || g.landing)); this.show('#t-gear', air && (g.landing || P.gear > .5) && !P.auto); this.show('#t-skip', air && (g.canSkip || !g.sub && (g.backTo && !P.auto || P.auto && g.lb && P.pos.distanceTo(g.lb.a) > (g.lb.id === 'cv' ? 2600 : 3900)))); this.show('#t-fin', g.finishOK); this.show('#t-rows', !g.cine);
  }
}
