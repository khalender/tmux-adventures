import { Container, Graphics, Sprite, Text, TextStyle, Texture } from 'pixi.js';
import type { Rect } from '../../../model/types';
import { Theme } from '../../../theme/theme';
import type { InvadersRuntime } from '../../../engine/invaders';
import type { InvaderTextures } from './textures';

const WEAPON_LABEL: Record<string, string> = { dispersed: 'dispersed', parallel: 'parallel', single: 'single strong' };
// DMG/SPREAD bars (0..1). Also surfaces the boss rule: only single-strong has full DMG.
const STATS: Record<string, { dmg: number; spread: number }> = {
  dispersed: { dmg: 0.4, spread: 0.9 },
  parallel: { dmg: 0.6, spread: 0.6 },
  single: { dmg: 1.0, spread: 0.15 },
};

const titleStyle = new TextStyle({ fill: Theme.text, fontSize: 18, fontFamily: 'monospace', fontWeight: 'bold', letterSpacing: 3 });
const labelStyle = new TextStyle({ fill: Theme.subtext, fontSize: 13, fontFamily: 'monospace' });
const tagStyle = new TextStyle({ fill: Theme.yellow, fontSize: 11, fontFamily: 'monospace', fontWeight: 'bold' });
const statStyle = new TextStyle({ fill: Theme.subtext, fontSize: 9, fontFamily: 'monospace' });

interface Pane {
  holder: Container;   // positioned at pane center so selection scale stays centered
  box: Graphics;       // redrawn on selection change
  halo: Sprite;        // additive glow behind the selected pane
  preview: Container;  // pulsing projectile preview
  tag: Text;           // "★ EQUIPPED"
  w: number; h: number;
}

// "Armory" weapon menu: panes with live projectile previews, stat bars, and a
// glowing selection. Built on entering menu mode, destroyed on leaving it.
export class ArmoryMenu {
  readonly container = new Container();
  private panes: Pane[] = [];
  private t = 0;
  private lastSel = -1;
  private lastEquip = '';

  constructor(rect: Rect, rt: InvadersRuntime, tex: InvaderTextures, glowTex: Texture) {
    const title = new Text({ text: 'A R M O R Y', style: titleStyle });
    title.anchor.set(0.5, 0);
    title.x = rect.x + rect.w / 2;
    title.y = rect.y + rect.h * 0.12;
    this.container.addChild(title);

    const sub = new Text({ text: 'C-b ←/→ choose · C-b z equip · C-b p back to battle', style: labelStyle });
    sub.anchor.set(0.5, 0);
    sub.x = rect.x + rect.w / 2;
    sub.y = title.y + 28;
    this.container.addChild(sub);

    const n = rt.weapons.length;
    const paneW = Math.min(rect.w * 0.24, 190);
    const paneH = paneW * 1.15;
    const gap = paneW * 0.2;
    const totalW = n * paneW + (n - 1) * gap;
    const startX = rect.x + (rect.w - totalW) / 2;
    const cy = rect.y + rect.h / 2 + 24;

    rt.weapons.forEach((w, i) => {
      const cx = startX + i * (paneW + gap) + paneW / 2;
      const holder = new Container();
      holder.x = cx; holder.y = cy;

      const halo = new Sprite(glowTex);
      halo.anchor.set(0.5);
      halo.blendMode = 'add';
      halo.tint = Theme.yellow;
      halo.width = paneW * 1.5; halo.height = paneH * 1.4;
      halo.visible = false;
      holder.addChild(halo);

      const box = new Graphics();
      holder.addChild(box);

      const tag = new Text({ text: '★ EQUIPPED', style: tagStyle });
      tag.anchor.set(0.5, 0);
      tag.y = -paneH / 2 + 8;
      tag.visible = false;
      holder.addChild(tag);

      const preview = new Container();
      preview.y = -paneH * 0.12;
      this.buildPreview(preview, w, paneW, tex);
      holder.addChild(preview);

      const label = new Text({ text: `${i + 1}· ${WEAPON_LABEL[w] ?? w}`, style: labelStyle });
      label.anchor.set(0.5, 0);
      label.y = paneH * 0.14;
      holder.addChild(label);

      // DMG / SPREAD stat bars.
      const stats = STATS[w] ?? { dmg: 0.5, spread: 0.5 };
      const barW = paneW - 36;
      const bars = new Graphics();
      const bar = (yOff: number, frac: number, color: number): void => {
        bars.roundRect(-barW / 2, yOff, barW, 4, 2).fill(Theme.surface0)
          .roundRect(-barW / 2, yOff, barW * frac, 4, 2).fill(color);
      };
      bar(paneH * 0.26, stats.dmg, Theme.blue);
      bar(paneH * 0.36, stats.spread, Theme.peach);
      holder.addChild(bars);
      const dmgLabel = new Text({ text: 'DMG', style: statStyle });
      dmgLabel.anchor.set(0, 0.5);
      dmgLabel.x = -barW / 2; dmgLabel.y = paneH * 0.26 - 7;
      const sprLabel = new Text({ text: 'SPREAD', style: statStyle });
      sprLabel.anchor.set(0, 0.5);
      sprLabel.x = -barW / 2; sprLabel.y = paneH * 0.36 - 7;
      holder.addChild(dmgLabel, sprLabel);

      this.container.addChild(holder);
      this.panes.push({ holder, box, halo, preview, tag, w: paneW, h: paneH });
    });

    this.refresh(rt);
  }

