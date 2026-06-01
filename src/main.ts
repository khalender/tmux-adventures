import './styles/theme.css';
import { Assets, Sprite, type Texture } from 'pixi.js';
import ghostUrl from './assets/ghost.png';
import doodlerUrl from './assets/doodler.png';
import world1 from './content/worlds/world-01-panes.json';
import world2 from './content/worlds/world-02-windows.json';
import world3 from './content/worlds/world-03-maze.json';
import world4 from './content/worlds/world-04-flappy.json';
import { validateLevel } from './content/loader';
import type { LevelDef } from './content/schema';
import { windowIndex } from './model/windows';
import { createPixiApp } from './render/pixi/app';
import { renderPlayfield } from './render/pixi/playfield';
import { renderHud } from './render/pixi/hud';
import { renderMinimap } from './render/d3/minimap';
import { renderMaze } from './render/pixi/maze';
import { renderFlappy } from './render/pixi/flappy';
import { LevelRuntime } from './engine/levelRuntime';
import { MazeRuntime, type MazeDir } from './engine/maze';
import { FlappyRuntime } from './engine/flappy';
import { InputMachine } from './input/machine';
import { attachKeyboard } from './input/browserAdapter';
import type { KeyToken } from './input/keys';
import { defaultKeymap } from './input/keymap';
import { LocalScoreStore } from './persistence/scoreStore';
import { showFocusGate, showIntro, showReport, showLevelSelect, showMainMenu, type SelectWorld } from './ui/screens';

// World definitions in display order; the flat `levels` array follows the same
// order, so a level's global index = its world's offset + its local position.
const WORLD_DEFS = [world1, world2, world3, world4] as { id: string; name: string; levels: { id: string; title: string }[] }[];

// Builds the per-world sections for the level picker. Every world is reachable;
// within a world, a level unlocks only once the previous one has been cleared
// (easy → hard). `cleared` is the set of level ids the player has actually won.
function buildSelectWorlds(cleared: Set<string>): SelectWorld[] {
  let offset = 0;
  return WORLD_DEFS.map((w, wi) => {
    let firstUncleared = 0;
    while (firstUncleared < w.levels.length && cleared.has(w.levels[firstUncleared].id)) firstUncleared++;
    const sect: SelectWorld = {
      n: wi + 1, name: w.name, tag: w.id,
      levels: w.levels.map((l, li) => ({
        index: offset + li, ordinal: li + 1, title: l.title,
        cleared: cleared.has(l.id), unlocked: li <= firstUncleared,
      })),
    };
    offset += w.levels.length;
    return sect;
  });
}

// The set of level ids the player has cleared (won at least once).
function clearedLevels(): Set<string> {
  const results = store.getProgress().results;
  return new Set(Object.keys(results).filter((id) => results[id].won));
}

const gameEl = document.getElementById('game')!;
const uiEl = document.getElementById('ui')!;
const levels: LevelDef[] = [
  ...(world1 as any).levels, ...(world2 as any).levels,
  ...(world3 as any).levels, ...(world4 as any).levels,
].map(validateLevel);
const store = new LocalScoreStore();

let idCounter = 0;
const newId = () => `g${++idCounter}`;

const RECENT_KEYS_MAX = 10;

// Human-readable label for a captured keystroke (shown in the HUD capture log).
function keyLabel(t: KeyToken): string {
  let base = t.key;
  if (t.key === ' ') base = 'Space';
  else if (t.key === 'Dead') base = `Dead(${t.code ?? '?'})`;
  return t.ctrl && t.key !== 'Control' ? `C-${base}` : base;
}

