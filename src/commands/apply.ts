import { findLeaf } from '../model/tree';
import { leaf } from '../model/tree';
import { killPane, selectDirection, selectNext, splitPane, toggleZoom, type Direction } from '../model/transforms';
import { activeWindow, type Rect, type SessionState, type WindowState } from '../model/types';

export type Command =
  | { type: 'select-pane'; dir?: Direction }
  | { type: 'split'; arrange: 'lr' | 'tb' }
  | { type: 'zoom' }
  | { type: 'kill-pane' }
  | { type: 'yank' }
  | { type: 'paste' }
  | { type: 'enter-copy' }
  | { type: 'exit-copy' };

export interface ApplyCtx {
  viewport: Rect;
  newId: () => string;
}

export interface CommandResult {
  session: SessionState;
  ok: boolean;
  error?: string;
}

function withWindow(session: SessionState, win: WindowState): SessionState {
  return { ...session, windows: session.windows.map((w) => (w.id === win.id ? win : w)) };
}

export function applyCommand(session: SessionState, cmd: Command, ctx: ApplyCtx): CommandResult {
  const win = activeWindow(session);
  switch (cmd.type) {
    case 'select-pane': {
      const next = cmd.dir ? selectDirection(win, cmd.dir, ctx.viewport) : selectNext(win);
      return { session: withWindow(session, next), ok: true };
    }
    case 'split': {
      const next = splitPane(win, win.activePaneId, cmd.arrange, leaf(ctx.newId(), { role: 'shell' }));
      return { session: withWindow(session, next), ok: true };
    }
    case 'zoom':
      return { session: withWindow(session, toggleZoom(win)), ok: true };
    case 'kill-pane': {
      const next = killPane(win, win.activePaneId);
      if (next === win) return { session, ok: false, error: 'cannot kill the last pane' };
      return { session: withWindow(session, next), ok: true };
    }
    case 'yank': {
      const pane = findLeaf(win.root, win.activePaneId);
      return { session: { ...session, copyBuffer: (pane?.content ?? []).join('\n') }, ok: true };
    }
    case 'paste': {
      if (!session.copyBuffer) return { session, ok: false, error: 'copy buffer is empty' };
      const buffer = session.copyBuffer;
      const next: WindowState = {
        ...win,
        root: mapLeaf(win.root, win.activePaneId, (l) => ({ ...l, content: [...l.content, buffer] })),
      };
      return { session: withWindow(session, next), ok: true };
    }
    case 'enter-copy':
    case 'exit-copy':
      // Mode is tracked by the input machine; no model change in v1.
      return { session, ok: true };
  }
}

function mapLeaf(
  node: import('../model/types').PaneNode,
  id: string,
  fn: (l: import('../model/types').LeafPane) => import('../model/types').LeafPane,
): import('../model/types').PaneNode {
  if (node.type === 'leaf') return node.id === id ? fn(node) : node;
  return { ...node, a: mapLeaf(node.a, id, fn), b: mapLeaf(node.b, id, fn) };
}
