// A stand-in for somebody at a keyboard. The careful test driver decides where to go; this one only
// has keys to do it with, sees everything a fifth of a second late, and cannot tap faster than a finger can.
import { V, STEER, RAD } from '../web/js/core.js';
import { Autopilot } from './autopilot.mjs';

globalThis.addEventListener ??= () => {};
const { Input } = await import('../web/js/input.js');
const el = { addEventListener() {}, getBoundingClientRect: () => ({}) }, LATE = 24, TAP = 9;   // steps of 1/120 s

export const hands = () => new Input(el, el, []);
export class Person {
  constructor(shift, pace = 1) { this.pilot = new Autopilot(shift, pace); this.shift = shift; this.v = shift.world.vehicle; this.in = hands(); this.seen = []; this.key = 0; this.since = 0; }
  drive(sim, dt) {
    const s = sim.s, [steer, th, br] = this.pilot.drive(sim), lock = this.v.lock * RAD; this.seen.push([steer, s[STEER] / lock]); const [want, had] = this.seen.length > LATE ? this.seen.shift() : this.seen[0];
    // A finger goes down when the car points wrong by more than an eye can forgive, and stays down a moment.
    const off = (Math.tan(want * lock) - Math.tan(had * lock)) / this.v.wheelbase * Math.max(3, s[V]), key = Math.abs(off) < 0.035 ? 0 : Math.sign(off); this.since++;
    if (key !== this.key && this.since > TAP) { this.key = key; this.since = 0; }
    this.in.held = new Set(this.key > 0 ? ['left'] : this.key < 0 ? ['right'] : []);
    return [this.in.read(s[V], dt, this.v, this.shift.ahead?.(sim))[0], th, br];
  }
}
