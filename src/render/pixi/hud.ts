import { Container, Text, TextStyle } from 'pixi.js';
import { Theme } from '../../theme/theme';

export interface HudState {
  timeRemaining: number | null; // seconds; null = no timer
  combo: number;
  objectiveText: string;
  prefixArmed: boolean;
  capturing: boolean;
  promptText: string | null;    // current chord hint, null when faded
  recentKeys: string[];         // last N captured keystrokes (oldest → newest)
  windows: { index: number; name: string; active: boolean }[]; // tmux-style status bar
  // Orchard extras (World 6); omit/null on other levels.
  score?: number | null;                              // running orchard score
  insects?: { count: number; max: number } | null;    // overrun meter
  joker?: 'alive' | 'dead' | null;                    // 🃏 badge; null = no Joker this level
  alert?: string | null;                              // transient toast ("this branch isn't clear!")
}

const style = (size: number, fill: number) => new TextStyle({ fill, fontSize: size, fontFamily: 'monospace' });

export function renderHud(root: Container, width: number, height: number, s: HudState): void {
  root.removeChildren();
  const top = new Text({ text:
    `${s.timeRemaining !== null ? `⏱ ${s.timeRemaining.toFixed(0)}s` : ''}   COMBO ×${s.combo}` +
    `${s.score !== null && s.score !== undefined ? `   SCORE ${s.score}` : ''}`,
    style: style(16, Theme.text) });
  top.x = 16; top.y = 12;

  const objective = new Text({ text: s.objectiveText, style: style(14, Theme.subtext) });
  objective.x = 16; objective.y = 36;

  // Orchard meters: INSECTS n/max reddens near overrun; 🃏 badge tracks the Joker.
  if (s.insects) {
    const nearOverrun = s.insects.count >= s.insects.max - 2;
    const meter = new Text({
      text: `INSECTS ${s.insects.count}/${s.insects.max}`,
      style: style(15, nearOverrun ? Theme.red : Theme.subtext) });
    meter.x = width / 2 - meter.width / 2; meter.y = 12;
    root.addChild(meter);
    if (s.joker !== null && s.joker !== undefined) {
      const badge = new Text({
        text: s.joker === 'alive' ? '🃏 at large' : '🃏 down',
        style: style(14, s.joker === 'alive' ? Theme.mauve : Theme.green) });
      badge.x = width / 2 - badge.width / 2; badge.y = 34;
      root.addChild(badge);
    }
  }

  // Transient alert toast (blocked prune, the Joker's taunt, ...).
  if (s.alert) {
    const toast = new Text({ text: s.alert, style: style(18, Theme.red) });
    toast.x = width / 2 - toast.width / 2; toast.y = height / 2 - 110;
    root.addChild(toast);
  }

  const badge = new Text({
    text: `${s.capturing ? '⌨ capturing' : 'click to focus'}${s.prefixArmed ? '  • PREFIX ARMED' : ''}`,
    style: style(13, s.prefixArmed ? Theme.yellow : Theme.subtext) });
  badge.x = width - 240; badge.y = 12;

  // Live capture log: the last few keystrokes (raw key, oldest → newest), right-aligned
  // under the badge. Doubles as a diagnostic for keyboard-layout issues.
  const keys = new Text({ text: `⌨ ${s.recentKeys.join('  ')}`, style: style(12, Theme.teal) });
  keys.x = Math.max(16, width - keys.width - 16); keys.y = 34;

  root.addChild(top, objective, badge, keys);

  // tmux-style window status bar along the bottom-left. The active window is
  // highlighted; only shown when there is more than one window.
  if (s.windows.length > 1) {
    let wx = 16;
    for (const w of s.windows) {
      const t = new Text({ text: `${w.index}:${w.name}${w.active ? '*' : ''}`, style: style(13, w.active ? Theme.yellow : Theme.subtext) });
      t.x = wx; t.y = height - 22;
      root.addChild(t);
      wx += t.width + 14;
    }
  }

  if (s.promptText) {
    const prompt = new Text({ text: s.promptText, style: style(15, Theme.peach) });
    // Sit above the status bar when one is shown, to avoid overlap.
    prompt.x = width / 2 - prompt.width / 2; prompt.y = height - (s.windows.length > 1 ? 62 : 40);
    root.addChild(prompt);
  }
}