async function main(): Promise<void> {
  const pixi = await createPixiApp(gameEl);
  const ghostTex = await Assets.load<Texture>(ghostUrl);
  const doodlerTex = await Assets.load<Texture>(doodlerUrl);
  const minimapSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  minimapSvg.style.cssText = 'position:absolute;right:12px;bottom:12px;z-index:5';
  gameEl.appendChild(minimapSvg);

  await showFocusGate(uiEl);

  const progress = store.getProgress();

  // Demo main screen (4 candidate designs, switch via bottom tabs).
  const bestCombo = Math.max(1, ...Object.values(progress.results).map((r) => r.bestCombo));
  const summary = {
    total: levels.length,
    cleared: clearedLevels().size,
    bestCombo,
    mastered: Object.keys(progress.cleanUsesTotal).length,
    worlds: [
      { n: 1, name: 'The Pane Yards', tag: 'panes' },
      { n: 2, name: 'The Window Wing', tag: 'windows' },
      { n: 3, name: 'The Catacombs', tag: 'maze' },
      { n: 4, name: 'The Ghost Flap', tag: 'flappy' },
    ],
  };
  await showMainMenu(uiEl, summary);

  for (;;) {
    const choice = await showLevelSelect(uiEl, buildSelectWorlds(clearedLevels()));
    if (choice === 'back') { await showMainMenu(uiEl, summary); continue; }
    const level = levels[choice];
    minimapSvg.style.display = level.kind === 'maze' || level.kind === 'flappy' ? 'none' : '';
    if (level.kind === 'maze') await playMazeLevel(pixi, ghostTex, level);
    else if (level.kind === 'flappy') await playFlappyLevel(pixi, doodlerTex, level);
    else await playLevel(pixi, minimapSvg, level);
    // Progression is persisted via store.saveLevelResult({ won }); the next
    // showLevelSelect recomputes unlocks from clearedLevels().
  }
}

function playLevel(
  pixi: Awaited<ReturnType<typeof createPixiApp>>, svg: SVGSVGElement, level: LevelDef,
): Promise<'won' | 'lost'> {
  return new Promise((resolve) => {
    showIntro(uiEl, level).then((choice) => {
      if (choice === 'back') { resolve('lost'); return; }
      const rect = { x: 0, y: 0, w: pixi.app.screen.width, h: pixi.app.screen.height };
      const rt = new LevelRuntime(level, rect, newId);
      const enabled = new Set(level.enabledCommands);
      const prefix = { key: store.getSettings().prefixKey, ctrl: true };
      const machine = new InputMachine(defaultKeymap, { prefix, enabled });

      let prefixArmed = false;
      let promptVisible = level.promptMode === 'always';
      const recentKeys: string[] = [];

      // Animated horizontal slide when the active window changes (World 2).
      let transition: { sprite: Sprite; dir: number; t: number } | null = null;
      const endTransition = () => {
        if (!transition) return;
        pixi.app.stage.removeChild(transition.sprite);
        transition.sprite.destroy();
        pixi.playfield.x = 0;
        transition = null;
      };
      const startSlide = (dir: number) => {
        endTransition();
        const sprite = new Sprite(pixi.app.renderer.generateTexture(pixi.playfield));
        pixi.app.stage.addChildAt(sprite, 1); // above playfield, below HUD
        transition = { sprite, dir, t: 0 };
      };

      const handle = attachKeyboard(window, machine, (res, token) => {
        if (token) {
          recentKeys.push(keyLabel(token));
          if (recentKeys.length > RECENT_KEYS_MAX) recentKeys.shift();
        }
        if (res.kind === 'prefix-armed') { prefixArmed = true; }
        else { prefixArmed = false; }
        if (res.kind === 'command') {
          const beforeId = rt.session.activeWindowId;
          const beforeIdx = windowIndex(rt.session, beforeId);
          rt.dispatch(res.command);
          if (rt.session.activeWindowId !== beforeId) {
            const afterIdx = windowIndex(rt.session, rt.session.activeWindowId);
            startSlide(afterIdx >= beforeIdx ? 1 : -1);
          }
          if (level.promptMode === 'fade-on-success') promptVisible = false;
        } else if (res.kind === 'mistake') {
          rt.registerMistake();
          if (level.promptMode === 'fade-on-success') promptVisible = true; // hint returns on error
        } else if (res.kind === 'locked') {
          // real-but-not-yet-taught chord — show a transient note via console for now
          console.info('Not yet — you will learn that in a later world.');
        }
      });

      let last = performance.now();
      let raf = requestAnimationFrame(function tick(now: number) {
        const dt = now - last; last = now;
        rt.update(dt);

        renderPlayfield(pixi.playfield, rect, {
          session: rt.session, heroPaneId: rt.heroPaneId, enemyPaneId: rt.enemyPaneId, decayPaneIds: rt.decayPaneIds,
          conceal: level.conceal,
        });
        renderHud(pixi.hud, rect.w, rect.h, {
          timeRemaining: rt.timeRemaining, combo: rt.combo.multiplier,
          objectiveText: level.intro, prefixArmed, capturing: true,
          promptText: promptVisible ? level.intro : null,
          recentKeys,
          windows: rt.session.windows.map((w, i) => ({ index: i, name: w.name, active: w.id === rt.session.activeWindowId })),
        });
        renderMinimap(svg, rt.session);

        // Advance the window-slide animation, if any.
        if (transition) {
          transition.t = Math.min(1, transition.t + dt / 250);
          const w = rect.w;
          pixi.playfield.x = (1 - transition.t) * w * transition.dir;
          transition.sprite.x = -transition.t * w * transition.dir;
          if (transition.t >= 1) endTransition();
        }

        if (rt.status === 'playing') { raf = requestAnimationFrame(tick); return; }

        // Level ended.
        handle.detach();
        endTransition();
        cancelAnimationFrame(raf);
        const result = {
          levelId: level.id, won: rt.status === 'won', timeMs: rt.elapsedMsValue, bestCombo: rt.combo.best,
          accuracy: rt.combo.accuracy(), cleanUses: rt.cleanUses,
        };
        store.saveLevelResult(result);
        showReport(uiEl, level, { won: rt.status === 'won', timeMs: result.timeMs, bestCombo: result.bestCombo, accuracy: result.accuracy })
          .then(() => resolve(rt.status === 'won' ? 'won' : 'lost'));
      });
    });
  });
}

