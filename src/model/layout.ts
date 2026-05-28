import type { PaneId, PaneNode, Rect, WindowState } from './types';

export function layout(win: WindowState, rect: Rect): Map<PaneId, Rect> {
  const out = new Map<PaneId, Rect>();
  if (win.zoomedPaneId) {
    out.set(win.zoomedPaneId, { ...rect });
    return out;
  }
  walk(win.root, rect, out);
  return out;
}

function walk(node: PaneNode, r: Rect, out: Map<PaneId, Rect>): void {
  if (node.type === 'leaf') {
    out.set(node.id, { ...r });
    return;
  }
  if (node.arrange === 'lr') {
    const wA = Math.round(r.w * node.ratio);
    walk(node.a, { x: r.x, y: r.y, w: wA, h: r.h }, out);
    walk(node.b, { x: r.x + wA, y: r.y, w: r.w - wA, h: r.h }, out);
  } else {
    const hA = Math.round(r.h * node.ratio);
    walk(node.a, { x: r.x, y: r.y, w: r.w, h: hA }, out);
    walk(node.b, { x: r.x, y: r.y + hA, w: r.w, h: r.h - hA }, out);
  }
}