  // Real projectile sprites so the menu matches what you actually fire.
  private buildPreview(parent: Container, weapon: string, size: number, tex: InvaderTextures): void {
    const bolt = (t: Texture, dx: number, h: number, rot = 0): void => {
      const s = new Sprite(t);
      s.anchor.set(0.5);
      s.height = h;
      s.width = h * (t.width / t.height);
      s.x = dx; s.rotation = rot;
      parent.addChild(s);
    };
    if (weapon === 'single') {
      bolt(tex.shotSingle, 0, size * 0.5);
    } else if (weapon === 'parallel') {
      for (const dx of [-0.22, 0, 0.22]) bolt(tex.shotParallel, dx * size, size * 0.42);
    } else {
      bolt(tex.shotDispersed, 0, size * 0.42);
      bolt(tex.shotDispersed, -size * 0.18, size * 0.42, -0.42);
      bolt(tex.shotDispersed, size * 0.18, size * 0.42, 0.42);
    }
  }

  private refresh(rt: InvadersRuntime): void {
    this.lastSel = rt.weaponIndex;
    this.lastEquip = rt.equipped;
    this.panes.forEach((p, i) => {
      const selected = i === rt.weaponIndex;
      p.box.clear()
        .roundRect(-p.w / 2, -p.h / 2, p.w, p.h, 14)
        .fill(selected ? Theme.surface1 : Theme.surface0)
        .stroke({ width: selected ? 3 : 1, color: selected ? Theme.yellow : Theme.surface1 });
      p.halo.visible = selected;
      p.holder.scale.set(selected ? 1.06 : 1);
      p.tag.visible = rt.weapons[i] === rt.equipped;
    });
  }

  update(dtMs: number, rt: InvadersRuntime): void {
    this.t += dtMs;
    if (rt.weaponIndex !== this.lastSel || rt.equipped !== this.lastEquip) this.refresh(rt);
    this.panes.forEach((p, i) => {
      const selected = i === rt.weaponIndex;
      p.preview.alpha = selected ? 0.75 + 0.25 * Math.sin(this.t / 220) : 0.85;
      p.preview.y = -p.h * 0.12 + (selected ? Math.sin(this.t / 300) * 2 : 0);
      p.halo.alpha = 0.35 + 0.15 * Math.sin(this.t / 350);
    });
  }
}
