import { describe, it, expect } from 'vitest';
import { FRUIT_POINTS, INSECT_POINTS, PRUNE_POINTS, OrchardSystem } from '../../src/engine/orchard';
import type { OrchardSpec } from '../../src/content/schema';
import { leaf } from '../../src/model/tree';
import type { SessionState, WindowState } from '../../src/model/types';

// Two windows: wA holds panes a1..a3, wB holds panes b1..b2.
function session(): SessionState {
  const wA: WindowState = {
    id: 'wA', name: 'oak', activePaneId: 'a1', zoomedPaneId: null,
    root: { type: 'split', arrange: 'lr', ratio: 0.5, a: leaf('a1'), b: { type: 'split', arrange: 'tb', ratio: 0.5, a: leaf('a2'), b: leaf('a3') } },
  };
  const wB: WindowState = {
    id: 'wB', name: 'fig', activePaneId: 'b1', zoomedPaneId: null,
    root: { type: 'split', arrange: 'lr', ratio: 0.5, a: leaf('b1'), b: leaf('b2') },
  };
  return { windows: [wA, wB], activeWindowId: 'wA', copyBuffer: null };
}

const baseSpec: OrchardSpec = {
  fruits: [{ paneId: 'a1', kind: 'apple' }, { paneId: 'b1', kind: 'banana' }],
  insects: [{ paneId: 'a2', kind: 'bee' }],
  maxInsects: 3,
};

const jokerSpec: OrchardSpec = {
  ...baseSpec,
  joker: { startPaneId: 'a3', jumpEveryMs: 1000, seedsEveryMs: 2000 },
};

describe('OrchardSystem — harvest (C-b z)', () => {
  it('banks a fruit for its points and empties the pane', () => {
    const o = new OrchardSystem(baseSpec);
    const ev = o.harvest('b1');
    expect(ev).toEqual({ type: 'harvested', paneId: 'b1', kind: 'banana', points: FRUIT_POINTS.banana });
    expect(o.score).toBe(30);
    expect(o.harvested).toBe(1);
    expect(o.fruitAt('b1')).toBeUndefined();
  });

  it('returns null on empty and insect panes (plain zoom applies)', () => {
    const o = new OrchardSystem(baseSpec);
    expect(o.harvest('a3')).toBeNull(); // empty
    expect(o.harvest('a2')).toBeNull(); // insect
    expect(o.score).toBe(0);
  });
});

describe('OrchardSystem — kill-pane (C-b x)', () => {
  it('exterminates an insect for points', () => {
    const o = new OrchardSystem(baseSpec);
    const evs = o.onPaneKilled('a2', session());
    expect(evs).toEqual([{ type: 'insect-killed', paneId: 'a2', kind: 'bee', points: INSECT_POINTS }]);
    expect(o.score).toBe(5);
    expect(o.insectCount).toBe(0);
  });

  it('destroys a fruit at minus its value — score can go negative', () => {
    const o = new OrchardSystem(baseSpec);
    const evs = o.onPaneKilled('b1', session());
    expect(evs).toEqual([{ type: 'fruit-destroyed', paneId: 'b1', kind: 'banana', points: -30 }]);
    expect(o.score).toBe(-30);
    expect(o.destroyed).toBe(1);
  });

  it('never kills the Joker — he dodges to another pane', () => {
    const o = new OrchardSystem(jokerSpec, () => 0); // rng 0 → first candidate
    const evs = o.onPaneKilled('a3', session());
    expect(evs).toEqual([{ type: 'joker-dodged', from: 'a3', to: 'a1' }]);
    expect(o.jokerAlive).toBe(true);
    expect(o.jokerPaneId).toBe('a1');
  });
});

