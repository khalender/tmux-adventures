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
}

const style = (size: number, fill: number) => new TextStyle({ fill, fontSize: size, fontFamily: 'monospace' });

export function renderHud(root: Container, width: number, height: number, s: HudState): void {
  root.removeChildren();
  const top = new Text({ text:
    `${s.timeRemaining !== null ? `⏱ ${s.timeRemaining.toFixed(0)}s` : ''}   COMBO ×${s.combo}`,
    style: style(16, Theme.text) });
  top.x = 16; top.y = 12;

  const objective = new Text({ text: s.objectiveText, style: style(14, Theme.subtext) });
  objective.x = 16; objective.y = 36;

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
