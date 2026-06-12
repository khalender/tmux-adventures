import { listLeaves } from '../model/tree';
import type { PaneNode } from '../model/types';
import type { LevelDef } from './schema';

const OBJECTIVE_TYPES = new Set([
  'visit-all', 'pane-count', 'reach-pane', 'zoom-pane', 'survive',
  'window-count', 'windows-at-most', 'reach-window', 'visit-windows',
  'reach-exit', 'flappy-distance', 'clear-invaders', 'harvest-all',
]);

const FRUIT_KINDS = new Set(['apple', 'pear', 'banana']);
const INSECT_KINDS = new Set(['bee', 'cockroach', 'fly']);

function fail(msg: string): never { throw new Error(`invalid level: ${msg}`); }

// Asserts `activePaneId` names a leaf in `layout`.
function checkLayout(layout: unknown, activePaneId: unknown, where: string): void {
  if (typeof layout !== 'object' || layout === null) fail(`${where} must be an object`);
  const ids = new Set(listLeaves(layout as PaneNode).map((l) => l.id));
  if (!ids.has(String(activePaneId))) fail(`activePaneId "${String(activePaneId)}" not found in ${where}`);
}

export function validateLevel(raw: unknown): LevelDef {
  if (typeof raw !== 'object' || raw === null) fail('not an object');
  const o = raw as Record<string, unknown>;
  for (const field of ['id', 'world', 'title', 'intro', 'enabledCommands', 'systems', 'objective', 'promptMode', 'masteryMinCleanUses']) {
    if (!(field in o)) fail(`missing field "${field}"`);
  }
  const objective = o.objective as { type?: unknown };
  if (!objective || !OBJECTIVE_TYPES.has(String(objective.type))) fail(`unknown objective type "${String(objective?.type)}"`);

  // Arcade kinds carry their own spec instead of a pane layout.
  const kind = (o.kind as string | undefined) ?? 'panes';
  if (kind === 'maze') {
    const m = o.maze as { grid?: unknown } | undefined;
    if (!m || !Array.isArray(m.grid) || m.grid.length === 0 || !m.grid.every((r) => typeof r === 'string')) {
      fail('maze level must have a non-empty string[] `maze.grid`');
    }
    const grid = m.grid as string[];
    const joined = grid.join('');
    if ((joined.match(/S/g) ?? []).length !== 1) fail('maze.grid must contain exactly one start "S"');
    if ((joined.match(/E/g) ?? []).length !== 1) fail('maze.grid must contain exactly one exit "E"');
    return o as unknown as LevelDef;
  }
  if (kind === 'flappy') {
    const f = o.flappy as Record<string, unknown> | undefined;
    if (!f) fail('flappy level must have a `flappy` spec');
    for (const k of ['gravity', 'flapImpulse', 'diveImpulse', 'scrollStart', 'scrollMax', 'rampPerSec', 'gapStart', 'gapMin', 'spawnEvery', 'goalDistance']) {
      if (typeof f[k] !== 'number') fail(`flappy.${k} must be a number`);
    }
    return o as unknown as LevelDef;
  }
  if (kind === 'invaders') {
    const iv = o.invaders as Record<string, unknown> | undefined;
    if (!iv) fail('invaders level must have an `invaders` spec');
    if (typeof iv.lanes !== 'number' || iv.lanes < 1) fail('invaders.lanes must be a positive number');
    if (typeof iv.startLane !== 'number') fail('invaders.startLane must be a number');
    if (!Array.isArray(iv.formation) || iv.formation.length === 0 || !iv.formation.every((r) => typeof r === 'string')) {
      fail('invaders.formation must be a non-empty string[]');
    }
    if (!Array.isArray(iv.weapons) || iv.weapons.length === 0) fail('invaders.weapons must be a non-empty array');
    const ok = new Set(['dispersed', 'parallel', 'single']);
    if (!(iv.weapons as unknown[]).every((w) => ok.has(String(w)))) fail('invaders.weapons must be dispersed|parallel|single');
    if (typeof iv.descendEvery !== 'number') fail('invaders.descendEvery must be a number');
    if (typeof iv.enemyFire !== 'boolean') fail('invaders.enemyFire must be a boolean');
    if ((iv.formation as string[]).join('').replace(/[.\sxoA]/g, '') !== '') fail('invaders.formation may only contain . x o A and spaces');
    return o as unknown as LevelDef;
  }

  // Exactly one window form: initialWindows (multi) or initialLayout+activePaneId (single).
  if (Array.isArray(o.initialWindows)) {
    if ('initialLayout' in o) fail('provide either initialWindows or initialLayout, not both');
    if (o.initialWindows.length === 0) fail('initialWindows must not be empty');
    const seen = new Set<string>();
    o.initialWindows.forEach((w, i) => {
      const win = w as Record<string, unknown>;
      if (typeof win.name !== 'string') fail(`initialWindows[${i}].name must be a string`);
      checkLayout(win.layout, win.activePaneId, `initialWindows[${i}].layout`);
      // Pane ids must be unique across the whole session, not just per window.
      for (const l of listLeaves(win.layout as PaneNode)) {
        if (seen.has(l.id)) fail(`duplicate pane id "${l.id}" across windows`);
        seen.add(l.id);
      }
    });
  } else {
    checkLayout(o.initialLayout, o.activePaneId, 'initialLayout');
  }

  checkOrchard(o);

  return o as unknown as LevelDef;
}

