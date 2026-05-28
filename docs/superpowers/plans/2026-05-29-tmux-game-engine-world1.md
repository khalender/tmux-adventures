# tmux Tutorial Game — Engine + World 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the full reusable tmux-game engine plus one polished World 1 ("The Pane Yards", ~6 levels teaching pane navigation & splits), as a static client-side app.

**Architecture:** Model-driven, three-layer, one-directional data flow: `keydown → input (chord state machine) → Command → model (tmux tree) → render (PixiJS playfield + D3 minimap)`. Engine systems (timer, combo, enemy, decay, level) tick on a game clock and read/write engine state, never rendering. All tmux logic is pure TypeScript, unit-tested headless. Content is JSON validated by a loader.

**Tech Stack:** Vite + TypeScript, PixiJS v8 (playfield), D3 v7 (minimap), Vitest (tests), localStorage (persistence). No backend.

---

## File Structure

```
tmux-game/
├─ index.html                      # mount points + script entry
├─ package.json  tsconfig.json  vite.config.ts
├─ src/
│  ├─ model/
│  │  ├─ types.ts                  # Rect, PaneId, PaneNode, WindowState, SessionState
│  │  ├─ tree.ts                   # leaf(), listLeaves(), findLeaf()
│  │  ├─ layout.ts                 # layout(window, rect) -> Map<PaneId, Rect>
│  │  └─ transforms.ts             # splitPane, killPane, selectNext, selectDirection, toggleZoom
│  ├─ commands/
│  │  └─ apply.ts                  # Command union + applyCommand(session, cmd, ctx)
│  ├─ input/
│  │  ├─ keys.ts                   # normalizeKey(KeyboardEvent) -> KeyToken
│  │  ├─ keymap.ts                 # Binding, defaultKeymap, matchBinding
│  │  ├─ machine.ts                # InputMachine (prefix state machine, copy sub-mode)
│  │  └─ browserAdapter.ts         # attach keydown listener -> machine (DOM, manual-tested)
│  ├─ engine/
│  │  ├─ combo.ts  timer.ts  adjacency.ts  enemy.ts  decay.ts
│  │  ├─ objective.ts              # Objective union + evaluate()
│  │  └─ levelRuntime.ts           # orchestrates systems + objective -> status
│  ├─ content/
│  │  ├─ schema.ts                 # LevelDef interface + types
│  │  ├─ loader.ts                 # validateLevel(json) -> LevelDef (throws)
│  │  └─ worlds/world-01-panes.json
│  ├─ persistence/
│  │  └─ scoreStore.ts             # ScoreStore interface + LocalScoreStore
│  ├─ theme/catppuccin.ts          # Mocha palette constants
│  ├─ render/
│  │  ├─ pixi/app.ts               # PixiApp bootstrap
│  │  ├─ pixi/playfield.ts         # draw panes, hero, enemy, decay overlays
│  │  ├─ pixi/hud.ts               # timer, combo, objective, prefix-armed, capturing badge
│  │  └─ d3/minimap.ts             # pane-tree minimap + transitions
│  ├─ ui/screens.ts                # focus gate, intro card, end-of-level report, level select
│  └─ main.ts                      # wires everything together
└─ tests/
   ├─ model/{tree,layout,transforms}.test.ts
   ├─ commands/apply.test.ts
   ├─ input/machine.test.ts
   ├─ engine/{combo,timer,adjacency,enemy,decay,objective}.test.ts
   ├─ content/loader.test.ts
   └─ persistence/scoreStore.test.ts
```

**Conventions:** Model transforms are **pure** (return new state, never mutate). Rendering reads state, never writes. `split-h` (`Ctrl-b %`) produces a left/right split (`arrange:'lr'`); `split-v` (`Ctrl-b "`) produces a top/bottom split (`arrange:'tb'`) — matching tmux's `-h`/`-v` semantics.

---

## Phase 0 — Project scaffold

### Task 1: Scaffold Vite + TypeScript + Vitest

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `tests/smoke.test.ts`

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "tmux-game",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "d3": "^7.9.0",
    "pixi.js": "^8.6.0"
  },
  "devDependencies": {
    "@types/d3": "^7.4.3",
    "typescript": "^5.6.0",
    "vite": "^6.0.0",
    "vitest": "^2.1.0"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "resolveJsonModule": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "types": ["vitest/globals"],
    "lib": ["ES2022", "DOM", "DOM.Iterable"]
  },
  "include": ["src", "tests"]
}
```

- [ ] **Step 3: Create `vite.config.ts`**

```ts
import { defineConfig } from 'vite';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
  },
});
```

- [ ] **Step 4: Create `index.html`**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>tmux: The Pane Yards</title>
    <style>html,body{margin:0;height:100%;background:#1e1e2e;overflow:hidden}</style>
  </head>
  <body>
    <div id="game"></div>
    <div id="ui"></div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 5: Write smoke test `tests/smoke.test.ts`**

```ts
import { describe, it, expect } from 'vitest';

