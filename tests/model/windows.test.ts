import { describe, it, expect } from 'vitest';
import { leaf } from '../../src/model/tree';
import { newWindow, nextWindow, prevWindow, selectWindowIndex, killWindow, windowIndex } from '../../src/model/windows';
import type { SessionState, WindowState } from '../../src/model/types';

const win = (id: string): WindowState => ({ id, name: id, root: leaf(`${id}p`), activePaneId: `${id}p`, zoomedPaneId: null });

const session = (ids: string[], active = ids[0]): SessionState => ({
  windows: ids.map(win), activeWindowId: active, copyBuffer: null,
});

describe('window transforms', () => {
  it('newWindow appends a single-pane window and activates it', () => {
    let n = 0;
    const s = newWindow(session(['a']), () => `g${++n}`);
    expect(s.windows).toHaveLength(2);
    expect(s.activeWindowId).toBe(s.windows[1].id);
    expect(s.windows[1].root.type).toBe('leaf');
  });

  it('does not mutate the input session', () => {
    const s0 = session(['a']);
    newWindow(s0, () => 'x');
    expect(s0.windows).toHaveLength(1);
  });

  it('nextWindow / prevWindow cycle and wrap', () => {
    const s = session(['a', 'b', 'c'], 'a');
    expect(nextWindow(s).activeWindowId).toBe('b');
    expect(nextWindow({ ...s, activeWindowId: 'c' }).activeWindowId).toBe('a');
    expect(prevWindow(s).activeWindowId).toBe('c');
  });

  it('selectWindowIndex activates by position, ignores out-of-range', () => {
    const s = session(['a', 'b', 'c'], 'a');
    expect(selectWindowIndex(s, 2).activeWindowId).toBe('c');
    expect(selectWindowIndex(s, 9).activeWindowId).toBe('a'); // unchanged
  });

  it('killWindow removes the active window and activates a neighbour', () => {
    const s = session(['a', 'b', 'c'], 'b');
    const k = killWindow(s);
    expect(k.windows.map((w) => w.id)).toEqual(['a', 'c']);
    expect(k.activeWindowId).toBe('c');
  });

  it('killWindow refuses to remove the last window', () => {
    const s = session(['a'], 'a');
    expect(killWindow(s)).toBe(s);
  });

  it('windowIndex finds the position', () => {
    expect(windowIndex(session(['a', 'b']), 'b')).toBe(1);
  });
});
