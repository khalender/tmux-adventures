import { describe, it, expect } from 'vitest';
import { LevelRuntime } from '../../src/engine/levelRuntime';
import { validateLevel } from '../../src/content/loader';
import { activeWindow } from '../../src/model/types';

const rect = { x: 0, y: 0, w: 800, h: 600 };
const pane = (id: string) => ({ type: 'leaf', id, title: 'branch', role: 'editor', content: ['~'] });
const row = (a: string, b: string) => ({ type: 'split', arrange: 'lr', ratio: 0.5, a: pane(a), b: pane(b) });
const row3 = (a: string, b: string, c: string) =>
  ({ type: 'split', arrange: 'lr', ratio: 0.34, a: pane(a), b: row(b, c) });

// Two windows: w1 = q1 (apple) | q2 (bee) | q3 empty; w2 = r1 | r2, both empty,
// the Joker camped on r2 with clocks too slow to fire during a test.
const orchardLevel = validateLevel({
  id: '6-t', world: 'pests', title: 'test orchard', intro: 'i',
  enabledCommands: ['select-pane', 'zoom', 'kill-pane', 'next-window', 'prev-window', 'kill-window'],
  initialWindows: [
    { name: 'oak', layout: row3('q1', 'q2', 'q3'), activePaneId: 'q1' },
    { name: 'fig', layout: row('r1', 'r2'), activePaneId: 'r1' },
  ],
  systems: {
    timer: 60,
    orchard: {
      fruits: [{ paneId: 'q1', kind: 'apple' }],
      insects: [{ paneId: 'q2', kind: 'bee' }],
      joker: { startPaneId: 'r2', jumpEveryMs: 999999, seedsEveryMs: 999999 },
      maxInsects: 3,
    },
  },
  objective: { type: 'harvest-all', prune: true },
  promptMode: 'always', masteryMinCleanUses: 2,
});

describe('LevelRuntime — orchard: C-b z', () => {
  it('harvests the fruit under the active pane without toggling zoom', () => {
    const rt = new LevelRuntime(orchardLevel, rect, () => 'g1');
    rt.dispatch({ type: 'zoom' });
    expect(rt.score).toBe(10);
    expect(rt.fruitPanes!.has('q1')).toBe(false);
    expect(activeWindow(rt.session).zoomedPaneId).toBeNull(); // auto-toggled back
    expect(rt.cleanUses['zoom']).toBe(1);
    expect(rt.drainOrchardEvents()).toContainEqual({ type: 'harvested', paneId: 'q1', kind: 'apple', points: 10 });
  });

  it('plain-zooms an empty pane like real tmux', () => {
    const rt = new LevelRuntime(orchardLevel, rect, () => 'g1');
    rt.dispatch({ type: 'select-pane' }); // q1 → q2
    rt.dispatch({ type: 'select-pane' }); // q2 → q3 (empty)
    rt.dispatch({ type: 'zoom' });
    expect(activeWindow(rt.session).zoomedPaneId).toBe('q3');
    rt.dispatch({ type: 'zoom' });
    expect(activeWindow(rt.session).zoomedPaneId).toBeNull();
    expect(rt.score).toBe(0);
  });
});

describe('LevelRuntime — orchard: C-b x', () => {
  it('exterminates an insect for +5', () => {
    const rt = new LevelRuntime(orchardLevel, rect, () => 'g1');
    rt.dispatch({ type: 'select-pane' }); // → q2 (bee)
    rt.dispatch({ type: 'kill-pane' });
    expect(rt.score).toBe(5);
    expect(rt.insectCount).toBe(0);
  });

  it('destroys a fruit at minus its value', () => {
    const rt = new LevelRuntime(orchardLevel, rect, () => 'g1');
    rt.dispatch({ type: 'kill-pane' }); // q1 holds the apple
    expect(rt.score).toBe(-10);
  });

  it('cannot kill the Joker — he dodges and the pane still dies', () => {
    const rt = new LevelRuntime(orchardLevel, rect, () => 'g1');
    rt.dispatch({ type: 'next-window' });  // → fig
    rt.dispatch({ type: 'select-pane' });  // r1 → r2 (the Joker)
    rt.dispatch({ type: 'kill-pane' });
    expect(rt.jokerAlive).toBe(true);
    expect(rt.jokerPaneId).not.toBe('r2');
    const dodge = rt.drainOrchardEvents().find((e) => e.type === 'joker-dodged');
    expect(dodge).toBeDefined();
  });
});