// Validates `systems.orchard` (World 6): every referenced pane id must exist
// in the initial layout(s) and hold at most one entity, kinds must be known,
// the Joker must start on an empty pane, and `maxInsects` must leave room
// above the starting insect count. Levels with the 'harvest-all' objective
// must carry an orchard system, and its `prune` variant needs kill-window.
function checkOrchard(o: Record<string, unknown>): void {
  const systems = o.systems as Record<string, unknown>;
  const orchard = systems?.orchard as Record<string, unknown> | undefined;
  const objective = o.objective as { type?: unknown; prune?: unknown };
  if (!orchard) {
    if (String(objective?.type) === 'harvest-all') fail('harvest-all objective requires systems.orchard');
    return;
  }
  const roots: PaneNode[] = Array.isArray(o.initialWindows)
    ? (o.initialWindows as { layout: PaneNode }[]).map((w) => w.layout)
    : [o.initialLayout as PaneNode];
  const ids = new Set(roots.flatMap((r) => listLeaves(r).map((l) => l.id)));
  const occupied = new Set<string>();
  const claim = (paneId: string, what: string): void => {
    if (!ids.has(paneId)) fail(`orchard ${what} pane "${paneId}" not found in any window`);
    if (occupied.has(paneId)) fail(`orchard pane "${paneId}" holds more than one entity`);
    occupied.add(paneId);
  };

  if (!Array.isArray(orchard.fruits) || orchard.fruits.length === 0) fail('orchard.fruits must be a non-empty array');
  for (const f of orchard.fruits as { paneId?: unknown; kind?: unknown }[]) {
    claim(String(f.paneId), 'fruit');
    if (!FRUIT_KINDS.has(String(f.kind))) fail(`unknown fruit kind "${String(f.kind)}"`);
  }
  if (!Array.isArray(orchard.insects)) fail('orchard.insects must be an array');
  for (const p of orchard.insects as { paneId?: unknown; kind?: unknown }[]) {
    claim(String(p.paneId), 'insect');
    if (p.kind !== undefined && !INSECT_KINDS.has(String(p.kind))) fail(`unknown insect kind "${String(p.kind)}"`);
  }
  const joker = orchard.joker as { startPaneId?: unknown; jumpEveryMs?: unknown; seedsEveryMs?: unknown } | undefined;
  if (joker) {
    if (!ids.has(String(joker.startPaneId))) fail(`orchard.joker pane "${String(joker.startPaneId)}" not found in any window`);
    if (occupied.has(String(joker.startPaneId))) fail('the Joker must start on an empty pane');
    if (typeof joker.jumpEveryMs !== 'number' || joker.jumpEveryMs <= 0) fail('orchard.joker.jumpEveryMs must be a positive number');
    if (typeof joker.seedsEveryMs !== 'number' || joker.seedsEveryMs <= 0) fail('orchard.joker.seedsEveryMs must be a positive number');
  }
  if (typeof orchard.maxInsects !== 'number' || orchard.maxInsects <= (orchard.insects as unknown[]).length) {
    fail('orchard.maxInsects must exceed the number of initial insects');
  }
  if (String(objective?.type) === 'harvest-all' && objective?.prune === true) {
    if (!(o.enabledCommands as unknown[]).includes('kill-window')) fail('harvest-all with prune requires the kill-window command');
  }
}
