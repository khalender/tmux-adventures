# World 6 — The Orchard Infestation (design spec, v2)

**Date:** 2026-06-12
**Source:** hand-drawn sketch "Check what is to destroy" (`20260612_230717.jpg`)

- user redesign (good/bad entities, harvest with zoom, mobile Joker, window pruning)
  **Status:** spec — awaiting approval before implementation
  **Supersedes:** v1 of this file (kill-only pest hunt with a static Joker)

## 1. Concept

Panes across several windows hold **fruits** (good — harvest them) and
**insects** (bad — exterminate them). The **Joker** 🃏 hops between panes and
windows seeding new insects. The player clears the session pane by pane,
prunes empty windows, traps the Joker in an empty window to kill him, and
wins when a single empty window remains.

Real tmux skills exercised, each mapped to its true meaning:

| Key                           | tmux command                    | In-game meaning                               |
| ----------------------------- | ------------------------------- | --------------------------------------------- |
| `C-b o` / arrows              | select-pane                     | move to a pane                                |
| `C-b n` / `C-b p` / `C-b 0-9` | next/prev/select-window         | move between windows                          |
| `C-b z`                       | **zoom-pane** (new to the game) | inspect/harvest a fruit                       |
| `C-b x`                       | kill-pane                       | exterminate an insect                         |
| `C-b &`                       | kill-window                     | prune an empty window / spring the Joker trap |

## 2. Entities

**Fruits (good — harvest, never kill):**

| Fruit  | Glyph | Points |
| ------ | ----- | ------ |
| apple  | 🍎    | 10     |
| pear   | 🍐    | 20     |
| banana | 🍌    | 30     |

**Insects (bad — kill the pane):**

| Insect    | Glyph | Points     |
| --------- | ----- | ---------- |
| bee       | 🐝    | +5 on kill |
| cockroach | 🪳    | +5 on kill |
| fly       | 🪰    | +5 on kill |

(Insect kinds are cosmetic variety; identical behavior. Open question 4 if
they should differ.)

## 3. Core rules

### Harvest — `C-b z`

- Zooming a pane that holds a fruit **harvests** it: points awarded, pane
  becomes empty, zoom auto-toggles back (one keypress = one harvest).
- Zooming an empty or insect pane just toggles zoom (real tmux behavior),
  no effect on entities.

### Exterminate — `C-b x`

- Killing a pane that holds an insect destroys it: +5, pane removed.
- Killing a pane that still holds a **fruit** destroys the fruit:
  **minus its point value** (score can go negative). Look before you kill.
- Killing the **Joker's** current pane does nothing to him — he instantly
  dodges to another pane with a mocking animation. `x` cannot kill the Joker.

### Prune — `C-b &`

- A window that still holds **any fruit or insect cannot be killed**: the
  game blocks the kill and alerts the player ("this branch isn't clear!").
  Clear every pane first, then prune.
- Killing an empty window removes it.
- **Joker trap:** if the window contains _no fruit and no insect_ and the
  Joker is currently in it, killing the window **kills the Joker**. This is
  the only way to kill him.
- The last remaining window cannot be killed (in real tmux that would kill
  the session); the game blocks it with a hint.

### The Joker

- Hops to a random pane (any window) every `jumpEveryMs`.
- On a cadence (`seedsEveryMs`) he seeds one insect into an empty pane in
  his **current** window. No empty pane there → nothing seeded that tick.
- While he lives, the session can never stay clean — killing him is
  effectively required to finish.
- Strategy lever: an empty window is both prunable (shrinks his hop space)
  and bait (wait for him to hop in, then `C-b &` before he hops out).

### Win / lose

- **Win:** exactly one window remains, it holds no fruit and no insect, and
  the Joker is dead.
- **Lose:** insect count reaches `maxInsects` (overrun), or the level timer
  expires.
- **Score:** fruits harvested + insect kills − fruit-pane destruction
  penalties (`C-b x` only) + remaining-time bonus on win.

## 4. Level progression — `src/content/worlds/world-06-pests.json`

World id `pests`, name **"The Orchard"**. Five levels.

