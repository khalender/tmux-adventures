import { buildAdjacency } from './adjacency';
import { layout } from '../model/layout';
import type { PaneId, Rect, WindowState } from '../model/types';

export function nextEnemyStep(win: WindowState, rect: Rect, from: PaneId, to: PaneId): PaneId {
  if (from === to) return from;
  const adj = buildAdjacency(layout(win, rect));
  // BFS for shortest path; return the first hop.
  const queue: PaneId[] = [from];
  const prev = new Map<PaneId, PaneId>();
  const seen = new Set<PaneId>([from]);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === to) break;
    for (const n of adj.get(cur) ?? []) {
      if (!seen.has(n)) { seen.add(n); prev.set(n, cur); queue.push(n); }
    }
  }
  if (!prev.has(to)) return from; // unreachable
  // Walk the predecessor chain back to the node whose predecessor is `from`;
  // that node is the first hop. `prev.get` is defined for every reachable node.
  let node = to;
  while (prev.get(node) !== from) {
    const p = prev.get(node);
    if (p === undefined) return from; // defensive: unreachable if BFS completed
    node = p;
  }
  return node;
}

export class EnemySystem {
  private acc = 0;
  constructor(public paneId: PaneId, public cadenceMs: number) {}

  tick(dtMs: number, win: WindowState, rect: Rect, heroPaneId: PaneId): boolean {
    this.acc += dtMs;
    if (this.acc < this.cadenceMs) return false;
    this.acc -= this.cadenceMs;
    this.paneId = nextEnemyStep(win, rect, this.paneId, heroPaneId);
    return true;
  }

  caught(heroPaneId: PaneId): boolean { return this.paneId === heroPaneId; }
}
