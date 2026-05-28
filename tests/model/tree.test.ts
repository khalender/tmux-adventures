import { describe, it, expect } from 'vitest';
import { leaf, listLeaves, findLeaf } from '../../src/model/tree';
import type { SplitNode } from '../../src/model/types';

describe('tree helpers', () => {
  it('leaf() builds a leaf with defaults', () => {
    const p = leaf('p1', { title: 'editor', role: 'editor' });
    expect(p).toEqual({ type: 'leaf', id: 'p1', title: 'editor', role: 'editor', content: [] });
  });

  it('listLeaves returns leaves left-to-right (in order)', () => {
    const root: SplitNode = {
      type: 'split', arrange: 'lr', ratio: 0.5,
      a: leaf('p1'),
      b: { type: 'split', arrange: 'tb', ratio: 0.5, a: leaf('p2'), b: leaf('p3') },
    };
    expect(listLeaves(root).map((l) => l.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('findLeaf locates a nested leaf, null if missing', () => {
    const root: SplitNode = { type: 'split', arrange: 'lr', ratio: 0.5, a: leaf('p1'), b: leaf('p2') };
    expect(findLeaf(root, 'p2')?.id).toBe('p2');
    expect(findLeaf(root, 'nope')).toBeNull();
  });
});
