import { describe, it, expect } from 'vitest';
import { validateLevel } from '../../src/content/loader';
import world1 from '../../src/content/worlds/world-01-panes.json';
import world2 from '../../src/content/worlds/world-02-windows.json';
import world6 from '../../src/content/worlds/world-06-pests.json';

const good = {
  id: '1-1', world: 'panes', title: 'Boot the Panes', intro: 'Use Ctrl-b o',
  enabledCommands: ['select-pane'],
  initialLayout: { type: 'leaf', id: 'p1', title: 'shell', role: 'shell', content: [] },
  activePaneId: 'p1',
  systems: {}, objective: { type: 'visit-all' },
  promptMode: 'always', masteryMinCleanUses: 3,
};

describe('validateLevel', () => {
  it('accepts a well-formed level', () => {
    expect(validateLevel(good).id).toBe('1-1');
  });

  it('rejects a missing required field', () => {
    const { objective, ...bad } = good;
    expect(() => validateLevel(bad)).toThrow(/objective/);
  });

  it('rejects an activePaneId not present in the layout', () => {
    expect(() => validateLevel({ ...good, activePaneId: 'ghost' })).toThrow(/activePaneId/);
  });

  it('rejects an unknown objective type', () => {
    expect(() => validateLevel({ ...good, objective: { type: 'nope' } })).toThrow(/objective type/);
  });

  it('rejects a non-object initialLayout', () => {
    expect(() => validateLevel({ ...good, initialLayout: null })).toThrow(/initialLayout/);
  });
});

describe('world-01-panes content', () => {
  it('every level passes validation', () => {
    for (const level of (world1 as any).levels) {
      expect(() => validateLevel(level)).not.toThrow();
    }
  });

  it('has 6 levels', () => {
    expect((world1 as any).levels).toHaveLength(6);
  });
});

describe('world-02-windows content', () => {
  it('every level passes validation', () => {
    for (const level of (world2 as any).levels) {
      expect(() => validateLevel(level)).not.toThrow();
    }
  });

  it('has 6 levels', () => {
    expect((world2 as any).levels).toHaveLength(6);
  });
});

// A minimal valid orchard level used to probe each validation rule.
const pane = (id: string) => ({ type: 'leaf', id, title: 'branch', role: 'editor', content: ['~'] });
const orchardGood = {
  id: '6-x', world: 'pests', title: 't', intro: 'i',
  enabledCommands: ['select-pane', 'zoom', 'kill-pane', 'next-window', 'kill-window'],
  initialWindows: [
    { name: 'oak', layout: { type: 'split', arrange: 'lr', ratio: 0.5, a: pane('a1'), b: pane('a2') }, activePaneId: 'a1' },
    { name: 'fig', layout: { type: 'split', arrange: 'lr', ratio: 0.5, a: pane('b1'), b: pane('b2') }, activePaneId: 'b1' },
  ],
  systems: {
    orchard: {
      fruits: [{ paneId: 'a1', kind: 'apple' }],
      insects: [{ paneId: 'a2', kind: 'bee' }],
      joker: { startPaneId: 'b2', jumpEveryMs: 5000, seedsEveryMs: 7000 },
      maxInsects: 4,
    },
  },
  objective: { type: 'harvest-all', prune: true },
  promptMode: 'fade-on-success', masteryMinCleanUses: 2,
};
const withOrchard = (orchard: Record<string, unknown>, over: Record<string, unknown> = {}) =>
  ({ ...orchardGood, ...over, systems: { orchard: { ...orchardGood.systems.orchard, ...orchard } } });

describe('validateLevel — orchard (World 6)', () => {
  it('accepts a well-formed orchard level', () => {
    expect(validateLevel(orchardGood).id).toBe('6-x');
  });

  it('requires systems.orchard for the harvest-all objective', () => {
    expect(() => validateLevel({ ...orchardGood, systems: {} })).toThrow(/requires systems\.orchard/);
  });

  it('rejects a fruit on a pane that does not exist', () => {
    expect(() => validateLevel(withOrchard({ fruits: [{ paneId: 'ghost', kind: 'apple' }] }))).toThrow(/not found/);
  });

  it('rejects unknown fruit and insect kinds', () => {
    expect(() => validateLevel(withOrchard({ fruits: [{ paneId: 'a1', kind: 'mango' }] }))).toThrow(/fruit kind/);
    expect(() => validateLevel(withOrchard({ insects: [{ paneId: 'a2', kind: 'wasp' }] }))).toThrow(/insect kind/);
  });

  it('rejects two entities on the same pane', () => {
    expect(() => validateLevel(withOrchard({ insects: [{ paneId: 'a1', kind: 'bee' }] }))).toThrow(/more than one entity/);
  });

  it('rejects a Joker starting on an occupied pane', () => {
    expect(() => validateLevel(withOrchard({ joker: { startPaneId: 'a1', jumpEveryMs: 1, seedsEveryMs: 1 } }))).toThrow(/empty pane/);
  });

  it('rejects maxInsects that leaves no room above the initial count', () => {
    expect(() => validateLevel(withOrchard({ maxInsects: 1 }))).toThrow(/maxInsects/);
  });

  it('rejects prune objectives without the kill-window command', () => {
    expect(() => validateLevel({ ...orchardGood, enabledCommands: ['zoom', 'kill-pane'] })).toThrow(/kill-window/);
  });

  it('rejects duplicate pane ids across windows', () => {
    const dup = {
      ...orchardGood,
      initialWindows: [
        { name: 'oak', layout: pane('a1'), activePaneId: 'a1' },
        { name: 'fig', layout: pane('a1'), activePaneId: 'a1' },
      ],
    };
    expect(() => validateLevel(dup)).toThrow(/duplicate pane id/);
  });
});

describe('world-06-pests content', () => {
  it('every level passes validation', () => {
    for (const level of (world6 as any).levels) {
      expect(() => validateLevel(level)).not.toThrow();
    }
  });

  it('has 5 levels', () => {
    expect((world6 as any).levels).toHaveLength(5);
  });

  it('keeps the world inside the 5–10 window and C-b 0-9 bounds', () => {
    for (const level of (world6 as any).levels) {
      expect(level.initialWindows.length).toBeGreaterThanOrEqual(5);
      expect(level.initialWindows.length).toBeLessThanOrEqual(10);
    }
  });
});
