import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { layout } from '../../model/layout';
import { listLeaves } from '../../model/tree';
import { Mocha, roleColor } from '../../theme/catppuccin';
import { activeWindow, type PaneId, type Rect, type SessionState } from '../../model/types';

export interface PlayfieldState {
  session: SessionState;
  heroPaneId: PaneId;
  enemyPaneId: PaneId | null;
  decayPaneIds: Set<PaneId>;
  conceal?: boolean; // hide pane titles until zoomed; show contents only on the zoomed pane
}

const labelStyle = new TextStyle({ fill: Mocha.text, fontSize: 12, fontFamily: 'monospace' });
const contentStyle = new TextStyle({ fill: Mocha.subtext, fontSize: 12, fontFamily: 'monospace' });

// Re-renders the whole playfield each frame (small scenes; simplicity over diffing).
export function renderPlayfield(root: Container, rect: Rect, state: PlayfieldState): void {
  root.removeChildren();
  const win = activeWindow(state.session);
  const rects = layout(win, rect);

  for (const leaf of listLeaves(win.root)) {
    const r = rects.get(leaf.id);
    if (!r) continue; // hidden by zoom
    const zoomed = leaf.id === win.zoomedPaneId;
    const revealed = !state.conceal || zoomed;
    const accent = state.decayPaneIds.has(leaf.id) ? Mocha.red : roleColor(leaf.role);
    const g = new Graphics()
      .roundRect(r.x + 4, r.y + 4, r.w - 8, r.h - 8, 6)
      .fill(Mocha.surface0)
      .stroke({ width: leaf.id === win.activePaneId ? 3 : 2, color: accent });
    const title = new Text({ text: revealed ? leaf.title : '???', style: labelStyle });
    title.x = r.x + 12; title.y = r.y + 10;
    root.addChild(g, title);

    // Show pane contents only when it's safe to read them: normally for the
    // zoomed pane, and always when not concealing.
    if (revealed && (zoomed || !state.conceal)) {
      leaf.content.forEach((line, i) => {
        const c = new Text({ text: line, style: contentStyle });
        c.x = r.x + 12; c.y = r.y + 30 + i * 16;
        root.addChild(c);
      });
    }

    if (leaf.id === state.heroPaneId) root.addChild(marker(r, '★', Mocha.peach));
    if (leaf.id === state.enemyPaneId) root.addChild(marker(r, '☠', Mocha.red, 26));
  }
}

function marker(r: Rect, glyph: string, color: number, offset = 18): Text {
  const t = new Text({ text: glyph, style: new TextStyle({ fill: color, fontSize: 22 }) });
  t.x = r.x + r.w / 2 - 8; t.y = r.y + r.h / 2 - offset;
  return t;
}
