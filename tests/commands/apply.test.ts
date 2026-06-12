import { describe, it, expect } from 'vitest';
import { applyCommand, type ApplyCtx } from '../../src/commands/apply';
import { leaf, listLeaves, findLeaf } from '../../src/model/tree';
import { activeWindow } from '../../src/model/types';
import type { SessionState } from '../../src/model/types';

const session = (): SessionState => ({
  windows: [{ id: 'w1', name: 'main', root: leaf('p1', { content: ['hello'] }), activePaneId: 'p1', zoomedPaneId: null }],
  activeWindowId: 'w1',
  copyBuffer: null,
});

let counter = 0;
const ctx = (): ApplyCtx => ({ viewport: { x: 0, y: 0, w: 800, h: 600 }, newId: () => `g${++counter}` });

describe('applyCommand', () => {
  it('split adds a pane and reports ok', () => {
    const r = applyCommand(session(), { type: 'split', arrange: 'lr' }, ctx());
    expect(r.ok).toBe(true);
    expect(listLeaves(activeWindow(r.session).root)).toHaveLength(2);
  });

  it('kill-pane on the last pane fails with a reason', () => {
    const r = applyCommand(session(), { type: 'kill-pane' }, ctx());
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/last pane/i);
  });

  it('yank copies active pane content into the buffer', () => {
    const r = applyCommand(session(), { type: 'yank' }, ctx());
    expect(r.ok).toBe(true);
    expect(r.session.copyBuffer).toBe('hello');
  });

  it('paste appends the buffer to the active pane; fails when empty', () => {
    const empty = applyCommand(session(), { type: 'paste' }, ctx());
    expect(empty.ok).toBe(false);
    const s = { ...session(), copyBuffer: 'world' };
    const r = applyCommand(s, { type: 'paste' }, ctx());
    expect(r.ok).toBe(true);
    expect(findLeaf(activeWindow(r.session).root, 'p1')?.content).toContain('world');
  });

  it('select-pane with no dir cycles, never errors', () => {
    const split = applyCommand(session(), { type: 'split', arrange: 'lr' }, ctx()).session;
    const r = applyCommand(split, { type: 'select-pane' }, ctx());
    expect(r.ok).toBe(true);
  });

  it('new-window appends a window and activates it', () => {
    const r = applyCommand(session(), { type: 'new-window' }, ctx());
    expect(r.ok).toBe(true);
    expect(r.session.windows).toHaveLength(2);
    expect(r.session.activeWindowId).toBe(r.session.windows[1].id);
  });

  it('next-window / select-window move the active window', () => {
    const two = applyCommand(session(), { type: 'new-window' }, ctx()).session; // active = window[1]
    expect(applyCommand(two, { type: 'select-window', index: 0 }, ctx()).session.activeWindowId).toBe('w1');
    expect(applyCommand(two, { type: 'next-window' }, ctx()).session.activeWindowId).toBe('w1'); // wraps from index 1
  });

  it('zoom toggles the active pane in and out (real tmux semantics)', () => {
    const split = applyCommand(session(), { type: 'split', arrange: 'lr' }, ctx()).session;
    const zoomed = applyCommand(split, { type: 'zoom' }, ctx());
    expect(zoomed.ok).toBe(true);
    expect(activeWindow(zoomed.session).zoomedPaneId).toBe(activeWindow(zoomed.session).activePaneId);
    const unzoomed = applyCommand(zoomed.session, { type: 'zoom' }, ctx());
    expect(activeWindow(unzoomed.session).zoomedPaneId).toBeNull();
  });

  it('selecting another pane exits zoom, like real tmux', () => {
    const split = applyCommand(session(), { type: 'split', arrange: 'lr' }, ctx()).session;
    const zoomed = applyCommand(split, { type: 'zoom' }, ctx()).session;
    const moved = applyCommand(zoomed, { type: 'select-pane' }, ctx());
    expect(activeWindow(moved.session).zoomedPaneId).toBeNull();
  });

  it('kill-window on the last window fails', () => {
    const r = applyCommand(session(), { type: 'kill-window' }, ctx());
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/last window/i);
  });
});
