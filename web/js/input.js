// Keyboard, touch and pointer turned into three numbers: wheel, throttle, brake.
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'go', KeyW: 'go', ArrowDown: 'back', KeyS: 'back', Space: 'brake', KeyQ: 'lookL', KeyE: 'lookR' };

const FINE = 1.5;

export class Input {
  constructor(canvas, wheel, pedals) {
    this.held = new Set(); this.clear(); this.drag = { yaw: 0, pitch: 0, on: false };
    addEventListener('keydown', e => { const k = KEYS[e.code]; if (!k || e.ctrlKey || e.metaKey || e.altKey) return; if (this.live) e.preventDefault(); this.held.add(k); });
    addEventListener('keyup', e => this.held.delete(KEYS[e.code]));
    addEventListener('blur', () => this.held.clear());
    for (const p of pedals) {
      const k = p.dataset.pedal, off = () => { this.held.delete(k); p.classList.remove('down'); };
      p.addEventListener('pointerdown', e => { e.preventDefault(); try { p.setPointerCapture(e.pointerId); } catch {} this.held.add(k); p.classList.add('down'); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) p.addEventListener(t, off);
      p.addEventListener('contextmenu', e => e.preventDefault());
    }
    const angle = e => { const b = wheel.getBoundingClientRect(); return Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2); };
    let last = null;
    wheel.addEventListener('pointerdown', e => { e.preventDefault(); wheel.setPointerCapture(e.pointerId); last = angle(e); this.gripping = true; });
    wheel.addEventListener('pointermove', e => { if (last === null) return; const a = angle(e), d = Math.atan2(Math.sin(a - last), Math.cos(a - last)); last = a; this.turn = Math.max(-1, Math.min(1, this.turn - d / 2.4)); });
    for (const t of ['pointerup', 'pointercancel']) wheel.addEventListener(t, () => { last = null; this.gripping = false; });
    let from = null;
    canvas.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); this.drag.on = true; });
    canvas.addEventListener('pointermove', e => { if (!from) return; this.drag.yaw = (from[0] - e.clientX) / 220; this.drag.pitch = (from[1] - e.clientY) / 400; });
    for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { from = null; this.drag = { yaw: 0, pitch: 0, on: false }; });
  }
  clear() { this.held.clear(); this.hand = 0; this.hold = 0; this.steer = 0; this.throttle = 0; this.press = 0; this.latch = null; this.gripping = false; }
  // A game controller or a wheel that behaves like one: the left stick steers, the triggers are the pedals.
  poll(pads) {
    const p = [...pads ?? []].find(p => p?.connected && p.mapping === 'standard'), x = p ? -p.axes[0] : 0, go = p?.buttons[7]?.value ?? 0, back = p?.buttons[6]?.value ?? 0, used = Math.abs(x) > 0.08 || go > 0.05 || back > 0.05;
    if (used) this.padded = true; if (!p || this.held.size || this.gripping) this.padded = false; this.pad = this.padded ? { x: Math.sign(x) * Math.max(0, Math.abs(x) - 0.08) / 0.92, go, back } : null;
  }
  // The wheel on the screen: fine near the middle, where it matters, and quicker towards the ends.
  get turn() { return Math.sign(this.hand) * Math.abs(this.hand) ** (1 / FINE); }
  set turn(t) { this.hand = Math.sign(t) * Math.min(1, Math.abs(t)) ** FINE; }
  // `hand` is how far the driver leans on the wheel, from -1 to 1. What that means in degrees depends on the speed: all
  // the lock there is when parking, and on the move only as much as the cornering a driver of `car` would choose.
  // `road` (if given) is the way the road goes, for hands that are only keeping straight.
  read(v, dt, car, road = null) {
    const h = this.held, side = (h.has('left') ? 1 : 0) - (h.has('right') ? 1 : 0), q = this.pad, go = q ? (q.go > 0.05 ? 1 : 0) - (q.back > 0.05 ? 1 : 0) : (h.has('go') ? 1 : 0) - (h.has('back') ? 1 : 0), much = q ? Math.max(q.go, q.back) : 1, fast = Math.abs(v), lock = car.lock * Math.PI / 180;
    this.hold = side && side === this.was ? this.hold + dt : 0; this.was = side;
    // Keep holding and the driver asks for more, as you would in a bend that tightens.
    const firm = this.gripping || this.pad ? 1 : Math.max(0, Math.min(1, (this.hold - 0.9) / 1.2)), pull = car.pull[0] + (car.pull[1] - car.pull[0]) * firm, most = Math.min(1, Math.atan(pull * car.wheelbase / Math.max(0.5, v * v)) / lock);
    if (q) this.turn = q.x; else if (side) this.hand = Math.max(-1, Math.min(1, this.hand + side * dt * (side * this.hand < 0 ? 3.4 : 0.9 + Math.min(1, this.hold * 2.4))));
    else if (!this.gripping) {
      // Let go of a rolling car's wheel and it straightens itself; a parked car's wheel stays put.
      let rest = 0; if (road && v > 3 && Math.abs(road.off) < 0.16) { const bend = road.ahead / (car.wheelbase + v * 0.8), calm = 1.2 / (v * v); rest = Math.atan(Math.max(-calm, Math.min(calm, bend)) * car.wheelbase) / lock / most; }
      const d = rest - this.hand; this.hand += Math.sign(d) * Math.min(Math.abs(d), (1.2 + Math.abs(d) * 1.8) * Math.min(1, fast / 3) * dt);
    }
    this.steer = this.hand * most;
    let brake = h.has('brake') ? 1 : 0, want = 0;
    if (go) {
      // The pedal against your motion is the brake. It only changes direction after a full stop.
      if (go * v < -0.02) { this.latch = go; brake = Math.max(brake, 0.8 * much); this.pause = 0.22; }
      else if (this.latch === go && (this.pause -= dt) > 0) brake = 1;
      else { this.latch = null; want = go * much; }
    } else this.latch = null;
    // A foot, not a switch: the longer you hold the brake, the harder it bites.
    this.press = brake ? Math.min(1, Math.max(0.35, this.press ?? 0) + dt * 1.15) : 0; if (Math.abs(v) > 0.3) brake *= this.press;
    // Half the pedal comes quickly, the rest only if you keep asking.
    this.throttle += Math.max(-dt * 6, Math.min(dt * (this.throttle < 0.55 ? 1.7 : 0.6), want - this.throttle));
    if (want <= 0) this.throttle = want < 0 ? Math.max(-1, Math.min(0, this.throttle) - 0) : 0;
    if (want < 0) this.reverse = Math.min(1, (this.reverse ?? 0) + dt * 1.7); else this.reverse = 0;
    return [this.steer, want < 0 ? -this.reverse : this.throttle, brake];
  }
}
