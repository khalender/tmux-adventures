import type { LevelDef } from '../content/schema';
import type { Objective } from '../engine/objective';
import type { PaneNode } from '../model/types';

// Human-readable chord + label for each command, shown in the intro key legend.
const CHORDS: Record<string, { keys: string; label: string }> = {
  'select-pane': { keys: 'C-b o / ←↑↓→', label: 'move between panes' },
  split: { keys: 'C-b % / "', label: 'split pane' },
  zoom: { keys: 'C-b z', label: 'zoom pane' },
  'kill-pane': { keys: 'C-b x', label: 'close pane' },
  yank: { keys: 'y / Enter', label: 'copy' },
  paste: { keys: 'C-b ]', label: 'paste' },
  'enter-copy': { keys: 'C-b [', label: 'copy mode' },
  'exit-copy': { keys: 'q', label: 'exit copy mode' },
  'new-window': { keys: 'C-b c', label: 'new window' },
  'next-window': { keys: 'C-b n', label: 'next window' },
  'prev-window': { keys: 'C-b p', label: 'prev window' },
  'select-window': { keys: 'C-b 0-9', label: 'jump to window' },
  'kill-window': { keys: 'C-b &', label: 'close window' },
};

function objectiveText(o: Objective): string {
  switch (o.type) {
    case 'visit-all': return 'Visit every pane';
    case 'pane-count': return `Reach ${o.count} panes`;
    case 'reach-pane': return 'Reach the target pane';
    case 'zoom-pane': return 'Zoom the pane holding the token';
    case 'survive': return `Survive ${o.seconds}s`;
    case 'window-count': return `Open ${o.count} windows`;
    case 'windows-at-most': return `Prune to ${o.count} windows`;
    case 'reach-window': return `Reach window ${o.index}`;
    case 'visit-windows': return 'Visit every window';
    case 'reach-exit': return 'Reach the exit — never touch a wall';
    case 'flappy-distance': return `Fly ${o.distance} m`;
    case 'clear-invaders': return 'Destroy every invader';
    case 'harvest-all': return o.prune
      ? 'Clear the orchard, then prune it to a single empty window'
      : 'Harvest every fruit, exterminate every insect';
  }
}

function pressures(level: LevelDef): string {
  const out: string[] = [];
  if (level.systems.timer) out.push(`⏱ ${level.systems.timer}s`);
  if (level.systems.enemy) out.push('☠ hazard');
  if (level.systems.decay) out.push('⌧ decay');
  if (level.systems.orchard) out.push(level.systems.orchard.joker ? '🃏 the Joker' : '🐝 infestation');
  return out.join(' · ');
}

// Recursively render a pane tree as nested flex boxes; the active pane pulses.
function paneThumb(node: PaneNode, activeId: string | undefined): string {
  if (node.type === 'leaf') {
    const active = node.id === activeId;
    return `<div class="tg-tpane${active ? ' tg-active' : ''}">${active ? '★ ' : ''}${node.title}</div>`;
  }
  const dir = node.arrange === 'lr' ? 'row' : 'column';
  return `<div class="tg-tsplit" style="flex-direction:${dir}">${paneThumb(node.a, activeId)}${paneThumb(node.b, activeId)}</div>`;
}

// A static ASCII preview of a maze grid, for the intro popup.
function mazeThumb(grid: string[]): string {
  const rows = grid
    .map((r) => [...r].map((ch) =>
      ch === '#' ? '<i class="w"></i>'
      : ch === 'S' ? '<i class="s">S</i>'
      : ch === 'E' ? '<i class="e">E</i>'
      : '<i class="f"></i>').join(''))
    .join('\n');
  return `<pre class="tg-maze-thumb">${rows}</pre>`;
}

// A small static sketch of the flappy layout: 4 sidebar screens + ghost + pillars.
function flappyThumb(): string {
  return `<pre class="tg-flappy-thumb">┌──┬─────────────┐
│▒▒│  ▓     ▓    │
├──┤  ▓  .· ▓    │
│▒▒│     (👻      │  ◀ pillars
├──┤  ▓  ·  ▓    │
│▒▒│  ▓     ▓    │
├──┤            ▓│
│▒▒│  ▓     ▓   ▓│
└──┴─────────────┘</pre>`;
}

