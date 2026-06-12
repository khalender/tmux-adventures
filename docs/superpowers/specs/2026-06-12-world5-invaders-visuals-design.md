# World 5 (Space Invaders) — Visual Overhaul Design

**Date:** 2026-06-12
**Status:** Approved
**Scope:** Visual/feedback improvements to the invaders battle and weapon-menu screens. No gameplay-rule changes.

## Goal

Make World 5 feel like a full retro-arcade finale: atmospheric backdrop, animated
game-feel ("juice"), a proper HUD, and an upgraded weapon menu — using the existing
sprite art, the existing theme palette, and no new dependencies.

## Decisions (from brainstorming)

| Question | Decision |
|---|---|
| Directions | All four: atmosphere, juice, HUD, weapon menu |
| Intensity | Full retro-arcade (glow, shake, bright starfield), within the theme palette |
| Sprites | Keep existing PNGs; the enemy/ship variants are distinct creatures, not poses, so invader animation is **procedural** (squash/flip/bob), not frame-swap |
| Architecture | Engine emits FX events; renderer refactored to a persistent scene graph |
| Dependencies | None added (no pixi-filters; glow via additive blending + pre-rendered radial-gradient textures) |

## 1. Engine changes — `src/engine/invaders.ts`

The engine stays Pixi-free. Gameplay rules (movement, collision, scoring,
win/lose) are untouched.

### FX event queue

```ts
export type FxEvent =
  | { kind: 'kill'; x: number; y: number; points: number }
  | { kind: 'shot'; lane: number }
  | { kind: 'shipHit'; lane: number }
  | { kind: 'bossBlocked'; x: number; y: number };
```

