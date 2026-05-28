import type { PaneId, Rect } from '../model/types';

function adjacent(a: Rect, b: Rect): boolean {
  // shareV: panes touch along a shared vertical edge (left/right neighbours), with overlapping Y span.
  // shareH: panes touch along a shared horizontal edge (top/bottom neighbours), with overlapping X span.
  const shareV = (a.x + a.w === b.x || b.x + b.w === a.x) &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;
  const shareH = (a.y + a.h === b.y || b.y + b.h === a.y) &&
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0;
  return shareV || shareH;
}

export function buildAdjacency(rects: Map<PaneId, Rect>): Map<PaneId, Set<PaneId>> {
  const ids = [...rects.keys()];
  const adj = new Map<PaneId, Set<PaneId>>(ids.map((id) => [id, new Set<PaneId>()]));
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (adjacent(rects.get(ids[i])!, rects.get(ids[j])!)) {
        adj.get(ids[i])!.add(ids[j]);
        adj.get(ids[j])!.add(ids[i]);
      }
    }
  }
  return adj;
}