// A small static sketch of the space-invaders layout: swarm + lanes + ship.
function invadersThumb(): string {
  return `<pre class="tg-flappy-thumb">👾  👾  👾  👾
   👾   👽   👾
─────────────────
[ ][ ][ 🚀 ][ ][ ]
C-b ←/→ move · Space fire</pre>`;
}

// An animated mini-preview of the level's starting layout (panes or windows),
// or a static sketch for arcade kinds.
function thumbnail(level: LevelDef): string {
  if (level.kind === 'maze' && level.maze) return mazeThumb(level.maze.grid);
  if (level.kind === 'flappy') return flappyThumb();
  if (level.kind === 'invaders') return invadersThumb();
  if (level.initialWindows) {
    const boxes = level.initialWindows
      .map((w, i) => `<div class="tg-twin${i === 0 ? ' tg-active' : ''}">${i}:${w.name}${i === 0 ? ' ★' : ''}</div>`)
      .join('');
    return `<div class="tg-thumb tg-winrow">${boxes}</div>`;
  }
  if (level.initialLayout) {
    return `<div class="tg-thumb">${paneThumb(level.initialLayout, level.activePaneId)}</div>`;
  }
  return '';
}

// Builds a full-screen modal overlay containing `inner` markup, appended to host.
// Styling lives in styles/theme.css (.tg-* classes).
function overlay(host: HTMLElement, inner: string): HTMLElement {
  const el = document.createElement('div');
  el.className = 'tg-overlay';
  el.innerHTML = `<div class="tg-card">${inner}</div>`;
  host.appendChild(el);
  return el;
}

const button = (label: string) => `<button class="tg-btn">${label}</button>`;

export function showFocusGate(host: HTMLElement): Promise<void> {
  return new Promise((resolve) => {
    const el = overlay(host, `<h2>The Pane Yards</h2>
      <p>This game listens for real tmux chords. Click below, then keep this window focused.</p>
      ${button('Click to start capturing keys')}`);
    el.querySelector('button')!.addEventListener('click', () => { el.remove(); resolve(); });
  });
}

// The "Begin" popup. Resolves 'begin' to start the level, or 'back' to return to
// the level picker (Back button or the Escape key).
export function showIntro(host: HTMLElement, level: LevelDef): Promise<'begin' | 'back'> {
  return new Promise((resolve) => {
    const legend = level.enabledCommands
      .filter((c) => CHORDS[c])
      .map((c) => `<div class="tg-keyrow"><kbd>${CHORDS[c].keys}</kbd><span>${CHORDS[c].label}</span></div>`)
      .join('');
    const press = pressures(level);
    const el = overlay(host, `<button class="tg-back" data-back>← Back</button>
      <div class="tg-label">Level ${level.id}</div>
      <h2>${level.title}</h2>
      ${thumbnail(level)}
      <p>${level.intro}</p>
      <div class="tg-keys">${legend}</div>
      <div class="tg-meta">Goal: ${objectiveText(level.objective)}${press ? `  ·  ${press}` : ''}</div>
      ${button('Begin')}`);
    const done = (r: 'begin' | 'back') => {
      document.removeEventListener('keydown', onKey);
      el.remove();
      resolve(r);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); done('back'); } };
    document.addEventListener('keydown', onKey);
    el.querySelector('[data-back]')!.addEventListener('click', () => done('back'));
    el.querySelector('.tg-btn')!.addEventListener('click', () => done('begin'));
  });
}

