import type { LeafPane, PaneId, PaneNode } from './types';

export function leaf(
  id: PaneId,
  opts: { title?: string; role?: string; content?: string[] } = {},
): LeafPane {
  return {
    type: 'leaf',
    id,
    title: opts.title ?? id,
    role: opts.role ?? 'shell',
    content: opts.content ?? [],
  };
}

export function listLeaves(node: PaneNode): LeafPane[] {
  if (node.type === 'leaf') return [node];
  return [...listLeaves(node.a), ...listLeaves(node.b)];
}

export function findLeaf(node: PaneNode, id: PaneId): LeafPane | null {
  if (node.type === 'leaf') return node.id === id ? node : null;
  return findLeaf(node.a, id) ?? findLeaf(node.b, id);
}
