import { describe, it, expect } from 'vitest';
import { DecaySystem } from '../../src/engine/decay';

describe('DecaySystem', () => {
  it('tracks per-pane countdown and reports expired panes once', () => {
    const d = new DecaySystem();
    d.setDecay('p2', 1);
    d.tick(400);
    expect(d.remaining('p2')).toBeCloseTo(0.6, 5);
    expect(d.expired()).toEqual([]);
    d.tick(700);
    expect(d.expired()).toEqual(['p2']);
    expect(d.expired()).toEqual([]); // not reported twice
  });

  it('clearing a pane stops its decay', () => {
    const d = new DecaySystem();
    d.setDecay('p3', 1);
    d.clear('p3');
    d.tick(2000);
    expect(d.expired()).toEqual([]);
  });
});
