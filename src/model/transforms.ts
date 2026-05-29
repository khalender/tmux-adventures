import { layout } from './layout';
import { listLeaves } from './tree';
import type { LeafPane, PaneId, PaneNode, Rect, WindowState } from './types';

function replaceLeaf(node: PaneNode, id: PaneId, make: (l: LeafPane) => PaneNode): PaneNode {
  if (node.type === 'leaf') return node.id === id ? make(node) : node;
  return { ...node, a: replaceLeaf(node.a, id, make), b: replaceLeaf(node.b, id, make) };
}

export function splitPane(
  win: WindowState, paneId: PaneId, arrange: 'lr' | 'tb', newLeaf: LeafPane,
): WindowState {
  const root = replaceLeaf(win.root, paneId, (old) => ({
    type: 'split', arrange, ratio: 0.5, a: old, b: newLeaf,
  }));
  return { ...win, root, activePaneId: newLeaf.id, zoomedPaneId: null };
}

// Returns the subtree with `id` removed; the special string 'remove' means
// "this node itself is the target" so the caller substitutes the sibling.
function removeLeaf(node: PaneNode, id: PaneId): PaneNode | 'remove' {
  if (node.type === 'leaf') return node.id === id ? 'remove' : node;
  const a = removeLeaf(node.a, id);
  if (a === 'remove') return node.b;
  const b = removeLeaf(node.b, id);
  if (b === 'remove') return node.a;
  return { ...node, a, b };
}

export function killPane(win: WindowState, paneId: PaneId): WindowState {
  if (listLeaves(win.root).length <= 1) return win; // never kill the last pane
  const result = removeLeaf(win.root, paneId);
  // removeLeaf returns 'remove' only when the root node itself is the target leaf;
  // the length<=1 guard above already excludes that, so `result` is a PaneNode here.
  const root = result === 'remove' ? win.root : result;
  const leaves = listLeaves(root);
  const stillActive = leaves.some((l) => l.id === win.activePaneId);
  const activePaneId = stillActive ? win.activePaneId : leaves[0].id;
  const zoomedPaneId = win.zoomedPaneId === paneId ? null : win.zoomedPaneId;
  return { ...win, root, activePaneId, zoomedPaneId };
}

export function selectNext(win: WindowState): WindowState {
  const leaves = listLeaves(win.root);
  const i = leaves.findIndex((l) => l.id === win.activePaneId);
  const next = leaves[(i + 1) % leaves.length];
  // Selecting a pane exits zoom, matching tmux behavior.
  return { ...win, activePaneId: next.id, zoomedPaneId: null };
}

export type Direction = 'left' | 'right' | 'up' | 'down';

export function selectDirection(win: WindowState, dir: Direction, rect: Rect): WindowState {
  // Use the un-zoomed geometry so direction works even while a pane is zoomed.
  const rects = layout({ ...win, zoomedPaneId: null }, rect);
  const active = rects.get(win.activePaneId);
  if (!active) return win;
  const ac = { x: active.x + active.w / 2, y: active.y + active.h / 2 };
  let best: { id: PaneId; dist: number } | null = null;
  for (const [id, r] of rects) {
    if (id === win.activePaneId) continue;
    const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    const inDir =
      (dir === 'left' && c.x < ac.x) || (dir === 'right' && c.x > ac.x) ||
      (dir === 'up' && c.y < ac.y) || (dir === 'down' && c.y > ac.y);
    if (!inDir) continue;
    const perpOverlap =
      dir === 'left' || dir === 'right'
        ? Math.min(active.y + active.h, r.y + r.h) - Math.max(active.y, r.y)
        : Math.min(active.x + active.w, r.x + r.w) - Math.max(active.x, r.x);
    if (perpOverlap <= 0) continue;
    const dist = Math.hypot(c.x - ac.x, c.y - ac.y);
    if (!best || dist < best.dist) best = { id, dist };
  }
  // Selecting a pane exits zoom, matching tmux behavior.
  return best ? { ...win, activePaneId: best.id, zoomedPaneId: null } : win;
}

export function toggleZoom(win: WindowState, paneId?: PaneId): WindowState {
  const target = paneId ?? win.activePaneId;
  return { ...win, zoomedPaneId: win.zoomedPaneId === target ? null : target };
}
