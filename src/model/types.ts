export type PaneId = string;

export interface Rect { x: number; y: number; w: number; h: number; }

export interface LeafPane {
  type: 'leaf';
  id: PaneId;
  title: string;
  role: string;        // 'editor' | 'server' | 'tests' | ...
  content: string[];   // text lines shown in the pane
}

export interface SplitNode {
  type: 'split';
  arrange: 'lr' | 'tb'; // 'lr' = left/right (Ctrl-b %), 'tb' = top/bottom (Ctrl-b ")
  ratio: number;        // fraction of space given to child `a` (0..1)
  a: PaneNode;
  b: PaneNode;
}

export type PaneNode = LeafPane | SplitNode;

export interface WindowState {
  id: string;
  name: string;
  root: PaneNode;
  activePaneId: PaneId;
  zoomedPaneId: PaneId | null;
}

export interface SessionState {
  windows: WindowState[];
  activeWindowId: string;
  copyBuffer: string | null;
}

export function activeWindow(session: SessionState): WindowState {
  const w = session.windows.find((win) => win.id === session.activeWindowId);
  if (!w) throw new Error(`no active window: ${session.activeWindowId}`);
  return w;
}
