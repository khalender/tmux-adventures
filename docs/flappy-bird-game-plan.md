# Flappy Game — Design Plan (World 4: "The Ghost Flap")

## Concept
A **continuous, horizontal flappy-bird** mode. The ghost 👻 (`2432926.png`) hovers
at a **fixed point in the middle of the screen**. Gravity constantly pulls it
**down**; the player **flaps** with a tmux chord to push it back **up**. Columns
of pillars scroll in **from the right and move left** — slowly at first, then
faster the longer you survive. Thread the gaps; touch a pillar, the floor, or the
ceiling and the run ends.

The left edge of the screen is split into **4 stacked tmux panes** ("screens") —
this is the tmux-session framing and the live HUD. The whole thing reads as one
real tmux session: a 4-pane sidebar on the left, one big playfield pane on the right.

## Screen layout (the sketch)
```
┌──────────────┬──────────────────────────────────────────────────────────┐
│ scr0  SCORE  │                          ▓▓                          ▓▓    │
│  dist 0142 m │                          ▓▓                          ▓▓    │
├──────────────┤                          ▓▓                                │
│ scr1  COMBO  │                                                            │
│   clean ×07  │                          ▓▓          .--.                  │
├──────────────┤  pillars  ◀── scroll ──  ▓▓         |o  o|          ▓▓    │
│ scr2  NEXT   │                                      |    |          ▓▓    │
│  gap ▔▔  ▁▁  │                          ▓▓          '^^^'          ▓▓    │
├──────────────┤                          ▓▓         (ghost,          ▓▓    │
│ scr3  KEYS   │                          ▓▓          fixed x)              │
│  C-b ↑ C-b ↑ │                                                      ▓▓    │
└──────────────┴──────────────────────────────────────────────────────────┘
   ^ 4 screens                  ^ gap            ^ ghost stays      ^ pillars
     on the left                  to fly through    centered          enter here
```

- **scr0** — score / distance travelled.
- **scr1** — current clean-flap combo.
- **scr2** — `NEXT`: a tiny preview of the next pillar's gap height (uses the
  4-pane sidebar for real gameplay value, not just decoration).
- **scr3** — `KEYS`: the live recent-keystroke log (reused from the main HUD).

## The ghost (centered sprite)
```
 .--.
|o  o|
|    |
 '^^^'
```
Rendered from `2432926.png`. Its **x never changes** — only its **y** (height)
responds to gravity + flaps. The world scrolls past it.

## Controls (real tmux chords)
| Action     | Chord     | Effect                                            |
|------------|-----------|---------------------------------------------------|
| **Flap**   | `C-b ↑`   | impulse upward (the only thing fighting gravity)  |
| Dive (opt) | `C-b ↓`   | optional extra downward nudge for fine control    |

Gravity is always on, so survival means **rhythmically re-chording `C-b ↑`** to
hold altitude and dropping (stop flapping) to fall into a low gap. This makes the
two-key prefix chord the core verb — "the chord *is* the move" under real-time
pressure. Every clean flap that clears a pillar grows the combo; a mistimed/locked
key breaks it.

## Motion & difficulty ramp
Pillars spawn at the right edge and translate left at speed `v`. Speed starts
**very slow** and ramps up with distance:

```
phase        scroll speed     gap height     pillar spacing
-----------  ---------------  -------------  ----------------
warm-up      ▁ very slow      ████ wide       far apart
cruise       ▃ medium         ███  normal      medium
gauntlet     ▆ fast           ██   tight       close
nightmare    █ very fast      ██   tight       very close
```

### Frame-by-frame (ghost fixed, world slides left)
```
t=0   ........▓▓.................▓▓........     ghost ── flap to line up with gap
            👻      gap↑              gap↑

t=1   .....▓▓.................▓▓...........     pillars moved left; keep flapping
          👻   gap↑              gap↑

t=2   ..▓▓.................▓▓..............     first gap arriving at ghost's x
       👻 gap↑              gap↑               → must be at gap height NOW
```

## Rules
- **Death:** touching any pillar, the ceiling, or the floor ends the run.
- **Continuous:** no discrete levels inside the world — it is one endless run with
  a ramping speed curve. Objective type `flappy-distance` (survive / reach N metres).
- **Score:** distance travelled; bonus for long clean-flap combos. Best distance
  is persisted via the existing `scoreStore`.

## Pillar legend
```
▓▓   pillar (DEADLY — top & bottom segments)
     gap  (fly the ghost through here)
▔▔   ceiling   ▁▁  floor   (both DEADLY)
👻   ghost (fixed x, variable y)
```

---

## Implementation notes (for later)
- **Layout:** a real tmux split — left column = 4 stacked panes (`scr0..scr3`),
  right = the play pane. Reuse `model/layout` to build this split so the framing
  is genuine tmux geometry, not a faked sidebar.
- **Physics:** in the `playLevel` raf loop, integrate `ghostVy += gravity*dt`;
  `C-b ↑` sets `ghostVy = -flapImpulse`. Clamp and check collision against the
  scrolling pillar rects each frame.
- **Pillars:** array of `{x, gapY, gapH}`; advance `x -= v*dt`; recycle off-screen
  pillars; raise `v` and shrink `gapH` as distance grows.
- **New objective type** `flappy-distance` (clear/score by metres survived) added
  to `engine/objective.ts` + `content/schema.ts`.
- **Sprite:** the ghost from `2432926.png`, pinned at `x = screenWidth * 0.5`
  (inside the right pane), only `y` animated.
- **scr2 preview** reads the next pillar's `gapY` and draws a mini bar — gives the
  4-screen sidebar a real purpose beyond decoration.
