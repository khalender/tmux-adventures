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
  // World 6 — clear the orchard: every fruit harvested (or lost), every insect
  // dead, and the Joker (if any) dead. With `prune: true` the session must
  // also be pruned down to exactly one window — the world's full win rule;
  // level 6-1 omits it because kill-window isn't taught yet. Orchard state is
  // tracked by OrchardSystem and mirrored into ObjectiveProgress.
  | { type: 'harvest-all'; prune?: boolean }
  // Arcade-mode goals. These are decided inside MazeRuntime / FlappyRuntime, not
  // by evaluateObjective — they exist here so levels can carry/describe a goal.
  | { type: 'reach-exit' }
  | { type: 'flappy-distance'; distance: number }
  | { type: 'clear-invaders' };

export interface ObjectiveProgress {
  visited: Set<PaneId>;
  visitedWindows: Set<string>;
  elapsed: number; // seconds since level start
  // Mirror of OrchardSystem.clear(), set by LevelRuntime on orchard levels:
  // true once no fruit/insect remains and the Joker (if any) is dead.
  orchardClear?: boolean;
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
    case 'harvest-all':
      // Loader guarantees levels with this objective carry systems.orchard.
      return (prog.orchardClear ?? false) && (!obj.prune || session.windows.length === 1);
    // Arcade goals are owned by their dedicated runtimes; never met via session.
    case 'reach-exit':
    case 'flappy-distance':
    case 'clear-invaders':
      return false;
  }
}
