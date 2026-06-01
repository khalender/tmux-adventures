import { Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import { Theme } from '../../theme/theme';
import type { Rect } from '../../model/types';
import type { MazeRuntime } from '../../engine/maze';

const exitStyle = new TextStyle({ fill: Theme.base, fontSize: 16, fontFamily: 'monospace', fontWeight: 'bold' });

// Re-renders the whole maze each frame (small grids; simplicity over diffing).
export function renderMaze(root: Container, rect: Rect, rt: MazeRuntime, ghost: Texture, opts?: { flash?: boolean }): void {
  root.removeChildren();

  const cell = Math.floor(Math.min(rect.w / rt.width, rect.h / rt.height));
  const gridW = cell * rt.width;
  const gridH = cell * rt.height;
  const ox = rect.x + Math.floor((rect.w - gridW) / 2);
  const oy = rect.y + Math.floor((rect.h - gridH) / 2);

  const wallColor = opts?.flash ? Theme.red : Theme.surface1;
  const walls = new Graphics();
  const floors = new Graphics();

  for (let y = 0; y < rt.height; y++) {
    for (let x = 0; x < rt.width; x++) {
      const px = ox + x * cell;
      const py = oy + y * cell;
      if (rt.cellAt(x, y) === '#') {
        walls.rect(px, py, cell, cell);
      } else {
        floors.rect(px + 1, py + 1, cell - 2, cell - 2);
      }
    }
  }
  floors.fill(Theme.base);
  walls.fill(wallColor);
  root.addChild(floors, walls);

  // Exit — glowing green door with an E glyph.
  const ex = ox + rt.exit.x * cell;
  const ey = oy + rt.exit.y * cell;
  const door = new Graphics().roundRect(ex + 2, ey + 2, cell - 4, cell - 4, 4).fill(Theme.green);
  root.addChild(door);
  const eGlyph = new Text({ text: 'E', style: exitStyle });
  eGlyph.x = ex + cell / 2 - eGlyph.width / 2;
  eGlyph.y = ey + cell / 2 - eGlyph.height / 2;
  root.addChild(eGlyph);

  // Hero — ghost sprite, ~90% of the cell, centered.
  const sprite = new Sprite(ghost);
  const size = cell * 0.9;
  sprite.width = size;
  sprite.height = size;
  sprite.x = ox + rt.hero.x * cell + (cell - size) / 2;
  sprite.y = oy + rt.hero.y * cell + (cell - size) / 2;
  root.addChild(sprite);
}