describe('toolchain', () => {
  it('runs vitest', () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 6: Install and run**

Run: `npm install && npm test`
Expected: 1 passing test.

- [ ] **Step 7: Commit**

```bash
git add package.json tsconfig.json vite.config.ts index.html tests/smoke.test.ts package-lock.json
git commit -m "chore: scaffold Vite + TypeScript + Vitest"
```

---

## Phase 1 — Model (pure tmux tree)

### Task 2: Model types

**Files:**
- Create: `src/model/types.ts`

- [ ] **Step 1: Write `src/model/types.ts`** (no test — type-only module verified by consumers)

```ts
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
```

- [ ] **Step 2: Commit**

```bash
git add src/model/types.ts
git commit -m "feat(model): tmux state types"
```

### Task 3: Tree helpers

**Files:**
- Create: `src/model/tree.ts`
- Test: `tests/model/tree.test.ts`

- [ ] **Step 1: Write the failing test `tests/model/tree.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { leaf, listLeaves, findLeaf } from '../../src/model/tree';
import type { SplitNode } from '../../src/model/types';

describe('tree helpers', () => {
  it('leaf() builds a leaf with defaults', () => {
    const p = leaf('p1', { title: 'editor', role: 'editor' });
    expect(p).toEqual({ type: 'leaf', id: 'p1', title: 'editor', role: 'editor', content: [] });
  });

  it('listLeaves returns leaves left-to-right (in order)', () => {
    const root: SplitNode = {
      type: 'split', arrange: 'lr', ratio: 0.5,
      a: leaf('p1'),
      b: { type: 'split', arrange: 'tb', ratio: 0.5, a: leaf('p2'), b: leaf('p3') },
    };
    expect(listLeaves(root).map((l) => l.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('findLeaf locates a nested leaf, null if missing', () => {
    const root: SplitNode = { type: 'split', arrange: 'lr', ratio: 0.5, a: leaf('p1'), b: leaf('p2') };
    expect(findLeaf(root, 'p2')?.id).toBe('p2');
    expect(findLeaf(root, 'nope')).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/model/tree.test.ts`
Expected: FAIL — cannot find module `tree`.

- [ ] **Step 3: Write `src/model/tree.ts`**

```ts
import type { LeafPane, PaneId, PaneNode } from './types';

export function leaf(
  id: PaneId,
  opts: { title?: string; role?: string; content?: string[] } = {},
): LeafPane {
  return {
    type: 'leaf',
    id,
    title: opts.title ?? id,
    role: opts.role ?? 'shell',
    content: opts.content ?? [],
  };
}

export function listLeaves(node: PaneNode): LeafPane[] {
  if (node.type === 'leaf') return [node];
  return [...listLeaves(node.a), ...listLeaves(node.b)];
}

export function findLeaf(node: PaneNode, id: PaneId): LeafPane | null {
  if (node.type === 'leaf') return node.id === id ? node : null;
  return findLeaf(node.a, id) ?? findLeaf(node.b, id);
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/model/tree.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/model/tree.ts tests/model/tree.test.ts
git commit -m "feat(model): tree helpers (leaf, listLeaves, findLeaf)"
```

### Task 4: Layout function

**Files:**
- Create: `src/model/layout.ts`
- Test: `tests/model/layout.test.ts`

- [ ] **Step 1: Write the failing test `tests/model/layout.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { layout } from '../../src/model/layout';
import { leaf } from '../../src/model/tree';
import type { WindowState } from '../../src/model/types';

const win = (over: Partial<WindowState> = {}): WindowState => ({
  id: 'w1', name: 'main', root: leaf('p1'), activePaneId: 'p1', zoomedPaneId: null, ...over,
});

describe('layout', () => {
  it('single pane fills the viewport', () => {
    const m = layout(win(), { x: 0, y: 0, w: 800, h: 600 });
    expect(m.get('p1')).toEqual({ x: 0, y: 0, w: 800, h: 600 });
  });

  it('lr split divides width by ratio', () => {
    const w = win({ root: { type: 'split', arrange: 'lr', ratio: 0.5, a: leaf('p1'), b: leaf('p2') } });
    const m = layout(w, { x: 0, y: 0, w: 800, h: 600 });
    expect(m.get('p1')).toEqual({ x: 0, y: 0, w: 400, h: 600 });
    expect(m.get('p2')).toEqual({ x: 400, y: 0, w: 400, h: 600 });
  });

  it('tb split divides height by ratio', () => {
    const w = win({ root: { type: 'split', arrange: 'tb', ratio: 0.5, a: leaf('p1'), b: leaf('p2') } });
    const m = layout(w, { x: 0, y: 0, w: 800, h: 600 });
    expect(m.get('p1')).toEqual({ x: 0, y: 0, w: 800, h: 300 });
    expect(m.get('p2')).toEqual({ x: 0, y: 300, w: 800, h: 300 });
  });

  it('zoomed pane fills the viewport alone', () => {
    const w = win({
      root: { type: 'split', arrange: 'lr', ratio: 0.5, a: leaf('p1'), b: leaf('p2') },
      zoomedPaneId: 'p2',
    });
    const m = layout(w, { x: 0, y: 0, w: 800, h: 600 });
    expect([...m.keys()]).toEqual(['p2']);
    expect(m.get('p2')).toEqual({ x: 0, y: 0, w: 800, h: 600 });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/model/layout.test.ts`
Expected: FAIL — cannot find module `layout`.

- [ ] **Step 3: Write `src/model/layout.ts`**

```ts
import type { PaneId, PaneNode, Rect, WindowState } from './types';

export function layout(win: WindowState, rect: Rect): Map<PaneId, Rect> {
  const out = new Map<PaneId, Rect>();
  if (win.zoomedPaneId) {
    out.set(win.zoomedPaneId, { ...rect });
    return out;
  }
  walk(win.root, rect, out);
  return out;
}

function walk(node: PaneNode, r: Rect, out: Map<PaneId, Rect>): void {
  if (node.type === 'leaf') {
    out.set(node.id, { ...r });
    return;
  }
  if (node.arrange === 'lr') {
    const wA = Math.round(r.w * node.ratio);
    walk(node.a, { x: r.x, y: r.y, w: wA, h: r.h }, out);
    walk(node.b, { x: r.x + wA, y: r.y, w: r.w - wA, h: r.h }, out);
  } else {
    const hA = Math.round(r.h * node.ratio);
    walk(node.a, { x: r.x, y: r.y, w: r.w, h: hA }, out);
    walk(node.b, { x: r.x, y: r.y + hA, w: r.w, h: r.h - hA }, out);
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/model/layout.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/model/layout.ts tests/model/layout.test.ts
git commit -m "feat(model): layout() computes pane rectangles"
```

### Task 5: Tree transforms

**Files:**
- Create: `src/model/transforms.ts`
- Test: `tests/model/transforms.test.ts`

- [ ] **Step 1: Write the failing test `tests/model/transforms.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { leaf, listLeaves } from '../../src/model/tree';
import { splitPane, killPane, selectNext, selectDirection, toggleZoom } from '../../src/model/transforms';
import type { WindowState } from '../../src/model/types';

const base = (): WindowState => ({
  id: 'w1', name: 'main', root: leaf('p1'), activePaneId: 'p1', zoomedPaneId: null,
});

describe('splitPane', () => {
  it('replaces a leaf with a split and activates the new pane', () => {
    const w = splitPane(base(), 'p1', 'lr', leaf('p2'));
    expect(listLeaves(w.root).map((l) => l.id)).toEqual(['p1', 'p2']);
    expect(w.activePaneId).toBe('p2');
    expect((w.root as any).arrange).toBe('lr');
  });
  it('does not mutate the input window', () => {
    const w0 = base();
    splitPane(w0, 'p1', 'tb', leaf('p2'));
    expect(w0.root.type).toBe('leaf');
  });
});

describe('killPane', () => {
  it('removes a leaf and promotes its sibling', () => {
    let w = splitPane(base(), 'p1', 'lr', leaf('p2')); // p1 | p2, active p2
    w = killPane(w, 'p2');
    expect(listLeaves(w.root).map((l) => l.id)).toEqual(['p1']);
    expect(w.activePaneId).toBe('p1');
  });
  it('refuses to kill the last pane (returns unchanged)', () => {
    const w0 = base();
    const w = killPane(w0, 'p1');
    expect(listLeaves(w.root).map((l) => l.id)).toEqual(['p1']);
  });
});

describe('selectNext', () => {
  it('cycles active pane through leaves', () => {
    let w = splitPane(base(), 'p1', 'lr', leaf('p2')); // active p2
    w = { ...w, activePaneId: 'p1' };
    expect(selectNext(w).activePaneId).toBe('p2');
    expect(selectNext({ ...w, activePaneId: 'p2' }).activePaneId).toBe('p1'); // wraps
  });
});

describe('selectDirection', () => {
  it('moves active pane to the neighbor in the given direction', () => {
    const w = splitPane(base(), 'p1', 'lr', leaf('p2')); // p1 left, p2 right, active p2
    const rect = { x: 0, y: 0, w: 800, h: 600 };
    expect(selectDirection({ ...w, activePaneId: 'p2' }, 'left', rect).activePaneId).toBe('p1');
    expect(selectDirection({ ...w, activePaneId: 'p1' }, 'right', rect).activePaneId).toBe('p2');
  });
  it('stays put when no neighbor exists in that direction', () => {
    const w = splitPane(base(), 'p1', 'lr', leaf('p2'));
    const rect = { x: 0, y: 0, w: 800, h: 600 };
    expect(selectDirection({ ...w, activePaneId: 'p1' }, 'left', rect).activePaneId).toBe('p1');
  });
});

describe('toggleZoom', () => {
  it('zooms the active pane and unzooms on repeat', () => {
    const w = { ...base(), activePaneId: 'p1' };
    const z = toggleZoom(w);
    expect(z.zoomedPaneId).toBe('p1');
    expect(toggleZoom(z).zoomedPaneId).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/model/transforms.test.ts`
Expected: FAIL — cannot find module `transforms`.

- [ ] **Step 3: Write `src/model/transforms.ts`**

```ts
import { layout } from './layout';
import { listLeaves } from './tree';
import type { LeafPane, PaneId, PaneNode, Rect, WindowState } from './types';

function replaceLeaf(node: PaneNode, id: PaneId, make: (l: LeafPane) => PaneNode): PaneNode {
  if (node.type === 'leaf') return node.id === id ? make(node) : node;
  return { ...node, a: replaceLeaf(node.a, id, make), b: replaceLeaf(node.b, id, make) };
}

export function splitPane(
  win: WindowState, paneId: PaneId, arrange: 'lr' | 'tb', newLeaf: LeafPane,
): WindowState {
  const root = replaceLeaf(win.root, paneId, (old) => ({
    type: 'split', arrange, ratio: 0.5, a: old, b: newLeaf,
  }));
  return { ...win, root, activePaneId: newLeaf.id, zoomedPaneId: null };
}

// Returns the subtree with `id` removed; the special string 'remove' means
// "this node itself is the target" so the caller substitutes the sibling.
function removeLeaf(node: PaneNode, id: PaneId): PaneNode | 'remove' {
  if (node.type === 'leaf') return node.id === id ? 'remove' : node;
  const a = removeLeaf(node.a, id);
  if (a === 'remove') return node.b;
  const b = removeLeaf(node.b, id);
  if (b === 'remove') return node.a;
  return { ...node, a, b };
}

export function killPane(win: WindowState, paneId: PaneId): WindowState {
  if (listLeaves(win.root).length <= 1) return win; // never kill the last pane
  const result = removeLeaf(win.root, paneId);
  const root = result === 'remove' ? win.root : result;
  const stillActive = listLeaves(root).some((l) => l.id === win.activePaneId);
  const activePaneId = stillActive ? win.activePaneId : listLeaves(root)[0].id;
  const zoomedPaneId = win.zoomedPaneId === paneId ? null : win.zoomedPaneId;
  return { ...win, root, activePaneId, zoomedPaneId };
}

export function selectNext(win: WindowState): WindowState {
  const leaves = listLeaves(win.root);
  const i = leaves.findIndex((l) => l.id === win.activePaneId);
  const next = leaves[(i + 1) % leaves.length];
  return { ...win, activePaneId: next.id };
}

export type Direction = 'left' | 'right' | 'up' | 'down';

export function selectDirection(win: WindowState, dir: Direction, rect: Rect): WindowState {
  const rects = layout(win, rect);
  const active = rects.get(win.activePaneId);
  if (!active) return win;
  const ac = { x: active.x + active.w / 2, y: active.y + active.h / 2 };
  let best: { id: PaneId; dist: number } | null = null;
  for (const [id, r] of rects) {
    if (id === win.activePaneId) continue;
    const c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
    const inDir =
      (dir === 'left' && c.x < ac.x) || (dir === 'right' && c.x > ac.x) ||
      (dir === 'up' && c.y < ac.y) || (dir === 'down' && c.y > ac.y);
    if (!inDir) continue;
    const perpOverlap =
      dir === 'left' || dir === 'right'
        ? Math.min(active.y + active.h, r.y + r.h) - Math.max(active.y, r.y)
        : Math.min(active.x + active.w, r.x + r.w) - Math.max(active.x, r.x);
    if (perpOverlap <= 0) continue;
    const dist = Math.hypot(c.x - ac.x, c.y - ac.y);
    if (!best || dist < best.dist) best = { id, dist };
  }
  return best ? { ...win, activePaneId: best.id } : win;
}

export function toggleZoom(win: WindowState, paneId?: PaneId): WindowState {
  const target = paneId ?? win.activePaneId;
  return { ...win, zoomedPaneId: win.zoomedPaneId === target ? null : target };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/model/transforms.test.ts`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add src/model/transforms.ts tests/model/transforms.test.ts
git commit -m "feat(model): pure tree transforms (split, kill, select, zoom)"
```

---

## Phase 2 — Commands

### Task 6: Command union + applyCommand

**Files:**
- Create: `src/commands/apply.ts`
- Test: `tests/commands/apply.test.ts`

- [ ] **Step 1: Write the failing test `tests/commands/apply.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { applyCommand, type ApplyCtx } from '../../src/commands/apply';
import { leaf, listLeaves, findLeaf } from '../../src/model/tree';
import { activeWindow } from '../../src/model/types';
import type { SessionState } from '../../src/model/types';

const session = (): SessionState => ({
  windows: [{ id: 'w1', name: 'main', root: leaf('p1', { content: ['hello'] }), activePaneId: 'p1', zoomedPaneId: null }],
  activeWindowId: 'w1',
  copyBuffer: null,
});

let counter = 0;
const ctx = (): ApplyCtx => ({ viewport: { x: 0, y: 0, w: 800, h: 600 }, newId: () => `g${++counter}` });

describe('applyCommand', () => {
  it('split adds a pane and reports ok', () => {
    const r = applyCommand(session(), { type: 'split', arrange: 'lr' }, ctx());
    expect(r.ok).toBe(true);
    expect(listLeaves(activeWindow(r.session).root)).toHaveLength(2);
  });

  it('kill-pane on the last pane fails with a reason', () => {
    const r = applyCommand(session(), { type: 'kill-pane' }, ctx());
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/last pane/i);
  });

  it('yank copies active pane content into the buffer', () => {
    const r = applyCommand(session(), { type: 'yank' }, ctx());
    expect(r.ok).toBe(true);
    expect(r.session.copyBuffer).toBe('hello');
  });

  it('paste appends the buffer to the active pane; fails when empty', () => {
    const empty = applyCommand(session(), { type: 'paste' }, ctx());
    expect(empty.ok).toBe(false);
    const s = { ...session(), copyBuffer: 'world' };
    const r = applyCommand(s, { type: 'paste' }, ctx());
    expect(r.ok).toBe(true);
    expect(findLeaf(activeWindow(r.session).root, 'p1')?.content).toContain('world');
  });

  it('select-pane with no dir cycles, never errors', () => {
    const split = applyCommand(session(), { type: 'split', arrange: 'lr' }, ctx()).session;
    const r = applyCommand(split, { type: 'select-pane' }, ctx());
    expect(r.ok).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/commands/apply.test.ts`
Expected: FAIL — cannot find module `apply`.

- [ ] **Step 3: Write `src/commands/apply.ts`**

```ts
import { findLeaf } from '../model/tree';
import { leaf } from '../model/tree';
import { killPane, selectDirection, selectNext, splitPane, toggleZoom, type Direction } from '../model/transforms';
import { activeWindow, type Rect, type SessionState, type WindowState } from '../model/types';

export type Command =
  | { type: 'select-pane'; dir?: Direction }
  | { type: 'split'; arrange: 'lr' | 'tb' }
  | { type: 'zoom' }
  | { type: 'kill-pane' }
  | { type: 'yank' }
  | { type: 'paste' }
  | { type: 'enter-copy' }
  | { type: 'exit-copy' };

export interface ApplyCtx {
  viewport: Rect;
  newId: () => string;
}

export interface CommandResult {
  session: SessionState;
  ok: boolean;
  error?: string;
}

function withWindow(session: SessionState, win: WindowState): SessionState {
  return { ...session, windows: session.windows.map((w) => (w.id === win.id ? win : w)) };
}

export function applyCommand(session: SessionState, cmd: Command, ctx: ApplyCtx): CommandResult {
  const win = activeWindow(session);
  switch (cmd.type) {
    case 'select-pane': {
      const next = cmd.dir ? selectDirection(win, cmd.dir, ctx.viewport) : selectNext(win);
      return { session: withWindow(session, next), ok: true };
    }
    case 'split': {
      const next = splitPane(win, win.activePaneId, cmd.arrange, leaf(ctx.newId(), { role: 'shell' }));
      return { session: withWindow(session, next), ok: true };
    }
    case 'zoom':
      return { session: withWindow(session, toggleZoom(win)), ok: true };
    case 'kill-pane': {
      const next = killPane(win, win.activePaneId);
      if (next === win) return { session, ok: false, error: 'cannot kill the last pane' };
      return { session: withWindow(session, next), ok: true };
    }
    case 'yank': {
      const pane = findLeaf(win.root, win.activePaneId);
      return { session: { ...session, copyBuffer: (pane?.content ?? []).join('\n') }, ok: true };
    }
    case 'paste': {
      if (!session.copyBuffer) return { session, ok: false, error: 'copy buffer is empty' };
      const buffer = session.copyBuffer;
      const next: WindowState = {
        ...win,
        root: mapLeaf(win.root, win.activePaneId, (l) => ({ ...l, content: [...l.content, buffer] })),
      };
      return { session: withWindow(session, next), ok: true };
    }
    case 'enter-copy':
    case 'exit-copy':
      // Mode is tracked by the input machine; no model change in v1.
      return { session, ok: true };
  }
}

function mapLeaf(
  node: import('../model/types').PaneNode,
  id: string,
  fn: (l: import('../model/types').LeafPane) => import('../model/types').LeafPane,
): import('../model/types').PaneNode {
  if (node.type === 'leaf') return node.id === id ? fn(node) : node;
  return { ...node, a: mapLeaf(node.a, id, fn), b: mapLeaf(node.b, id, fn) };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/commands/apply.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/commands/apply.ts tests/commands/apply.test.ts
git commit -m "feat(commands): Command union + applyCommand dispatcher"
```

---

## Phase 3 — Input (chord state machine)

### Task 7: Key normalization + keymap

**Files:**
- Create: `src/input/keys.ts`, `src/input/keymap.ts`

- [ ] **Step 1: Write `src/input/keys.ts`** (DOM-thin; verified via machine tests using plain tokens)

```ts
export interface KeyToken {
  key: string;   // e.g. 'b', '%', '"', 'o', 'z', 'x', '[', 'ArrowLeft'
  ctrl: boolean;
}

export function normalizeKey(e: KeyboardEvent): KeyToken {
  return { key: e.key, ctrl: e.ctrlKey || e.metaKey };
}
```

- [ ] **Step 2: Write `src/input/keymap.ts`**

```ts
import type { Command } from '../commands/apply';

export type InputMode = 'normal' | 'copy';

export interface Binding {
  mode: InputMode;
  prefixed: boolean;   // requires the prefix to be armed first
  key: string;         // matched against KeyToken.key
  command: Command;
  world: string;       // which world unlocks this binding
}

export const defaultKeymap: Binding[] = [
  // World 1 — panes
  { mode: 'normal', prefixed: true, key: 'o', command: { type: 'select-pane' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'ArrowLeft', command: { type: 'select-pane', dir: 'left' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'ArrowRight', command: { type: 'select-pane', dir: 'right' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'ArrowUp', command: { type: 'select-pane', dir: 'up' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'ArrowDown', command: { type: 'select-pane', dir: 'down' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: '%', command: { type: 'split', arrange: 'lr' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: '"', command: { type: 'split', arrange: 'tb' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'z', command: { type: 'zoom' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'x', command: { type: 'kill-pane' }, world: 'panes' },
  // Copy mode — engine support only in v1 (World 3 content adds the levels)
  { mode: 'normal', prefixed: true, key: '[', command: { type: 'enter-copy' }, world: 'copy' },
  { mode: 'copy', prefixed: false, key: 'q', command: { type: 'exit-copy' }, world: 'copy' },
  { mode: 'copy', prefixed: false, key: 'Escape', command: { type: 'exit-copy' }, world: 'copy' },
];

export function matchBinding(
  keymap: Binding[], mode: InputMode, prefixArmed: boolean, key: string, enabled: Set<string>,
): Binding | undefined {
  return keymap.find(
    (b) => b.mode === mode && b.prefixed === prefixArmed && b.key === key && enabled.has(b.command.type === 'enter-copy' ? 'enter-copy' : key) === false
      ? false
      : b.mode === mode && b.prefixed === prefixArmed && b.key === key,
  );
}
```

> Note: `matchBinding` deliberately ignores per-level enabling here; level gating is applied by the machine (Task 8) via the `enabledCommands` set so the keymap stays a pure lookup table.

Replace the body of `matchBinding` with the simpler final version:

```ts
export function matchBinding(
  keymap: Binding[], mode: InputMode, prefixArmed: boolean, key: string,
): Binding | undefined {
  return keymap.find((b) => b.mode === mode && b.prefixed === prefixArmed && b.key === key);
}
```

- [ ] **Step 3: Commit**

```bash
git add src/input/keys.ts src/input/keymap.ts
git commit -m "feat(input): key tokens + tmux keymap table"
```

### Task 8: Input prefix state machine

**Files:**
- Create: `src/input/machine.ts`
- Test: `tests/input/machine.test.ts`

- [ ] **Step 1: Write the failing test `tests/input/machine.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { InputMachine } from '../../src/input/machine';
import { defaultKeymap } from '../../src/input/keymap';

const make = (enabled = new Set(['select-pane', 'split', 'zoom', 'kill-pane'])) =>
  new InputMachine(defaultKeymap, { prefix: { key: 'b', ctrl: true }, enabled });

describe('InputMachine', () => {
  it('arms on prefix, then emits the command on the action key', () => {
    const m = make();
    expect(m.handle({ key: 'b', ctrl: true })).toEqual({ kind: 'prefix-armed' });
    expect(m.handle({ key: '%', ctrl: false })).toEqual({ kind: 'command', command: { type: 'split', arrange: 'lr' } });
  });

  it('a bare action key without prefix is a forgot-prefix mistake', () => {
    const m = make();
    expect(m.handle({ key: '%', ctrl: false })).toEqual({ kind: 'mistake', reason: 'forgot-prefix' });
  });

  it('a wrong key after prefix is an unknown-key mistake and disarms', () => {
    const m = make();
    m.handle({ key: 'b', ctrl: true });
    const r = m.handle({ key: 'k', ctrl: false });
    expect(r.kind).toBe('mistake');
    expect((r as any).reason).toBe('unknown-key');
    // disarmed: next prefix re-arms
    expect(m.handle({ key: 'b', ctrl: true })).toEqual({ kind: 'prefix-armed' });
  });

  it('a command disabled for the current level reports not-yet', () => {
    const m = make(new Set(['select-pane'])); // split not enabled
    m.handle({ key: 'b', ctrl: true });
    const r = m.handle({ key: '%', ctrl: false });
    expect(r).toEqual({ kind: 'locked', command: { type: 'split', arrange: 'lr' } });
  });

  it('pressing prefix twice stays armed', () => {
    const m = make();
    m.handle({ key: 'b', ctrl: true });
    expect(m.handle({ key: 'b', ctrl: true })).toEqual({ kind: 'prefix-armed' });
  });

  it('timeout disarms and reports prefix-timeout', () => {
    const m = make();
    m.handle({ key: 'b', ctrl: true });
    expect(m.timeout()).toEqual({ kind: 'prefix-timeout' });
    expect(m.timeout()).toEqual({ kind: 'none' });
  });

  it('enter-copy switches to copy mode; q exits', () => {
    const m = new InputMachine(defaultKeymap, { prefix: { key: 'b', ctrl: true }, enabled: new Set(['enter-copy', 'exit-copy']) });
    m.handle({ key: 'b', ctrl: true });
    expect(m.handle({ key: '[', ctrl: false })).toEqual({ kind: 'command', command: { type: 'enter-copy' } });
    expect(m.mode).toBe('copy');
    expect(m.handle({ key: 'q', ctrl: false })).toEqual({ kind: 'command', command: { type: 'exit-copy' } });
    expect(m.mode).toBe('normal');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/input/machine.test.ts`
Expected: FAIL — cannot find module `machine`.

- [ ] **Step 3: Write `src/input/machine.ts`**

```ts
import type { Command } from '../commands/apply';
import type { KeyToken } from './keys';
import { matchBinding, type Binding, type InputMode } from './keymap';

export interface MachineOptions {
  prefix: { key: string; ctrl: boolean };
  enabled: Set<string>; // command.type values unlocked for the current level
}

export type InputResult =
  | { kind: 'none' }
  | { kind: 'prefix-armed' }
  | { kind: 'command'; command: Command }
  | { kind: 'mistake'; reason: 'forgot-prefix' | 'unknown-key' }
  | { kind: 'locked'; command: Command }
  | { kind: 'prefix-timeout' };

export class InputMachine {
  mode: InputMode = 'normal';
  private armed = false;

  constructor(private keymap: Binding[], private opts: MachineOptions) {}

  private isPrefix(t: KeyToken): boolean {
    return t.key === this.opts.prefix.key && t.ctrl === this.opts.prefix.ctrl;
  }

  handle(token: KeyToken): InputResult {
    // Copy mode bindings are non-prefixed.
    if (this.mode === 'copy') {
      const b = matchBinding(this.keymap, 'copy', false, token.key);
      if (b) return this.emit(b);
      return { kind: 'none' };
    }

    if (!this.armed) {
      if (this.isPrefix(token)) { this.armed = true; return { kind: 'prefix-armed' }; }
      // bare key that maps to a prefixed binding => forgot the prefix
      const wouldBe = matchBinding(this.keymap, 'normal', true, token.key);
      if (wouldBe) return { kind: 'mistake', reason: 'forgot-prefix' };
      return { kind: 'none' };
    }

    // armed
    if (this.isPrefix(token)) return { kind: 'prefix-armed' }; // stay armed
    this.armed = false;
    const b = matchBinding(this.keymap, 'normal', true, token.key);
    if (!b) return { kind: 'mistake', reason: 'unknown-key' };
    return this.emit(b);
  }

  private emit(b: Binding): InputResult {
    if (!this.opts.enabled.has(b.command.type)) return { kind: 'locked', command: b.command };
    if (b.command.type === 'enter-copy') this.mode = 'copy';
    if (b.command.type === 'exit-copy') this.mode = 'normal';
    return { kind: 'command', command: b.command };
  }

  timeout(): InputResult {
    if (this.armed) { this.armed = false; return { kind: 'prefix-timeout' }; }
    return { kind: 'none' };
  }

  get isArmed(): boolean { return this.armed; }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/input/machine.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add src/input/machine.ts tests/input/machine.test.ts
git commit -m "feat(input): prefix state machine with copy sub-mode + level gating"
```

### Task 9: Browser keydown adapter

**Files:**
- Create: `src/input/browserAdapter.ts` (DOM glue — verified manually in Phase 8)

- [ ] **Step 1: Write `src/input/browserAdapter.ts`**

```ts
import { normalizeKey } from './keys';
import type { InputMachine, InputResult } from './machine';

export interface AdapterHandle { detach: () => void; }

// Attaches a keydown listener that feeds the machine and resets a prefix
// timeout. Calls `onResult` for every keystroke outcome.
export function attachKeyboard(
  target: HTMLElement | Window,
  machine: InputMachine,
  onResult: (r: InputResult) => void,
  timeoutMs = 1500,
): AdapterHandle {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };

  const listener = (ev: Event) => {
    const e = ev as KeyboardEvent;
    // We own all key handling while focused: stop the browser from acting on chords.
    e.preventDefault();
    e.stopPropagation();
    clear();
    const result = machine.handle(normalizeKey(e));
    if (result.kind === 'prefix-armed') {
      timer = setTimeout(() => onResult(machine.timeout()), timeoutMs);
    }
    onResult(result);
  };

  target.addEventListener('keydown', listener as EventListener);
  return { detach: () => { clear(); target.removeEventListener('keydown', listener as EventListener); } };
}
```

- [ ] **Step 2: Commit**

```bash
git add src/input/browserAdapter.ts
git commit -m "feat(input): browser keydown adapter with prefix timeout"
```

---

## Phase 4 — Engine systems

### Task 10: Combo system

**Files:**
- Create: `src/engine/combo.ts`
- Test: `tests/engine/combo.test.ts`

- [ ] **Step 1: Write the failing test `tests/engine/combo.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { ComboSystem } from '../../src/engine/combo';

describe('ComboSystem', () => {
  it('raises multiplier and score on correct chords', () => {
    const c = new ComboSystem();
    c.onCorrect();
    c.onCorrect();
    expect(c.multiplier).toBe(3); // starts at 1, +1 each correct
    expect(c.best).toBe(3);
    expect(c.score).toBeGreaterThan(0);
  });

  it('resets multiplier to 1 on mistake but keeps best', () => {
    const c = new ComboSystem();
    c.onCorrect(); c.onCorrect();
    c.onMistake();
    expect(c.multiplier).toBe(1);
    expect(c.best).toBe(3);
  });

  it('computes accuracy', () => {
    const c = new ComboSystem();
    c.onCorrect(); c.onCorrect(); c.onMistake();
    expect(c.accuracy()).toBeCloseTo(2 / 3, 5);
  });

  it('accuracy is 1 before any input', () => {
    expect(new ComboSystem().accuracy()).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/engine/combo.test.ts`
Expected: FAIL — cannot find module `combo`.

- [ ] **Step 3: Write `src/engine/combo.ts`**

```ts
export class ComboSystem {
  multiplier = 1;
  best = 1;
  score = 0;
  private correct = 0;
  private mistakes = 0;

  onCorrect(): void {
    this.correct += 1;
    this.multiplier += 1;
    if (this.multiplier > this.best) this.best = this.multiplier;
    this.score += 100 * this.multiplier;
  }

  onMistake(): void {
    this.mistakes += 1;
    this.multiplier = 1;
  }

  accuracy(): number {
    const total = this.correct + this.mistakes;
    return total === 0 ? 1 : this.correct / total;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/engine/combo.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/engine/combo.ts tests/engine/combo.test.ts
git commit -m "feat(engine): combo & accuracy scoring"
```

### Task 11: Timer system

**Files:**
- Create: `src/engine/timer.ts`
- Test: `tests/engine/timer.test.ts`

- [ ] **Step 1: Write the failing test `tests/engine/timer.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { Timer } from '../../src/engine/timer';

describe('Timer', () => {
  it('counts down in seconds from dt in ms', () => {
    const t = new Timer(2);
    t.tick(500);
    expect(t.remaining).toBeCloseTo(1.5, 5);
    expect(t.expired()).toBe(false);
  });

  it('expires at zero and clamps', () => {
    const t = new Timer(1);
    t.tick(2000);
    expect(t.remaining).toBe(0);
    expect(t.expired()).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/engine/timer.test.ts`
Expected: FAIL — cannot find module `timer`.

- [ ] **Step 3: Write `src/engine/timer.ts`**

```ts
export class Timer {
  remaining: number;
  constructor(seconds: number) { this.remaining = seconds; }
  tick(dtMs: number): void { this.remaining = Math.max(0, this.remaining - dtMs / 1000); }
  expired(): boolean { return this.remaining <= 0; }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/engine/timer.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/engine/timer.ts tests/engine/timer.test.ts
git commit -m "feat(engine): countdown timer"
```

### Task 12: Pane adjacency

**Files:**
- Create: `src/engine/adjacency.ts`
- Test: `tests/engine/adjacency.test.ts`

- [ ] **Step 1: Write the failing test `tests/engine/adjacency.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { buildAdjacency } from '../../src/engine/adjacency';
import type { Rect } from '../../src/model/types';

describe('buildAdjacency', () => {
  it('links panes that share an edge', () => {
    const rects = new Map<string, Rect>([
      ['p1', { x: 0, y: 0, w: 400, h: 600 }],
      ['p2', { x: 400, y: 0, w: 400, h: 300 }],
      ['p3', { x: 400, y: 300, w: 400, h: 300 }],
    ]);
    const adj = buildAdjacency(rects);
    expect([...adj.get('p1')!].sort()).toEqual(['p2', 'p3']); // p1 touches both on its right edge
    expect([...adj.get('p2')!].sort()).toEqual(['p1', 'p3']); // p2 touches p1 (left) and p3 (below)
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/engine/adjacency.test.ts`
Expected: FAIL — cannot find module `adjacency`.

- [ ] **Step 3: Write `src/engine/adjacency.ts`**

```ts
import type { PaneId, Rect } from '../model/types';

function adjacent(a: Rect, b: Rect): boolean {
  const shareV = (a.x + a.w === b.x || b.x + b.w === a.x) &&
    Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;
  const shareH = (a.y + a.h === b.y || b.y + b.h === a.y) &&
    Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0;
  return shareV || shareH;
}

export function buildAdjacency(rects: Map<PaneId, Rect>): Map<PaneId, Set<PaneId>> {
  const ids = [...rects.keys()];
  const adj = new Map<PaneId, Set<PaneId>>(ids.map((id) => [id, new Set<PaneId>()]));
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      if (adjacent(rects.get(ids[i])!, rects.get(ids[j])!)) {
        adj.get(ids[i])!.add(ids[j]);
        adj.get(ids[j])!.add(ids[i]);
      }
    }
  }
  return adj;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/engine/adjacency.test.ts`
Expected: PASS (1 test).

- [ ] **Step 5: Commit**

```bash
git add src/engine/adjacency.ts tests/engine/adjacency.test.ts
git commit -m "feat(engine): pane adjacency graph from layout"
```

### Task 13: Enemy system

**Files:**
- Create: `src/engine/enemy.ts`
- Test: `tests/engine/enemy.test.ts`

- [ ] **Step 1: Write the failing test `tests/engine/enemy.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { nextEnemyStep, EnemySystem } from '../../src/engine/enemy';
import { splitPane } from '../../src/model/transforms';
import { leaf } from '../../src/model/tree';
import type { WindowState } from '../../src/model/types';

const rect = { x: 0, y: 0, w: 800, h: 600 };
// p1 | p2 | p3 laid out left→right via nested lr splits
function row3(): WindowState {
  let w: WindowState = { id: 'w', name: 'm', root: leaf('p1'), activePaneId: 'p1', zoomedPaneId: null };
  w = splitPane(w, 'p1', 'lr', leaf('p2'));
  w = splitPane(w, 'p2', 'lr', leaf('p3'));
  return w;
}

describe('nextEnemyStep', () => {
  it('steps one pane toward the hero along the shortest path', () => {
    const w = row3();
    // enemy far left, hero far right → first step is the middle pane
    const step = nextEnemyStep(w, rect, 'p1', 'p3');
    expect(['p2', 'p3']).toContain(step); // adjacency may link p1↔p3 edge; either is a valid move closer
  });

  it('returns its own pane when already on the hero', () => {
    const w = row3();
    expect(nextEnemyStep(w, rect, 'p2', 'p2')).toBe('p2');
  });
});

describe('EnemySystem', () => {
  it('advances only when cadence elapses and reports a catch', () => {
    const w = row3();
    const e = new EnemySystem('p1', 1000);
    expect(e.tick(500, w, rect, 'p2')).toBe(false); // not yet
    expect(e.tick(600, w, rect, 'p2')).toBe(true);  // moved
    expect(e.paneId).toBe('p2');
    expect(e.caught('p2')).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/engine/enemy.test.ts`
Expected: FAIL — cannot find module `enemy`.

- [ ] **Step 3: Write `src/engine/enemy.ts`**

```ts
import { buildAdjacency } from './adjacency';
import { layout } from '../model/layout';
import type { PaneId, Rect, WindowState } from '../model/types';

export function nextEnemyStep(win: WindowState, rect: Rect, from: PaneId, to: PaneId): PaneId {
  if (from === to) return from;
  const adj = buildAdjacency(layout(win, rect));
  // BFS for shortest path; return the first hop.
  const queue: PaneId[] = [from];
  const prev = new Map<PaneId, PaneId>();
  const seen = new Set<PaneId>([from]);
  while (queue.length) {
    const cur = queue.shift()!;
    if (cur === to) break;
    for (const n of adj.get(cur) ?? []) {
      if (!seen.has(n)) { seen.add(n); prev.set(n, cur); queue.push(n); }
    }
  }
  if (!prev.has(to)) return from; // unreachable
  let node = to;
  while (prev.get(node) !== from) {
    const p = prev.get(node);
    if (p === undefined) return from;
    node = p;
  }
  return node;
}

export class EnemySystem {
  private acc = 0;
  constructor(public paneId: PaneId, public cadenceMs: number) {}

  tick(dtMs: number, win: WindowState, rect: Rect, heroPaneId: PaneId): boolean {
    this.acc += dtMs;
    if (this.acc < this.cadenceMs) return false;
    this.acc -= this.cadenceMs;
    this.paneId = nextEnemyStep(win, rect, this.paneId, heroPaneId);
    return true;
  }

  caught(heroPaneId: PaneId): boolean { return this.paneId === heroPaneId; }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/engine/enemy.test.ts`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add src/engine/enemy.ts tests/engine/enemy.test.ts
git commit -m "feat(engine): chasing enemy with BFS pathing"
```

### Task 14: Decay system

**Files:**
- Create: `src/engine/decay.ts`
- Test: `tests/engine/decay.test.ts`

- [ ] **Step 1: Write the failing test `tests/engine/decay.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { DecaySystem } from '../../src/engine/decay';

describe('DecaySystem', () => {
  it('tracks per-pane countdown and reports expired panes once', () => {
    const d = new DecaySystem();
    d.setDecay('p2', 1);
    d.tick(400);
    expect(d.remaining('p2')).toBeCloseTo(0.6, 5);
    expect(d.expired()).toEqual([]);
    d.tick(700);
    expect(d.expired()).toEqual(['p2']);
    expect(d.expired()).toEqual([]); // not reported twice
  });

  it('clearing a pane stops its decay', () => {
    const d = new DecaySystem();
    d.setDecay('p3', 1);
    d.clear('p3');
    d.tick(2000);
    expect(d.expired()).toEqual([]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/engine/decay.test.ts`
Expected: FAIL — cannot find module `decay`.

- [ ] **Step 3: Write `src/engine/decay.ts`**

```ts
import type { PaneId } from '../model/types';

export class DecaySystem {
  private timers = new Map<PaneId, number>();

  setDecay(id: PaneId, seconds: number): void { this.timers.set(id, seconds); }
  clear(id: PaneId): void { this.timers.delete(id); }
  remaining(id: PaneId): number | undefined { return this.timers.get(id); }
  active(): PaneId[] { return [...this.timers.keys()]; }

  tick(dtMs: number): void {
    for (const [id, rem] of this.timers) this.timers.set(id, rem - dtMs / 1000);
  }

  // Returns panes that hit zero this call and removes them from tracking.
  expired(): PaneId[] {
    const out: PaneId[] = [];
    for (const [id, rem] of this.timers) {
      if (rem <= 0) { out.push(id); this.timers.delete(id); }
    }
    return out;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/engine/decay.test.ts`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/engine/decay.ts tests/engine/decay.test.ts
git commit -m "feat(engine): collapsing-pane decay system"
```

### Task 15: Objective evaluation

**Files:**
- Create: `src/engine/objective.ts`
- Test: `tests/engine/objective.test.ts`

- [ ] **Step 1: Write the failing test `tests/engine/objective.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { evaluateObjective, type ObjectiveProgress } from '../../src/engine/objective';
import { leaf } from '../../src/model/tree';
import { splitPane } from '../../src/model/transforms';
import type { SessionState, WindowState } from '../../src/model/types';

function sessionFrom(win: WindowState): SessionState {
  return { windows: [win], activeWindowId: win.id, copyBuffer: null };
}
const base: WindowState = { id: 'w', name: 'm', root: leaf('p1'), activePaneId: 'p1', zoomedPaneId: null };
const prog = (over: Partial<ObjectiveProgress> = {}): ObjectiveProgress =>
  ({ visited: new Set(), elapsed: 0, ...over });

describe('evaluateObjective', () => {
  it('visit-all is met when every pane has been visited', () => {
    const w = splitPane(base, 'p1', 'lr', leaf('p2'));
    const s = sessionFrom(w);
    expect(evaluateObjective({ type: 'visit-all' }, s, prog({ visited: new Set(['p1']) }))).toBe(false);
    expect(evaluateObjective({ type: 'visit-all' }, s, prog({ visited: new Set(['p1', 'p2']) }))).toBe(true);
  });

  it('pane-count is met at the target leaf count', () => {
    const w = splitPane(base, 'p1', 'lr', leaf('p2'));
    expect(evaluateObjective({ type: 'pane-count', count: 2 }, sessionFrom(w), prog())).toBe(true);
    expect(evaluateObjective({ type: 'pane-count', count: 3 }, sessionFrom(w), prog())).toBe(false);
  });

  it('reach-pane is met when that pane is active', () => {
    const w = { ...base, activePaneId: 'p1' };
    expect(evaluateObjective({ type: 'reach-pane', targetPaneId: 'p1' }, sessionFrom(w), prog())).toBe(true);
    expect(evaluateObjective({ type: 'reach-pane', targetPaneId: 'p9' }, sessionFrom(w), prog())).toBe(false);
  });

  it('survive is met once elapsed seconds reach the target', () => {
    expect(evaluateObjective({ type: 'survive', seconds: 30 }, sessionFrom(base), prog({ elapsed: 31 }))).toBe(true);
    expect(evaluateObjective({ type: 'survive', seconds: 30 }, sessionFrom(base), prog({ elapsed: 10 }))).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/engine/objective.test.ts`
Expected: FAIL — cannot find module `objective`.

- [ ] **Step 3: Write `src/engine/objective.ts`**

```ts
import { listLeaves } from '../model/tree';
import { activeWindow, type PaneId, type SessionState } from '../model/types';

export type Objective =
  | { type: 'visit-all' }
  | { type: 'pane-count'; count: number }
  | { type: 'reach-pane'; targetPaneId: PaneId }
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
    case 'survive':
      return prog.elapsed >= obj.seconds;
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/engine/objective.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/engine/objective.ts tests/engine/objective.test.ts
git commit -m "feat(engine): objective evaluation"
```

---

## Phase 5 — Content

### Task 16: Level schema + loader

**Files:**
- Create: `src/content/schema.ts`, `src/content/loader.ts`
- Test: `tests/content/loader.test.ts`

- [ ] **Step 1: Write `src/content/schema.ts`**

```ts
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
}
```

- [ ] **Step 2: Write the failing test `tests/content/loader.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { validateLevel } from '../../src/content/loader';

const good = {
  id: '1-1', world: 'panes', title: 'Boot the Panes', intro: 'Use Ctrl-b o',
  enabledCommands: ['select-pane'],
  initialLayout: { type: 'leaf', id: 'p1', title: 'shell', role: 'shell', content: [] },
  activePaneId: 'p1',
  systems: {}, objective: { type: 'visit-all' },
  promptMode: 'always', masteryMinCleanUses: 3,
};

describe('validateLevel', () => {
  it('accepts a well-formed level', () => {
    expect(validateLevel(good).id).toBe('1-1');
  });

  it('rejects a missing required field', () => {
    const { objective, ...bad } = good;
    expect(() => validateLevel(bad)).toThrow(/objective/);
  });

  it('rejects an activePaneId not present in the layout', () => {
    expect(() => validateLevel({ ...good, activePaneId: 'ghost' })).toThrow(/activePaneId/);
  });

  it('rejects an unknown objective type', () => {
    expect(() => validateLevel({ ...good, objective: { type: 'nope' } })).toThrow(/objective type/);
  });
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `npx vitest run tests/content/loader.test.ts`
Expected: FAIL — cannot find module `loader`.

- [ ] **Step 4: Write `src/content/loader.ts`**

```ts
import { listLeaves } from '../model/tree';
import type { PaneNode } from '../model/types';
import type { LevelDef } from './schema';

const OBJECTIVE_TYPES = new Set(['visit-all', 'pane-count', 'reach-pane', 'survive']);

function fail(msg: string): never { throw new Error(`invalid level: ${msg}`); }

export function validateLevel(raw: unknown): LevelDef {
  if (typeof raw !== 'object' || raw === null) fail('not an object');
  const o = raw as Record<string, unknown>;
  for (const field of ['id', 'world', 'title', 'intro', 'enabledCommands', 'initialLayout', 'activePaneId', 'systems', 'objective', 'promptMode', 'masteryMinCleanUses']) {
    if (!(field in o)) fail(`missing field "${field}"`);
  }
  const objective = o.objective as { type?: unknown };
  if (!objective || !OBJECTIVE_TYPES.has(String(objective.type))) fail(`unknown objective type "${String(objective?.type)}"`);

  const layout = o.initialLayout as PaneNode;
  const ids = new Set(listLeaves(layout).map((l) => l.id));
  if (!ids.has(String(o.activePaneId))) fail(`activePaneId "${String(o.activePaneId)}" not found in layout`);

  return o as unknown as LevelDef;
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npx vitest run tests/content/loader.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 6: Commit**

```bash
git add src/content/schema.ts src/content/loader.ts tests/content/loader.test.ts
git commit -m "feat(content): level schema + validating loader"
```

### Task 17: World 1 level data

**Files:**
- Create: `src/content/worlds/world-01-panes.json`
- Test: extend `tests/content/loader.test.ts`

- [ ] **Step 1: Write `src/content/worlds/world-01-panes.json`**

```json
{
  "id": "panes",
  "name": "The Pane Yards",
  "levels": [
    {
      "id": "1-1", "world": "panes", "title": "Boot the Panes",
      "intro": "Press Ctrl-b then o to jump to the next pane. Visit every pane to boot it.",
      "enabledCommands": ["select-pane"],
      "initialLayout": {
        "type": "split", "arrange": "lr", "ratio": 0.5,
        "a": { "type": "leaf", "id": "p1", "title": "editor", "role": "editor", "content": ["vim ~/src"] },
        "b": { "type": "split", "arrange": "tb", "ratio": 0.5,
          "a": { "type": "leaf", "id": "p2", "title": "server", "role": "server", "content": ["npm run dev"] },
          "b": { "type": "leaf", "id": "p3", "title": "logs", "role": "tests", "content": ["tail -f log"] } }
      },
      "activePaneId": "p1",
      "systems": {},
      "objective": { "type": "visit-all" },
      "promptMode": "always", "masteryMinCleanUses": 2
    },
    {
      "id": "1-2", "world": "panes", "title": "Carve the Yard",
      "intro": "Split with Ctrl-b % (left/right) and Ctrl-b \" (top/bottom). Reach 4 panes.",
      "enabledCommands": ["select-pane", "split"],
      "initialLayout": { "type": "leaf", "id": "p1", "title": "shell", "role": "shell", "content": ["$"] },
      "activePaneId": "p1",
      "systems": { "timer": 45 },
      "objective": { "type": "pane-count", "count": 4 },
      "promptMode": "always", "masteryMinCleanUses": 2
    },
    {
      "id": "1-3", "world": "panes", "title": "Zoom & Seek",
      "intro": "Zoom a pane with Ctrl-b z to inspect it. Navigate to the pane holding the token.",
      "enabledCommands": ["select-pane", "zoom"],
      "initialLayout": {
        "type": "split", "arrange": "lr", "ratio": 0.5,
        "a": { "type": "leaf", "id": "p1", "title": "shell", "role": "shell", "content": ["$"] },
        "b": { "type": "split", "arrange": "tb", "ratio": 0.5,
          "a": { "type": "leaf", "id": "p2", "title": "docs", "role": "editor", "content": ["README"] },
          "b": { "type": "leaf", "id": "token", "title": "vault", "role": "server", "content": ["TOKEN-7F"] } }
      },
      "activePaneId": "p1",
      "systems": { "timer": 40 },
      "objective": { "type": "reach-pane", "targetPaneId": "token" },
      "promptMode": "fade-on-success", "masteryMinCleanUses": 2
    },
    {
      "id": "1-4", "world": "panes", "title": "Escape the Maze",
      "intro": "Combine select (Ctrl-b o / arrows) and split (Ctrl-b %) to reach the exit before the segfault catches you.",
      "enabledCommands": ["select-pane", "split", "zoom"],
      "initialLayout": {
        "type": "split", "arrange": "lr", "ratio": 0.34,
        "a": { "type": "leaf", "id": "p1", "title": "entry", "role": "shell", "content": ["$"] },
        "b": { "type": "split", "arrange": "lr", "ratio": 0.5,
          "a": { "type": "leaf", "id": "p2", "title": "hall", "role": "editor", "content": [""] },
          "b": { "type": "leaf", "id": "exit", "title": "exit", "role": "server", "content": ["EXIT"] } }
      },
      "activePaneId": "p1",
      "systems": { "timer": 50, "enemy": { "startPaneId": "exit", "cadenceMs": 2200 } },
      "objective": { "type": "reach-pane", "targetPaneId": "exit" },
      "promptMode": "fade-on-success", "masteryMinCleanUses": 3
    },
    {
      "id": "1-5", "world": "panes", "title": "Prune the Rot",
      "intro": "Decaying panes will collapse. Kill them with Ctrl-b x and split to stay alive for 30s.",
      "enabledCommands": ["select-pane", "split", "kill-pane"],
      "initialLayout": {
        "type": "split", "arrange": "tb", "ratio": 0.5,
        "a": { "type": "split", "arrange": "lr", "ratio": 0.5,
          "a": { "type": "leaf", "id": "p1", "title": "core", "role": "server", "content": ["alive"] },
          "b": { "type": "leaf", "id": "rot1", "title": "rot", "role": "tests", "content": ["decaying"] } },
        "b": { "type": "leaf", "id": "rot2", "title": "rot", "role": "tests", "content": ["decaying"] }
      },
      "activePaneId": "p1",
      "systems": { "timer": 35, "decay": { "paneIds": ["rot1", "rot2"], "seconds": 6 } },
      "objective": { "type": "survive", "seconds": 30 },
      "promptMode": "fade-on-success", "masteryMinCleanUses": 3
    },
    {
      "id": "1-6", "world": "panes", "title": "The Pane Yards",
      "intro": "Everything you learned: navigate, split, zoom, kill. Reach the goal while the hazard chases and panes rot.",
      "enabledCommands": ["select-pane", "split", "zoom", "kill-pane"],
      "initialLayout": {
        "type": "split", "arrange": "lr", "ratio": 0.3,
        "a": { "type": "leaf", "id": "start", "title": "start", "role": "shell", "content": ["$"] },
        "b": { "type": "split", "arrange": "tb", "ratio": 0.5,
          "a": { "type": "leaf", "id": "rot1", "title": "rot", "role": "tests", "content": ["decaying"] },
          "b": { "type": "leaf", "id": "goal", "title": "goal", "role": "server", "content": ["GOAL"] } }
      },
      "activePaneId": "start",
      "systems": { "timer": 60, "enemy": { "startPaneId": "rot1", "cadenceMs": 2000 }, "decay": { "paneIds": ["rot1"], "seconds": 10 } },
      "objective": { "type": "reach-pane", "targetPaneId": "goal" },
      "promptMode": "fade-on-success", "masteryMinCleanUses": 3
    }
  ]
}
```

- [ ] **Step 2: Add a validation test for the shipped world (append to `tests/content/loader.test.ts`)**

```ts
import world1 from '../../src/content/worlds/world-01-panes.json';

describe('world-01-panes content', () => {
  it('every level passes validation', () => {
    for (const level of (world1 as any).levels) {
      expect(() => validateLevel(level)).not.toThrow();
    }
  });

  it('has 6 levels', () => {
    expect((world1 as any).levels).toHaveLength(6);
  });
});
```

- [ ] **Step 3: Run test to verify it passes**

Run: `npx vitest run tests/content/loader.test.ts`
Expected: PASS (all level objects validate; 6 levels).

- [ ] **Step 4: Commit**

```bash
git add src/content/worlds/world-01-panes.json tests/content/loader.test.ts
git commit -m "feat(content): World 1 'The Pane Yards' (6 levels)"
```

---

## Phase 6 — Persistence

### Task 18: ScoreStore

**Files:**
- Create: `src/persistence/scoreStore.ts`
- Test: `tests/persistence/scoreStore.test.ts`

- [ ] **Step 1: Write the failing test `tests/persistence/scoreStore.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { LocalScoreStore, type LevelResult } from '../../src/persistence/scoreStore';

// Minimal in-memory Storage stub.
class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

const result = (over: Partial<LevelResult> = {}): LevelResult =>
  ({ levelId: '1-1', timeMs: 12000, bestCombo: 7, accuracy: 0.9, cleanUses: { 'select-pane': 4 }, ...over });

describe('LocalScoreStore', () => {
  it('persists and reloads level results', () => {
    const s = new LocalScoreStore(new MemStorage() as unknown as Storage);
    s.saveLevelResult(result());
    expect(s.getProgress().results['1-1'].bestCombo).toBe(7);
  });

  it('keeps the better result when a level is replayed', () => {
    const s = new LocalScoreStore(new MemStorage() as unknown as Storage);
    s.saveLevelResult(result({ bestCombo: 7, accuracy: 0.9 }));
    s.saveLevelResult(result({ bestCombo: 3, accuracy: 0.99 }));
    expect(s.getProgress().results['1-1'].bestCombo).toBe(7);   // best combo kept
    expect(s.getProgress().results['1-1'].accuracy).toBeCloseTo(0.99); // best accuracy kept
  });

  it('marks a binding mastered once clean uses reach the threshold across plays', () => {
    const s = new LocalScoreStore(new MemStorage() as unknown as Storage);
    s.saveLevelResult(result({ cleanUses: { 'split': 2 } }));
    s.saveLevelResult(result({ cleanUses: { 'split': 3 } }));
    expect(s.isMastered('split', 5)).toBe(true); // 2 + 3 >= 5
    expect(s.isMastered('zoom', 1)).toBe(false);
  });

  it('round-trips settings (prefix key)', () => {
    const s = new LocalScoreStore(new MemStorage() as unknown as Storage);
    s.saveSettings({ prefixKey: 'a' });
    expect(s.getSettings().prefixKey).toBe('a');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/persistence/scoreStore.test.ts`
Expected: FAIL — cannot find module `scoreStore`.

- [ ] **Step 3: Write `src/persistence/scoreStore.ts`**

```ts
export interface LevelResult {
  levelId: string;
  timeMs: number;
  bestCombo: number;
  accuracy: number;
  cleanUses: Record<string, number>; // command.type -> clean uses this play
}

export interface Settings { prefixKey: string; }

export interface Progress {
  results: Record<string, LevelResult>;
  cleanUsesTotal: Record<string, number>; // command.type -> cumulative clean uses
}

export interface ScoreStore {
  getProgress(): Progress;
  saveLevelResult(r: LevelResult): void;
  isMastered(command: string, threshold: number): boolean;
  getSettings(): Settings;
  saveSettings(s: Settings): void;
}

const PROGRESS_KEY = 'tmuxgame.progress.v1';
const SETTINGS_KEY = 'tmuxgame.settings.v1';
const DEFAULT_SETTINGS: Settings = { prefixKey: 'b' };

export class LocalScoreStore implements ScoreStore {
  constructor(private storage: Storage = globalThis.localStorage) {}

  getProgress(): Progress {
    const raw = this.storage.getItem(PROGRESS_KEY);
    if (!raw) return { results: {}, cleanUsesTotal: {} };
    return JSON.parse(raw) as Progress;
  }

  saveLevelResult(r: LevelResult): void {
    const p = this.getProgress();
    const prev = p.results[r.levelId];
    p.results[r.levelId] = prev
      ? { ...r, bestCombo: Math.max(prev.bestCombo, r.bestCombo), accuracy: Math.max(prev.accuracy, r.accuracy), timeMs: Math.min(prev.timeMs, r.timeMs) }
      : r;
    for (const [cmd, n] of Object.entries(r.cleanUses)) {
      p.cleanUsesTotal[cmd] = (p.cleanUsesTotal[cmd] ?? 0) + n;
    }
    this.storage.setItem(PROGRESS_KEY, JSON.stringify(p));
  }

  isMastered(command: string, threshold: number): boolean {
    return (this.getProgress().cleanUsesTotal[command] ?? 0) >= threshold;
  }

  getSettings(): Settings {
    const raw = this.storage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  }

  saveSettings(s: Settings): void {
    this.storage.setItem(SETTINGS_KEY, JSON.stringify(s));
  }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/persistence/scoreStore.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/persistence/scoreStore.ts tests/persistence/scoreStore.test.ts
git commit -m "feat(persistence): localStorage ScoreStore with mastery tracking"
```

---

## Phase 7 — Rendering (Pixi + D3 + theme)

> Rendering modules touch the DOM/canvas and are verified by `npm run build` (type-check) plus manual browser checks in Phase 8, not by unit tests.

### Task 19: Catppuccin theme

**Files:**
- Create: `src/theme/catppuccin.ts`

- [ ] **Step 1: Write `src/theme/catppuccin.ts`**

```ts
// Catppuccin Mocha palette (hex as 0x for PixiJS, and string for CSS/D3).
export const Mocha = {
  base: 0x1e1e2e, mantle: 0x181825, surface0: 0x313244, surface1: 0x45475a,
  text: 0xcdd6f4, subtext: 0xbac2de,
  green: 0xa6e3a1, blue: 0x89b4fa, red: 0xf38ba8, peach: 0xfab387,
  mauve: 0xcba6f7, yellow: 0xf9e2af, teal: 0x94e2d5,
} as const;

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

// Map a pane role to its accent colour.
export const roleColor = (role: string): number => ({
  editor: Mocha.green, server: Mocha.blue, tests: Mocha.red,
  shell: Mocha.mauve,
}[role] ?? Mocha.mauve);
```

- [ ] **Step 2: Commit**

```bash
git add src/theme/catppuccin.ts
git commit -m "feat(theme): Catppuccin Mocha palette"
```

### Task 20: Pixi app bootstrap

**Files:**
- Create: `src/render/pixi/app.ts`

- [ ] **Step 1: Write `src/render/pixi/app.ts`**

```ts
import { Application, Container } from 'pixi.js';
import { Mocha } from '../../theme/catppuccin';

export interface PixiApp {
  app: Application;
  playfield: Container; // panes, hero, enemy
  hud: Container;       // overlay
}

export async function createPixiApp(mount: HTMLElement): Promise<PixiApp> {
  const app = new Application();
  await app.init({
    background: Mocha.base,
    resizeTo: mount,
    antialias: false, // crisp pixel look
  });
  mount.appendChild(app.canvas);
  const playfield = new Container();
  const hud = new Container();
  app.stage.addChild(playfield, hud);
  return { app, playfield, hud };
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/render/pixi/app.ts
git commit -m "feat(render): PixiJS app bootstrap"
```

### Task 21: Playfield rendering (panes, hero, enemy, decay)

**Files:**
- Create: `src/render/pixi/playfield.ts`

- [ ] **Step 1: Write `src/render/pixi/playfield.ts`**

```ts
import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { layout } from '../../model/layout';
import { listLeaves } from '../../model/tree';
import { Mocha, roleColor } from '../../theme/catppuccin';
import { activeWindow, type PaneId, type Rect, type SessionState } from '../../model/types';

export interface PlayfieldState {
  session: SessionState;
  heroPaneId: PaneId;
  enemyPaneId: PaneId | null;
  decayPaneIds: Set<PaneId>;
}

const labelStyle = new TextStyle({ fill: Mocha.text, fontSize: 12, fontFamily: 'monospace' });

// Re-renders the whole playfield each frame (small scenes; simplicity over diffing).
export function renderPlayfield(root: Container, rect: Rect, state: PlayfieldState): void {
  root.removeChildren();
  const win = activeWindow(state.session);
  const rects = layout(win, rect);

  for (const leaf of listLeaves(win.root)) {
    const r = rects.get(leaf.id);
    if (!r) continue; // hidden by zoom
    const accent = state.decayPaneIds.has(leaf.id) ? Mocha.red : roleColor(leaf.role);
    const g = new Graphics()
      .roundRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8, 6)
      .fill(Mocha.surface0)
      .stroke({ width: leaf.id === win.activePaneId ? 3 : 2, color: accent });
    const title = new Text({ text: leaf.title, style: labelStyle });
    title.x = r.x + 12; title.y = r.y + 10;
    root.addChild(g, title);

    if (leaf.id === state.heroPaneId) root.addChild(marker(r, '★', Mocha.peach));
    if (leaf.id === state.enemyPaneId) root.addChild(marker(r, '☠', Mocha.red, 26));
  }
}

function marker(r: Rect, glyph: string, color: number, offset = 18): Text {
  const t = new Text({ text: glyph, style: new TextStyle({ fill: color, fontSize: 22 }) });
  t.x = r.x + r.w / 2 - 8; t.y = r.y + r.h / 2 - offset;
  return t;
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/render/pixi/playfield.ts
git commit -m "feat(render): playfield draws panes, hero, enemy, decay"
```

### Task 22: HUD rendering

**Files:**
- Create: `src/render/pixi/hud.ts`

- [ ] **Step 1: Write `src/render/pixi/hud.ts`**

```ts
import { Container, Text, TextStyle } from 'pixi.js';
import { Mocha } from '../../theme/catppuccin';

export interface HudState {
  timeRemaining: number | null; // seconds; null = no timer
  combo: number;
  objectiveText: string;
  prefixArmed: boolean;
  capturing: boolean;
  promptText: string | null;    // current chord hint, null when faded
}

const style = (size: number, fill: number) => new TextStyle({ fill, fontSize: size, fontFamily: 'monospace' });

export function renderHud(root: Container, width: number, height: number, s: HudState): void {
  root.removeChildren();
  const top = new Text({ text:
    `${s.timeRemaining !== null ? `⏱ ${s.timeRemaining.toFixed(0)}s` : ''}   COMBO ×${s.combo}`,
    style: style(16, Mocha.text) });
  top.x = 16; top.y = 12;

  const objective = new Text({ text: s.objectiveText, style: style(14, Mocha.subtext) });
  objective.x = 16; objective.y = 36;

  const badge = new Text({
    text: `${s.capturing ? '⌨ capturing' : 'click to focus'}${s.prefixArmed ? '  • PREFIX ARMED' : ''}`,
    style: style(13, s.prefixArmed ? Mocha.yellow : Mocha.subtext) });
  badge.x = width - 240; badge.y = 12;

  root.addChild(top, objective, badge);

  if (s.promptText) {
    const prompt = new Text({ text: s.promptText, style: style(15, Mocha.peach) });
    prompt.x = width / 2 - prompt.width / 2; prompt.y = height - 40;
    root.addChild(prompt);
  }
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/render/pixi/hud.ts
git commit -m "feat(render): HUD (timer, combo, objective, prefix/capturing, prompt)"
```

### Task 23: D3 minimap

**Files:**
- Create: `src/render/d3/minimap.ts`

- [ ] **Step 1: Write `src/render/d3/minimap.ts`**

```ts
import * as d3 from 'd3';
import { css, Mocha, roleColor } from '../../theme/catppuccin';
import { activeWindow, type PaneNode, type SessionState } from '../../model/types';

interface TreeDatum { id: string; role?: string; children?: TreeDatum[]; }

function toDatum(node: PaneNode): TreeDatum {
  if (node.type === 'leaf') return { id: node.id, role: node.role };
  return { id: `${node.arrange}`, children: [toDatum(node.a), toDatum(node.b)] };
}

// Renders/updates a small pane-tree minimap into an existing <svg> element.
export function renderMinimap(svg: SVGSVGElement, session: SessionState): void {
  const W = 160, H = 110;
  const root = d3.hierarchy(toDatum(activeWindow(session).root));
  const treeLayout = d3.tree<TreeDatum>().size([W - 20, H - 30]);
  const laid = treeLayout(root);

  const sel = d3.select(svg).attr('width', W).attr('height', H);
  sel.selectAll('rect.bg').data([0]).join('rect')
    .attr('class', 'bg').attr('width', W).attr('height', H).attr('rx', 6).attr('fill', css(Mocha.mantle));

  const g = sel.selectAll('g.tree').data([0]).join('g').attr('class', 'tree').attr('transform', 'translate(10,18)');

  g.selectAll('line.link').data(laid.links()).join('line')
    .attr('class', 'link')
    .transition().duration(250)
    .attr('x1', (d) => d.source.x).attr('y1', (d) => d.source.y)
    .attr('x2', (d) => d.target.x).attr('y2', (d) => d.target.y)
    .attr('stroke', css(Mocha.surface1));

  const active = activeWindow(session).activePaneId;
  g.selectAll('circle.node').data(laid.descendants(), (d: any) => d.data.id).join('circle')
    .attr('class', 'node')
    .attr('r', 5)
    .attr('fill', (d) => d.data.role ? css(roleColor(d.data.role)) : css(Mocha.surface1))
    .attr('stroke', (d) => (d.data.id === active ? css(Mocha.yellow) : 'none'))
    .attr('stroke-width', 2)
    .transition().duration(250)
    .attr('cx', (d) => d.x).attr('cy', (d) => d.y);
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/render/d3/minimap.ts
git commit -m "feat(render): D3 pane-tree minimap with transitions"
```

---

## Phase 8 — Level runtime + UI + wiring

### Task 24: Level runtime orchestrator

**Files:**
- Create: `src/engine/levelRuntime.ts`
- Test: `tests/engine/levelRuntime.test.ts`

- [ ] **Step 1: Write the failing test `tests/engine/levelRuntime.test.ts`**

```ts
import { describe, it, expect } from 'vitest';
import { LevelRuntime } from '../../src/engine/levelRuntime';
import { validateLevel } from '../../src/content/loader';

const rect = { x: 0, y: 0, w: 800, h: 600 };

const visitLevel = validateLevel({
  id: '1-1', world: 'panes', title: 't', intro: 'i', enabledCommands: ['select-pane'],
  initialLayout: { type: 'split', arrange: 'lr', ratio: 0.5,
    a: { type: 'leaf', id: 'p1', title: 'a', role: 'shell', content: [] },
    b: { type: 'leaf', id: 'p2', title: 'b', role: 'shell', content: [] } },
  activePaneId: 'p1', systems: {}, objective: { type: 'visit-all' },
  promptMode: 'always', masteryMinCleanUses: 2,
});

const timedLevel = validateLevel({
  ...visitLevel, id: '1-x', systems: { timer: 1 }, objective: { type: 'reach-pane', targetPaneId: 'p2' },
});

describe('LevelRuntime', () => {
  it('starts playing', () => {
    const rt = new LevelRuntime(visitLevel, rect, () => 'g1');
    expect(rt.status).toBe('playing');
  });

  it('wins visit-all once both panes are visited', () => {
    const rt = new LevelRuntime(visitLevel, rect, () => 'g1');
    rt.dispatch({ type: 'select-pane' }); // p1 -> p2 (both now visited)
    rt.update(16);
    expect(rt.status).toBe('won');
  });

  it('loses a timed level when the timer expires', () => {
    const rt = new LevelRuntime(timedLevel, rect, () => 'g1');
    rt.update(2000);
    expect(rt.status).toBe('lost');
  });

  it('records clean uses of correct commands', () => {
    const rt = new LevelRuntime(visitLevel, rect, () => 'g1');
    rt.dispatch({ type: 'select-pane' });
    expect(rt.cleanUses['select-pane']).toBe(1);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/engine/levelRuntime.test.ts`
Expected: FAIL — cannot find module `levelRuntime`.

- [ ] **Step 3: Write `src/engine/levelRuntime.ts`**

```ts
import { applyCommand, type Command } from '../commands/apply';
import type { LevelDef } from '../content/schema';
import { activeWindow, type PaneId, type Rect, type SessionState } from '../model/types';
import { ComboSystem } from './combo';
import { DecaySystem } from './decay';
import { EnemySystem } from './enemy';
import { Timer } from './timer';
import { evaluateObjective, type ObjectiveProgress } from './objective';

export type LevelStatus = 'playing' | 'won' | 'lost';

export class LevelRuntime {
  status: LevelStatus = 'playing';
  session: SessionState;
  combo = new ComboSystem();
  cleanUses: Record<string, number> = {};
  private timer: Timer | null;
  private enemy: EnemySystem | null;
  private decay: DecaySystem | null;
  private prog: ObjectiveProgress;
  private elapsedMs = 0;

  constructor(private level: LevelDef, private rect: Rect, private newId: () => string) {
    this.session = {
      windows: [{ id: 'w1', name: level.title, root: level.initialLayout, activePaneId: level.activePaneId, zoomedPaneId: null }],
      activeWindowId: 'w1', copyBuffer: null,
    };
    this.timer = level.systems.timer ? new Timer(level.systems.timer) : null;
    this.enemy = level.systems.enemy ? new EnemySystem(level.systems.enemy.startPaneId, level.systems.enemy.cadenceMs) : null;
    this.decay = level.systems.decay ? new DecaySystem() : null;
    if (this.decay && level.systems.decay) {
      for (const id of level.systems.decay.paneIds) this.decay.setDecay(id, level.systems.decay.seconds);
    }
    this.prog = { visited: new Set([level.activePaneId]), elapsed: 0 };
  }

  get heroPaneId(): PaneId { return activeWindow(this.session).activePaneId; }
  get enemyPaneId(): PaneId | null { return this.enemy?.paneId ?? null; }
  get decayPaneIds(): Set<PaneId> { return new Set(this.decay?.active() ?? []); }

  // Apply a player command (only called for commands enabled this level).
  dispatch(cmd: Command): void {
    if (this.status !== 'playing') return;
    const r = applyCommand(this.session, cmd, { viewport: this.rect, newId: this.newId });
    if (r.ok) {
      this.session = r.session;
      this.combo.onCorrect();
      this.cleanUses[cmd.type] = (this.cleanUses[cmd.type] ?? 0) + 1;
      this.prog.visited.add(this.heroPaneId);
    } else {
      this.combo.onMistake();
    }
    this.checkWin();
  }

  registerMistake(): void { this.combo.onMistake(); }

  update(dtMs: number): void {
    if (this.status !== 'playing') return;
    this.elapsedMs += dtMs;
    this.prog.elapsed = this.elapsedMs / 1000;

    if (this.timer) { this.timer.tick(dtMs); if (this.timer.expired()) return this.lose(); }
    if (this.decay) {
      this.decay.tick(dtMs);
      const dead = this.decay.expired();
      if (dead.includes(this.heroPaneId)) return this.lose();
    }
    if (this.enemy) {
      this.enemy.tick(dtMs, activeWindow(this.session), this.rect, this.heroPaneId);
      if (this.enemy.caught(this.heroPaneId)) return this.lose();
    }
    this.checkWin();
  }

  private checkWin(): void {
    if (this.status === 'playing' && evaluateObjective(this.level.objective, this.session, this.prog)) {
      this.status = 'won';
    }
  }

  private lose(): void { this.status = 'lost'; }

  get timeRemaining(): number | null { return this.timer ? this.timer.remaining : null; }
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/engine/levelRuntime.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/engine/levelRuntime.ts tests/engine/levelRuntime.test.ts
git commit -m "feat(engine): level runtime orchestrating systems + objective"
```

### Task 25: UI screens (focus gate, intro, report, level select)

**Files:**
- Create: `src/ui/screens.ts`

- [ ] **Step 1: Write `src/ui/screens.ts`**

```ts
import { css, Mocha } from '../theme/catppuccin';
import type { LevelDef } from '../content/schema';

function overlay(host: HTMLElement, inner: string): HTMLElement {
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;inset:0;display:flex;align-items:center;justify-content:center;`
    + `background:${css(Mocha.base)}cc;color:${css(Mocha.text)};font-family:monospace;z-index:10`;
  el.innerHTML = `<div style="max-width:560px;text-align:center;padding:24px">${inner}</div>`;
  host.appendChild(el);
  return el;
}

const button = (label: string) =>
  `<button style="margin-top:18px;padding:10px 20px;border:0;border-radius:6px;`
  + `background:${css(Mocha.mauve)};color:${css(Mocha.base)};font:inherit;cursor:pointer">${label}</button>`;

export function showFocusGate(host: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const el = overlay(host, `<h2>The Pane Yards</h2>
      <p>This game listens for real tmux chords. Click below, then keep this window focused.</p>
      ${button('Click to start capturing keys')}`);
    el.querySelector('button')!.addEventListener('click', () => { el.remove(); resolve(); });
  });
}

export function showIntro(host: HTMLElement, level: LevelDef): Promise<void> {
  return new Promise((resolve) => {
    const el = overlay(host, `<div style="color:${css(Mocha.subtext)}">Level ${level.id}</div>
      <h2>${level.title}</h2><p>${level.intro}</p>${button('Begin')}`);
    el.querySelector('button')!.addEventListener('click', () => { el.remove(); resolve(); });
  });
}

export interface ReportData { won: boolean; timeMs: number; bestCombo: number; accuracy: number; }

export function showReport(host: HTMLElement, level: LevelDef, data: ReportData): Promise<'next' | 'retry'> {
  return new Promise((resolve) => {
    const el = overlay(host, `<h2>${data.won ? 'Level clear!' : 'Try again'}</h2>
      <p>Time ${(data.timeMs / 1000).toFixed(1)}s · Best combo ×${data.bestCombo} · Accuracy ${(data.accuracy * 100).toFixed(0)}%</p>
      ${button(data.won ? 'Next level' : 'Retry')}`);
    el.querySelector('button')!.addEventListener('click', () => { el.remove(); resolve(data.won ? 'next' : 'retry'); });
  });
}

export function showLevelSelect(host: HTMLElement, levels: LevelDef[], unlocked: number): Promise<number> {
  return new Promise((resolve) => {
    const items = levels.map((l, i) =>
      `<button data-i="${i}" ${i > unlocked ? 'disabled' : ''} style="display:block;width:100%;margin:6px 0;`
      + `padding:10px;border:0;border-radius:6px;font:inherit;cursor:pointer;`
      + `background:${i > unlocked ? css(Mocha.surface0) : css(Mocha.surface1)};color:${css(Mocha.text)}">`
      + `${l.id} — ${l.title}${i > unlocked ? ' 🔒' : ''}</button>`).join('');
    const el = overlay(host, `<h2>The Pane Yards</h2>${items}`);
    el.querySelectorAll('button[data-i]').forEach((b) =>
      b.addEventListener('click', () => { const i = Number((b as HTMLElement).dataset.i); el.remove(); resolve(i); }));
  });
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/ui/screens.ts
git commit -m "feat(ui): focus gate, intro, report, level-select screens"
```

### Task 26: main.ts — wire it all together

**Files:**
- Create: `src/main.ts`

- [ ] **Step 1: Write `src/main.ts`**

```ts
import world1 from './content/worlds/world-01-panes.json';
import { validateLevel } from './content/loader';
import type { LevelDef } from './content/schema';
import { createPixiApp } from './render/pixi/app';
import { renderPlayfield } from './render/pixi/playfield';
import { renderHud } from './render/pixi/hud';
import { renderMinimap } from './render/d3/minimap';
import { LevelRuntime } from './engine/levelRuntime';
import { InputMachine } from './input/machine';
import { attachKeyboard } from './input/browserAdapter';
import { defaultKeymap } from './input/keymap';
import { LocalScoreStore } from './persistence/scoreStore';
import { showFocusGate, showIntro, showReport, showLevelSelect } from './ui/screens';

const gameEl = document.getElementById('game')!;
const uiEl = document.getElementById('ui')!;
const levels: LevelDef[] = (world1 as any).levels.map(validateLevel);
const store = new LocalScoreStore();

let idCounter = 0;
const newId = () => `g${++idCounter}`;

async function main(): Promise<void> {
  const pixi = await createPixiApp(gameEl);
  const minimapSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  minimapSvg.style.cssText = 'position:absolute;right:12px;bottom:12px;z-index:5';
  gameEl.appendChild(minimapSvg);

  await showFocusGate(uiEl);

  // Determine unlocked progress (highest cleared index + 1).
  const cleared = new Set(Object.keys(store.getProgress().results));
  let unlocked = 0;
  for (let i = 0; i < levels.length; i++) { if (cleared.has(levels[i].id)) unlocked = Math.min(levels.length - 1, i + 1); }

  for (;;) {
    const choice = await showLevelSelect(uiEl, levels, unlocked);
    const outcome = await playLevel(pixi, minimapSvg, levels[choice]);
    if (outcome === 'won') {
      unlocked = Math.min(levels.length - 1, Math.max(unlocked, choice + 1));
    }
  }
}

function playLevel(
  pixi: Awaited<ReturnType<typeof createPixiApp>>, svg: SVGSVGElement, level: LevelDef,
): Promise<'won' | 'lost'> {
  return new Promise(async (resolve) => {
    await showIntro(uiEl, level);
    const rect = { x: 0, y: 0, w: pixi.app.screen.width, h: pixi.app.screen.height };
    const rt = new LevelRuntime(level, rect, newId);
    const enabled = new Set(level.enabledCommands);
    const prefix = { key: store.getSettings().prefixKey, ctrl: true };
    const machine = new InputMachine(defaultKeymap, { prefix, enabled });

    let prefixArmed = false;
    let promptVisible = level.promptMode === 'always';

    const handle = attachKeyboard(window, machine, (res) => {
      if (res.kind === 'prefix-armed') { prefixArmed = true; }
      else { prefixArmed = false; }
      if (res.kind === 'command') {
        rt.dispatch(res.command);
        if (level.promptMode === 'fade-on-success') promptVisible = false;
      } else if (res.kind === 'mistake') {
        rt.registerMistake();
        if (level.promptMode === 'fade-on-success') promptVisible = true; // hint returns on error
      } else if (res.kind === 'locked') {
        // real-but-not-yet-taught chord — show a transient note via console for now
        console.info('Not yet — you will learn that in a later world.');
      }
    });

    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last; last = now;
      rt.update(dt);

      renderPlayfield(pixi.playfield, rect, {
        session: rt.session, heroPaneId: rt.heroPaneId, enemyPaneId: rt.enemyPaneId, decayPaneIds: rt.decayPaneIds,
      });
      renderHud(pixi.hud, rect.w, rect.h, {
        timeRemaining: rt.timeRemaining, combo: rt.combo.multiplier,
        objectiveText: level.intro, prefixArmed, capturing: true,
        promptText: promptVisible ? level.intro : null,
      });
      renderMinimap(svg, rt.session);

      if (rt.status === 'playing') { raf = requestAnimationFrame(tick); return; }

      // Level ended.
      handle.detach();
      cancelAnimationFrame(raf);
      const result = {
        levelId: level.id, timeMs: rt['elapsedMs'] ?? 0, bestCombo: rt.combo.best,
        accuracy: rt.combo.accuracy(), cleanUses: rt.cleanUses,
      };
      store.saveLevelResult(result);
      showReport(uiEl, level, { won: rt.status === 'won', timeMs: result.timeMs, bestCombo: result.bestCombo, accuracy: result.accuracy })
        .then(() => resolve(rt.status === 'won' ? 'won' : 'lost'));
    };
    let raf = requestAnimationFrame(tick);
  });
}

main().catch((e) => { console.error(e); });
```

> Note: `rt['elapsedMs']` reads the private field for the report. To keep this clean, add a public getter to `LevelRuntime` in the next step rather than the bracket access.

- [ ] **Step 2: Add a public `elapsedMs` getter to `LevelRuntime`**

In `src/engine/levelRuntime.ts`, rename the private field usage by adding this getter after `timeRemaining`:

```ts
  get elapsedMsValue(): number { return this.elapsedMs; }
```

Then in `src/main.ts` replace `timeMs: rt['elapsedMs'] ?? 0` with `timeMs: rt.elapsedMsValue`.

- [ ] **Step 3: Type-check and build**

Run: `npx tsc --noEmit && npm run build`
Expected: no type errors; Vite build succeeds.

- [ ] **Step 4: Manual browser smoke test**

Run: `npm run dev`, open the printed URL.
Verify:
1. Focus gate appears → click to start.
2. Level select shows 6 levels (1-1 unlocked, rest locked).
3. Pick 1-1. Press `Ctrl-b` → HUD shows "PREFIX ARMED". Press `o` → hero (★) jumps to the next pane; minimap highlights the active node.
4. Visit all panes → "Level clear!" report → returns to level select with 1-2 unlocked.
5. On 1-2, press a bare `%` (no prefix) → combo stays ×1 (mistake registered, no crash).

- [ ] **Step 5: Commit**

```bash
git add src/main.ts src/engine/levelRuntime.ts
git commit -m "feat(app): wire input, model, engine, render, persistence into playable World 1"
```

### Task 27: Run the full suite + final build

**Files:** none (verification + housekeeping)

- [ ] **Step 1: Run all tests**

Run: `npm test`
Expected: all suites pass (model, commands, input, engine ×7, content, persistence).

- [ ] **Step 2: Type-check and production build**

Run: `npm run build`
Expected: success, `dist/` produced.

- [ ] **Step 3: Add a short `README.md`**

```markdown
# tmux: The Pane Yards

A browser game that teaches real tmux keybindings — the chord *is* the move.

## Develop
    npm install
    npm run dev      # play at the printed URL
    npm test         # run the unit suite
    npm run build    # production build to dist/

World 1 teaches pane navigation & splits. Press `Ctrl-b` then an action key
(`o`, arrows, `%`, `"`, `z`, `x`). Change the prefix in settings (default `Ctrl-b`).
```

- [ ] **Step 4: Commit**

```bash
git add README.md
git commit -m "docs: add README with run instructions"
```

---

## Self-Review (completed by plan author)

**Spec coverage:**
- §4 three-layer architecture → Tasks 2–9 (model/input/commands), 10–15/24 (engine), 19–23 (render). ✓
- §5 model + spatial mapping + hero-in-active-pane + enemy/decay keyed to pane ids → Tasks 2–5, 13–14, 24. ✓
- §6 prefix state machine, configurable prefix, copy sub-mode, browser-reserved keys, mistakes teach → Tasks 7–9, 24 (mistake → combo reset, no death). ✓
- §7 systems (timer, combo, enemy, decay, level) → Tasks 10–15, 24. ✓
- §8 World 1 six levels + per-level flow + prompt fade + mastery → Tasks 17, 24, 25, 26. ✓
- §9 level JSON + validating loader → Task 16. ✓
- §10 ScoreStore localStorage + swappable interface → Task 18. ✓
- §11 testing strategy (model/commands/input/systems/content high coverage; render smoke/manual) → enforced by task structure. ✓
- §3 Catppuccin art → Task 19 + render tasks. ✓
- §2 v1 = engine + World 1; copy-mode engine support present but no copy levels (World 3) → keymap/machine include copy mode, no World-1 copy content. ✓

**Placeholder scan:** Task 7 intentionally shows a wrong-then-corrected `matchBinding` to teach the final form; the final version is explicit and is what gets committed. No `TBD`/`TODO` remain. The `console.info` for locked chords in Task 26 is a deliberate v1 stand-in (full toast UI is a later-world concern) and is noted as such.

**Type consistency:** `Command` (apply.ts) is the single command type used by keymap, machine, and runtime. `LevelDef.enabledCommands` (string[]) matches `InputMachine` `enabled: Set<string>` and `applyCommand` switch labels. `Rect`/`PaneId`/`WindowState`/`SessionState` come from `model/types.ts` everywhere. `LevelRuntime` exposes `heroPaneId`, `enemyPaneId`, `decayPaneIds`, `timeRemaining`, `combo`, `cleanUses`, `elapsedMsValue` — all consumed by `main.ts` as defined.
