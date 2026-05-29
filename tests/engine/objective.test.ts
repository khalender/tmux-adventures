import { describe, it, expect } from 'vitest';
import { evaluateObjective, type ObjectiveProgress } from '../../src/engine/objective';
import { leaf } from '../../src/model/tree';
import { splitPane } from '../../src/model/transforms';
import type { SessionState, WindowState } from '../../src/model/types';

function sessionFrom(win: WindowState): SessionState {
  return { windows: [win], activeWindowId: win.id, copyBuffer: null };
}
const base: WindowState = { id: 'w', name: 'm', root: leaf('p1'), activePaneId: 'p1', zoomedPaneId: null };
const prog = (over: Partial<ObjectiveProgress> = {}): ObjectiveProgress =>
  ({ visited: new Set(), visitedWindows: new Set(), elapsed: 0, ...over });

const multiWindow = (active: string): SessionState => ({
  windows: ['a', 'b', 'c'].map((id) => ({ id, name: id, root: leaf(`${id}p`), activePaneId: `${id}p`, zoomedPaneId: null })),
  activeWindowId: active, copyBuffer: null,
});

describe('evaluateObjective', () => {
  it('visit-all is met when every pane has been visited', () => {
    const w = splitPane(base, 'p1', 'lr', leaf('p2'));
    const s = sessionFrom(w);
    expect(evaluateObjective({ type: 'visit-all' }, s, prog({ visited: new Set(['p1']) }))).toBe(false);
    expect(evaluateObjective({ type: 'visit-all' }, s, prog({ visited: new Set(['p1', 'p2']) }))).toBe(true);
  });

  it('pane-count is met at the target leaf count', () => {
    const w = splitPane(base, 'p1', 'lr', leaf('p2'));
    expect(evaluateObjective({ type: 'pane-count', count: 2 }, sessionFrom(w), prog())).toBe(true);
    expect(evaluateObjective({ type: 'pane-count', count: 3 }, sessionFrom(w), prog())).toBe(false);
  });

  it('reach-pane is met when that pane is active', () => {
    const w = { ...base, activePaneId: 'p1' };
    expect(evaluateObjective({ type: 'reach-pane', targetPaneId: 'p1' }, sessionFrom(w), prog())).toBe(true);
    expect(evaluateObjective({ type: 'reach-pane', targetPaneId: 'p9' }, sessionFrom(w), prog())).toBe(false);
  });

  it('zoom-pane is met when that pane is the zoomed one', () => {
    expect(evaluateObjective({ type: 'zoom-pane', targetPaneId: 'p1' }, sessionFrom({ ...base, zoomedPaneId: 'p1' }), prog())).toBe(true);
    expect(evaluateObjective({ type: 'zoom-pane', targetPaneId: 'p1' }, sessionFrom({ ...base, zoomedPaneId: null }), prog())).toBe(false);
    expect(evaluateObjective({ type: 'zoom-pane', targetPaneId: 'p1' }, sessionFrom({ ...base, zoomedPaneId: 'p2' }), prog())).toBe(false);
  });

  it('survive is met once elapsed seconds reach the target', () => {
    expect(evaluateObjective({ type: 'survive', seconds: 30 }, sessionFrom(base), prog({ elapsed: 31 }))).toBe(true);
    expect(evaluateObjective({ type: 'survive', seconds: 30 }, sessionFrom(base), prog({ elapsed: 10 }))).toBe(false);
  });

  it('window-count is met at the target window count', () => {
    expect(evaluateObjective({ type: 'window-count', count: 3 }, multiWindow('a'), prog())).toBe(true);
    expect(evaluateObjective({ type: 'window-count', count: 4 }, multiWindow('a'), prog())).toBe(false);
  });

  it('windows-at-most is met when the count is at or below the target', () => {
    expect(evaluateObjective({ type: 'windows-at-most', count: 3 }, multiWindow('a'), prog())).toBe(true);
    expect(evaluateObjective({ type: 'windows-at-most', count: 2 }, multiWindow('a'), prog())).toBe(false);
  });

  it('reach-window is met when the active window is at that index', () => {
    expect(evaluateObjective({ type: 'reach-window', index: 2 }, multiWindow('c'), prog())).toBe(true);
    expect(evaluateObjective({ type: 'reach-window', index: 2 }, multiWindow('a'), prog())).toBe(false);
  });

  it('visit-windows is met once every window has been visited', () => {
    expect(evaluateObjective({ type: 'visit-windows' }, multiWindow('a'), prog({ visitedWindows: new Set(['a', 'b']) }))).toBe(false);
    expect(evaluateObjective({ type: 'visit-windows' }, multiWindow('a'), prog({ visitedWindows: new Set(['a', 'b', 'c']) }))).toBe(true);
  });
});
