import type { FruitKind, InsectKind, OrchardSpec } from '../content/schema';
import { listLeaves } from '../model/tree';
import type { PaneId, SessionState, WindowState } from '../model/types';

export const FRUIT_POINTS: Record<FruitKind, number> = { apple: 10, pear: 20, banana: 30 };
export const INSECT_POINTS = 5;  // per insect exterminated with kill-pane
export const PRUNE_POINTS = 10;  // per clean window pruned with kill-window

const INSECT_KINDS: InsectKind[] = ['bee', 'cockroach', 'fly'];

// Everything the renderer/HUD needs to animate or announce, emitted by the
// system and drained once per frame by the play loop.
export type OrchardEvent =
  | { type: 'harvested'; paneId: PaneId; kind: FruitKind; points: number }
  | { type: 'fruit-destroyed'; paneId: PaneId; kind: FruitKind; points: number } // negative
  | { type: 'insect-killed'; paneId: PaneId; kind: InsectKind; points: number }
  | { type: 'joker-dodged'; from: PaneId; to: PaneId } // C-b x can never catch him
  | { type: 'joker-jumped'; to: PaneId }
  | { type: 'joker-killed' }                           // trapped by a clean prune
  | { type: 'seeded'; paneId: PaneId; kind: InsectKind }
  | { type: 'pruned'; points: number }
  | { type: 'prune-blocked'; reason: 'not-clear' | 'last-window' };

// World 6 — the orchard. Fruits and insects occupy ordinary panes across the
// session. Harvest a fruit by zooming its pane (C-b z), exterminate an insect
// by killing its pane (C-b x), prune a window (C-b &) only once it is clear.
// The Joker hops between panes seeding insects, dodges kill-pane, and dies
// only when the empty window he stands in is pruned. The level is overrun
// (lost) when `maxInsects` insects are alive at once, and clear (won) when no
// fruit or insect remains and the Joker — if the level has one — is down.
export class OrchardSystem {
  readonly maxInsects: number;
  jokerPaneId: PaneId | null;
  jokerAlive: boolean;
  score = 0;
  harvested = 0;   // fruits banked with C-b z
  exterminated = 0; // insects squashed with C-b x
  destroyed = 0;   // fruits lost to a careless C-b x
  seeded = 0;      // insects the Joker dropped (for the end-of-level report)
  private fruits = new Map<PaneId, FruitKind>();
  private insects = new Map<PaneId, InsectKind>();
  private jumpEveryMs: number;
  private seedsEveryMs: number;
  private jumpAcc = 0;
  private seedAcc = 0;

  constructor(spec: OrchardSpec, private rng: () => number = Math.random) {
    for (const f of spec.fruits) this.fruits.set(f.paneId, f.kind);
    spec.insects.forEach((p, i) => this.insects.set(p.paneId, p.kind ?? INSECT_KINDS[i % INSECT_KINDS.length]));
    this.jokerPaneId = spec.joker?.startPaneId ?? null;
    this.jokerAlive = this.jokerPaneId !== null;
    this.jumpEveryMs = spec.joker?.jumpEveryMs ?? 0;
    this.seedsEveryMs = spec.joker?.seedsEveryMs ?? 0;
    this.maxInsects = spec.maxInsects;
  }

  get insectCount(): number { return this.insects.size; }
  fruitPanes(): Map<PaneId, FruitKind> { return new Map(this.fruits); }
  insectPanes(): Map<PaneId, InsectKind> { return new Map(this.insects); }
  fruitAt(id: PaneId): FruitKind | undefined { return this.fruits.get(id); }
  insectAt(id: PaneId): InsectKind | undefined { return this.insects.get(id); }
  overrun(): boolean { return this.insects.size >= this.maxInsects; }
  clear(): boolean { return this.fruits.size === 0 && this.insects.size === 0 && !this.jokerAlive; }

  // C-b z on a fruit pane banks the fruit; zoom auto-toggles back, so the
  // caller must NOT also apply the zoom when this returns an event. Returns
  // null on empty/insect panes — plain tmux zoom behavior applies there.
  harvest(paneId: PaneId): OrchardEvent | null {
    const kind = this.fruits.get(paneId);
    if (!kind) return null;
    this.fruits.delete(paneId);
    this.score += FRUIT_POINTS[kind];
    this.harvested++;
    return { type: 'harvested', paneId, kind, points: FRUIT_POINTS[kind] };
  }

