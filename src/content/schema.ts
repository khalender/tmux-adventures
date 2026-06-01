import type { Objective } from '../engine/objective';
import type { PaneNode } from '../model/types';

// Which game mode a level runs in. Default 'panes' (Worlds 1–2). Arcade modes
// ('maze', 'flappy') swap in their own runtime + renderer and ignore the pane
// model — they carry a MazeSpec / FlappySpec instead of a layout.
export type LevelKind = 'panes' | 'maze' | 'flappy';

// A maze level: a rectangular ASCII grid. '#' = deadly wall, ' ' = floor,
// 'S' = start (ghost spawn), 'E' = exit. Walking into a wall sends you back to S.
export interface MazeSpec {
  grid: string[];
}

// A flappy level: a continuous ghost-flap run. All distances are in the engine's
// virtual play units (100 × 100); the renderer scales them to the screen.
export interface FlappySpec {
  gravity: number;      // downward acceleration, units/s²
  flapImpulse: number;  // upward velocity set on a flap (C-b ↑), units/s
  diveImpulse: number;  // extra downward velocity added on a dive (C-b ↓), units/s
  scrollStart: number;  // initial pillar scroll speed, units/s (start slow)
  scrollMax: number;    // speed cap, units/s
  rampPerSec: number;   // scroll speed added per second survived, units/s²
  gapStart: number;     // initial vertical gap height, units
  gapMin: number;       // smallest the gap shrinks to, units
  spawnEvery: number;   // units of distance traveled between pillar spawns
  goalDistance: number; // win once `distance` reaches this, units
}

export interface LevelDef {
  id: string;
  world: string;
  title: string;
  intro: string;
  kind?: LevelKind;              // default 'panes'
  enabledCommands: string[];     // Command.type values unlocked this level
  // Single-window levels use initialLayout + activePaneId; multi-window levels
  // (World 2+) use initialWindows. 'panes' levels need exactly one form;
  // 'maze'/'flappy' levels carry `maze`/`flappy` instead.
  initialLayout?: PaneNode;      // serialized pane tree (single window)
  activePaneId?: string;
  initialWindows?: { name: string; layout: PaneNode; activePaneId: string }[];
  maze?: MazeSpec;
  flappy?: FlappySpec;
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
