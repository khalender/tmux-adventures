# World 5 Invaders Visual Overhaul Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Retro-arcade visual overhaul of the World 5 invaders battle and weapon-menu screens: starfield atmosphere, procedural march animation, FX juice (shake, popups, flashes), a HUD bar, and an "Armory" weapon menu.

**Architecture:** The Pixi-free engine (`InvadersRuntime`) gains a drainable FX-event queue and a march clock; the renderer is rebuilt from a redraw-every-frame function into a persistent scene graph (`InvadersScene`) with layers bg → field → fx → hud and recycled sprite pools. No new dependencies; glow is additive blending over generated radial-gradient textures.

**Tech Stack:** TypeScript, PixiJS v8, Vitest. Spec: `docs/superpowers/specs/2026-06-12-world5-invaders-visuals-design.md`.

---

## File structure

| File | Action | Responsibility |
|---|---|---|
| `src/engine/invaders.ts` | Modify | + FX event queue, + march clock (no gameplay changes) |
| `tests/engine/invaders.test.ts` | Modify | + tests for events and march clock |
| `src/render/pixi/invaders/textures.ts` | Create | `InvaderTextures` type; generated glow/dot textures |
| `src/render/pixi/invaders/starfield.ts` | Create | Parallax starfield + nebula layer |
| `src/render/pixi/invaders/fx.ts` | Create | Pools: glow rings, flashes, score popups; screen shake |
| `src/render/pixi/invaders/hudBar.ts` | Create | Top HUD bar (score / weapon / remaining / hint) |
| `src/render/pixi/invaders/menu.ts` | Create | "Armory" weapon menu (previews, stat bars, glow) |
| `src/render/pixi/invaders/scene.ts` | Create | `InvadersScene` orchestrator (field, ship, bullets, explosions, event drain) |
| `src/render/pixi/invaders.ts` | Delete | Replaced by the folder above |
| `src/main.ts` | Modify | Construct/update/destroy `InvadersScene` in `playInvadersLevel` |

Conventions used below: `Theme` colors for semantic UI, literal warm/cool tints (`0xffaa55` fire, `0x88ffff` plasma, `0x3a3a7a` nebula) for light effects only.

---

### Task 1: Engine — FX event queue

