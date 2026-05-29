import { describe, it, expect } from 'vitest';
import { validateLevel } from '../../src/content/loader';
import world1 from '../../src/content/worlds/world-01-panes.json';
import world2 from '../../src/content/worlds/world-02-windows.json';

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