export interface PauseHandlers {
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

// The in-game pause menu (opened with Escape). Returns the overlay element so
// the caller can remove it (e.g. when Escape resumes from the keyboard handler).
export function showPauseMenu(host: HTMLElement, h: PauseHandlers): HTMLElement {
  const el = overlay(host, `<h2>Paused</h2>
    <div class="tg-pause">
      <button class="tg-btn" data-act="resume">Resume</button>
      <button class="tg-btn tg-pause-alt" data-act="restart">Restart level</button>
      <button class="tg-btn tg-pause-alt" data-act="quit">Quit to levels</button>
    </div>
    <p class="tg-label">press Esc to resume</p>`);
  el.querySelector('[data-act="resume"]')!.addEventListener('click', h.onResume);
  el.querySelector('[data-act="restart"]')!.addEventListener('click', h.onRestart);
  el.querySelector('[data-act="quit"]')!.addEventListener('click', h.onQuit);
  return el;
}

export interface ReportData {
  won: boolean;
  timeMs: number;
  bestCombo: number;
  accuracy: number;
  detail?: string; // overrides the default stats line (used by arcade modes)
}

export function showReport(host: HTMLElement, _level: LevelDef, data: ReportData): Promise<'next' | 'retry'> {
  return new Promise((resolve) => {
    const stats = data.detail
      ?? `Time ${(data.timeMs / 1000).toFixed(1)}s · Best combo ×${data.bestCombo} · Accuracy ${(data.accuracy * 100).toFixed(0)}%`;
    const el = overlay(host, `<h2>${data.won ? 'Level clear!' : 'Try again'}</h2>
      <p>${stats}</p>
      ${button(data.won ? 'Next level' : 'Retry')}`);
    el.querySelector('button')!.addEventListener('click', () => { el.remove(); resolve(data.won ? 'next' : 'retry'); });
  });
}

// =============================================================================
// DEMO: 4 candidate main screens. The bottom tabs switch between them (hover or
// click); "Enter" proceeds to the level select. To ship one design, keep its
// page builder + entry in PAGES and delete the other three (and their CSS).
// =============================================================================

export interface MainSummary {
  total: number;
  cleared: number;
  bestCombo: number;
  mastered: number;
  worlds: { n: number; name: string; tag: string }[];
}

function bootPage(s: MainSummary): string {
  return `<div class="tg-pg tg-boot">
    <pre class="tg-asci">┌─ tmux: THE PANE YARDS ─┐
│  a tmux muscle-memory  │
│        trainer         │
└────────────────────────┘</pre>
    <div class="tg-bootlog">
      <div><span class="ok">[ ok ]</span> mounting panes…</div>
      <div><span class="ok">[ ok ]</span> opening windows…</div>
      <div><span class="ok">[ ok ]</span> binding prefix Ctrl-b…</div>
      <div class="tg-cursor">user@yards:~$ <span>start_</span></div>
    </div>
    <p class="tg-label">${s.worlds.length} worlds · ${s.total} levels · ${s.cleared} cleared</p>
  </div>`;
}

function dashPage(s: MainSummary): string {
  const cards = [
    [`${s.cleared}/${s.total}`, 'levels cleared'],
    [`×${s.bestCombo}`, 'best combo'],
    [`${s.mastered}`, 'chords used'],
    [`${s.worlds.length}`, 'worlds'],
  ].map(([n, k]) => `<div class="tg-statcard"><div class="n">${n}</div><div class="k">${k}</div></div>`).join('');
  const worlds = s.worlds
    .map((w) => `<div class="tg-worldrow">▸ World ${w.n} · ${w.name}<span>${w.tag}</span></div>`)
    .join('');
  return `<div class="tg-pg tg-dash">
    <h2>THE PANE YARDS</h2>
    <div class="tg-cards">${cards}</div>
    <div class="tg-worlds">${worlds}</div>
  </div>`;
}

function splashPage(_s: MainSummary): string {
  return `<div class="tg-pg tg-splash">
    <div class="tg-splash-bg"></div>
    <h1 class="tg-bigtitle">THE PANE<br>YARDS</h1>
    <p class="tg-tag">Master tmux without leaving the game</p>
  </div>`;
}

function manualPage(_s: MainSummary): string {
  return `<div class="tg-pg tg-manual">
    <h2>QUICK REFERENCE</h2>
    <div class="tg-cheat">
      <div class="grp"><h4>Prefix</h4><div>every chord starts with <kbd>Ctrl-b</kbd></div></div>
      <div class="grp"><h4>Panes</h4><div><kbd>C-b %</kbd> split ▏<kbd>C-b o</kbd> move ▏<kbd>C-b z</kbd> zoom ▏<kbd>C-b x</kbd> kill</div></div>
      <div class="grp"><h4>Windows</h4><div><kbd>C-b c</kbd> new ▏<kbd>C-b n/p</kbd> cycle ▏<kbd>C-b 0-9</kbd> jump ▏<kbd>C-b &</kbd> kill</div></div>
    </div>
  </div>`;
}

export function showMainMenu(host: HTMLElement, summary: MainSummary): Promise<void> {
  const PAGES = [
    { label: 'Boot', build: bootPage },
    { label: 'Dashboard', build: dashPage },
    { label: 'Splash', build: splashPage },
    { label: 'Manual', build: manualPage },
  ];
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'tg-overlay';
    el.innerHTML = `<div class="tg-main">
      <div class="tg-main-stage" id="tg-stage">${PAGES[0].build(summary)}</div>
      <div class="tg-main-tabs">
        ${PAGES.map((p, i) => `<button class="tg-tab${i === 0 ? ' tg-on' : ''}" data-i="${i}">${i + 1}· ${p.label}</button>`).join('')}
        <button class="tg-btn tg-start">Enter ▶</button>
      </div>
    </div>`;
    host.appendChild(el);

    const stage = el.querySelector('#tg-stage')!;
    const tabs = [...el.querySelectorAll<HTMLElement>('.tg-tab')];
    const show = (i: number) => {
      stage.innerHTML = PAGES[i].build(summary);
      tabs.forEach((t, j) => t.classList.toggle('tg-on', i === j));
    };
    tabs.forEach((t, i) => {
      t.addEventListener('mouseenter', () => show(i));
      t.addEventListener('click', () => show(i));
    });
    el.querySelector('.tg-start')!.addEventListener('click', () => { el.remove(); resolve(); });
  });
}

