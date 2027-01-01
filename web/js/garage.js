// The garage: what savings buy, and the souvenirs a finished week leaves behind. Both are data
// (web/packs/*.json, listed under `garage`), so a later pack can add more of either.
export class Garage {
  constructor(packs, save) { this.items = packs.flatMap(p => p.items ?? []); this.finds = packs.flatMap(p => p.finds ?? []); this.save = save; save.garage ??= { own: [], up: null }; save.earned ??= 0; }
  has(id) { return this.save.garage.own.includes(id); }
  short(id) { return Math.max(0, this.items.find(i => i.id === id).price - this.save.earned); }
  buy(id) { const i = this.items.find(i => i.id === id); if (!i || this.has(id) || this.save.earned < i.price) return false; this.save.earned -= i.price; this.save.garage.own.push(id); return true; }
  // Something new is within reach.
  get tempts() { return this.items.some(i => !this.has(i.id) && !this.short(i.id)); }
  // What everything you own does, added up, for every drive from now on.
  get kit() { const k = { spare: 0, repair: 1, grip: 0, care: 1, tune: null }; for (const i of this.items) if (this.has(i.id)) { const d = i.does; k.spare += d.spare ?? 0; k.repair *= d.repair ?? 1; k.care *= d.care ?? 1; k.grip = 1 - (1 - k.grip) * (1 - (d.grip ?? 0)); k.tune = d.tune ?? k.tune; } return k; }
  // Souvenirs are found, never bought: each one comes at the end of its week.
  found(f) { return this.save.days?.[f.after] !== undefined; }
  from(day) { return this.finds.find(f => f.after === day) ?? null; }
  put(id) { const f = this.finds.find(f => f.id === id); this.save.garage.up = f && this.found(f) && this.save.garage.up !== id ? id : null; }
  get up() { return this.finds.find(f => f.id === this.save.garage.up && this.found(f)) ?? null; }
}
