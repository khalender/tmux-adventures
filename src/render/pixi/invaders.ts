import { Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import type { Rect } from '../../model/types';
import { Theme } from '../../theme/theme';
import { InvadersRuntime, EXPLOSION_MS } from '../../engine/invaders';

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

// Draw a texture centered at (cx,cy), scaled to `h` tall while preserving aspect.
function placeAspect(sprite: Sprite, tex: Texture, cx: number, cy: number, h: number): void {
  sprite.anchor.set(0.5);
  sprite.height = h;
  sprite.width = h * (tex.width / tex.height);
  sprite.x = cx;
  sprite.y = cy;
}

// A centered square sub-region of `rect`, so content never stretches on a wide
// (width-fit) window.
function squareOf(rect: Rect): Rect {
  const side = Math.min(rect.w, rect.h);
  return { x: rect.x + (rect.w - side) / 2, y: rect.y + (rect.h - side) / 2, w: side, h: side };
}

const titleStyle = new TextStyle({ fill: Theme.text, fontSize: 18, fontFamily: 'monospace', fontWeight: 'bold' });
const labelStyle = new TextStyle({ fill: Theme.subtext, fontSize: 13, fontFamily: 'monospace' });
const tagStyle = new TextStyle({ fill: Theme.yellow, fontSize: 11, fontFamily: 'monospace', fontWeight: 'bold' });

// Re-renders the whole scene each frame. In 'battle' mode it draws the lane
// panes, ship, invaders and bullets; in 'menu' mode it draws the 3-weapon
// selection panes (mirroring a second tmux window).
export function renderInvaders(root: Container, rect: Rect, rt: InvadersRuntime, tex: InvaderTextures, hint?: string): void {
  root.removeChildren();
  root.addChild(new Graphics().rect(rect.x, rect.y, rect.w, rect.h).fill(Theme.base));

  // Render everything inside a centered square so a wide window can't stretch it.
  const sq = squareOf(rect);

  if (rt.mode === 'menu') { renderMenu(root, sq, rt, tex); return; }

  // A top header strip carries the control hint, clear of the ship below.
  const headerH = Math.min(sq.h * 0.08, 40);
  if (hint) {
    const t = new Text({ text: hint, style: labelStyle });
    t.x = sq.x + sq.w / 2 - t.width / 2;
    t.y = sq.y + headerH / 2 - t.height / 2;
    root.addChild(t);
  }

  const cols = rt.lanes;
  const rows = InvadersRuntime.FIELD_ROWS;
  const fieldY = sq.y + headerH;
  const fieldH = sq.h - headerH;
  const cellW = sq.w / cols;
  const cellH = fieldH / rows;
  // Horizontal mapping takes fractional lane coords (x); vertical takes row coords.
  const px = (x: number): number => sq.x + (x + 0.5) * cellW;
  const py = (row: number): number => fieldY + (row + 0.5) * cellH;
  const unit = Math.min(cellW, cellH);

  // Invaders.
  for (const inv of rt.invaders) {
    if (!inv.alive) continue;
    const t = inv.kind === 'boss' ? tex.boss : inv.kind === 'tough' ? tex.tough : tex.grunt;
    const sp = new Sprite(t);
    placeAspect(sp, t, px(inv.lane), py(rt.effRow(inv)), unit * (inv.kind === 'boss' ? 1.2 : 0.82));
    root.addChild(sp);
    if (inv.kind === 'tough' && inv.hp <= 1) sp.alpha = 0.6; // damaged tough
  }

  // Bullets — sprite projectiles, positioned by fractional x so dispersed shots fan out.
  for (const b of rt.bullets) {
    const t = b.style === 'dispersed' ? tex.shotDispersed
      : b.style === 'single' ? tex.shotSingle
      : b.style === 'enemy' ? tex.shotEnemy
      : tex.shotParallel;
    const sp = new Sprite(t);
    placeAspect(sp, t, px(b.x), py(b.y), cellH * 0.6);
    root.addChild(sp);
  }

  // Ship — pinned to the bottom of the square, centered in its lane.
  const shipH = unit * 0.6;
  const ship = new Sprite(tex.ship);
  placeAspect(ship, tex.ship, px(rt.shipLane), sq.y + sq.h - shipH / 2 - 4, shipH);
  root.addChild(ship);

  // Explosions — play the frame sequence at each blast, additively blended.
  const frames = tex.explosion;
  if (frames.length) {
    for (const e of rt.explosions) {
      const fi = Math.min(frames.length - 1, Math.floor((e.t / EXPLOSION_MS) * frames.length));
      const sp = new Sprite(frames[fi]);
      sp.blendMode = 'add';
      placeAspect(sp, frames[fi], px(e.x), py(e.y), unit * 1.7);
      root.addChild(sp);
    }
  }
}

const WEAPON_LABEL: Record<string, string> = { dispersed: 'dispersed', parallel: 'parallel', single: 'single strong' };

function renderMenu(root: Container, rect: Rect, rt: InvadersRuntime, tex: InvaderTextures): void {
  const title = new Text({ text: 'WEAPON SELECTION', style: titleStyle });
  title.x = rect.x + rect.w / 2 - title.width / 2;
  title.y = rect.y + rect.h * 0.14;
  root.addChild(title);
  const sub = new Text({ text: 'C-b ←/→ choose · C-b z equip · C-b p back to battle', style: labelStyle });
  sub.x = rect.x + rect.w / 2 - sub.width / 2;
  sub.y = title.y + 26;
  root.addChild(sub);

  const n = rt.weapons.length;
  const paneW = Math.min(rect.w * 0.24, 190);
  const gap = paneW * 0.2;
  const paneH = paneW;
  const totalW = n * paneW + (n - 1) * gap;
  const startX = rect.x + (rect.w - totalW) / 2;
  const y = rect.y + rect.h / 2 - paneH / 2 + 24;

  rt.weapons.forEach((w, i) => {
    const x = startX + i * (paneW + gap);
    const selected = i === rt.weaponIndex;
    const equipped = w === rt.equipped;
    const box = new Graphics().roundRect(x, y, paneW, paneH, 14)
      .fill(selected ? Theme.surface1 : Theme.surface0)
      .stroke({ width: selected ? 4 : 2, color: selected ? Theme.yellow : Theme.surface1 });
    root.addChild(box);
    drawWeaponPreview(root, w, x + paneW / 2, y + paneH * 0.52, paneW, tex);

    const label = new Text({ text: `${i + 1}· ${WEAPON_LABEL[w] ?? w}`, style: labelStyle });
    label.x = x + paneW / 2 - label.width / 2;
    label.y = y + paneH + 8;
    root.addChild(label);

    if (equipped) {
      const tag = new Text({ text: '★ EQUIPPED', style: tagStyle });
      tag.x = x + paneW / 2 - tag.width / 2;
      tag.y = y + 8;
      root.addChild(tag);
    }
  });
}

// One projectile sprite, centered at (cx,cy), `h` tall, optionally rotated.
function bolt(root: Container, t: Texture, cx: number, cy: number, h: number, rot = 0): void {
  const s = new Sprite(t);
  s.anchor.set(0.5);
  s.height = h;
  s.width = h * (t.width / t.height);
  s.x = cx; s.y = cy; s.rotation = rot;
  root.addChild(s);
}

// Preview each weapon using its real projectile sprite(s) so the menu matches
// what you actually fire: parallel = a tight trio, dispersed = a fan, single = one bolt.
function drawWeaponPreview(root: Container, weapon: string, cx: number, cy: number, size: number, tex: InvaderTextures): void {
  if (weapon === 'single') {
    bolt(root, tex.shotSingle, cx, cy, size * 0.6);
  } else if (weapon === 'parallel') {
    const h = size * 0.5;
    for (const dx of [-0.22, 0, 0.22]) bolt(root, tex.shotParallel, cx + dx * size, cy, h);
  } else {
    const h = size * 0.5;
    bolt(root, tex.shotDispersed, cx, cy, h);
    bolt(root, tex.shotDispersed, cx - size * 0.18, cy, h, -0.42);
    bolt(root, tex.shotDispersed, cx + size * 0.18, cy, h, 0.42);
  }
}
