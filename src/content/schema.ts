import type { Objective } from '../engine/objective';
import type { PaneNode } from '../model/types';

export interface LevelDef {
  id: string;
  world: string;
  title: string;
  intro: string;
  enabledCommands: string[];     // Command.type values unlocked this level
  initialLayout: PaneNode;       // serialized pane tree
  activePaneId: string;
  systems: {
    timer?: number;              // seconds; omit for none
    enemy?: { startPaneId: string; cadenceMs: number };
    decay?: { paneIds: string[]; seconds: number };
  };
  objective: Objective;
  promptMode: 'always' | 'fade-on-success';
  masteryMinCleanUses: number;
  conceal?: boolean;             // hide pane titles until a pane is zoomed (forces inspect-by-zoom)
}
