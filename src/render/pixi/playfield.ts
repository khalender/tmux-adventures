import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import type { FruitKind, InsectKind } from '../../content/schema';
import { layout } from '../../model/layout';
import { listLeaves } from '../../model/tree';
import { Theme, roleColor } from '../../theme/theme';
import { activeWindow, type PaneId, type Rect, type SessionState } from '../../model/types';

// Orchard overlay (World 6): entity glyphs, the Joker's bob/taunt, and the
// red flash on a freshly seeded pane. Transient timers are owned by the play
// loop; this renderer just draws the current values each frame.
export interface OrchardView {
  fruits: Map<PaneId, FruitKind>;
  insects: Map<PaneId, InsectKind>;
  jokerPaneId: PaneId | null;
  animMs: number;                  // global clock driving the Joker's bob
  mockMs: number;                  // >0 while the Joker taunts after a dodge
  flashPanes: Map<PaneId, number>; // paneId → remaining seed-flash ms
}

export interface PlayfieldState {
  session: SessionState;
  heroPaneId: PaneId;
  enemyPaneId: PaneId | null;
  decayPaneIds: Set<PaneId>;
  orchard?: OrchardView | null; // fruit/insect/Joker overlay (World 6)
  conceal?: boolean; // hide pane titles until zoomed; show contents only on the zoomed pane
}

export const FRUIT_GLYPH: Record<FruitKind, string> = { apple: '🍎', pear: '🍐', banana: '🍌' };
export const INSECT_GLYPH: Record<InsectKind, string> = { bee: '🐝', cockroach: '🪳', fly: '🪰' };
const SEED_FLASH_MS = 500;

const labelStyle = new TextStyle({ fill: Theme.text, fontSize: 12, fontFamily: 'monospace' });
const contentStyle = new TextStyle({ fill: Theme.subtext, fontSize: 12, fontFamily: 'monospace' });

// Re-renders the whole playfield each frame (small scenes; simplicity over diffing).
export function renderPlayfield(root: Container, rect: Rect, state: PlayfieldState): void {
  root.removeChildren();
  const win = activeWindow(state.session);
  const rects = layout(win, rect);
  const orchard = state.orchard ?? null;

  for (const leaf of listLeaves(win.root)) {
    const r = rects.get(leaf.id);
    if (!r) continue; // hidden by zoom
    const zoomed = leaf.id === win.zoomedPaneId;
    const revealed = !state.conceal || zoomed;
    const fruit = orchard?.fruits.get(leaf.id);
    const insect = orchard?.insects.get(leaf.id);
    const accent = state.decayPaneIds.has(leaf.id) || insect ? Theme.red
      : fruit ? Theme.green
      : leaf.id === orchard?.jokerPaneId ? Theme.mauve
      : roleColor(leaf.role);
    const active = leaf.id === win.activePaneId;
    const g = new Graphics()
      .roundRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8, 6)
      .fill(Theme.surface0)
      .stroke({ width: active ? 3 : 2, color: accent });
    const title = new Text({ text: revealed ? leaf.title : '???', style: labelStyle });
    title.x = r.x + 12; title.y = r.y + 10;
    root.addChild(g, title);
    if (active) root.addChild(fringes(r));

    // Red flash on a pane the Joker just seeded, fading out over its timer.
    const flashLeft = orchard?.flashPanes.get(leaf.id);
    if (flashLeft !== undefined && flashLeft > 0) {
      root.addChild(new Graphics()
        .roundRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8, 6)
        .fill({ color: Theme.red, alpha: 0.35 * (flashLeft / SEED_FLASH_MS) }));
    }

    // Show pane contents only when it's safe to read them: normally for the
    // zoomed pane, and always when not concealing.
    if (revealed && (zoomed || !state.conceal)) {
      leaf.content.forEach((line, i) => {
        const c = new Text({ text: line, style: contentStyle });
        c.x = r.x + 12; c.y = r.y + 30 + i * 16;
        root.addChild(c);
      });
    }

    if (leaf.id === state.heroPaneId) root.addChild(marker(r, '★', Theme.peach, -5));
    if (leaf.id === state.enemyPaneId) root.addChild(marker(r, '☠', Theme.red, -13));
    if (fruit) root.addChild(marker(r, FRUIT_GLYPH[fruit], Theme.green, 8, 44));
    if (insect) root.addChild(marker(r, INSECT_GLYPH[insect], Theme.red, 8, 44));
    if (orchard && leaf.id === orchard.jokerPaneId) renderJoker(root, r, orchard, !!(fruit || insect));
  }
}

