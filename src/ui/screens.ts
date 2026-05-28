import { css, Mocha } from '../theme/catppuccin';
import type { LevelDef } from '../content/schema';

function overlay(host: HTMLElement, inner: string): HTMLElement {
  const el = document.createElement('div');
  el.style.cssText = `position:absolute;inset:0;display:flex;align-items:center;justify-content:center;`
    + `background:${css(Mocha.base)}cc;color:${css(Mocha.text)};font-family:monospace;z-index:10`;
  el.innerHTML = `<div style="max-width:560px;text-align:center;padding:24px">${inner}</div>`;
  host.appendChild(el);
  return el;
}

const button = (label: string) =>
  `<button style="margin-top:18px;padding:10px 20px;border:0;border-radius:6px;`
  + `background:${css(Mocha.mauve)};color:${css(Mocha.base)};font:inherit;cursor:pointer">${label}</button>`;

export function showFocusGate(host: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const el = overlay(host, `<h2>The Pane Yards</h2>
      <p>This game listens for real tmux chords. Click below, then keep this window focused.</p>
      ${button('Click to start capturing keys')}`);
    el.querySelector('button')!.addEventListener('click', () => { el.remove(); resolve(); });
  });
}

export function showIntro(host: HTMLElement, level: LevelDef): Promise<void> {
  return new Promise((resolve) => {
    const el = overlay(host, `<div style="color:${css(Mocha.subtext)}">Level ${level.id}</div>
      <h2>${level.title}</h2><p>${level.intro}</p>${button('Begin')}`);
    el.querySelector('button')!.addEventListener('click', () => { el.remove(); resolve(); });
  });
}

export interface ReportData { won: boolean; timeMs: number; bestCombo: number; accuracy: number; }

export function showReport(host: HTMLElement, _level: LevelDef, data: ReportData): Promise<'next' | 'retry'> {
  return new Promise((resolve) => {
    const el = overlay(host, `<h2>${data.won ? 'Level clear!' : 'Try again'}</h2>
      <p>Time ${(data.timeMs / 1000).toFixed(1)}s · Best combo ×${data.bestCombo} · Accuracy ${(data.accuracy * 100).toFixed(0)}%</p>
      ${button(data.won ? 'Next level' : 'Retry')}`);
    el.querySelector('button')!.addEventListener('click', () => { el.remove(); resolve(data.won ? 'next' : 'retry'); });
  });
}

export function showLevelSelect(host: HTMLElement, levels: LevelDef[], unlocked: number): Promise<number> {
  return new Promise((resolve) => {
    const items = levels.map((l, i) =>
      `<button data-i="${i}" ${i > unlocked ? 'disabled' : ''} style="display:block;width:100%;margin:6px 0;`
      + `padding:10px;border:0;border-radius:6px;font:inherit;cursor:pointer;`
      + `background:${i > unlocked ? css(Mocha.surface0) : css(Mocha.surface1)};color:${css(Mocha.text)}">`
      + `${l.id} — ${l.title}${i > unlocked ? ' 🔒' : ''}</button>`).join('');
    const el = overlay(host, `<h2>The Pane Yards</h2>${items}`);
    el.querySelectorAll('button[data-i]').forEach((b) =>
      b.addEventListener('click', () => { const i = Number((b as HTMLElement).dataset.i); el.remove(); resolve(i); }));
  });
}
