import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { Rect } from '../../../model/types';
import { Theme } from '../../../theme/theme';
import type { InvadersRuntime } from '../../../engine/invaders';

const HUD_H = 26;

const slot = (fill: number): TextStyle =>
  new TextStyle({ fill, fontSize: 12, fontFamily: 'monospace', fontWeight: 'bold' });
const hintStyle = new TextStyle({ fill: Theme.subtext, fontSize: 11, fontFamily: 'monospace' });

// Bottom status strip (tmux-style): SCORE · weapon · invaders remaining ·
// control hint. Replaces the old floating hint text; stays still while the
// field shakes. Positioned by the scene; the border is drawn on the top edge.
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
      .moveTo(rect.x, rect.y).lineTo(rect.x + rect.w, rect.y)
      .stroke({ width: 1, color: Theme.surface1 });
    const cy = rect.y + HUD_H / 2;
    for (const t of [this.score, this.weapon, this.left, this.hint]) {
      t.anchor.set(0, 0.5);
      t.y = cy;
    }
    this.score.x = rect.x + 12;
    this.weapon.x = rect.x + rect.w * 0.32;
    this.left.x = rect.x + rect.w * 0.55;
  }

  update(rt: InvadersRuntime, hint?: string): void {
    this.score.text = `SCORE ${String(rt.score).padStart(5, '0')}`;
    this.weapon.text = `WPN ${rt.equipped.toUpperCase()}`;
    this.left.text = `×${rt.remaining()} LEFT`;
    this.hint.text = hint ?? '';
    this.hint.visible = this.rect.w >= 420; // hide on narrow layouts to avoid slot overlap
    this.hint.x = this.rect.x + this.rect.w - this.hint.width - 12; // right-aligned
  }
}