// A single selectable level within a world section.
export interface SelectLevel {
  index: number;    // global index into the flat levels array (what playLevel uses)
  ordinal: number;  // 1-based position within its world
  title: string;
  cleared: boolean; // won at least once
  unlocked: boolean; // playable now (its world's easy→hard gate is open)
}

// A world section. Every world is always reachable; only the levels inside it
// gate easy→hard.
export interface SelectWorld {
  n: number;
  name: string;
  tag: string;
  levels: SelectLevel[];
}

// Renders the level picker as one section per world. Worlds carry no cross-world
// lock — you may dip into any of them — but within a world a level only unlocks
// once the previous one is cleared.
export function showLevelSelect(host: HTMLElement, worlds: SelectWorld[]): Promise<number | 'back'> {
  return new Promise((resolve) => {
    const sections = worlds.map((w) => {
      const chips = w.levels.map((l) => {
        const state = l.cleared ? 'tg-done' : l.unlocked ? '' : 'tg-locked';
        const badge = l.cleared ? '✓' : l.unlocked ? '' : '🔒';
        return `<button class="tg-chip ${state}" data-i="${l.index}" ${l.unlocked ? '' : 'disabled'}>`
          + `<span class="tg-chip-n">${l.ordinal}${badge ? ` <em>${badge}</em>` : ''}</span>`
          + `<span class="tg-chip-t">${l.title}</span></button>`;
      }).join('');
      return `<section class="tg-sel-world">
        <h3>World ${w.n} · ${w.name} <span class="tg-sel-tag">${w.tag}</span></h3>
        <div class="tg-sel-levels">${chips}</div>
      </section>`;
    }).join('');

    const el = document.createElement('div');
    el.className = 'tg-overlay';
    el.innerHTML = `<div class="tg-card tg-sel-card">
      <button class="tg-back" data-back>← Back</button>
      <h2>Choose a level</h2>
      <div class="tg-sel-grid">${sections}</div>
    </div>`;
    host.appendChild(el);

    el.querySelector('[data-back]')!.addEventListener('click', () => { el.remove(); resolve('back'); });
    el.querySelectorAll('button[data-i]').forEach((b) =>
      b.addEventListener('click', () => { const i = Number((b as HTMLElement).dataset.i); el.remove(); resolve(i); }));
  });
}
