import { describe, it, expect } from 'vitest';
import { leaf, listLeaves } from '../../src/model/tree';
import { splitPane, killPane, selectNext, selectDirection, toggleZoom } from '../../src/model/transforms';
import type { SplitNode, WindowState } from '../../src/model/types';

const base = (): WindowState => ({
  id: 'w1', name: 'main', root: leaf('p1'), activePaneId: 'p1', zoomedPaneId: null,
});

describe('splitPane', () => {
  it('replaces a leaf with a split and activates the new pane', () => {
    const w = splitPane(base(), 'p1', 'lr', leaf('p2'));
    expect(listLeaves(w.root).map((l) => l.id)).toEqual(['p1', 'p2']);
    expect(w.activePaneId).toBe('p2');
    expect(w.root.type).toBe('split');
    expect((w.root as SplitNode).arrange).toBe('lr');
  });
  it('does not mutate the input window', () => {
    const w0 = base();
    splitPane(w0, 'p1', 'tb', leaf('p2'));
    expect(w0.root.type).toBe('leaf');
  });
});

describe('killPane', () => {
  it('removes a leaf and promotes its sibling', () => {
    let w = splitPane(base(), 'p1', 'lr', leaf('p2')); // p1 | p2, active p2
    w = killPane(w, 'p2');
    expect(listLeaves(w.root).map((l) => l.id)).toEqual(['p1']);
    expect(w.activePaneId).toBe('p1');
  });
  it('refuses to kill the last pane (returns unchanged)', () => {
    const w0 = base();
    const w = killPane(w0, 'p1');
    expect(listLeaves(w.root).map((l) => l.id)).toEqual(['p1']);
  });
  it('falls back to the first remaining leaf when the active pane is killed', () => {
    let w = splitPane(base(), 'p1', 'lr', leaf('p2'));
    w = { ...w, activePaneId: 'p1' };
    w = killPane(w, 'p1');
    expect(listLeaves(w.root).map((l) => l.id)).toEqual(['p2']);
    expect(w.activePaneId).toBe('p2');
  });
});

describe('selectNext', () => {
  it('cycles active pane through leaves', () => {
    let w = splitPane(base(), 'p1', 'lr', leaf('p2')); // active p2
    w = { ...w, activePaneId: 'p1' };
    expect(selectNext(w).activePaneId).toBe('p2');
    expect(selectNext({ ...w, activePaneId: 'p2' }).activePaneId).toBe('p1'); // wraps
  });
});

describe('selectDirection', () => {
  it('moves active pane to the neighbor in the given direction', () => {
    const w = splitPane(base(), 'p1', 'lr', leaf('p2')); // p1 left, p2 right, active p2
    const rect = { x: 0, y: 0, w: 800, h: 600 };
    expect(selectDirection({ ...w, activePaneId: 'p2' }, 'left', rect).activePaneId).toBe('p1');
    expect(selectDirection({ ...w, activePaneId: 'p1' }, 'right', rect).activePaneId).toBe('p2');
  });
  it('stays put when no neighbor exists in that direction', () => {
    const w = splitPane(base(), 'p1', 'lr', leaf('p2'));
    const rect = { x: 0, y: 0, w: 800, h: 600 };
    expect(selectDirection({ ...w, activePaneId: 'p1' }, 'left', rect).activePaneId).toBe('p1');
  });
});

describe('toggleZoom', () => {
  it('zooms the active pane and unzooms on repeat', () => {
    const w = { ...base(), activePaneId: 'p1' };
    const z = toggleZoom(w);
    expect(z.zoomedPaneId).toBe('p1');
    expect(toggleZoom(z).zoomedPaneId).toBeNull();
  });

  it('selecting a pane clears the zoom (tmux behavior)', () => {
    const split = splitPane(base(), 'p1', 'lr', leaf('p2'));
    const rect = { x: 0, y: 0, w: 800, h: 600 };
    const zoomed = toggleZoom({ ...split, activePaneId: 'p1' }); // zoom p1
    expect(zoomed.zoomedPaneId).toBe('p1');
    expect(selectNext(zoomed).zoomedPaneId).toBeNull();
    expect(selectDirection(zoomed, 'right', rect).zoomedPaneId).toBeNull();
  });
});