describe('LevelRuntime — orchard: C-b &', () => {
  it('blocks pruning a window that is not clear, as a mistake', () => {
    const rt = new LevelRuntime(orchardLevel, rect, () => 'g1');
    rt.dispatch({ type: 'kill-window' }); // oak still holds fruit + insect
    expect(rt.session.windows).toHaveLength(2);
    expect(rt.drainOrchardEvents()).toContainEqual({ type: 'prune-blocked', reason: 'not-clear' });
    expect(rt.combo.multiplier).toBe(1); // counted as a mistake, streak reset
  });

  it('springs the trap, then wins with the time bonus on the clean sweep', () => {
    const rt = new LevelRuntime(orchardLevel, rect, () => 'g1');
    rt.dispatch({ type: 'next-window' });  // → fig (clear, Joker inside)
    rt.dispatch({ type: 'kill-window' });  // the trap: +10 prune, Joker dies
    expect(rt.jokerAlive).toBe(false);
    expect(rt.drainOrchardEvents()).toContainEqual({ type: 'joker-killed' });
    rt.dispatch({ type: 'zoom' });         // harvest q1 (+10)
    rt.dispatch({ type: 'select-pane' });  // → q2
    rt.dispatch({ type: 'kill-pane' });    // bee (+5) → orchard clear, 1 window
    expect(rt.status).toBe('won');
    // 10 prune + 10 apple + 5 bee + 60 untouched-timer bonus
    expect(rt.score).toBe(85);
  });

  it('blocks pruning the last remaining window', () => {
    const lastWindow = validateLevel({
      ...(orchardLevel as unknown as Record<string, unknown>),
      initialWindows: [{ name: 'oak', layout: row3('q1', 'q2', 'q3'), activePaneId: 'q1' }],
      systems: {
        orchard: {
          fruits: [{ paneId: 'q1', kind: 'apple' }], insects: [],
          joker: { startPaneId: 'q3', jumpEveryMs: 999999, seedsEveryMs: 999999 }, maxInsects: 3,
        },
      },
      objective: { type: 'harvest-all' },
    });
    const rt = new LevelRuntime(lastWindow, rect, () => 'g1');
    rt.dispatch({ type: 'kill-window' });
    expect(rt.session.windows).toHaveLength(1);
    expect(rt.drainOrchardEvents()).toContainEqual({ type: 'prune-blocked', reason: 'last-window' });
  });
});

describe('LevelRuntime — orchard: losing', () => {
  it('loses when the Joker seeds the orchard up to maxInsects', () => {
    const overrun = validateLevel({
      ...(orchardLevel as unknown as Record<string, unknown>),
      initialWindows: [
        { name: 'oak', layout: row3('q1', 'q2', 'q3'), activePaneId: 'q1' },
        { name: 'fig', layout: row('r1', 'r2'), activePaneId: 'r1' },
      ],
      systems: {
        orchard: {
          fruits: [{ paneId: 'q1', kind: 'apple' }],
          insects: [{ paneId: 'q2', kind: 'bee' }],
          // Jump never fires; he seeds r1 (the only empty pane next to him) fast.
          joker: { startPaneId: 'r2', jumpEveryMs: 999999, seedsEveryMs: 10 },
          maxInsects: 2,
        },
      },
    });
    const rt = new LevelRuntime(overrun, rect, () => 'g1');
    rt.update(10);
    expect(rt.insectCount).toBe(2);
    expect(rt.status).toBe('lost');
  });
});
