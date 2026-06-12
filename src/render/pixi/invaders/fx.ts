import { Container, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { Theme } from '../../../theme/theme';

const popupStyle = new TextStyle({ fill: Theme.yellow, fontSize: 14, fontFamily: 'monospace', fontWeight: 'bold' });

const POPUP_MS = 900;

// Live-effect caps (spec: overflow reuses the oldest effect's display object).
const MAX_GLOWS = 40;
const MAX_POPUPS = 16;

interface Popup { t: Text; age: number; x: number; y: number; rise: number }
interface Glow { sp: Sprite; age: number; life: number; from: number; to: number; baseAlpha: number }

// Transient effects: expanding glow rings, short flashes, floating score
// popups, and screen shake. Display objects come from bounded pools (overflow
// recycles the oldest effect); steady-state allocation is negligible.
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

  private retireOldestGlowIfFull(): void {
    if (this.glows.length < MAX_GLOWS) return;
    const old = this.glows.shift()!;
    old.sp.visible = false;
    this.container.removeChild(old.sp);
    this.glowPool.push(old.sp);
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
    this.retireOldestGlowIfFull();
    const sp = this.takeGlow(tint);
    sp.x = x; sp.y = y;
    this.glows.push({ sp, age: 0, life: 600, from: size * 0.4, to: size * 1.8, baseAlpha: 0.9 });
  }

  // Short bright pop (muzzle flash, boss clink).
  flash(x: number, y: number, size: number, tint = 0xffffff, life = 90): void {
    this.retireOldestGlowIfFull();
    const sp = this.takeGlow(tint);
    sp.x = x; sp.y = y;
    this.glows.push({ sp, age: 0, life: Math.max(1, life), from: size, to: size * 1.3, baseAlpha: 1 });
  }

  // Floating "+NNN" score popup, rising `rise` px while fading.
  popup(x: number, y: number, points: number, rise: number): void {
    if (this.popups.length >= MAX_POPUPS) {
      const old = this.popups.shift()!;
      old.t.visible = false;
      this.container.removeChild(old.t);
      this.popupPool.push(old.t);
    }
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

  // Dispose live + pooled display objects (pooled ones are detached, so a
  // container destroy would miss them). Shared texture/style are left alone.
  destroy(): void {
    for (const g of this.glows) g.sp.destroy();
    for (const p of this.popups) p.t.destroy();
    for (const sp of this.glowPool) sp.destroy();
    for (const t of this.popupPool) t.destroy();
    this.glows = []; this.popups = [];
    this.glowPool = []; this.popupPool = [];
    this.container.destroy();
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