  // Settle a kill-pane (C-b x) on `paneId`. The pane itself always dies (the
  // model already applied the kill; `after` is the post-kill session). An
  // insect dies for points, a fruit is destroyed at minus its value, and the
  // Joker — if he was standing there — dodges to a random surviving pane.
  onPaneKilled(paneId: PaneId, after: SessionState): OrchardEvent[] {
    const events: OrchardEvent[] = [];
    const fruit = this.fruits.get(paneId);
    if (fruit) {
      this.fruits.delete(paneId);
      this.score -= FRUIT_POINTS[fruit];
      this.destroyed++;
      events.push({ type: 'fruit-destroyed', paneId, kind: fruit, points: -FRUIT_POINTS[fruit] });
    }
    const insect = this.insects.get(paneId);
    if (insect) {
      this.insects.delete(paneId);
      this.score += INSECT_POINTS;
      this.exterminated++;
      events.push({ type: 'insect-killed', paneId, kind: insect, points: INSECT_POINTS });
    }
    if (this.jokerAlive && this.jokerPaneId === paneId) {
      const to = this.randomPane(after, paneId);
      if (to) {
        this.jokerPaneId = to;
        events.push({ type: 'joker-dodged', from: paneId, to });
      }
    }
    return events;
  }

  // Why C-b & must be refused right now, or null when the prune may proceed.
  // The last window can never be killed (in real tmux that kills the session),
  // and a window still holding any fruit or insect is "not clear".
  pruneVeto(session: SessionState): 'not-clear' | 'last-window' | null {
    if (session.windows.length <= 1) return 'last-window';
    const win = session.windows.find((w) => w.id === session.activeWindowId)!;
    return this.windowClear(win) ? null : 'not-clear';
  }

  jokerInWindow(win: WindowState): boolean {
    return this.jokerAlive && this.jokerPaneId !== null && listLeaves(win.root).some((l) => l.id === this.jokerPaneId);
  }

  windowClear(win: WindowState): boolean {
    return listLeaves(win.root).every((l) => !this.fruits.has(l.id) && !this.insects.has(l.id));
  }

  // Settle a successful clean prune (pruneVeto returned null and the model
  // applied the kill-window). The Joker trap: if he was in the pruned window,
  // he dies with it — the only way to kill him.
  onWindowPruned(jokerWasInWindow: boolean): OrchardEvent[] {
    const events: OrchardEvent[] = [{ type: 'pruned', points: PRUNE_POINTS }];
    this.score += PRUNE_POINTS;
    if (jokerWasInWindow && this.jokerAlive) {
      this.jokerAlive = false;
      this.jokerPaneId = null;
      events.push({ type: 'joker-killed' });
    }
    return events;
  }

  // Advance the Joker's clocks: hop to a random pane (any window) every
  // jumpEveryMs, and seed one insect into an empty pane of his CURRENT window
  // every seedsEveryMs (no empty pane there → nothing seeded that tick).
  tick(dtMs: number, session: SessionState): OrchardEvent[] {
    if (!this.jokerAlive) return [];
    const events: OrchardEvent[] = [];
    if (this.jumpEveryMs > 0) {
      this.jumpAcc += dtMs;
      while (this.jumpAcc >= this.jumpEveryMs) {
        this.jumpAcc -= this.jumpEveryMs;
        const to = this.randomPane(session, this.jokerPaneId);
        if (to) { this.jokerPaneId = to; events.push({ type: 'joker-jumped', to }); }
      }
    }
    if (this.seedsEveryMs > 0) {
      this.seedAcc += dtMs;
      while (this.seedAcc >= this.seedsEveryMs) {
        this.seedAcc -= this.seedsEveryMs;
        const win = this.jokerWindow(session);
        if (!win) continue;
        const empty = listLeaves(win.root)
          .map((l) => l.id)
          .filter((id) => id !== this.jokerPaneId && !this.fruits.has(id) && !this.insects.has(id));
        if (empty.length === 0) continue;
        const paneId = empty[Math.floor(this.rng() * empty.length)];
        const kind = INSECT_KINDS[Math.floor(this.rng() * INSECT_KINDS.length)];
        this.insects.set(paneId, kind);
        this.seeded++;
        events.push({ type: 'seeded', paneId, kind });
      }
    }
    return events;
  }

  // Reconcile with the session after panes/windows changed: entities whose
  // panes no longer exist are gone (no scoring — kill-pane scoring is settled
  // by onPaneKilled), and a stranded Joker relocates rather than vanishing.
  sync(session: SessionState): void {
    const alive = new Set(session.windows.flatMap((w) => listLeaves(w.root)).map((l) => l.id));
    for (const id of this.fruits.keys()) if (!alive.has(id)) this.fruits.delete(id);
    for (const id of this.insects.keys()) if (!alive.has(id)) this.insects.delete(id);
    if (this.jokerAlive && this.jokerPaneId !== null && !alive.has(this.jokerPaneId)) {
      this.jokerPaneId = this.randomPane(session, null);
    }
  }

  // Remaining-time bonus, added once on win.
  addTimeBonus(points: number): void { this.score += Math.max(0, points); }

  private jokerWindow(session: SessionState): WindowState | undefined {
    return session.windows.find((w) => listLeaves(w.root).some((l) => l.id === this.jokerPaneId));
  }

  private randomPane(session: SessionState, except: PaneId | null): PaneId | null {
    const ids = session.windows.flatMap((w) => listLeaves(w.root)).map((l) => l.id).filter((id) => id !== except);
    return ids.length ? ids[Math.floor(this.rng() * ids.length)] : null;
  }
}
