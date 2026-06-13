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
import { sfx } from '../../../audio/sfx';

export type { InvaderTextures } from './textures';

const HIT_FLASH_MS = 120;

// The four descending march-heartbeat notes, cycled one per beat step.
const MARCH_STEPS = ['inv-march-0', 'inv-march-1', 'inv-march-2', 'inv-march-3'] as const;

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
// flashes) → hud (bottom strip). Screen shake offsets field+fx only. Built once per level;
// update() moves sprites and drains engine FX events each frame.
export class InvadersScene {
  private readonly root: Container;
  private readonly rt: InvadersRuntime;
  private readonly tex: InvaderTextures;
  private readonly glowTex: Texture;
  private readonly dotTex: Texture;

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
  private lastMarchPhase = 0; // tracks marchBeat().phase to fire one step sound per flip
  private marchStep = 0;      // index into MARCH_STEPS, advanced each beat

  constructor(root: Container, renderer: Renderer, rect: Rect, rt: InvadersRuntime, tex: InvaderTextures) {
    this.root = root;
    this.rt = rt;
    this.tex = tex;
    this.rect = rect;
    this.glowTex = makeGlowTexture(renderer);
    this.dotTex = makeDotTexture(renderer);

    this.bg = new Starfield(this.dotTex, this.glowTex, rect);
    this.fx = new FxLayer(this.glowTex);
    this.hud = new InvadersHudBar(this.hudRect(rect));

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
    const above: Rect = {
      x: this.rect.x, y: this.rect.y,
      w: this.rect.w, h: this.rect.h - InvadersHudBar.HEIGHT,
    };
    this.sq = squareOf(above);
  }

  // The strip hugs the bottom edge, clear of the global HUD overlay at the top.
  private hudRect(rect: Rect): Rect {
    return { x: rect.x, y: rect.y + rect.h - InvadersHudBar.HEIGHT, w: rect.w, h: InvadersHudBar.HEIGHT };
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
    this.hud.resize(this.hudRect(rect));
    if (this.menu) { this.rebuildMenu(); }
  }

  private rebuildMenu(): void {
    // Destroy children (not just detach): menu Texts/Graphics are per-build.
    // Never pass texture/style options here — glow texture and TextStyles are shared.
    for (const c of this.menuLayer.removeChildren()) c.destroy({ children: true });
    this.menu = new ArmoryMenu(this.sq, this.rt, this.tex, this.glowTex);
    this.menuLayer.addChild(this.menu.container);
  }

  // True while transient fx are still animating (lets the level loop run them out).
  busy(): boolean { return this.fx.busy(); }

  destroy(): void {
    this.root.removeChild(this.baseFill, this.bg.container, this.field, this.fx.container, this.menuLayer, this.hud.container);
    this.fx.destroy(); // disposes live + pooled fx objects, then its container
    this.baseFill.destroy();
    // children:true disposes sprites/texts; shared textures/styles survive
    // (default destroy options leave texture + style alone).
    this.bg.container.destroy({ children: true });
    this.field.destroy({ children: true });
    this.menuLayer.destroy({ children: true });
    this.hud.container.destroy({ children: true });
    // Generated per scene, safe to free once nothing references them.
    this.glowTex.destroy(true);
    this.dotTex.destroy(true);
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
    if (this.menu) {
      for (const c of this.menuLayer.removeChildren()) c.destroy({ children: true });
      this.menu = null;
    }

    // March heartbeat: one descending bass note per beat step. The engine
    // freezes the phase in menu mode and stops it once the level ends, so this
    // naturally falls silent there.
    const phase = this.rt.marchBeat().phase;
    if (phase !== this.lastMarchPhase) {
      this.lastMarchPhase = phase;
      this.marchStep = (this.marchStep + 1) % MARCH_STEPS.length;
      if (this.rt.status === 'playing') sfx.play(MARCH_STEPS[this.marchStep]);
    }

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
        sfx.play('inv-explode');
      } else if (e.kind === 'shot') {
        this.fx.flash(this.px(e.lane), noseY, unit * 0.5, 0xfff2aa, 80);
        sfx.play('inv-shot');
      } else if (e.kind === 'bossBlocked') {
        this.fx.flash(this.px(e.x), this.py(e.y), unit * 0.6, 0xffffff, 120);
        sfx.play('inv-clink');
      } else if (e.kind === 'shipHit') {
        this.fx.ring(this.px(e.lane), this.py(this.rt.shipRow()), unit * 2.2, 0xff8855);
        this.fx.shake(10);
        sfx.play('inv-ship');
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
      rec.sp.width = h * aspect * (squash ? 1.12 : 1);
      // Mirror on the squash beat. Pixi's width setter preserves the current
      // scale sign, so the flip must be set explicitly on scale.x.
      if (inv.kind !== 'boss') rec.sp.scale.x = Math.abs(rec.sp.scale.x) * (squash ? -1 : 1);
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
