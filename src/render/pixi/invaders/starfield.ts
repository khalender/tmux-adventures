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
    for (const c of this.container.removeChildren()) c.destroy();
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
