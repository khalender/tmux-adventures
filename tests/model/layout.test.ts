import { describe, it, expect } from 'vitest';
import { layout } from '../../src/model/layout';
import { leaf } from '../../src/model/tree';
import type { WindowState } from '../../src/model/types';

const win = (over: Partial<WindowState> = {}): WindowState => ({
  id: 'w1', name: 'main', root: leaf('p1'), activePaneId: 'p1', zoomedPaneId: null, ...over,
});

describe('layout', () => {
  it('single pane fills the viewport', () => {
    const m = layout(win(), { x: 0, y: 0, w: 800, h: 600 });
    expect(m.get('p1')).toEqual({ x: 0, y: 0, w: 800, h: 600 });
  });

  it('lr split divides width by ratio', () => {
    const w = win({ root: { type: 'split', arrange: 'lr', ratio: 0.5, a: leaf('p1'), b: leaf('p2') } });
    const m = layout(w, { x: 0, y: 0, w: 800, h: 600 });
    expect(m.get('p1')).toEqual({ x: 0, y: 0, w: 400, h: 600 });
    expect(m.get('p2')).toEqual({ x: 400, y: 0, w: 400, h: 600 });
  });

  it('tb split divides height by ratio', () => {
    const w = win({ root: { type: 'split', arrange: 'tb', ratio: 0.5, a: leaf('p1'), b: leaf('p2') } });
    const m = layout(w, { x: 0, y: 0, w: 800, h: 600 });
    expect(m.get('p1')).toEqual({ x: 0, y: 0, w: 800, h: 300 });
    expect(m.get('p2')).toEqual({ x: 0, y: 300, w: 800, h: 300 });
  });

  it('zoomed pane fills the viewport alone', () => {
    const w = win({
      root: { type: 'split', arrange: 'lr', ratio: 0.5, a: leaf('p1'), b: leaf('p2') },
      zoomedPaneId: 'p2',
    });
    const m = layout(w, { x: 0, y: 0, w: 800, h: 600 });
    expect([...m.keys()]).toEqual(['p2']);
    expect(m.get('p2')).toEqual({ x: 0, y: 0, w: 800, h: 600 });
  });
});
