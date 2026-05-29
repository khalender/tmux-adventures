# World 2 — "Windows" Design Spec

**Date:** 2026-05-29
**Status:** Approved, ready for implementation
**Builds on:** the v1 engine + World 1 (`docs/.../2026-05-28-tmux-game-design.md`).

## Goal
Teach tmux **window** management as the second world, reusing the existing engine.
A window is a separate "room" (its own pane tree); switching windows is an
**animated horizontal slide** between rooms, with a tmux-style status bar listing
windows along the bottom.

## Scope
**In:** create window (`Ctrl-b c`), next/prev (`Ctrl-b n`/`p`), jump by number
(`Ctrl-b 0–9`), kill window (`Ctrl-b &`); a window status bar; slide transition;
6 levels.
**Out (deferred):** rename window (`Ctrl-b ,`) — needs a typed command-prompt mode
that doesn't fit the one-chord-one-move model; revisit when that mode is built.

## Model & commands
The model already has `SessionState.windows[]` + `activeWindowId`. Add pure
session-level transforms in `src/model/windows.ts`:
- `newWindow(session, makeId)` — append a single-pane window, make it active.
- `nextWindow` / `prevWindow` — cycle `activeWindowId` by array order (wraps).
- `selectWindowIndex(session, index)` — activate window at that 0-based position (no-op if absent).
- `killWindow(session)` — remove the active window (refuse if it's the last); activate a neighbour.
- `windowIndex(session, id)` helper.

New `Command` variants + handlers in `commands/apply.ts` (session-level, not via
activeWindow): `new-window`, `next-window`, `prev-window`,
`select-window` (carries `index`), `kill-window`. `kill-window` returns `ok:false`
("cannot kill the last window") when one remains.

## Objectives (`engine/objective.ts`)
Add: `window-count` (≥ N windows), `reach-window` (active window is at `index`),
`visit-windows` (every window visited). `ObjectiveProgress` gains
`visitedWindows: Set<string>`, updated by `LevelRuntime` whenever the active
window changes.

## Level schema
Add optional `initialWindows?: { name: string; layout: PaneNode; activePaneId: string }[]`
to `LevelDef`. When present, `LevelRuntime` builds the session from it; otherwise it
falls back to the single `initialLayout` (World 1 levels stay valid). Loader
validates each window's `activePaneId` exists in its layout.

## Input
Add bindings to `defaultKeymap` (gated by each level's `enabledCommands`, so they
never fire in World 1): `c`→new-window, `n`→next-window, `p`→prev-window,
`&`→kill-window, and `0`–`9`→`select-window` with the matching index. No conflicts
with World 1 keys.

## Rendering
- **Status bar** (`render/pixi/hud.ts`): a bottom row `[0:name] [1:name]* …`, active
  window highlighted (primary), others subtext. `HudState` gains a `windows` list.
- **Slide transition** (`main.ts`): when a command changes `activeWindowId`, snapshot
  the current playfield to a sprite, then animate the outgoing snapshot and the
  freshly-rendered incoming window horizontally over ~250ms. Direction from the
  window-index delta (next = from right, prev = from left).

## Levels (World 2 — "The Window Wing")
| Lvl | Teaches | Objective |
|---|---|---|
| 2‑1 | `c` create | reach N windows (`window-count`) |
| 2‑2 | `n`/`p` cycle | reach a target window (`reach-window`) |
| 2‑3 | `0–9` jump | jump to a specific numbered window (`reach-window`) |
| 2‑4 | `&` kill | prune down to a target count (`window-count`) |
| 2‑5 | mixed nav | visit every window (`visit-windows`), timed |
| 2‑6 | boss | create + jump + kill to a goal window, timer + combo |

Levels start from `initialWindows` where navigation is required (2‑2, 2‑3, 2‑5).
Main concatenates World 1 + World 2 levels into one progression list; unlock logic
is unchanged (index-based).

## Testing
Unit-test (headless) the new transforms (`windows.ts`), command handlers, and
objectives, plus loader validation of `initialWindows` and the World 2 content.
Rendering (status bar, slide) is verified by `tsc`/`build` + manual check, like
World 1's renderers.
