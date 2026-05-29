import { leaf } from './tree';
import type { SessionState, WindowState } from './types';

export function windowIndex(session: SessionState, id: string): number {
  return session.windows.findIndex((w) => w.id === id);
}

// Append a fresh single-pane window and make it active.
export function newWindow(session: SessionState, makeId: () => string): SessionState {
  const paneId = makeId();
  const winId = makeId();
  const win: WindowState = {
    id: winId, name: 'shell', root: leaf(paneId, { role: 'shell' }), activePaneId: paneId, zoomedPaneId: null,
  };
  return { ...session, windows: [...session.windows, win], activeWindowId: winId };
}

function activateAt(session: SessionState, index: number): SessionState {
  const w = session.windows[index];
  return w ? { ...session, activeWindowId: w.id } : session;
}

export function nextWindow(session: SessionState): SessionState {
  const i = windowIndex(session, session.activeWindowId);
  return activateAt(session, (i + 1) % session.windows.length);
}

export function prevWindow(session: SessionState): SessionState {
  const n = session.windows.length;
  const i = windowIndex(session, session.activeWindowId);
  return activateAt(session, (i - 1 + n) % n);
}

// Activate the window at a 0-based position; no-op if it doesn't exist.
export function selectWindowIndex(session: SessionState, index: number): SessionState {
  return activateAt(session, index);
}

// Remove the active window and activate a neighbour. Refuses (returns the same
// reference) when only one window remains.
export function killWindow(session: SessionState): SessionState {
  if (session.windows.length <= 1) return session;
  const i = windowIndex(session, session.activeWindowId);
  const windows = session.windows.filter((_, idx) => idx !== i);
  const activeWindowId = windows[Math.min(i, windows.length - 1)].id;
  return { ...session, windows, activeWindowId };
}
