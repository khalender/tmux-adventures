import type { PaneId } from '../model/types';

export class DecaySystem {
  private timers = new Map<PaneId, number>();

  setDecay(id: PaneId, seconds: number): void { this.timers.set(id, seconds); }
  clear(id: PaneId): void { this.timers.delete(id); }
  remaining(id: PaneId): number | undefined { return this.timers.get(id); }
  active(): PaneId[] { return [...this.timers.keys()]; }

  tick(dtMs: number): void {
    const dt = dtMs / 1000;
    for (const [id, rem] of this.timers) this.timers.set(id, rem - dt);
  }

  // Returns panes that hit zero this call and removes them from tracking.
  expired(): PaneId[] {
    const out: PaneId[] = [];
    for (const [id, rem] of this.timers) {
      if (rem <= 0) { out.push(id); this.timers.delete(id); }
    }
    return out;
  }
}
