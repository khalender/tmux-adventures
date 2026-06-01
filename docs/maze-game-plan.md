# Maze Game — Design Plan (World 3: "The Catacombs")

## Concept
A new world where the ghost 👻 must walk from the **start** `S` to the **exit** `E`
through a tmux-pane maze. **No time limit** — take as long as you like. But the
walls are live wires: **move into a wall and you die instantly** and restart the
level. This rewards deliberate, correct chords over button-mashing — "the chord
*is* the move" turned into a test of nerve and spatial reading.

Each maze is a *perfect maze* (exactly one path between any two cells), so there
is always one clean solution and no ambiguity about where the deadly walls are.

## Controls (real tmux chords)
Movement reuses the pane-navigation chords already taught in World 1:

| Action      | Chord            | Effect                          |
|-------------|------------------|---------------------------------|
| Move up     | `C-b ↑`          | ghost steps one cell up         |
| Move down   | `C-b ↓`          | ghost steps one cell down       |
| Move left   | `C-b ←`          | ghost steps one cell left       |
| Move right  | `C-b →`          | ghost steps one cell right      |

A step only commits if the target cell is open. If it is a wall (`#`) → **death**.

## Rules
- **Death on wall contact.** Stepping into `#` ends the run; respawn at `S`.
- **No timer.** Pressure comes from precision, not the clock.
- **Win:** reach `E`.
- **Score:** fewest steps + fewest deaths → higher rank. Best combo = longest
  streak of clean moves with no death.

## Legend
```
#  wall (DEADLY — touching it kills you)
   floor (walkable)
S  start  (ghost spawns here)
E  exit   (reach to clear the level)
```

## Difficulty curve
| Level | Grid (chars) | Idea introduced                                   |
|-------|--------------|---------------------------------------------------|
| 1     | 9 × 7        | First steps — one or two turns, learn ↑↓←→ chords |
| 2     | 11 × 9       | Dead-end branches you must *not* enter            |
| 3     | 15 × 11      | Long corridors + multiple decision points         |
| 4     | 17 × 13      | Dense comb of false paths                         |
| 5     | 21 × 15      | Full labyrinth — sustained precision under no help |

---

## Level 1 — "First Steps"  (9×7)
```
#########
#S  #   #
### ### #
# #     #
# ##### #
#      E#
#########
```

## Level 2 — "Dead Ends"  (11×9)
```
###########
#S      # #
####### # #
#     # # #
# ##### # #
#     # # #
# ### # # #
#   #    E#
###########
```

## Level 3 — "Crossroads"  (15×11)
```
###############
#S  #         #
### ### # ### #
# #   # # #   #
# ### # # ### #
#   # # #   # #
# # # # ### # #
# #   # #   # #
# ####### ### #
#         #  E#
###############
```

## Level 4 — "The Comb"  (17×13)
```
#################
#S# #     #   # #
# # # # # # # # #
# # # # #   # # #
# # # # ##### # #
# # # # #     # #
# # # # ### ### #
# #   #   #     #
# # ##### ##### #
# #   #   #     #
# ##### ### #####
#       #      E#
#################
```

## Level 5 — "The Labyrinth"  (21×15)
```
#####################
#S  # #             #
### # # ##### # ### #
#   #   #   # # # # #
# ####### # # # # # #
# #       # # # #   #
# ### ##### # # ### #
#   # #   # # #   # #
### # ### # ##### ###
# #   #   #     #   #
# ##### ####### ### #
#     #   #   #     #
# ### # # # # ##### #
#   #   #   #      E#
#####################
```

---

## Implementation notes (for later)
- New objective type `reach-exit` (clear when ghost cell == exit cell).
- Maze stored as a char grid in the level JSON (`maze: string[]`) alongside the
  existing `world-0X-*.json` content files; a loader maps `S`/`E`/`#`/space.
- Movement handler: on a directional command, compute the target cell; if `#`,
  call `rt.die()` (or `registerMistake` escalated to instant loss); else move.
- Render: reuse the Pixi playfield grid; draw walls as filled cells, ghost as the
  `2432926.png` sprite, exit as a glowing door. No timer in the HUD for this world.
- Because mazes are *perfect*, they can also be procedurally regenerated with a
  recursive-backtracker for endless/daily modes later.
