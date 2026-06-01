import { listLeaves } from '../model/tree';
import { activeWindow, type PaneId, type SessionState } from '../model/types';

export type Objective =
  | { type: 'visit-all' }
  | { type: 'pane-count'; count: number }
  | { type: 'reach-pane'; targetPaneId: PaneId }
  | { type: 'zoom-pane'; targetPaneId: PaneId }
  | { type: 'survive'; seconds: number }
  | { type: 'window-count'; count: number }
  | { type: 'windows-at-most'; count: number }
  | { type: 'reach-window'; index: number }
  | { type: 'visit-windows' }
  // Arcade-mode goals. These are decided inside MazeRuntime / FlappyRuntime, not
  // by evaluateObjective — they exist here so levels can carry/describe a goal.
  | { type: 'reach-exit' }
  | { type: 'flappy-distance'; distance: number }
  | { type: 'clear-invaders' };

export interface ObjectiveProgress {
  visited: Set<PaneId>;
  visitedWindows: Set<string>;
  elapsed: number; // seconds since level start
}

export function evaluateObjective(obj: Objective, session: SessionState, prog: ObjectiveProgress): boolean {
  const win = activeWindow(session);
  switch (obj.type) {
    case 'visit-all': {
      const ids = listLeaves(win.root).map((l) => l.id);
      return ids.every((id) => prog.visited.has(id));
    }
    case 'pane-count':
      return listLeaves(win.root).length >= obj.count;
    case 'reach-pane':
      return win.activePaneId === obj.targetPaneId;
    case 'zoom-pane':
      return win.zoomedPaneId === obj.targetPaneId;
    case 'survive':
      return prog.elapsed >= obj.seconds;
    case 'window-count':
      return session.windows.length >= obj.count;
    case 'windows-at-most':
      return session.windows.length <= obj.count;
    case 'reach-window':
      return session.windows.findIndex((w) => w.id === session.activeWindowId) === obj.index;
    case 'visit-windows':
      return session.windows.every((w) => prog.visitedWindows.has(w.id));
    // Arcade goals are owned by their dedicated runtimes; never met via session.
    case 'reach-exit':
    case 'flappy-distance':
    case 'clear-invaders':
      return false;
  }
}
