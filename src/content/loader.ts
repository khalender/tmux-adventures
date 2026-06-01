import { listLeaves } from '../model/tree';
import type { PaneNode } from '../model/types';
import type { LevelDef } from './schema';

const OBJECTIVE_TYPES = new Set([
  'visit-all', 'pane-count', 'reach-pane', 'zoom-pane', 'survive',
  'window-count', 'windows-at-most', 'reach-window', 'visit-windows',
  'reach-exit', 'flappy-distance', 'clear-invaders',
]);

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
    o.initialWindows.forEach((w, i) => {
      const win = w as Record<string, unknown>;
      if (typeof win.name !== 'string') fail(`initialWindows[${i}].name must be a string`);
      checkLayout(win.layout, win.activePaneId, `initialWindows[${i}].layout`);
    });
  } else {
    checkLayout(o.initialLayout, o.activePaneId, 'initialLayout');
  }

  return o as unknown as LevelDef;
}