- `InvadersRuntime` keeps a private `fxEvents: FxEvent[]`.
- Events are pushed where those moments already happen: `fire()` → `shot`;
  player-bullet collision → `kill` (with `POINTS[kind]`) or `bossBlocked`
  (non-strong bullet hits boss — the bullet is still spent visually as a "clink",
  matching today's `break` behavior); ship death → `shipHit`.
- `drainFx(): FxEvent[]` returns the queue and clears it. The renderer calls it
  once per frame. The queue is capped (drop-oldest at 64) so a paused renderer
  can't grow it unbounded.

### March clock

- Public `marchT` ms accumulator, ticked in `update()` only in battle mode while
  playing (so the march freezes with the world in menu mode).
- Beat period speeds up as ranks thin:
  `beatMs = 900 - 620 * (destroyed / totalInvaders)` (i.e. 900ms → 280ms).
- Exposed as `marchBeat(): { phase: 0 | 1; t: number }` — `phase` flips each
  beat (drives the squash/flip pose), `t` is 0..1 progress within the beat.
  Pure derived data; deterministic and unit-testable.

## 2. Renderer architecture — `src/render/pixi/invaders.ts`

Replace the rebuild-every-frame `renderInvaders()` with a persistent scene:

```ts
export class InvadersScene {
  constructor(root: Container, rect: Rect, rt: InvadersRuntime, tex: InvaderTextures)
  update(dtMs: number, hint?: string): void
  resize(rect: Rect): void
  destroy(): void
}
```

Layer order (bottom → top): `bg` (nebula + starfield) → `field` (invaders,
bullets, ship, thruster, muzzle flash) → `fx` (explosions, glow rings, score
popups, clink flashes) → `hud` (top bar). Screen shake offsets `field` + `fx`
only; `bg` and `hud` stay still.

- **Sprite pools.** Invader sprites are created once from `rt.invaders` (stable
  `id`s) and hidden when dead. Bullets, popups, explosions, and flashes draw from
  small recycled pools — no per-frame allocation in the steady state.
- **Generated textures, once per scene:** a 2px white dot (stars, tinted/scaled),
  a radial-gradient glow disc (explosion rings, thruster, muzzle flash, menu
  glow), built with `Graphics` → `renderer.generateTexture`.
- **`main.ts` integration.** The level loop constructs an `InvadersScene` when an
  invaders level starts and calls `scene.update(dt, hint)` per tick instead of
  `renderInvaders(...)`; `scene.destroy()` on level exit; `scene.resize(rect)`
  on layout changes. The menu screen is rebuilt on entering menu mode and torn
  down on exit (it is static apart from selection highlight and previews).

## 3. Visual design

### 3.1 Atmosphere (battle + menu)

- Backdrop: radial nebula gradient (theme-dark indigo into near-black) instead of
  flat `Theme.base`.
- Starfield: ~80 stars in 3 parallax depths (small/dim drift slowest), drifting
  slowly downward, wrapping at the bottom. Continues behind the weapon menu so
  the window swap feels like the same world.

### 3.2 Game-feel juice (battle)

- **March animation:** all invaders animate on the shared beat from
  `marchBeat()` — squash-and-stretch (scale 1.0,1.0 ↔ 1.12,0.88) plus a
  horizontal mirror-flip on alternating phases. Beat speeds up as ranks thin.
- **Hit feedback:** damaged toughs keep the dim (alpha 0.6) and additionally
  flash red (tint) for ~120ms on the hit (derived from hp drop per sprite).
- **Ship:** flickering thruster glow beneath the ship (always on); muzzle flash
  at the nose for ~80ms on each `shot` event.
- **Bullets:** keep their sprites; add an additive glow trail (stretched glow
  texture behind the bullet, faded by velocity direction).
- **Explosions:** keep the existing frame sequence; add an expanding additive
  glow ring underneath, and screen shake — small on `kill` (amplitude ~3px,
  ~150ms decay), large on `shipHit` (~10px, ~400ms decay). Shake amplitudes sum
  but clamp.
- **Boss "clink":** `bossBlocked` spawns a brief white spark flash at the impact
  point so the bounced-shot rule is visible.

### 3.3 HUD (battle)

Top bar (replaces the floating hint text), monospace, on a translucent dark
strip with a 1px bottom border:

`SCORE 01250 · ⚡ PARALLEL · 👾 ×8 · C-b w → weapons`

- Score is zero-padded; weapon shows the equipped weapon name; count shows
  remaining invaders; right slot carries the existing control hint string.
- **Score popups:** each `kill` spawns a floating `+NNN` text (theme yellow,
  additive glow) at the kill position, rising ~1 cell and fading over ~900ms.
- HUD freezes at final values on win/loss; popups/explosions finish playing.

### 3.4 Weapon menu — "Armory"

- Title `⚙ ARMORY` with subtle glow; existing key-hint line below.
- Panes: selected pane glows (theme yellow border + additive halo) and scales up
  ~6%; equipped pane shows the `★ EQUIPPED` tag as today.
- **Firing preview:** inside each pane, the weapon's real projectile sprites
  loop a gentle upward firing pulse (replaces the static preview).
- **Stat bars:** DMG and SPREAD bars per weapon (`dispersed` low/high,
  `parallel` mid/mid, `single` max/min) — also makes the "only single-strong
  hurts the boss" rule discoverable.
- Starfield/nebula backdrop continues behind the menu.

## 4. Edge cases & performance

- **Resize / re-layout:** `resize(rect)` recomputes the centered square and cell
  metrics, repositions layers, regenerates the starfield for the new size.
- **Menu ↔ battle:** world already freezes in the engine; shake/popups finish
  animating on return to battle.
- **Win/loss:** engine already keeps animating explosions after the end; the
  scene lets fx decay naturally and freezes the HUD.
- **Missing assets:** reduced texture pools keep degrading gracefully as today
  (modulo-indexed pools, empty explosion array tolerated).
- **Performance budget:** no per-frame allocations in steady state; all gradient
  textures generated once; star count fixed (~80); pools sized to observed peaks
  (bullets ≤ 32, popups ≤ 16, flashes ≤ 8) with overflow reuse-oldest.

## 5. Testing

- **Engine (vitest, `tests/engine/invaders.test.ts`):**
  - `kill` emitted exactly once per destroyed invader with correct `x`, `y`,
    `points`; `shot` per successful `fire()`; `bossBlocked` when a non-strong
    bullet hits the boss; `shipHit` on loss.
  - `drainFx()` returns and clears; cap drops oldest beyond 64.
  - `marchBeat()` period curve: 900ms at 0 destroyed → 280ms at all destroyed;
    frozen while `mode === 'menu'`.
  - All existing invaders tests pass unchanged.
- **Renderer:** no unit tests (consistent with the repo — render layers are
  verified by playing); `npm run build` (tsc) gates type-correctness.

## Out of scope

- New sprite art or frame-swap animations.
- Sound.
- Changes to other worlds' renderers (the persistent-scene pattern may be
  adopted there later, separately).
- Gameplay tuning (speeds, cooldowns, scoring values).

## Implementation deviations (review-approved, post-spec)

- **HUD strip is bottom-anchored**, not a top bar: the global HUD overlay
  (COMBO counter, capture badge, key log) owns the top rows, so the strip
  moved to the bottom edge — also more tmux-like. The duplicated
  score/remaining text was dropped from the global `objectiveText`.
- **FX pools are bounded by reuse-oldest** (live glows ≤ 40, popups ≤ 16)
  rather than fixed-size pre-allocation; `FxLayer.destroy()` disposes live and
  pooled objects.
- **Single shake decay constant** (τ = 130ms); per-event feel comes from
  amplitude (3 vs 10), not separate decay rates.
- **March mirror is set via `scale.x` sign**, not negative width (Pixi v8's
  width setter preserves the current sign and would strobe). The **boss never
  mirrors** (asymmetric art); bullet glow trails are vertical (not angled by
  `vx`).
- **Armory title** is plain `A R M O R Y` (no ⚙, no glow); previews pulse with
  a gentle bob rather than an upward firing loop.
- HUD hint hides below 420px width; in-flight fx finish at spawn coordinates
  across a resize (sub-second, cosmetic).
