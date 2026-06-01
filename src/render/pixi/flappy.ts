import { Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import type { Rect } from '../../model/types';
import { Theme } from '../../theme/theme';
import { FlappyRuntime } from '../../engine/flappy';

export interface FlappySidebar {
  recentKeys: string[];
}

const labelStyle = new TextStyle({ fill: Theme.subtext, fontSize: 11, fontFamily: 'monospace' });
const valueStyle = new TextStyle({ fill: Theme.text, fontSize: 15, fontFamily: 'monospace' });
const keysStyle = new TextStyle({ fill: Theme.teal, fontSize: 12, fontFamily: 'monospace' });

// Re-renders the whole flappy scene each frame: a 4-pane tmux-style sidebar on
// the left, the scrolling playfield on the right.
export function renderFlappy(root: Container, rect: Rect, rt: FlappyRuntime, ghost: Texture, sidebar: FlappySidebar): void {
  root.removeChildren();

  const sidebarW = Math.round(rect.w * 0.22);
  const playX = rect.x + sidebarW;
  const playY = rect.y;
  const playW = rect.w - sidebarW;
  const playH = rect.h;

  // ---- Left sidebar: four stacked "screens" -----------------------------
  const pad = 4;
  const boxH = (rect.h - pad * 5) / 4;
  const boxX = rect.x + pad;
  const boxW = sidebarW - pad * 2;

  const drawBox = (i: number, label: string): { y: number; h: number } => {
    const y = rect.y + pad + i * (boxH + pad);
    const g = new Graphics()
      .roundRect(boxX, y, boxW, boxH, 5)
      .fill(Theme.mantle)
      .stroke({ width: 2, color: Theme.surface1 });
    root.addChild(g);
    const lab = new Text({ text: label, style: labelStyle });
    lab.x = boxX + 8; lab.y = y + 7;
    root.addChild(lab);
    return { y, h: boxH };
  };

  // scr0 — SCORE (distance in metres)
  const b0 = drawBox(0, 'scr0  SCORE');
  const score = new Text({ text: `${Math.floor(rt.distance)} m`, style: valueStyle });
  score.x = boxX + 8; score.y = b0.y + 26;
  root.addChild(score);

  // scr1 — COMBO (pillars cleared)
  const b1 = drawBox(1, 'scr1  COMBO');
  const combo = new Text({ text: `clean ×${rt.passed}`, style: valueStyle });
  combo.x = boxX + 8; combo.y = b1.y + 26;
  root.addChild(combo);

  // scr2 — NEXT (mini preview of the next gap's height/position)
  const b2 = drawBox(2, 'scr2  NEXT');
  const next = rt.nextGap();
  if (next) {
    const previewX = boxX + 10;
    const previewY = b2.y + 24;
    const previewW = boxW - 20;
    const previewH = b2.h - 30;
    if (previewH > 4 && previewW > 4) {
      // frame for the whole play column
      root.addChild(new Graphics().roundRect(previewX, previewY, previewW, previewH, 3).fill(Theme.surface0));
      // the gap, mapped from play units to the preview box
      const gy = previewY + (next.y / FlappyRuntime.PLAY_H) * previewH;
      const gh = Math.max(2, (next.h / FlappyRuntime.PLAY_H) * previewH);
      root.addChild(new Graphics().roundRect(previewX, gy, previewW, gh, 2).fill(Theme.green));
    }
  } else {
    const none = new Text({ text: '—', style: valueStyle });
    none.x = boxX + 8; none.y = b2.y + 26;
    root.addChild(none);
  }

  // scr3 — KEYS (recent keystroke log)
  const b3 = drawBox(3, 'scr3  KEYS');
  const keys = new Text({ text: sidebar.recentKeys.slice(-4).join(' '), style: keysStyle });
  keys.x = boxX + 8; keys.y = b3.y + 26;
  root.addChild(keys);

  // ---- Right playfield --------------------------------------------------
  const sx = (vx: number): number => playX + (vx / FlappyRuntime.PLAY_W) * playW;
  const sy = (vy: number): number => playY + (vy / FlappyRuntime.PLAY_H) * playH;

  // Background.
  root.addChild(new Graphics().rect(playX, playY, playW, playH).fill(Theme.base));

  // Deadly ceiling and floor bands.
  const band = Math.max(3, playH * 0.02);
  root.addChild(new Graphics().rect(playX, playY, playW, band).fill(Theme.red));
  root.addChild(new Graphics().rect(playX, playY + playH - band, playW, band).fill(Theme.red));

  // Pillars: two rectangles per pillar (above and below the gap).
  const pw = (FlappyRuntime.PILLAR_W / FlappyRuntime.PLAY_W) * playW;
  for (const p of rt.pillars) {
    const px = sx(p.x);
    const topH = sy(p.gapY) - playY;
    const botY = sy(p.gapY + p.gapH);
    const botH = playY + playH - botY;
    if (topH > 0) {
      root.addChild(new Graphics().rect(px, playY, pw, topH).fill(Theme.surface1).stroke({ width: 1, color: Theme.red }));
    }
    if (botH > 0) {
      root.addChild(new Graphics().rect(px, botY, pw, botH).fill(Theme.surface1).stroke({ width: 1, color: Theme.red }));
    }
  }

  // Character sprite — fixed x, variable y, centered on its point. We animate it
  // a little to give it life: it tilts with vertical velocity (nose up when
  // rising, down when falling) and bobs gently as the world scrolls past.
  const targetH = (FlappyRuntime.GHOST_SIZE / FlappyRuntime.PLAY_H) * playH * 1.5;
  const sprite = new Sprite(ghost);
  sprite.anchor.set(0.5);
  sprite.height = targetH;
  sprite.scale.x = sprite.scale.y; // preserve the artwork's aspect ratio
  // Tilt: clamp(vy * k) radians. Falling (vy > 0) tips the nose down.
  sprite.rotation = Math.max(-0.45, Math.min(0.7, rt.vy * 0.012));
  const bob = Math.sin(rt.distance * 0.35) * (targetH * 0.05);
  sprite.x = sx(FlappyRuntime.GHOST_X);
  sprite.y = sy(rt.ghostY) + bob;
  root.addChild(sprite);
}