**Files:**
- Modify: `src/engine/invaders.ts`
- Test: `tests/engine/invaders.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to the existing `describe('InvadersRuntime', ...)` block in `tests/engine/invaders.test.ts`:

```ts
  it('emits a shot event per successful fire and drainFx clears the queue', () => {
    const rt = new InvadersRuntime(spec({ weapons: ['single'], startLane: 2 }));
    rt.fire();
    rt.fire(); // cooldown-blocked — no event
    const events = rt.drainFx();
    expect(events).toEqual([{ kind: 'shot', lane: 2 }]);
    expect(rt.drainFx()).toEqual([]); // drained
  });

  it('emits exactly one kill event with position and points', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...x...'], startLane: 3, weapons: ['single'] }));
    rt.fire();
    run(rt, 1500);
    const kills = rt.drainFx().filter((e) => e.kind === 'kill');
    expect(kills).toEqual([{ kind: 'kill', x: 3, y: 0, points: 100 }]);
  });

  it('emits bossBlocked once when an ordinary shot bounces off the boss', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...A...'], startLane: 3, weapons: ['parallel'] }));
    rt.fire();
    run(rt, 1500);
    const blocked = rt.drainFx().filter((e) => e.kind === 'bossBlocked');
    expect(blocked.length).toBe(1); // one bullet overlaps the boss lane; flagged once despite many frames
    expect(blocked[0]).toMatchObject({ kind: 'bossBlocked', x: 3 });
  });

  it('emits shipHit when the ship is destroyed', () => {
    const rt = new InvadersRuntime(spec({ formation: ['x......'], startLane: 0, enemyFire: true, enemyFireEvery: 100 }));
    run(rt, 2500);
    expect(rt.status).toBe('lost');
    expect(rt.drainFx().some((e) => e.kind === 'shipHit')).toBe(true);
  });

  it('caps the fx queue at 64 events (drop-oldest)', () => {
    const rt = new InvadersRuntime(spec({ weapons: ['single'], startLane: 3 }));
    for (let i = 0; i < 70; i++) { rt.fire(); rt.update(300); }
    const events = rt.drainFx();
    expect(events.length).toBe(64);
    expect(events.every((e) => e.kind === 'shot')).toBe(true);
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/engine/invaders.test.ts`
Expected: 5 new tests FAIL with `rt.drainFx is not a function`; all pre-existing tests PASS.

- [ ] **Step 3: Implement the event queue**

In `src/engine/invaders.ts`:

After the `BulletStyle` type, add `clinked` to `Bullet` (tracks the one-shot boss-bounce cue):

```ts
export interface Bullet {
  x: number;          // horizontal position in lane units (fractional; lane centers are integers)
  y: number;          // vertical position in row units (0 = top, shipRow = bottom)
  vx: number;         // horizontal drift in lane units/sec (dispersed shots fan out)
  dmg: number;
  fromEnemy: boolean; // true = dropped by an invader, travels downward
  strong: boolean;    // fired by the 'single' weapon; only strong shots hurt the boss
  style: BulletStyle; // which projectile sprite to draw
  clinked: boolean;   // bossBlocked fx already emitted for this bullet
}
```

After the `Explosion` interface, add:

```ts
// One-shot visual cues for the renderer, drained once per frame via drainFx().
export type FxEvent =
  | { kind: 'kill'; x: number; y: number; points: number }
  | { kind: 'shot'; lane: number }
  | { kind: 'shipHit'; lane: number }
  | { kind: 'bossBlocked'; x: number; y: number };

const FX_CAP = 64; // drop-oldest beyond this so a paused renderer can't grow the queue
```

In the class, next to `explosions`:

```ts
  private fxEvents: FxEvent[] = [];

  private pushFx(e: FxEvent): void {
    this.fxEvents.push(e);
    if (this.fxEvents.length > FX_CAP) this.fxEvents.shift();
  }

  drainFx(): FxEvent[] {
    const out = this.fxEvents;
    this.fxEvents = [];
    return out;
  }
```

Wire the emission points (gameplay logic unchanged):

1. In `fire()`, after `this.shots += 1;`:
```ts
    this.pushFx({ kind: 'shot', lane: this.shipLane });
```
2. In `fire()`, the bullet literal gains `clinked: false`:
```ts
      this.bullets.push({ x, y: this.shipRow() - 0.5, vx: s.vx, dmg, fromEnemy: false, strong, style: this.equipped, clinked: false });
```
3. In the player-bullet collision loop, replace the boss-bounce line:
```ts
          if (inv.kind === 'boss' && !b.strong) {
            if (!b.clinked) { b.clinked = true; this.pushFx({ kind: 'bossBlocked', x: b.x, y: er }); }
            break; // ordinary shots bounce off the boss
          }
```
4. Same loop, inside `if (inv.hp <= 0)` after `this.boom(inv.lane, er);`:
```ts
            this.pushFx({ kind: 'kill', x: inv.lane, y: er, points: POINTS[inv.kind] });
```
5. Enemy-bullet-vs-ship loss branch — after `this.boom(this.shipLane, this.shipRow());` add:
```ts
        this.pushFx({ kind: 'shipHit', lane: this.shipLane });
```
6. Invader-reaches-ship-row loss branch — after its `this.boom(...)` add the same `shipHit` push.
7. The enemy-fire bullet literal gains `clinked: false`:
```ts
          this.bullets.push({ x: inv.lane, y: this.effRow(inv) + 0.5, vx: 0, dmg: 1, fromEnemy: true, strong: false, style: 'enemy', clinked: false });
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/engine/invaders.test.ts`
Expected: all tests PASS (existing + 5 new).

- [ ] **Step 5: Commit**

```bash
git add src/engine/invaders.ts tests/engine/invaders.test.ts
git commit -m "feat(world5): FX event queue on InvadersRuntime (kill/shot/shipHit/bossBlocked)"
```

---

### Task 2: Engine — march clock

**Files:**
- Modify: `src/engine/invaders.ts`
- Test: `tests/engine/invaders.test.ts`

- [ ] **Step 1: Write the failing tests**

Append to the describe block:

```ts
  it('march beat starts at 900ms and reaches 280ms when all invaders are destroyed', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...x...'], startLane: 3, weapons: ['single'] }));
    expect(rt.marchBeatMs()).toBe(900);
    rt.fire();
    run(rt, 1500);
    expect(rt.destroyed).toBe(1);
    expect(rt.marchBeatMs()).toBe(280);
  });

  it('march phase flips on the beat and freezes while the menu is open', () => {
    const rt = new InvadersRuntime(spec());
    expect(rt.marchBeat().phase).toBe(0);
    run(rt, 1000); // > one 900ms beat
    expect(rt.marchBeat().phase).toBe(1);

    rt.openMenu();
    run(rt, 2000);
    expect(rt.marchBeat().phase).toBe(1); // frozen in menu
    rt.closeMenu();
    run(rt, 1000);
    expect(rt.marchBeat().phase).toBe(0); // flipped again after returning
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/engine/invaders.test.ts`
Expected: 2 new tests FAIL with `rt.marchBeatMs is not a function`.

- [ ] **Step 3: Implement the march clock**

In `src/engine/invaders.ts`, class fields (next to `explosions`):

```ts
  marchPhase: 0 | 1 = 0;          // classic two-pose march beat
  private marchAcc = 0;           // ms into the current beat
  private readonly totalInvaders: number;
```

At the end of the constructor (after the formation `forEach`):

```ts
    this.totalInvaders = this.invaders.length;
```

Public helpers (near `shipRow()`):

```ts
  // Beat period speeds up as ranks thin: 900ms with the full formation → 280ms
  // when everything is destroyed.
  marchBeatMs(): number {
    const f = this.totalInvaders ? this.destroyed / this.totalInvaders : 0;
    return 900 - 620 * f;
  }

  // phase flips each beat (drives squash/flip pose); t is 0..1 within the beat.
  marchBeat(): { phase: 0 | 1; t: number } {
    return { phase: this.marchPhase, t: Math.min(1, this.marchAcc / this.marchBeatMs()) };
  }
```

In `update()`, directly after `const dt = dtMs / 1000;` (i.e. battle mode, playing — the early `menu` return already freezes it):

```ts
    this.marchAcc += dtMs;
    while (this.marchAcc >= this.marchBeatMs()) {
      this.marchAcc -= this.marchBeatMs();
      this.marchPhase = (this.marchPhase ^ 1) as 0 | 1;
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/engine/invaders.test.ts`
Expected: all PASS.

- [ ] **Step 5: Run the full suite (no regressions elsewhere)**

Run: `npx vitest run`
Expected: all suites PASS.

- [ ] **Step 6: Commit**

```bash
git add src/engine/invaders.ts tests/engine/invaders.test.ts
git commit -m "feat(world5): march clock with thinning-ranks speed-up"
```

---

### Task 3: Renderer foundation — generated textures + starfield

**Files:**
- Create: `src/render/pixi/invaders/textures.ts`
- Create: `src/render/pixi/invaders/starfield.ts`

No unit tests for render modules (repo convention); the gate is `npx tsc --noEmit`.

- [ ] **Step 1: Create `src/render/pixi/invaders/textures.ts`**

```ts
import { Graphics, Texture } from 'pixi.js';
import type { Renderer } from 'pixi.js';

// Sprite set for the invaders mode, resolved per level in main.ts.
export interface InvaderTextures {
  ship: Texture;
  grunt: Texture;
  tough: Texture;
  boss: Texture;
  shotParallel: Texture;
  shotDispersed: Texture;
  shotSingle: Texture;
  shotEnemy: Texture;
  explosion: Texture[];
}

// Soft white radial glow disc, generated once per scene. Concentric translucent
// circles approximate a radial gradient without shader filters; tint + additive
// blending turn it into thrusters, muzzle flashes, rings and halos.
export function makeGlowTexture(renderer: Renderer, radius = 32): Texture {
  const g = new Graphics();
  const steps = 10;
  for (let i = steps; i >= 1; i--) {
    g.circle(radius, radius, (i / steps) * radius).fill({ color: 0xffffff, alpha: 0.1 + 0.04 * (steps - i) });
  }
  return renderer.generateTexture(g);
}

// 4px white dot for stars (tinted/scaled per star).
export function makeDotTexture(renderer: Renderer): Texture {
  const g = new Graphics().circle(2, 2, 2).fill(0xffffff);
  return renderer.generateTexture(g);
}
```

- [ ] **Step 2: Create `src/render/pixi/invaders/starfield.ts`**

```ts
import { Container, Sprite, Texture } from 'pixi.js';
import type { Rect } from '../../../model/types';

interface Star { sp: Sprite; speed: number } // px/sec downward

const STAR_COUNT = 80;

// Three-depth parallax starfield drifting slowly downward (wrapping at the
// bottom), over two huge dim glow sprites that fake a nebula.
export class Starfield {
  readonly container = new Container();
  private stars: Star[] = [];
  private rect: Rect;
  private readonly dot: Texture;
  private readonly glow: Texture;

  constructor(dot: Texture, glow: Texture, rect: Rect) {
    this.dot = dot;
    this.glow = glow;
    this.rect = rect;
    this.build();
  }

  private build(): void {
    this.container.removeChildren();
    this.stars = [];

    const neb = (tint: number, alpha: number, w: number, h: number, x: number, y: number): void => {
      const sp = new Sprite(this.glow);
      sp.anchor.set(0.5);
      sp.tint = tint;
      sp.alpha = alpha;
      sp.width = w; sp.height = h;
      sp.x = x; sp.y = y;
      this.container.addChild(sp);
    };
    neb(0x3a3a7a, 0.5, this.rect.w * 1.1, this.rect.h * 0.9, this.rect.x + this.rect.w * 0.35, this.rect.y + this.rect.h * 0.2);
    neb(0x5a3a6a, 0.25, this.rect.w * 0.8, this.rect.h * 0.7, this.rect.x + this.rect.w * 0.8, this.rect.y + this.rect.h * 0.8);

    for (let i = 0; i < STAR_COUNT; i++) {
      const depth = i % 3; // 0 = far … 2 = near
      const sp = new Sprite(this.dot);
      sp.anchor.set(0.5);
      sp.x = this.rect.x + Math.random() * this.rect.w;
      sp.y = this.rect.y + Math.random() * this.rect.h;
      sp.scale.set(0.5 + depth * 0.45);
      sp.alpha = 0.25 + depth * 0.25;
      this.container.addChild(sp);
      this.stars.push({ sp, speed: 6 + depth * 9 });
    }
  }

  resize(rect: Rect): void {
    this.rect = rect;
    this.build();
  }

  update(dtMs: number): void {
    const bottom = this.rect.y + this.rect.h;
    for (const s of this.stars) {
      s.sp.y += (s.speed * dtMs) / 1000;
      if (s.sp.y > bottom) {
        s.sp.y = this.rect.y;
        s.sp.x = this.rect.x + Math.random() * this.rect.w;
      }
    }
  }
}
```

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/render/pixi/invaders/textures.ts src/render/pixi/invaders/starfield.ts
git commit -m "feat(world5): generated glow/dot textures + parallax starfield layer"
```

---

### Task 4: Renderer — FX layer (rings, flashes, popups, shake)

**Files:**
- Create: `src/render/pixi/invaders/fx.ts`

- [ ] **Step 1: Create `src/render/pixi/invaders/fx.ts`**

```ts
import { Container, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { Theme } from '../../../theme/theme';

const popupStyle = new TextStyle({ fill: Theme.yellow, fontSize: 14, fontFamily: 'monospace', fontWeight: 'bold' });

const POPUP_MS = 900;

interface Popup { t: Text; age: number; x: number; y: number; rise: number }
interface Glow { sp: Sprite; age: number; life: number; from: number; to: number; baseAlpha: number }

// Transient effects: expanding glow rings, short flashes, floating score
// popups, and screen shake. Display objects come from pools; nothing
// allocates per frame in the steady state.
export class FxLayer {
  readonly container = new Container();
  private popups: Popup[] = [];
  private glows: Glow[] = [];
  private popupPool: Text[] = [];
  private glowPool: Sprite[] = [];
  private shakeAmp = 0;
  private shakeT = 0;
  private readonly glowTex: Texture;

  constructor(glowTex: Texture) {
    this.glowTex = glowTex;
  }

  private takeGlow(tint: number): Sprite {
    const sp = this.glowPool.pop() ?? new Sprite(this.glowTex);
    sp.anchor.set(0.5);
    sp.blendMode = 'add';
    sp.tint = tint;
    sp.visible = true;
    this.container.addChild(sp);
    return sp;
  }

  // Expanding ring (kill / ship death).
  ring(x: number, y: number, size: number, tint = 0xffaa55): void {
    const sp = this.takeGlow(tint);
    sp.x = x; sp.y = y;
    this.glows.push({ sp, age: 0, life: 600, from: size * 0.4, to: size * 1.8, baseAlpha: 0.9 });
  }

  // Short bright pop (muzzle flash, boss clink).
  flash(x: number, y: number, size: number, tint = 0xffffff, life = 90): void {
    const sp = this.takeGlow(tint);
    sp.x = x; sp.y = y;
    this.glows.push({ sp, age: 0, life, from: size, to: size * 1.3, baseAlpha: 1 });
  }

  // Floating "+NNN" score popup, rising `rise` px while fading.
  popup(x: number, y: number, points: number, rise: number): void {
    const t = this.popupPool.pop() ?? new Text({ text: '', style: popupStyle });
    t.text = `+${points}`;
    t.anchor.set(0.5);
    t.visible = true;
    t.alpha = 1;
    this.container.addChild(t);
    this.popups.push({ t, age: 0, x, y, rise });
  }

  // Add shake impulse; impulses sum but clamp.
  shake(amp: number): void {
    this.shakeAmp = Math.min(12, this.shakeAmp + amp);
  }

  // Current offset for the field/fx layers (never the HUD or backdrop).
  shakeOffset(): { x: number; y: number } {
    if (this.shakeAmp < 0.1) return { x: 0, y: 0 };
    return {
      x: Math.sin(this.shakeT * 0.055) * this.shakeAmp,
      y: Math.cos(this.shakeT * 0.047) * this.shakeAmp,
    };
  }

  // True while anything is still animating (lets the level loop run them out).
  busy(): boolean {
    return this.popups.length > 0 || this.glows.length > 0 || this.shakeAmp >= 0.1;
  }

  update(dtMs: number): void {
    this.shakeT += dtMs;
    this.shakeAmp *= Math.exp(-dtMs / 130);

    for (const g of this.glows) {
      g.age += dtMs;
      const k = Math.min(1, g.age / g.life);
      const d = g.from + (g.to - g.from) * k;
      g.sp.width = d; g.sp.height = d;
      g.sp.alpha = g.baseAlpha * (1 - k);
    }
    this.glows = this.glows.filter((g) => {
      if (g.age < g.life) return true;
      g.sp.visible = false;
      this.container.removeChild(g.sp);
      this.glowPool.push(g.sp);
      return false;
    });

    for (const p of this.popups) {
      p.age += dtMs;
      const k = Math.min(1, p.age / POPUP_MS);
      p.t.x = p.x;
      p.t.y = p.y - p.rise * k;
      p.t.alpha = 1 - k;
    }
    this.popups = this.popups.filter((p) => {
      if (p.age < POPUP_MS) return true;
      p.t.visible = false;
      this.container.removeChild(p.t);
      this.popupPool.push(p.t);
      return false;
    });
  }
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/render/pixi/invaders/fx.ts
git commit -m "feat(world5): FX layer — glow rings, flashes, score popups, screen shake"
```

---

### Task 5: Renderer — HUD bar

**Files:**
- Create: `src/render/pixi/invaders/hudBar.ts`

- [ ] **Step 1: Create `src/render/pixi/invaders/hudBar.ts`**

```ts
import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { Rect } from '../../../model/types';
import { Theme } from '../../../theme/theme';
import type { InvadersRuntime } from '../../../engine/invaders';

const HUD_H = 26;

const slot = (fill: number): TextStyle =>
  new TextStyle({ fill, fontSize: 12, fontFamily: 'monospace', fontWeight: 'bold' });
const hintStyle = new TextStyle({ fill: Theme.subtext, fontSize: 11, fontFamily: 'monospace' });

// Top strip: SCORE · weapon · invaders remaining · control hint. Replaces the
// old floating hint text; stays still while the field shakes.
export class InvadersHudBar {
  static readonly HEIGHT = HUD_H;
  readonly container = new Container();
  private readonly bg = new Graphics();
  private readonly score = new Text({ text: '', style: slot(Theme.yellow) });
  private readonly weapon = new Text({ text: '', style: slot(Theme.blue) });
  private readonly left = new Text({ text: '', style: slot(Theme.red) });
  private readonly hint = new Text({ text: '', style: hintStyle });
  private rect: Rect;

  constructor(rect: Rect) {
    this.rect = rect;
    this.container.addChild(this.bg, this.score, this.weapon, this.left, this.hint);
    this.resize(rect);
  }

  resize(rect: Rect): void {
    this.rect = rect;
    this.bg.clear()
      .rect(rect.x, rect.y, rect.w, HUD_H).fill({ color: Theme.mantle, alpha: 0.92 })
      .moveTo(rect.x, rect.y + HUD_H).lineTo(rect.x + rect.w, rect.y + HUD_H)
      .stroke({ width: 1, color: Theme.surface1 });
    const cy = rect.y + HUD_H / 2;
    for (const t of [this.score, this.weapon, this.left, this.hint]) t.anchor.set(0, 0.5), (t.y = cy);
    this.score.x = rect.x + 12;
    this.weapon.x = rect.x + rect.w * 0.32;
    this.left.x = rect.x + rect.w * 0.55;
  }

  update(rt: InvadersRuntime, hint?: string): void {
    this.score.text = `SCORE ${String(rt.score).padStart(5, '0')}`;
    this.weapon.text = `WPN ${rt.equipped.toUpperCase()}`;
    this.left.text = `×${rt.remaining()} LEFT`;
    this.hint.text = hint ?? '';
    this.hint.x = this.rect.x + this.rect.w - this.hint.width - 12; // right-aligned
  }
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/render/pixi/invaders/hudBar.ts
git commit -m "feat(world5): battle HUD bar (score / weapon / remaining / hint)"
```

---

### Task 6: Renderer — Armory weapon menu

**Files:**
- Create: `src/render/pixi/invaders/menu.ts`

- [ ] **Step 1: Create `src/render/pixi/invaders/menu.ts`**

```ts
import { Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import type { Rect } from '../../../model/types';
import { Theme } from '../../../theme/theme';
import type { InvadersRuntime } from '../../../engine/invaders';
import type { InvaderTextures } from './textures';

const WEAPON_LABEL: Record<string, string> = { dispersed: 'dispersed', parallel: 'parallel', single: 'single strong' };
// DMG/SPREAD bars (0..1). Also surfaces the boss rule: only single-strong has full DMG.
const STATS: Record<string, { dmg: number; spread: number }> = {
  dispersed: { dmg: 0.4, spread: 0.9 },
  parallel: { dmg: 0.6, spread: 0.6 },
  single: { dmg: 1.0, spread: 0.15 },
};

const titleStyle = new TextStyle({ fill: Theme.text, fontSize: 18, fontFamily: 'monospace', fontWeight: 'bold', letterSpacing: 3 });
const labelStyle = new TextStyle({ fill: Theme.subtext, fontSize: 13, fontFamily: 'monospace' });
const tagStyle = new TextStyle({ fill: Theme.yellow, fontSize: 11, fontFamily: 'monospace', fontWeight: 'bold' });
const statStyle = new TextStyle({ fill: Theme.subtext, fontSize: 9, fontFamily: 'monospace' });

interface Pane {
  holder: Container;   // positioned at pane center so selection scale stays centered
  box: Graphics;       // redrawn on selection change
  halo: Sprite;        // additive glow behind the selected pane
  preview: Container;  // pulsing projectile preview
  tag: Text;           // "★ EQUIPPED"
  w: number; h: number;
}

// "Armory" weapon menu: panes with live projectile previews, stat bars, and a
// glowing selection. Built on entering menu mode, destroyed on leaving it.
export class ArmoryMenu {
  readonly container = new Container();
  private panes: Pane[] = [];
  private t = 0;
  private lastSel = -1;
  private lastEquip = '';

  constructor(rect: Rect, rt: InvadersRuntime, tex: InvaderTextures, glowTex: Texture) {
    const title = new Text({ text: 'A R M O R Y', style: titleStyle });
    title.anchor.set(0.5, 0);
    title.x = rect.x + rect.w / 2;
    title.y = rect.y + rect.h * 0.12;
    this.container.addChild(title);

    const sub = new Text({ text: 'C-b ←/→ choose · C-b z equip · C-b p back to battle', style: labelStyle });
    sub.anchor.set(0.5, 0);
    sub.x = rect.x + rect.w / 2;
    sub.y = title.y + 28;
    this.container.addChild(sub);

    const n = rt.weapons.length;
    const paneW = Math.min(rect.w * 0.24, 190);
    const paneH = paneW * 1.15;
    const gap = paneW * 0.2;
    const totalW = n * paneW + (n - 1) * gap;
    const startX = rect.x + (rect.w - totalW) / 2;
    const cy = rect.y + rect.h / 2 + 24;

    rt.weapons.forEach((w, i) => {
      const cx = startX + i * (paneW + gap) + paneW / 2;
      const holder = new Container();
      holder.x = cx; holder.y = cy;

      const halo = new Sprite(glowTex);
      halo.anchor.set(0.5);
      halo.blendMode = 'add';
      halo.tint = Theme.yellow;
      halo.width = paneW * 1.5; halo.height = paneH * 1.4;
      halo.visible = false;
      holder.addChild(halo);

      const box = new Graphics();
      holder.addChild(box);

      const tag = new Text({ text: '★ EQUIPPED', style: tagStyle });
      tag.anchor.set(0.5, 0);
      tag.y = -paneH / 2 + 8;
      tag.visible = false;
      holder.addChild(tag);

      const preview = new Container();
      preview.y = -paneH * 0.12;
      this.buildPreview(preview, w, paneW, tex);
      holder.addChild(preview);

      const label = new Text({ text: `${i + 1}· ${WEAPON_LABEL[w] ?? w}`, style: labelStyle });
      label.anchor.set(0.5, 0);
      label.y = paneH * 0.14;
      holder.addChild(label);

      // DMG / SPREAD stat bars.
      const stats = STATS[w] ?? { dmg: 0.5, spread: 0.5 };
      const barW = paneW - 36;
      const bars = new Graphics();
      const bar = (yOff: number, frac: number, color: number): void => {
        bars.roundRect(-barW / 2, yOff, barW, 4, 2).fill(Theme.surface0)
          .roundRect(-barW / 2, yOff, barW * frac, 4, 2).fill(color);
      };
      bar(paneH * 0.26, stats.dmg, Theme.blue);
      bar(paneH * 0.36, stats.spread, Theme.peach);
      holder.addChild(bars);
      const dmgLabel = new Text({ text: 'DMG', style: statStyle });
      dmgLabel.anchor.set(0, 0.5);
      dmgLabel.x = -barW / 2; dmgLabel.y = paneH * 0.26 - 7;
      const sprLabel = new Text({ text: 'SPREAD', style: statStyle });
      sprLabel.anchor.set(0, 0.5);
      sprLabel.x = -barW / 2; sprLabel.y = paneH * 0.36 - 7;
      holder.addChild(dmgLabel, sprLabel);

      this.container.addChild(holder);
      this.panes.push({ holder, box, halo, preview, tag, w: paneW, h: paneH });
    });

    this.refresh(rt);
  }

  // Real projectile sprites so the menu matches what you actually fire.
  private buildPreview(parent: Container, weapon: string, size: number, tex: InvaderTextures): void {
    const bolt = (t: Texture, dx: number, h: number, rot = 0): void => {
      const s = new Sprite(t);
      s.anchor.set(0.5);
      s.height = h;
      s.width = h * (t.width / t.height);
      s.x = dx; s.rotation = rot;
      parent.addChild(s);
    };
    if (weapon === 'single') {
      bolt(tex.shotSingle, 0, size * 0.5);
    } else if (weapon === 'parallel') {
      for (const dx of [-0.22, 0, 0.22]) bolt(tex.shotParallel, dx * size, size * 0.42);
    } else {
      bolt(tex.shotDispersed, 0, size * 0.42);
      bolt(tex.shotDispersed, -size * 0.18, size * 0.42, -0.42);
      bolt(tex.shotDispersed, size * 0.18, size * 0.42, 0.42);
    }
  }

  private refresh(rt: InvadersRuntime): void {
    this.lastSel = rt.weaponIndex;
    this.lastEquip = rt.equipped;
    this.panes.forEach((p, i) => {
      const selected = i === rt.weaponIndex;
      p.box.clear()
        .roundRect(-p.w / 2, -p.h / 2, p.w, p.h, 14)
        .fill(selected ? Theme.surface1 : Theme.surface0)
        .stroke({ width: selected ? 3 : 1, color: selected ? Theme.yellow : Theme.surface1 });
      p.halo.visible = selected;
      p.holder.scale.set(selected ? 1.06 : 1);
      p.tag.visible = rt.weapons[i] === rt.equipped;
    });
  }

  update(dtMs: number, rt: InvadersRuntime): void {
    this.t += dtMs;
    if (rt.weaponIndex !== this.lastSel || rt.equipped !== this.lastEquip) this.refresh(rt);
    this.panes.forEach((p, i) => {
      const selected = i === rt.weaponIndex;
      p.preview.alpha = selected ? 0.75 + 0.25 * Math.sin(this.t / 220) : 0.85;
      p.preview.y = -p.h * 0.12 + (selected ? Math.sin(this.t / 300) * 2 : 0);
      p.halo.alpha = 0.35 + 0.15 * Math.sin(this.t / 350);
    });
  }
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/render/pixi/invaders/menu.ts
git commit -m "feat(world5): Armory weapon menu — previews, stat bars, selection glow"
```

---

### Task 7: Renderer — InvadersScene orchestrator

**Files:**
- Create: `src/render/pixi/invaders/scene.ts`

- [ ] **Step 1: Create `src/render/pixi/invaders/scene.ts`**

```ts
import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Renderer } from 'pixi.js';
import type { Rect } from '../../../model/types';
import { Theme } from '../../../theme/theme';
import { InvadersRuntime, EXPLOSION_MS } from '../../../engine/invaders';
import { makeDotTexture, makeGlowTexture, type InvaderTextures } from './textures';
import { Starfield } from './starfield';
import { FxLayer } from './fx';
import { InvadersHudBar } from './hudBar';
import { ArmoryMenu } from './menu';

export type { InvaderTextures } from './textures';

const HIT_FLASH_MS = 120;

interface InvaderRec { sp: Sprite; flash: number; hp: number }
interface BulletRec { sp: Sprite; trail: Sprite }

// A centered square sub-region of `rect`, so content never stretches on a wide
// (width-fit) window.
function squareOf(rect: Rect): Rect {
  const side = Math.min(rect.w, rect.h);
  return { x: rect.x + (rect.w - side) / 2, y: rect.y + (rect.h - side) / 2, w: side, h: side };
}

// Persistent scene for the invaders mode. Layers (bottom→top): backdrop
// (nebula + starfield) → field (invaders, bullets, ship) → fx (rings, popups,
// flashes) → hud. Screen shake offsets field+fx only. Built once per level;
// update() moves sprites and drains engine FX events each frame.
export class InvadersScene {
  private readonly root: Container;
  private readonly rt: InvadersRuntime;
  private readonly tex: InvaderTextures;
  private readonly glowTex: Texture;

  private rect: Rect;
  private sq: Rect = { x: 0, y: 0, w: 0, h: 0 };

  private readonly baseFill = new Graphics();
  private readonly bg: Starfield;
  private readonly field = new Container();
  private readonly fx: FxLayer;
  private readonly hud: InvadersHudBar;
  private menu: ArmoryMenu | null = null;
  private readonly menuLayer = new Container();

  private readonly invaderRecs = new Map<number, InvaderRec>();
  private bulletRecs: BulletRec[] = [];
  private explosionSprites: Sprite[] = [];
  private readonly ship: Sprite;
  private readonly thruster: Sprite;
  private time = 0;

  constructor(root: Container, renderer: Renderer, rect: Rect, rt: InvadersRuntime, tex: InvaderTextures) {
    this.root = root;
    this.rt = rt;
    this.tex = tex;
    this.rect = rect;
    this.glowTex = makeGlowTexture(renderer);
    const dotTex = makeDotTexture(renderer);

    this.bg = new Starfield(dotTex, this.glowTex, rect);
    this.fx = new FxLayer(this.glowTex);
    this.hud = new InvadersHudBar({ x: rect.x, y: rect.y, w: rect.w, h: InvadersHudBar.HEIGHT });

    this.thruster = new Sprite(this.glowTex);
    this.thruster.anchor.set(0.5);
    this.thruster.blendMode = 'add';
    this.thruster.tint = 0xffaa55;
    this.ship = new Sprite(tex.ship);
    this.ship.anchor.set(0.5);

    for (const inv of rt.invaders) {
      const t = inv.kind === 'boss' ? tex.boss : inv.kind === 'tough' ? tex.tough : tex.grunt;
      const sp = new Sprite(t);
      sp.anchor.set(0.5);
      this.field.addChild(sp);
      this.invaderRecs.set(inv.id, { sp, flash: 0, hp: inv.hp });
    }
    this.field.addChild(this.thruster, this.ship);

    root.addChild(this.baseFill, this.bg.container, this.field, this.fx.container, this.menuLayer, this.hud.container);
    this.layout();
  }

  // ---- geometry ----------------------------------------------------------
  private layout(): void {
    this.baseFill.clear().rect(this.rect.x, this.rect.y, this.rect.w, this.rect.h).fill(Theme.mantle);
    const below: Rect = {
      x: this.rect.x, y: this.rect.y + InvadersHudBar.HEIGHT,
      w: this.rect.w, h: this.rect.h - InvadersHudBar.HEIGHT,
    };
    this.sq = squareOf(below);
  }

  private cellW(): number { return this.sq.w / this.rt.lanes; }
  private cellH(): number { return this.sq.h / InvadersRuntime.FIELD_ROWS; }
  private unit(): number { return Math.min(this.cellW(), this.cellH()); }
  private px(x: number): number { return this.sq.x + (x + 0.5) * this.cellW(); }
  private py(row: number): number { return this.sq.y + (row + 0.5) * this.cellH(); }

  resize(rect: Rect): void {
    this.rect = rect;
    this.layout();
    this.bg.resize(rect);
    this.hud.resize({ x: rect.x, y: rect.y, w: rect.w, h: InvadersHudBar.HEIGHT });
    if (this.menu) { this.rebuildMenu(); }
  }

  private rebuildMenu(): void {
    this.menuLayer.removeChildren();
    this.menu = new ArmoryMenu(this.sq, this.rt, this.tex, this.glowTex);
    this.menuLayer.addChild(this.menu.container);
  }

  // True while transient fx are still animating (lets the level loop run them out).
  busy(): boolean { return this.fx.busy(); }

  destroy(): void {
    this.root.removeChild(this.baseFill, this.bg.container, this.field, this.fx.container, this.menuLayer, this.hud.container);
  }

  // ---- per-frame ---------------------------------------------------------
  update(dtMs: number, hint?: string): void {
    this.time += dtMs;
    this.bg.update(dtMs);
    this.fx.update(dtMs);
    this.drainEvents();

    const inMenu = this.rt.mode === 'menu';
    this.field.visible = !inMenu;
    this.fx.container.visible = !inMenu;
    this.hud.container.visible = !inMenu;
    if (inMenu) {
      if (!this.menu) this.rebuildMenu();
      this.menu!.update(dtMs, this.rt);
      return;
    }
    if (this.menu) { this.menuLayer.removeChildren(); this.menu = null; }

    this.updateInvaders(dtMs);
    this.updateBullets();
    this.updateShip();
    this.updateExplosions();
    this.hud.update(this.rt, hint);

    const off = this.fx.shakeOffset();
    this.field.position.set(off.x, off.y);
    this.fx.container.position.set(off.x, off.y);
  }

  private drainEvents(): void {
    const unit = this.unit();
    const noseY = this.sq.y + this.sq.h - unit * 0.6 - 4;
    for (const e of this.rt.drainFx()) {
      if (e.kind === 'kill') {
        this.fx.ring(this.px(e.x), this.py(e.y), unit * 1.8);
        this.fx.popup(this.px(e.x), this.py(e.y) - unit * 0.3, e.points, this.cellH());
        this.fx.shake(3);
      } else if (e.kind === 'shot') {
        this.fx.flash(this.px(e.lane), noseY, unit * 0.5, 0xfff2aa, 80);
      } else if (e.kind === 'bossBlocked') {
        this.fx.flash(this.px(e.x), this.py(e.y), unit * 0.6, 0xffffff, 120);
      } else if (e.kind === 'shipHit') {
        this.fx.ring(this.px(e.lane), this.py(this.rt.shipRow()), unit * 2.2, 0xff8855);
        this.fx.shake(10);
      }
    }
  }

  private updateInvaders(dtMs: number): void {
    const { phase } = this.rt.marchBeat();
    const unit = this.unit();
    for (const inv of this.rt.invaders) {
      const rec = this.invaderRecs.get(inv.id);
      if (!rec) continue;
      if (!inv.alive) { rec.sp.visible = false; continue; }
      rec.sp.visible = true;

      if (inv.hp < rec.hp) { rec.flash = HIT_FLASH_MS; rec.hp = inv.hp; }
      rec.flash = Math.max(0, rec.flash - dtMs);

      const h = unit * (inv.kind === 'boss' ? 1.2 : 0.82);
      const aspect = rec.sp.texture.width / rec.sp.texture.height;
      // March pose: squash-and-stretch + horizontal mirror on alternating beats.
      const squash = phase === 1;
      rec.sp.height = h * (squash ? 0.88 : 1);
      rec.sp.width = h * aspect * (squash ? 1.12 : 1) * (squash && inv.kind !== 'boss' ? -1 : 1);
      rec.sp.x = this.px(inv.lane);
      rec.sp.y = this.py(this.rt.effRow(inv));
      rec.sp.tint = rec.flash > 0 ? 0xff6666 : 0xffffff;
      rec.sp.alpha = inv.kind === 'tough' && inv.hp <= 1 ? 0.6 : 1;
    }
  }

  private updateBullets(): void {
    const cellH = this.cellH();
    while (this.bulletRecs.length < this.rt.bullets.length) {
      const sp = new Sprite(this.tex.shotParallel);
      sp.anchor.set(0.5);
      const trail = new Sprite(this.glowTex);
      trail.anchor.set(0.5);
      trail.blendMode = 'add';
      this.field.addChild(trail, sp);
      this.bulletRecs.push({ sp, trail });
    }
    this.bulletRecs.forEach((rec, i) => {
      const b = this.rt.bullets[i];
      if (!b) { rec.sp.visible = false; rec.trail.visible = false; return; }
      const t = b.style === 'dispersed' ? this.tex.shotDispersed
        : b.style === 'single' ? this.tex.shotSingle
        : b.style === 'enemy' ? this.tex.shotEnemy
        : this.tex.shotParallel;
      rec.sp.texture = t;
      const h = cellH * 0.6;
      rec.sp.height = h;
      rec.sp.width = h * (t.width / t.height);
      rec.sp.x = this.px(b.x);
      rec.sp.y = this.py(b.y);
      rec.sp.visible = true;
      // Glow trail stretched behind the direction of travel.
      rec.trail.tint = b.fromEnemy ? Theme.red : 0x88ffff;
      rec.trail.alpha = 0.5;
      rec.trail.width = h * 0.5;
      rec.trail.height = h * 1.4;
      rec.trail.x = rec.sp.x;
      rec.trail.y = rec.sp.y + (b.fromEnemy ? -h * 0.7 : h * 0.7);
      rec.trail.visible = true;
    });
  }

  private updateShip(): void {
    const unit = this.unit();
    const shipH = unit * 0.6;
    const t = this.tex.ship;
    this.ship.height = shipH;
    this.ship.width = shipH * (t.width / t.height);
    this.ship.x = this.px(this.rt.shipLane);
    this.ship.y = this.sq.y + this.sq.h - shipH / 2 - 4;
    // Thruster flicker: two incommensurate sines so it never settles.
    const flick = 0.55 + 0.3 * Math.sin(this.time * 0.02) * Math.sin(this.time * 0.013);
    this.thruster.width = shipH * 0.5;
    this.thruster.height = shipH * 0.7;
    this.thruster.x = this.ship.x;
    this.thruster.y = this.ship.y + shipH * 0.65;
    this.thruster.alpha = flick;
  }

  private updateExplosions(): void {
    const frames = this.tex.explosion;
    const unit = this.unit();
    if (!frames.length) return;
    while (this.explosionSprites.length < this.rt.explosions.length) {
      const sp = new Sprite(frames[0]);
      sp.anchor.set(0.5);
      sp.blendMode = 'add';
      this.field.addChild(sp);
      this.explosionSprites.push(sp);
    }
    this.explosionSprites.forEach((sp, i) => {
      const e = this.rt.explosions[i];
      if (!e) { sp.visible = false; return; }
      const fi = Math.min(frames.length - 1, Math.floor((e.t / EXPLOSION_MS) * frames.length));
      const tex = frames[fi];
      sp.texture = tex;
      const h = unit * 1.7;
      sp.height = h;
      sp.width = h * (tex.width / tex.height);
      sp.x = this.px(e.x);
      sp.y = this.py(e.y);
      sp.visible = true;
    });
  }
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors. (`src/render/pixi/invaders.ts` still exists and compiles; it is removed in Task 8.)

- [ ] **Step 3: Commit**

```bash
git add src/render/pixi/invaders/scene.ts
git commit -m "feat(world5): persistent InvadersScene — layers, pools, march pose, event-driven fx"
```

---

### Task 8: Integration — main.ts switch-over, delete old renderer

**Files:**
- Modify: `src/main.ts`
- Delete: `src/render/pixi/invaders.ts`

- [ ] **Step 1: Confirm the old module's only consumer is main.ts**

Run: `grep -rn "render/pixi/invaders" src/ tests/`
Expected: matches only in `src/main.ts` (the import line) and the `src/render/pixi/invaders/` folder itself.

- [ ] **Step 2: Update the import in `src/main.ts`**

Replace:
```ts
import { renderInvaders, type InvaderTextures } from './render/pixi/invaders';
```
with:
```ts
import { InvadersScene, type InvaderTextures } from './render/pixi/invaders/scene';
```

- [ ] **Step 3: Rework `playInvadersLevel` to drive the scene**

In `src/main.ts`, inside `playInvadersLevel` (currently ~line 454):

1. After `const rt = new InvadersRuntime(level.invaders!);` add:
```ts
      let scene: InvadersScene | null = null;
      let sceneW = 0, sceneH = 0;
```
2. Replace the body of the tick between `rt.update(dt);` and `renderHud(...)`:

Old:
```ts
        rt.update(dt);
        const rect = { x: 0, y: 0, w: pixi.app.screen.width, h: pixi.app.screen.height };

        const hint = rt.mode === 'menu' ? undefined
          : level.promptMode === 'always' ? 'C-b ←/→ move · Space fire · C-b n weapons · Esc pause'
          : undefined;
        renderInvaders(pixi.playfield, rect, rt, tex, hint);
```
New:
```ts
        rt.update(dt);
        const rect = { x: 0, y: 0, w: pixi.app.screen.width, h: pixi.app.screen.height };

        const hint = rt.mode === 'menu' ? undefined
          : level.promptMode === 'always' ? 'C-b ←/→ move · Space fire · C-b n weapons · Esc pause'
          : undefined;
        if (!scene) {
          scene = new InvadersScene(pixi.playfield, pixi.app.renderer, rect, rt, tex);
          sceneW = rect.w; sceneH = rect.h;
        } else if (rect.w !== sceneW || rect.h !== sceneH) {
          scene.resize(rect);
          sceneW = rect.w; sceneH = rect.h;
        }
        scene.update(dt, hint);
```
3. Let transient fx (popups, shake) finish before the report. Replace the loop-end condition:

Old:
```ts
        if (rt.status === 'playing' || rt.explosions.length > 0) { raf = requestAnimationFrame(tick); return; }
```
New:
```ts
        if (rt.status === 'playing' || rt.explosions.length > 0 || scene.busy()) { raf = requestAnimationFrame(tick); return; }
```
4. After `cancelAnimationFrame(raf);` (loop end) add:
```ts
        scene.destroy();
```
5. In the `attachPause` config, extend cleanup so quitting from pause also tears the scene down:

Old:
```ts
        cleanup: () => { handle.detach(); cancelAnimationFrame(raf); },
```
New:
```ts
        cleanup: () => { handle.detach(); cancelAnimationFrame(raf); scene?.destroy(); },
```

- [ ] **Step 4: Delete the old renderer**

```bash
git rm src/render/pixi/invaders.ts
```

- [ ] **Step 5: Full gates**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all suites PASS.

- [ ] **Step 6: Manual smoke test**

Run: `npm run dev`, open the printed URL, enter a World 5 level. Verify:
- Starfield drifts behind the battle; HUD bar shows score / weapon / remaining / hint.
- Invaders march (squash + mirror flip), beat audibly faster as ranks thin… visually faster, rather.
- Firing: muzzle flash + glow-trailed bullets; kills: explosion + ring + floating `+100/+250` + small shake.
- Tough invaders flash red on first hit, then dim.
- Boss level: ordinary shots produce a white clink flash on the boss.
- `C-b n` opens the Armory (starfield continues behind it); selection glows and pulses; `C-b z` moves the ★ tag; `C-b p` returns; world frozen meanwhile.
- Ship death: big ring + strong shake, then the report appears after fx settle.
- Resize the browser window mid-battle: layout recenters, no stretching.

- [ ] **Step 7: Commit**

```bash
git add src/main.ts
git commit -m "feat(world5): drive battle via persistent InvadersScene; retire renderInvaders"
```

---

## Plan self-review notes

- Spec coverage: atmosphere (Task 3), juice — march/flash/thruster/trails/shake (Tasks 4, 7), HUD + popups (Tasks 5, 7), Armory menu (Task 6), engine events + march clock (Tasks 1–2), integration/resize/busy-drain (Task 8). Boss-clink covered in Tasks 1 and 7.
- Out of scope per spec: no sound, no new sprites, no other-world refactors, no gameplay tuning.
- Type consistency: `InvaderTextures` lives in `textures.ts`, re-exported by `scene.ts` so `main.ts` keeps a single import site; `drainFx`/`marchBeat`/`marchBeatMs`/`busy`/`resize`/`destroy` names match across tasks.
