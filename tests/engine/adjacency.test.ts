import { describe, it, expect } from 'vitest';
import { buildAdjacency } from '../../src/engine/adjacency';
import type { Rect } from '../../src/model/types';

describe('buildAdjacency', () => {
  it('links panes that share an edge', () => {
    const rects = new Map<string, Rect>([
      ['p1', { x: 0, y: 0, w: 400, h: 600 }],
      ['p2', { x: 400, y: 0, w: 400, h: 300 }],
      ['p3', { x: 400, y: 300, w: 400, h: 300 }],
    ]);
    const adj = buildAdjacency(rects);
    expect([...adj.get('p1')!].sort()).toEqual(['p2', 'p3']); // p1 touches both on its right edge
    expect([...adj.get('p2')!].sort()).toEqual(['p1', 'p3']); // p2 touches p1 (left) and p3 (below)
  });
});