Scale: **minimum 5 windows × 5 panes, maximum 10 windows × 10 panes.**
Ten windows is also the natural ceiling because `C-b 0-9` jumps cover
exactly indices 0–9. Difficulty ramps through entity count, Joker speed,
and timer — not through tutorial-sized layouts.

| #   | Title               | Setup                                                                | Joker                  | Teaches                                               |
| --- | ------------------- | -------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------- |
| 6-1 | First Harvest       | 5 windows × 5 panes; 6 fruits, 3 insects, sparse                     | —                      | `z` harvests, `x` kills; the good/bad distinction     |
| 6-2 | Prune the Branch    | 6 windows × 5–6 panes; 8 fruits, 5 insects                           | —                      | window lifecycle: empty → prune; win = 1 empty window |
| 6-3 | The Joker Arrives   | 7 windows × 6–7 panes; 10 fruits, 5 insects                          | slow (hop 10 s, seed 14 s) | he dodges `x`; build the empty-window trap        |
| 6-4 | Orchard Under Siege | 8 windows × 8 panes; 12 fruits, 8 insects                            | medium (hop 7 s, seed 10 s) | triage: harvest vs. hunt vs. trap; number-jumps  |
| 6-5 | The Last Orchard    | 10 windows × 10 panes; 15 fruits, 10 insects, tight timer            | fast (hop 5 s, seed 7 s) | everything; world finale                            |

Per-level: `enabledCommands` scoped to that level's skills, `systems.timer`,
new `systems.orchard` spec (fruits, insects, joker cadences, maxInsects),
objective type `harvest-all` (win rule above), `promptMode` always →
fade-on-success, `masteryMinCleanUses` 2 → 3.

## 5. Implementation deltas

### Already exists and is reused

- `PestSystem` scaffold (`src/engine/pests.ts`), runtime wiring in
  `levelRuntime.ts`, loader validation pattern, pane markers in
  `playfield.ts` — all get **reworked**, not written from scratch.
- Keybindings for select-pane/kill-pane/window nav (`src/input/keymap.ts`).

### New work

1. **`zoom-pane` command (`C-b z`)** — the biggest new piece: keymap entry,
   command type in `src/commands/apply.ts`, zoom state on the model
   (`SessionState`/window), renderer support (zoomed pane fills the window).
   Real tmux semantics: toggle; nav keys while zoomed unzoom first.
2. **Engine rework** `pests.ts` → orchard system: entity map
   (paneId → fruit|insect), mobile Joker (hop timer + seed timer + dodge on
   pane-kill), harvest/penalty/trap logic, **kill-window guard** (blocked +
   alert while the window holds any entity), win/lose predicates.
3. **Schema/loader:** `OrchardSpec` replacing `PestsSpec` shape
   (fruits/insects placements, joker cadences, maxInsects), `harvest-all`
   objective, validation (ids exist, joker rules, maxInsects sane).
4. **Scoring:** per-entity points and penalties threaded into the existing
   score/report flow.
5. **Renderer:** fruit/insect glyph markers, Joker hop + dodge (mock)
   animation, seed flash on the polluted pane, zoom rendering, minimap dots
   for entities + Joker.
6. **HUD:** `INSECTS 3/7` meter (reddens near overrun), `🃏` alive/dead
   badge, score readout, blocked-prune alert toast ("this branch isn't
   clear!").
7. **Tests:** orchard engine unit tests (harvest, penalties, dodge, trap
   kill, seeding only into empty panes of his window, overrun, win
   predicate), zoom-pane command tests, loader validation of all 5 levels.

## 6. Out of scope

- Insect behavior differences per kind (cosmetic only for now).
- Joker pathing intelligence (pure random hops).
- Sprite art / sound — emoji glyph markers, consistent with playfield style.

## 7. Open questions (proposed defaults in **bold**)

1. Penalty for destroying a fruit: **minus the fruit's value**, score may go
   negative — or flat penalty?
2. Joker dodge on `C-b x`: **he hops away and the pane is still killed** —
   or is the kill blocked entirely?
3. Should pruning an empty window give points (encourage tidiness):
   **+10 per clean prune**?
4. Insect kinds identical (**yes**) or e.g. cockroach needs two kills?