describe('OrchardSystem — prune (C-b &)', () => {
  it('vetoes pruning a window that still holds a fruit or insect', () => {
    const o = new OrchardSystem(baseSpec);
    expect(o.pruneVeto(session())).toBe('not-clear'); // wA holds a1 fruit + a2 insect
  });

  it('vetoes pruning the last remaining window', () => {
    const o = new OrchardSystem(baseSpec);
    const s = session();
    expect(o.pruneVeto({ ...s, windows: [s.windows[0]] })).toBe('last-window');
  });

  it('allows pruning a clear window and pays the tidiness bonus', () => {
    const o = new OrchardSystem(baseSpec);
    o.harvest('a1');
    o.onPaneKilled('a2', session());
    expect(o.pruneVeto(session())).toBeNull();
    const evs = o.onWindowPruned(false);
    expect(evs).toEqual([{ type: 'pruned', points: PRUNE_POINTS }]);
  });

  it('the trap: pruning the Joker\'s window is the only way to kill him', () => {
    const o = new OrchardSystem(jokerSpec);
    const evs = o.onWindowPruned(true);
    expect(evs).toContainEqual({ type: 'joker-killed' });
    expect(o.jokerAlive).toBe(false);
    expect(o.jokerPaneId).toBeNull();
  });
});

describe('OrchardSystem — the Joker\'s clocks', () => {
  it('hops to another pane every jumpEveryMs', () => {
    const o = new OrchardSystem(jokerSpec, () => 0);
    expect(o.tick(999, session())).toEqual([]);
    const evs = o.tick(1, session());
    expect(evs).toEqual([{ type: 'joker-jumped', to: 'a1' }]);
    expect(o.jokerPaneId).toBe('a1');
  });

  it('seeds an insect only into an empty pane of his current window', () => {
    // wA panes: a1 empty (no fruit there in this spec), a2 insect, a3 = him.
    // rng 0 keeps every jump inside the candidate list's first pane (a1), but
    // we tick exactly to the seed boundary without crossing a jump first.
    const o = new OrchardSystem({ ...jokerSpec, fruits: [{ paneId: 'b1', kind: 'banana' }] }, () => 0);
    const evs = o.tick(2000, session());
    expect(evs).toContainEqual({ type: 'seeded', paneId: 'a1', kind: 'bee' });
    expect(o.insectCount).toBe(2);
    expect(o.seeded).toBe(1);
  });

  it('seeds nothing when his window has no empty pane', () => {
    // wB: b1 fruit, b2 = him → no empty pane in his window.
    const o = new OrchardSystem({
      fruits: [{ paneId: 'b1', kind: 'apple' }], insects: [{ paneId: 'a2', kind: 'fly' }],
      joker: { startPaneId: 'b2', jumpEveryMs: 99999, seedsEveryMs: 1000 }, maxInsects: 5,
    }, () => 0);
    expect(o.tick(1000, session())).toEqual([]);
    expect(o.insectCount).toBe(1);
  });

  it('stops jumping and seeding once dead', () => {
    const o = new OrchardSystem(jokerSpec, () => 0);
    o.onWindowPruned(true);
    expect(o.tick(10000, session())).toEqual([]);
  });
});

describe('OrchardSystem — win/lose predicates', () => {
  it('overruns at maxInsects', () => {
    const o = new OrchardSystem({ ...jokerSpec, maxInsects: 2 }, () => 0.9); // rng .9 → seed pane a3-side candidates
    expect(o.overrun()).toBe(false);
    // Force a seed into the empty wA pane after clearing the fruit there.
    o.harvest('a1');
    o.tick(2000, session());
    expect(o.insectCount).toBe(2);
    expect(o.overrun()).toBe(true);
  });

  it('clear() requires no fruit, no insect, and a dead Joker', () => {
    const o = new OrchardSystem(jokerSpec);
    o.harvest('a1'); o.harvest('b1');
    o.onPaneKilled('a2', session());
    expect(o.clear()).toBe(false); // Joker still at large
    o.onWindowPruned(true);
    expect(o.clear()).toBe(true);
  });

  it('clear() on Joker-less levels just needs the panes clean', () => {
    const o = new OrchardSystem(baseSpec);
    expect(o.clear()).toBe(false);
    o.harvest('a1'); o.harvest('b1');
    o.onPaneKilled('a2', session());
    expect(o.clear()).toBe(true);
  });
});

describe('OrchardSystem — sync', () => {
  it('drops entities whose panes no longer exist', () => {
    const o = new OrchardSystem(baseSpec);
    const s = session();
    o.sync({ ...s, windows: [s.windows[1]] }); // wA gone → a1 fruit + a2 insect gone
    expect(o.fruitAt('a1')).toBeUndefined();
    expect(o.insectCount).toBe(0);
    expect(o.fruitAt('b1')).toBe('banana');
  });
});
