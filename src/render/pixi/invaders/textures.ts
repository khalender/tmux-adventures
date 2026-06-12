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
  const tex = renderer.generateTexture(g);
  g.destroy(true);
  return tex;
}

// 4px white dot for stars (scaled/alpha-varied per star).
export function makeDotTexture(renderer: Renderer): Texture {
  const g = new Graphics().circle(2, 2, 2).fill(0xffffff);
  const tex = renderer.generateTexture(g);
  g.destroy(true);
  return tex;
}
