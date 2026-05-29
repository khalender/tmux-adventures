import { listLeaves } from '../model/tree';
import type { PaneNode } from '../model/types';
import type { LevelDef } from './schema';

const OBJECTIVE_TYPES = new Set([
  'visit-all', 'pane-count', 'reach-pane', 'zoom-pane', 'survive',
  'window-count', 'windows-at-most', 'reach-window', 'visit-windows',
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