// Maps a select-pane command (the chord the player pressed) to a maze direction.
const DIR_OF: Record<string, MazeDir> = { up: 'up', down: 'down', left: 'left', right: 'right' };

// World 3 — maze. Move with C-b ↑/↓/←/→; walking into a wall flings you back to
// the start (a "death"). No timer. Win by reaching the exit.
function playMazeLevel(
  pixi: Awaited<ReturnType<typeof createPixiApp>>, ghost: Texture, level: LevelDef,
): Promise<'won' | 'lost'> {
  return new Promise((resolve) => {
    showIntro(uiEl, level).then((choice) => {
      if (choice === 'back') { resolve('lost'); return; }
      const rt = new MazeRuntime(level.maze!.grid);
      const enabled = new Set(level.enabledCommands);
      const prefix = { key: store.getSettings().prefixKey, ctrl: true };
      const machine = new InputMachine(defaultKeymap, { prefix, enabled });

      let prefixArmed = false;
      let flashMs = 0; // brief red flash after a wall death
      const recentKeys: string[] = [];

      const handle = attachKeyboard(window, machine, (res, token) => {
        if (token) {
          recentKeys.push(keyLabel(token));
          if (recentKeys.length > RECENT_KEYS_MAX) recentKeys.shift();
        }
        prefixArmed = res.kind === 'prefix-armed';
        if (res.kind === 'command' && res.command.type === 'select-pane' && res.command.dir) {
          const r = rt.move(DIR_OF[res.command.dir]);
          if (r === 'wall') flashMs = 320;
        }
      });

      let last = performance.now();
      let raf = requestAnimationFrame(function tick(now: number) {
        const dt = now - last; last = now;
        if (flashMs > 0) flashMs = Math.max(0, flashMs - dt);
        const rect = { x: 0, y: 0, w: pixi.app.screen.width, h: pixi.app.screen.height };

        renderMaze(pixi.playfield, rect, rt, ghost, { flash: flashMs > 0 });
        renderHud(pixi.hud, rect.w, rect.h, {
          timeRemaining: null, combo: rt.cleanStreak,
          objectiveText: `Steps ${rt.steps} · Deaths ${rt.deaths}`, prefixArmed, capturing: true,
          promptText: level.promptMode === 'always' ? 'C-b ↑ ↓ ← →  ·  reach the exit, never touch a wall' : null,
          recentKeys, windows: [],
        });

        if (rt.status === 'playing') { raf = requestAnimationFrame(tick); return; }

        handle.detach();
        cancelAnimationFrame(raf);
        store.saveLevelResult({
          levelId: level.id, won: true, timeMs: 0, bestCombo: rt.bestStreak, accuracy: 1, cleanUses: { 'select-pane': rt.steps },
        });
        showReport(uiEl, level, {
          won: true, timeMs: 0, bestCombo: rt.bestStreak, accuracy: 1,
          detail: `Reached the exit in ${rt.steps} steps · ${rt.deaths} death${rt.deaths === 1 ? '' : 's'} · best clean run ${rt.bestStreak}`,
        }).then(() => resolve('won'));
      });
    });
  });
}

