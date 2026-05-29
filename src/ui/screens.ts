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
  }
}

function pressures(level: LevelDef): string {
  const out: string[] = [];
  if (level.systems.timer) out.push(`⏱ ${level.systems.timer}s`);
  if (level.systems.enemy) out.push('☠ hazard');
  if (level.systems.decay) out.push('⌧ decay');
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

// An animated mini-preview of the level's starting layout (panes or windows).
function thumbnail(level: LevelDef): string {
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

export function showIntro(host: HTMLElement, level: LevelDef): Promise<void> {
  return new Promise((resolve) => {
    const legend = level.enabledCommands
      .filter((c) => CHORDS[c])
      .map((c) => `<div class="tg-keyrow"><kbd>${CHORDS[c].keys}</kbd><span>${CHORDS[c].label}</span></div>`)
      .join('');
    const press = pressures(level);
    const el = overlay(host, `<div class="tg-label">Level ${level.id}</div>
      <h2>${level.title}</h2>
      ${thumbnail(level)}
      <p>${level.intro}</p>
      <div class="tg-keys">${legend}</div>
      <div class="tg-meta">Goal: ${objectiveText(level.objective)}${press ? `  ·  ${press}` : ''}</div>
      ${button('Begin')}`);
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

export function showLevelSelect(host: HTMLElement, levels: LevelDef[], unlocked: number): Promise<number> {
  return new Promise((resolve) => {
    const items = levels.map((l, i) =>
      `<button class="tg-level" data-i="${i}" ${i > unlocked ? 'disabled' : ''}>`
      + `${l.id} — ${l.title}${i > unlocked ? ' 🔒' : ''}</button>`).join('');
    const el = overlay(host, `<h2>The Pane Yards</h2><div class="tg-list">${items}</div>`);
    el.querySelectorAll('button[data-i]').forEach((b) =>
      b.addEventListener('click', () => { const i = Number((b as HTMLElement).dataset.i); el.remove(); resolve(i); }));
  });
}
