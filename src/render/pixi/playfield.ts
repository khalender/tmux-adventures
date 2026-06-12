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
    const g = new Graphics()
      .roundRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8, 6)
      .fill(Theme.surface0)
      .stroke({ width: leaf.id === win.activePaneId ? 3 : 2, color: accent });
    const title = new Text({ text: revealed ? leaf.title : '???', style: labelStyle });
    title.x = r.x + 12; title.y = r.y + 10;
    root.addChild(g, title);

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

    if (leaf.id === state.heroPaneId) root.addChild(marker(r, '★', Theme.peach));
    if (leaf.id === state.enemyPaneId) root.addChild(marker(r, '☠', Theme.red, 26));
    if (fruit) root.addChild(marker(r, FRUIT_GLYPH[fruit], Theme.green, -6));
    if (insect) root.addChild(marker(r, INSECT_GLYPH[insect], Theme.red, -6));
    if (orchard && leaf.id === orchard.jokerPaneId) {
      // The Joker bobs while alive and wiggles + taunts right after a dodge.
      const joker = marker(r, '🃏', Theme.mauve, -6);
      joker.y += Math.sin(orchard.animMs / 180) * 4;
      if (orchard.mockMs > 0) {
        joker.rotation = Math.sin(orchard.animMs / 40) * 0.3;
        const mock = new Text({ text: 'ha!', style: new TextStyle({ fill: Theme.mauve, fontSize: 14, fontFamily: 'monospace' }) });
        mock.x = joker.x + 24; mock.y = joker.y - 12;
        root.addChild(mock);
      }
      root.addChild(joker);
    }
  }
}

function marker(r: Rect, glyph: string, color: number, offset = 18): Text {
  const t = new Text({ text: glyph, style: new TextStyle({ fill: color, fontSize: 22 }) });
  t.x = r.x + r.w / 2 - 8; t.y = r.y + r.h / 2 - offset;
  return t;
}
