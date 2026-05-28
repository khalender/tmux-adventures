# tmux Tutorial Game — Design Spec

**Date:** 2026-05-28
**Status:** Approved design, ready for implementation planning
**Working title:** _The Pane Yards_ (World 1; game title TBD)

## 1. Purpose

An action game that teaches real **tmux keybindings** through muscle memory. The
defining rule: **the real tmux chord _is_ the in-game move.** Pressing `Ctrl-b %`
splits the platform the player stands on; `Ctrl-b o` makes the hero leap to the
next pane. Skill learned in the game transfers 1:1 to a real terminal.

**Success criteria:** a player who finishes a world can reflexively issue that
world's tmux chords in a real terminal without prompting. The game measures this
via per-binding mastery (clean, fast, unprompted uses).

## 2. Scope

### In scope (overall game)

Curriculum spans, across multiple worlds:

- Pane navigation & splits (`%`, `"`, `o`, arrows, `z`, `x`)
- Window management (`c`, `n`, `p`, `0-9`, `,`, `&`)
- Copy mode / copy-paste (`[`, motion, `Space`, `Enter`/`y`, `]`)
- Sessions & advanced (`d`, `s`, resize `Ctrl-arrow`, swap/break, command prompt `:`)
- Plugin ecosystem: tmux-resurrect (save/restore), tmux-continuum,
  tmux-yank (system-clipboard yank), catppuccin (theming — also the game's art skin)

### v1 deliverable (this plan)

- The **full reusable engine** (model, input/chord state machine, commands,
  game-loop systems, Pixi + D3 rendering, content loader, persistence).
- **One complete, polished World 1 (Panes)** — ~6 levels.
- All later worlds are **additive content** (JSON + at most a new command handler);
  they are explicitly out of scope for v1 but the architecture must not require
  engine changes to add them.

### Out of scope (v1)

Worlds 2+ content, accounts, global leaderboard, any backend, mobile/touch input.

## 3. Pillars (locked decisions)

| Decision      | Choice                                                                                                                                  |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Core loop     | The real tmux chord is the move (max pedagogical fidelity)                                                                              |
| Challenge     | Chasing hazard + countdown timer + collapsing panes + combo/accuracy scoring (worlds emphasize different ones; combo scoring is global) |
| Art direction | **Catppuccin Pixel** — pastel Mocha palette, pixel-art platformer; doubles as a live demo of the catppuccin theme                       |
| Architecture  | Model-driven, three-layer (input → model → render), one-directional data flow                                                           |
| Delivery      | Static client-side site; **localStorage only**, no backend                                                                              |
| Stack         | Vite + TypeScript, PixiJS (playfield), D3 (minimap + layout transitions), Vitest                                                        |

## 4. Architecture

One-directional data flow:

```
keydown ──► Input Layer ──► Command ──► Model Layer ──► change events ──► Render Layer
            (chord SM)                  (tmux tree)                      (Pixi + D3)
                ▲                                                            │
                └──────────────── game clock / systems ◄────────────────────┘
```

Rendering reads the model but never mutates it. All tmux logic is plain
TypeScript with zero rendering dependencies, so it is fully unit-testable headless.

### Modules

| Module         | Responsibility                                                                                                                     | Depends on        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| `model/`       | tmux state tree (sessions→windows→panes), split geometry, copy buffer. Pure data + mutation functions. No rendering/DOM.           | —                 |
| `input/`       | keydown capture, prefix state machine, chord→command mapping, mistake detection. Emits `Command` objects.                          | keymap config     |
| `commands/`    | one handler per tmux action (`split-h`, `select-pane`, `zoom`, `kill-pane`, `yank`, …). Validates against model, applies mutation. | model             |
| `engine/`      | game loop (`requestAnimationFrame`); systems: timer, combo/score, enemy, pane-decay, level lifecycle.                              | model             |
| `render/pixi/` | playfield: panes as platforms, hero, enemy, jump tweens, particles, HUD.                                                           | model (read-only) |
| `render/d3/`   | live pane-tree minimap + animated layout transitions.                                                                              | model (read-only) |
| `content/`     | world/level definitions as JSON + loader/validator.                                                                                | schema            |
| `persistence/` | localStorage save/load behind a `ScoreStore` interface (swappable for a future backend).                                           | —                 |

### Directory layout

```
tmux-game/
├─ index.html
├─ src/
│  ├─ model/        # tmux tree, layout(), copy buffer
│  ├─ input/        # prefix state machine, keymap, mistake detection
│  ├─ commands/     # one handler per tmux action
│  ├─ engine/       # loop + systems (timer, combo, enemy, decay, level)
│  ├─ render/
│  │  ├─ pixi/      # playfield, hero, enemy, HUD, juice
│  │  └─ d3/        # pane-tree minimap + transitions
│  ├─ content/
│  │  └─ worlds/world-01-panes.json
│  ├─ persistence/  # ScoreStore (localStorage impl)
│  └─ main.ts
├─ tests/
└─ vite.config.ts
```

## 5. tmux Model & Spatial Mapping

### Model (source of truth)

```
Session
 └─ Window[]            (one active/visible at a time)
     └─ PaneNode        (binary split tree)
         ├─ leaf:  Pane { id, title, role, content[], cursor }
         └─ split: { dir: 'h'|'v', ratio, childA, childB }
 + copyBuffer: string | null
 + activePaneId, activeWindowId
```

A pure `layout(window, viewportRect)` function walks the split tree and returns
pixel rectangles for each leaf pane. Both renderers consume this output; it is the
single geometry source.

### Spatial metaphor

| tmux concept               | Game representation                                                           |
| -------------------------- | ----------------------------------------------------------------------------- |
| Pane                       | A platform/room the hero stands in; rectangle = real split geometry           |
| Pane split (`%`/`"`)       | Platform cleaves in two; new platform slides in (used to wall off the hazard) |
| Active pane                | Where the hero currently is                                                   |
| Select pane (`o`/arrows)   | Hero leaps along an arc to the target pane                                    |
| Zoom (`z`)                 | Active pane fills screen; hero briefly hidden/safe; toggles back              |
| Window (`c`/`n`/`p`/`0-9`) | Separate room/level area; switching = screen transition (World 2)             |
| Session                    | World map / level select (later)                                              |
| Copy buffer                | A glowing item the hero carries; yank picks up, paste drops (World 3)         |

### Hero movement rule

The hero is **always located in the active pane**. There is no free-running with
arrow keys — **issuing the correct chord is what moves the hero.** Every on-screen
motion corresponds to a tmux command the player actually typed. This makes "the
keystroke is the move" literally true.

### Hazard & decay

Enemy and decay are **engine state keyed to model pane ids**, not separate
geometry. The enemy occupies a pane and advances toward the hero's pane along tree
adjacency on a cadence; sharing the hero's pane = fail. Decay flags a pane with a
crumble timer; expiry while the hero stands there = fail. Because they key off pane
ids, they stay consistent across layout changes.

## 6. Input — Chord Engine

### Prefix state machine

```
IDLE ──(Ctrl-b)──► PREFIX_ARMED ──(action key)──► emit Command ──► IDLE
  │                     │
  │                     ├─(another Ctrl-b)─► stay ARMED
  │                     └─(timeout ~1.5s / Esc / invalid key)─► IDLE (combo break)
  └─(any non-prefix key)─► ignored + "you forgot the prefix" hint
```

- Real two-step input: press `Ctrl-b` (release), HUD shows a subtle "prefix armed"
  indicator (mirrors tmux's wait state), then the action key.
- **Copy-mode** is a nested sub-mode: after `Ctrl-b [`, the keymap swaps to
  copy-mode bindings (motion, `Space` start selection, `Enter`/`y` yank, `q`/`Esc`
  exit), mirroring tmux. (Engine support built in v1; copy-mode levels are World 3.)
- **Prefix is configurable** (default `Ctrl-b`, switchable to `Ctrl-a`) so input
  matches the player's own tmux config.

### Keymap as data

Bindings live in a config array: `{ state, prefixed: boolean, key, command, world }`.
The input layer matches keystrokes against it and emits a `Command`. Each world
"unlocks" a binding set; a real-but-not-yet-taught chord shows
_"not yet — you'll learn that in World N."_

### Browser-reserved keys

Captured at `keydown` on the focused game canvas with
`preventDefault()`/`stopPropagation()`. Most tmux chords are `prefix` + a plain key
(safe). The few second-keys browsers grab (`Ctrl-s`, `Ctrl-w`) only matter _after_
the prefix is armed, where the game already owns the event. A one-time
"click to focus / press keys here" gate ensures capture; a visible "⌨ capturing"
badge shows it is active.

### Mistake handling (teaches; never permadeaths)

- Wrong action key after prefix → buzz, combo resets, on-screen hint highlights the
  correct key.
- Bare action key (forgot prefix) → gentle "press `Ctrl-b` first" nudge.
- Correct chord → hero acts, combo +1, points scaled by speed.
- Every keystroke (right or wrong) is logged to a per-level `attempts` list that
  feeds the end-of-level "mastered / needs practice" summary.

## 7. Gameplay Systems

Engine ticks each frame; systems read/write engine state and never touch rendering.
A level enables an objective-driven **subset** of systems, so difficulty ramps with
no new code.

- **TimerSystem** — per-level countdown; 0 = fail (retry, no permadeath).
- **ComboSystem** — global scoring. Each correct chord raises the multiplier; fast,
  clean chords score more; any wrong key or prefix timeout resets to ×1. Tracks
  `bestCombo` and `accuracy %`.
- **EnemySystem** — hazard advances pane-by-pane toward the hero along tree
  adjacency; sharing the hero's pane = fail. Countered by jumping away, splitting to
  wall it off, or zooming.
- **DecaySystem** — flagged panes show a crumble timer; standing in one at expiry =
  fail.
- **LevelSystem** — loads objectives, runs win/lose checks, handles transitions and
  the end-of-level report.

## 8. World 1 — "The Pane Yards"

Teaches pane navigation & splits over ~6 levels. Each level introduces one or two
chords, then a final mixed challenge.

| Lvl | Teaches                             | Objective                            | Pressure                             |
| --- | ----------------------------------- | ------------------------------------ | ------------------------------------ |
| 1‑1 | `Ctrl-b o` / arrows (select pane)   | Visit every pane to "boot" it        | none (learn safely)                  |
| 1‑2 | `Ctrl-b %` / `Ctrl-b "` (split h/v) | Reach a target pane count            | gentle timer                         |
| 1‑3 | `Ctrl-b z` (zoom)                   | Inspect zoomed panes to find a token | timer                                |
| 1‑4 | select + split combined             | Navigate a pane maze to the exit     | chasing hazard                       |
| 1‑5 | `Ctrl-b x` (kill pane) + split      | Prune decaying panes, keep one alive | collapsing panes                     |
| 1‑6 | all of World 1                      | Survive & reach the goal             | hazard + decay + timer, combo scored |

**Per-level flow:** intro card (the binding(s) taught) → play → end-of-level report
(time, best combo, accuracy, per-binding mastery bars) → unlock next.

**Onboarding / fade:** 1‑1 has zero pressure and an always-visible chord prompt.
Later levels fade the prompt (it returns on a mistake), graduating the player from
prompted → recall. A binding counts as "mastered" only after N clean, unprompted
uses; mastery is surfaced on a world map.

## 9. Level Data Format

Levels are JSON validated by a loader. Illustrative shape (final field names settled
during implementation):

```jsonc
{
  "id": "1-4",
  "world": "panes",
  "title": "Escape the Maze",
  "intro": "Combine select (Ctrl-b o) and split (Ctrl-b %) to reach the exit.",
  "enabledBindings": ["select-pane", "split-h", "split-v", "zoom"],
  "initialLayout": {
    /* serialized PaneNode tree */
  },
  "systems": {
    "timer": 60,
    "enemy": { "startPaneId": "p3", "cadenceMs": 1800 },
    "decay": false,
  },
  "objective": { "type": "reach-pane", "targetPaneId": "exit" },
  "promptMode": "fade-on-success",
  "mastery": { "minCleanUses": 3 },
}
```

The loader validates against a schema and fails loudly on malformed content, so new
worlds are safe to author as data.

## 10. Persistence

A `ScoreStore` interface with a localStorage implementation:

```ts
interface ScoreStore {
  getProgress(): Progress; // unlocked worlds/levels, mastery
  saveLevelResult(levelId, result): void; // time, bestCombo, accuracy, attempts
  getSettings(): Settings; // prefix key, etc.
  saveSettings(s): void;
}
```

The interface boundary means a future backend/global leaderboard can be added
without touching engine or render code.

## 11. Testing Strategy

- **Model & commands (Vitest, headless):** every command handler tested against the
  tree — split produces correct geometry, `select-pane` moves active id correctly,
  `kill-pane` reparents the tree, zoom toggles, copy buffer fills/empties. High
  coverage here is cheap and high-value since it is pure logic.
- **Input state machine:** unit tests drive synthetic keydown sequences and assert
  the emitted `Command` (or mistake event): prefix arm/disarm, timeout, copy-mode
  sub-state, wrong-key handling, configurable prefix.
- **Systems:** deterministic tick tests for timer expiry, combo raise/reset, enemy
  advance toward hero, decay expiry, win/lose conditions.
- **Content:** schema-validation test over every shipped level JSON.
- **Render layers:** light smoke tests / manual; not the focus of automated coverage.

## 12. Risks & Mitigations

- **Browser key capture conflicts** — mitigated by focus-gated `keydown` capture and
  the fact that conflicting second-keys only occur after prefix-arm (game owns the
  event). Verify early with a spike.
- **Scope creep across worlds** — mitigated by the content-as-data architecture and
  v1 = engine + World 1 only.
- **"Action game" feel vs. deliberate chord input** — pacing tuned per level
  (cadence, timer) rather than twitch; validated by playtesting World 1.

## 13. Open Items (resolve during implementation)

- Final game title.
- Exact combo scoring curve and mastery threshold `N`.
- Hero/enemy sprite art production (placeholder pixel shapes acceptable for v1).
- Sound design (out of scope unless trivially added).
