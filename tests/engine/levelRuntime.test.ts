import { describe, it, expect } from 'vitest';
import { LevelRuntime } from '../../src/engine/levelRuntime';
import { validateLevel } from '../../src/content/loader';

const rect = { x: 0, y: 0, w: 800, h: 600 };

const visitLevel = validateLevel({
  id: '1-1', world: 'panes', title: 't', intro: 'i', enabledCommands: ['select-pane'],
  initialLayout: { type: 'split', arrange: 'lr', ratio: 0.5,
    a: { type: 'leaf', id: 'p1', title: 'a', role: 'shell', content: [] },
    b: { type: 'leaf', id: 'p2', title: 'b', role: 'shell', content: [] } },
  activePaneId: 'p1', systems: {}, objective: { type: 'visit-all' },
  promptMode: 'always', masteryMinCleanUses: 2,
});

const timedLevel = validateLevel({
  ...visitLevel, id: '1-x', systems: { timer: 1 }, objective: { type: 'reach-pane', targetPaneId: 'p2' },
});

describe('LevelRuntime', () => {
  it('starts playing', () => {
    const rt = new LevelRuntime(visitLevel, rect, () => 'g1');
    expect(rt.status).toBe('playing');
  });

  it('wins visit-all once both panes are visited', () => {
    const rt = new LevelRuntime(visitLevel, rect, () => 'g1');
    rt.dispatch({ type: 'select-pane' }); // p1 -> p2 (both now visited)
    rt.update(16);
    expect(rt.status).toBe('won');
  });

  it('loses a timed level when the timer expires', () => {
    const rt = new LevelRuntime(timedLevel, rect, () => 'g1');
    rt.update(2000);
    expect(rt.status).toBe('lost');
  });

  it('records clean uses of correct commands', () => {
    const rt = new LevelRuntime(visitLevel, rect, () => 'g1');
    rt.dispatch({ type: 'select-pane' });
    expect(rt.cleanUses['select-pane']).toBe(1);
  });
});
