import { Container, Text, TextStyle } from 'pixi.js';
import { Mocha } from '../../theme/catppuccin';

export interface HudState {
  timeRemaining: number | null; // seconds; null = no timer
  combo: number;
  objectiveText: string;
  prefixArmed: boolean;
  capturing: boolean;
  promptText: string | null;    // current chord hint, null when faded
  recentKeys: string[];         // last N captured keystrokes (oldest → newest)
}

const style = (size: number, fill: number) => new TextStyle({ fill, fontSize: size, fontFamily: 'monospace' });

export function renderHud(root: Container, width: number, height: number, s: HudState): void {
  root.removeChildren();
  const top = new Text({ text:
    `${s.timeRemaining !== null ? `⏱ ${s.timeRemaining.toFixed(0)}s` : ''}   COMBO ×${s.combo}`,
    style: style(16, Mocha.text) });
  top.x = 16; top.y = 12;

  const objective = new Text({ text: s.objectiveText, style: style(14, Mocha.subtext) });
  objective.x = 16; objective.y = 36;

  const badge = new Text({
    text: `${s.capturing ? '⌨ capturing' : 'click to focus'}${s.prefixArmed ? '  • PREFIX ARMED' : ''}`,
    style: style(13, s.prefixArmed ? Mocha.yellow : Mocha.subtext) });
  badge.x = width - 240; badge.y = 12;

  // Live capture log: the last few keystrokes (raw key, oldest → newest), right-aligned
  // under the badge. Doubles as a diagnostic for keyboard-layout issues.
  const keys = new Text({ text: `⌨ ${s.recentKeys.join('  ')}`, style: style(12, Mocha.teal) });
  keys.x = Math.max(16, width - keys.width - 16); keys.y = 34;

  root.addChild(top, objective, badge, keys);

  if (s.promptText) {
    const prompt = new Text({ text: s.promptText, style: style(15, Mocha.peach) });
    prompt.x = width / 2 - prompt.width / 2; prompt.y = height - 40;
    root.addChild(prompt);
  }
}