// World 4 — flappy. Gravity always pulls the ghost down; C-b ↑ flaps up, C-b ↓
// dives. Pillars scroll in from the right (slow at first, ramping up). Touch a
// pillar/ceiling/floor and the run ends; reach the goal distance to win.
function playFlappyLevel(
  pixi: Awaited<ReturnType<typeof createPixiApp>>, ghost: Texture, level: LevelDef,
): Promise<'won' | 'lost'> {
  return new Promise((resolve) => {
    showIntro(uiEl, level).then((choice) => {
      if (choice === 'back') { resolve('lost'); return; }
      const rt = new FlappyRuntime(level.flappy!);
      const enabled = new Set(level.enabledCommands);
      const prefix = { key: store.getSettings().prefixKey, ctrl: true };
      const machine = new InputMachine(defaultKeymap, { prefix, enabled });

      let prefixArmed = false;
      const recentKeys: string[] = [];

      const handle = attachKeyboard(window, machine, (res, token) => {
        if (token) {
          recentKeys.push(keyLabel(token));
          if (recentKeys.length > RECENT_KEYS_MAX) recentKeys.shift();
        }
        prefixArmed = res.kind === 'prefix-armed';
        if (res.kind === 'command' && res.command.type === 'select-pane') {
          if (res.command.dir === 'up') rt.flap();
          else if (res.command.dir === 'down') rt.dive();
        }
      });

      let last = performance.now();
      let raf = requestAnimationFrame(function tick(now: number) {
        const dt = now - last; last = now;
        rt.update(dt);
        const rect = { x: 0, y: 0, w: pixi.app.screen.width, h: pixi.app.screen.height };

        renderFlappy(pixi.playfield, rect, rt, ghost, { recentKeys });
        renderHud(pixi.hud, rect.w, rect.h, {
          timeRemaining: null, combo: rt.passed,
          objectiveText: `Distance ${Math.floor(rt.distance)} / ${level.flappy!.goalDistance} m`,
          prefixArmed, capturing: true,
          promptText: level.promptMode === 'always' ? 'C-b ↑ flap   ·   C-b ↓ dive' : null,
          recentKeys: [], windows: [],
        });

        if (rt.status === 'playing') { raf = requestAnimationFrame(tick); return; }

        handle.detach();
        cancelAnimationFrame(raf);
        const won = rt.status === 'won';
        store.saveLevelResult({
          levelId: level.id, won, timeMs: 0, bestCombo: rt.bestStreak, accuracy: 1,
          cleanUses: { 'select-pane': rt.passed },
        });
        showReport(uiEl, level, {
          won, timeMs: 0, bestCombo: rt.bestStreak, accuracy: 1,
          detail: `Flew ${Math.floor(rt.distance)} m · ${rt.passed} pillars cleared · best streak ${rt.bestStreak}`,
        }).then(() => resolve(won ? 'won' : 'lost'));
      });
    });
  });
}

main().catch((e) => { console.error(e); });
