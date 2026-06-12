import type { Objective } from '../engine/objective';
import type { PaneNode } from '../model/types';

// Which game mode a level runs in. Default 'panes' (Worlds 1–2). Arcade modes
// ('maze', 'flappy', 'invaders') swap in their own runtime + renderer and ignore
// the pane model — they carry a MazeSpec / FlappySpec / InvadersSpec instead.
export type LevelKind = 'panes' | 'maze' | 'flappy' | 'invaders';

export type InvaderWeapon = 'dispersed' | 'parallel' | 'single';

// A space-invaders level (World 5). The ship moves between `lanes` bottom panes
// (C-b ←/→), fires with Space, switches to the weapon menu with C-b n / back
// with C-b p, and equips a highlighted weapon with C-b z.
export interface InvadersSpec {
  lanes: number;          // number of bottom lanes/panes the ship moves between
  startLane: number;      // ship's starting lane (0-based)
  // Invader formation, one string per row. Chars: '.'/' ' empty, 'x' grunt,
  // 'o' tough (2 hp), 'A' boss/alien (only the 'single' weapon can hurt it).
  formation: string[];
  weapons: InvaderWeapon[]; // weapons available in the menu, in display order
  descendEvery: number;   // ms for invaders to descend one row; 0 = no descent
  enemyFire: boolean;     // do invaders shoot back (World 5 level 3)
  enemyFireEvery?: number; // ms between enemy shots (default 1600)
  // Sprite selection — switch ships/enemies per chapter. Indices into the
  // space-invaders ship/enemy sprite pools (see src/assets/space-invaders/).
  ship?: number;          // player ship sprite (default 0)
  grunt?: number;         // 'x' enemy sprite (default 0)
  tough?: number;         // 'o' enemy sprite (default 1)
  boss?: number;          // 'A' enemy sprite; omitted → the alien boss sprite
}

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

// Orchard infestation system (World 6). Fruits (good) and insects (bad) occupy
// regular panes across the session's windows. Zoom a fruit pane (C-b z) to
// harvest it; kill an insect pane (C-b x) to exterminate it — killing a fruit
// pane destroys the fruit at minus its value. A window can only be pruned
// (C-b &) once it holds no fruit and no insect. The mobile Joker hops between
// panes seeding insects; he dodges kill-pane, and dies only when the empty
// window he's standing in is pruned.
export type FruitKind = 'apple' | 'pear' | 'banana';
export type InsectKind = 'bee' | 'cockroach' | 'fly';

export interface OrchardSpec {
  fruits: { paneId: string; kind: FruitKind }[];    // fruit panes at level start
  insects: { paneId: string; kind?: InsectKind }[]; // insect panes at level start
  // The Joker hops to a random pane every jumpEveryMs and seeds one insect into
  // an empty pane of his current window every seedsEveryMs (none empty → none).
  joker?: { startPaneId: string; jumpEveryMs: number; seedsEveryMs: number };
  maxInsects: number; // lose when this many insects are alive at once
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
  invaders?: InvadersSpec;
  systems: {
    timer?: number;              // seconds; omit for none
    enemy?: { startPaneId: string; cadenceMs: number };
    decay?: { paneIds: string[]; seconds: number };
    orchard?: OrchardSpec;
  };
  objective: Objective;
  promptMode: 'always' | 'fade-on-success';
  masteryMinCleanUses: number;
  conceal?: boolean;             // hide pane titles until a pane is zoomed (forces inspect-by-zoom)
}
