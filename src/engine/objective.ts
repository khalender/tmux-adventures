import { listLeaves } from '../model/tree';
import { activeWindow, type PaneId, type SessionState } from '../model/types';

export type Objective =
  | { type: 'visit-all' }
  | { type: 'pane-count'; count: number }
  | { type: 'reach-pane'; targetPaneId: PaneId }
  | { type: 'zoom-pane'; targetPaneId: PaneId }
  | { type: 'survive'; seconds: number };

export interface ObjectiveProgress {
  visited: Set<PaneId>;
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
  }
}
