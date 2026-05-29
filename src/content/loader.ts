import { listLeaves } from '../model/tree';
import type { PaneNode } from '../model/types';
import type { LevelDef } from './schema';

const OBJECTIVE_TYPES = new Set(['visit-all', 'pane-count', 'reach-pane', 'zoom-pane', 'survive']);

function fail(msg: string): never { throw new Error(`invalid level: ${msg}`); }

export function validateLevel(raw: unknown): LevelDef {
  if (typeof raw !== 'object' || raw === null) fail('not an object');
  const o = raw as Record<string, unknown>;
  for (const field of ['id', 'world', 'title', 'intro', 'enabledCommands', 'initialLayout', 'activePaneId', 'systems', 'objective', 'promptMode', 'masteryMinCleanUses']) {
    if (!(field in o)) fail(`missing field "${field}"`);
  }
  const objective = o.objective as { type?: unknown };
  if (!objective || !OBJECTIVE_TYPES.has(String(objective.type))) fail(`unknown objective type "${String(objective?.type)}"`);

  if (typeof o.initialLayout !== 'object' || o.initialLayout === null) fail('initialLayout must be an object');
  const layout = o.initialLayout as PaneNode;
  const ids = new Set(listLeaves(layout).map((l) => l.id));
  if (!ids.has(String(o.activePaneId))) fail(`activePaneId "${String(o.activePaneId)}" not found in layout`);

  return o as unknown as LevelDef;
}