// The Joker: large, spotlit, and never still. He bobs while idle, breaks into
// a periodic cackle (rocking + "ha ha"), and after dodging a kill-pane he
// laughs harder ("HAHAHA!"). Sits above the pane's entity when sharing one.
function renderJoker(root: Container, r: Rect, orchard: OrchardView, shared: boolean): void {
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2 + (shared ? -18 : -4);
  const mocking = orchard.mockMs > 0;
  const laughPhase = orchard.animMs % 2800;
  const laughing = mocking || laughPhase < 700;

  root.addChild(new Graphics().circle(cx, cy, 30).fill({ color: Theme.mauve, alpha: 0.18 }));

  const joker = new Text({ text: '🃏', style: new TextStyle({ fill: Theme.mauve, fontSize: 52 }) });
  joker.anchor.set(0.5);
  joker.x = cx;
  joker.y = cy + Math.sin(orchard.animMs / 180) * 5;
  if (laughing) {
    joker.rotation = Math.sin(orchard.animMs / (mocking ? 35 : 60)) * (mocking ? 0.35 : 0.18);
    joker.scale.set(1 + Math.abs(Math.sin(orchard.animMs / 90)) * 0.12);
    const mock = new Text({
      text: mocking ? 'HAHAHA!' : 'ha ha',
      style: new TextStyle({ fill: Theme.mauve, fontSize: mocking ? 18 : 14, fontFamily: 'monospace', fontWeight: 'bold' }),
    });
    mock.anchor.set(0.5);
    mock.x = cx + 34;
    mock.y = joker.y - 30 - Math.sin(orchard.animMs / 120) * 3;
    root.addChild(mock);
  }
  root.addChild(joker);
}

// Fringe ticks just inside every edge of the active pane plus a faint wash —
// the border-width bump alone is too subtle on dense multi-pane grids.
function fringes(r: Rect): Graphics {
  const x0 = r.x + 4, y0 = r.y + 4, x1 = r.x + r.w - 4, y1 = r.y + r.h - 4;
  const len = 6, gap = 12, inset = 10;
  const g = new Graphics()
    .roundRect(x0, y0, x1 - x0, y1 - y0, 6)
    .fill({ color: Theme.teal, alpha: 0.06 });
  for (let x = x0 + inset; x <= x1 - inset; x += gap) {
    g.moveTo(x, y0).lineTo(x, y0 + len);
    g.moveTo(x, y1).lineTo(x, y1 - len);
  }
  for (let y = y0 + inset; y <= y1 - inset; y += gap) {
    g.moveTo(x0, y).lineTo(x0 + len, y);
    g.moveTo(x1, y).lineTo(x1 - len, y);
  }
  return g.stroke({ width: 2, color: Theme.teal, alpha: 0.9 });
}

// Centered glyph marker; `dy` shifts it off the pane's midpoint, `size` is
// the font size (entities render at 44 so they read at a glance).
function marker(r: Rect, glyph: string, color: number, dy = 0, size = 22): Text {
  const t = new Text({ text: glyph, style: new TextStyle({ fill: color, fontSize: size }) });
  t.anchor.set(0.5);
  t.x = r.x + r.w / 2; t.y = r.y + r.h / 2 + dy;
  return t;
}
