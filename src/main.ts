import './styles/theme.css';
import { Assets, Sprite, type Texture } from 'pixi.js';
import ghostUrl from './assets/ghost.png';
import doodlerUrl from './assets/doodler.png';
import bossUrl from './assets/alien.png';
import weaponParallelUrl from './assets/space-invaders/weapon-parallel.png';
import weaponDispersedUrl from './assets/space-invaders/weapon-dispersed.png';
import weaponSingleUrl from './assets/space-invaders/weapon-single.png';
import weaponEnemyUrl from './assets/space-invaders/weapon-enemy.png';
import world1 from './content/worlds/world-01-panes.json';
import world2 from './content/worlds/world-02-windows.json';
import world3 from './content/worlds/world-03-maze.json';
import world4 from './content/worlds/world-04-flappy.json';
import world5 from './content/worlds/world-05-invaders.json';
import world6 from './content/worlds/world-06-pests.json';
import { validateLevel } from './content/loader';
import type { LevelDef, InvadersSpec } from './content/schema';
import { windowIndex } from './model/windows';
import { listLeaves } from './model/tree';
import { createPixiApp } from './render/pixi/app';
import { renderPlayfield } from './render/pixi/playfield';
import { renderHud } from './render/pixi/hud';
import { renderMinimap } from './render/d3/minimap';
import { renderMaze } from './render/pixi/maze';
import { renderFlappy } from './render/pixi/flappy';
import { InvadersScene, type InvaderTextures } from './render/pixi/invaders/scene';
import { LevelRuntime } from './engine/levelRuntime';
import { MazeRuntime, type MazeDir } from './engine/maze';
import { FlappyRuntime } from './engine/flappy';
import { InvadersRuntime } from './engine/invaders';
import { InputMachine } from './input/machine';
import { attachKeyboard } from './input/browserAdapter';
import type { KeyToken } from './input/keys';
import { defaultKeymap } from './input/keymap';
import { LocalScoreStore } from './persistence/scoreStore';
import { showFocusGate, showIntro, showReport, showLevelSelect, showMainMenu, showPauseMenu, type SelectWorld } from './ui/screens';
import { sfx } from './audio/sfx';

// World definitions in display order; the flat `levels` array follows the same
// order, so a level's global index = its world's offset + its local position.
const WORLD_DEFS = [world1, world2, world3, world4, world5, world6] as { id: string; name: string; levels: { id: string; title: string }[] }[];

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
  ...(world5 as any).levels, ...(world6 as any).levels,
].map(validateLevel);
const store = new LocalScoreStore();

// World 5 sprite pools, loaded from src/assets/space-invaders/ (ship-N / enemy-N),
// sorted by their numeric suffix so indices match the filenames.
function poolUrls(glob: Record<string, string>): string[] {
  return Object.keys(glob)
    .sort((a, b) => Number(a.match(/-(\d+)\.png$/)?.[1] ?? 0) - Number(b.match(/-(\d+)\.png$/)?.[1] ?? 0))
    .map((k) => glob[k]);
}
const SHIP_URLS = poolUrls(import.meta.glob('./assets/space-invaders/ship-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>);
const ENEMY_URLS = poolUrls(import.meta.glob('./assets/space-invaders/enemy-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>);
const EXPLOSION_URLS = poolUrls(import.meta.glob('./assets/space-invaders/explosion-*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>);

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
  const shipTexs = await Promise.all(SHIP_URLS.map((u) => Assets.load<Texture>(u)));
  const enemyTexs = await Promise.all(ENEMY_URLS.map((u) => Assets.load<Texture>(u)));
  const explosionTexs = await Promise.all(EXPLOSION_URLS.map((u) => Assets.load<Texture>(u)));
  const bossTex = await Assets.load<Texture>(bossUrl);
  const weaponTex = {
    parallel: await Assets.load<Texture>(weaponParallelUrl),
    dispersed: await Assets.load<Texture>(weaponDispersedUrl),
    single: await Assets.load<Texture>(weaponSingleUrl),
    enemy: await Assets.load<Texture>(weaponEnemyUrl),
  };
  // Pick the ship/enemy sprites for a level so chapters can switch their look.
  const resolveInvaderTex = (spec: InvadersSpec): InvaderTextures => ({
    ship: shipTexs[(spec.ship ?? 0) % shipTexs.length],
    grunt: enemyTexs[(spec.grunt ?? 0) % enemyTexs.length],
    tough: enemyTexs[(spec.tough ?? 1) % enemyTexs.length],
    boss: spec.boss != null ? enemyTexs[spec.boss % enemyTexs.length] : bossTex,
    shotParallel: weaponTex.parallel,
    shotDispersed: weaponTex.dispersed,
    shotSingle: weaponTex.single,
    shotEnemy: weaponTex.enemy,
    explosion: explosionTexs,
  });
  const minimapSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  minimapSvg.style.cssText = 'position:absolute;right:12px;bottom:12px;z-index:5';
  gameEl.appendChild(minimapSvg);

  // Sound on/off toggle — persists via the sfx module; sits above the UI so
  // it stays clickable on every screen.
  const soundBtn = document.createElement('button');
  soundBtn.style.cssText = 'position:absolute;top:12px;right:12px;z-index:30;background:transparent;border:1px solid #444;border-radius:6px;color:inherit;font-size:18px;line-height:1;padding:6px 8px;cursor:pointer';
  soundBtn.title = 'toggle sound';
  const paintSound = () => { soundBtn.textContent = sfx.muted ? '🔇' : '🔊'; };
  soundBtn.onclick = () => { sfx.toggle(); paintSound(); };
  paintSound();
  gameEl.appendChild(soundBtn);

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
      { n: 5, name: 'The Invader Yards', tag: 'invaders' },
      { n: 6, name: 'The Orchard', tag: 'pests' },
    ],
  };
  await showMainMenu(uiEl, summary);

  for (;;) {
    const choice = await showLevelSelect(uiEl, buildSelectWorlds(clearedLevels()));
    if (choice === 'back') { await showMainMenu(uiEl, summary); continue; }
    const level = levels[choice];
    minimapSvg.style.display = level.kind && level.kind !== 'panes' ? 'none' : '';
    if (level.kind === 'maze') await playMazeLevel(pixi, ghostTex, level);
    else if (level.kind === 'flappy') await playFlappyLevel(pixi, doodlerTex, level);
    else if (level.kind === 'invaders') await playInvadersLevel(pixi, resolveInvaderTex(level.invaders!), level);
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

      // Orchard FX state (World 6) — timers the renderer reads each frame.
      const isOrchard = !!level.systems.orchard;
      let animMs = 0;                              // Joker bob clock
      let mockMs = 0;                              // Joker dodge-taunt remaining
      let toast: { msg: string; ms: number } | null = null;
      const flashPanes = new Map<string, number>(); // paneId → seed-flash ms left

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

      let pauseCtl: PauseController;
      const handle = attachKeyboard(window, machine, (res, token) => {
        if (token && token.key === 'Escape') { pauseCtl.onEscape(); return; }
        if (pauseCtl.isPaused()) return;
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
        if (pauseCtl.isPaused()) { last = now; raf = requestAnimationFrame(tick); return; }
        const dt = now - last; last = now;
        rt.update(dt);

        // Drain orchard events into transient FX timers, then advance them.
        if (isOrchard) {
          for (const ev of rt.drainOrchardEvents()) {
            if (ev.type === 'prune-blocked') {
              toast = { msg: ev.reason === 'last-window' ? 'the last branch holds the session — clear it, don\'t cut it!' : 'this branch isn\'t clear!', ms: 1800 };
              sfx.play('blocked');
            } else if (ev.type === 'joker-dodged') {
              mockMs = 1100;
              toast = { msg: '🃏 dodged — you can\'t x the Joker!', ms: 1400 };
              sfx.play('laugh');
            } else if (ev.type === 'joker-killed') {
              toast = { msg: '🃏 trapped — the Joker is down!', ms: 1800 };
              sfx.play('joker-dead');
            } else if (ev.type === 'seeded') {
              flashPanes.set(ev.paneId, 500);
              sfx.play('seed');
            } else if (ev.type === 'harvested') {
              sfx.play('harvest');
            } else if (ev.type === 'fruit-destroyed') {
              sfx.play('destroy');
            } else if (ev.type === 'insect-killed') {
              sfx.play('kill');
            } else if (ev.type === 'pruned') {
              sfx.play('prune');
            }
          }
          animMs += dt;
          mockMs = Math.max(0, mockMs - dt);
          if (toast && (toast.ms -= dt) <= 0) toast = null;
          for (const [id, ms] of flashPanes) (ms - dt <= 0) ? flashPanes.delete(id) : flashPanes.set(id, ms - dt);
        }
        const fruits = rt.fruitPanes, insects = rt.insectPanes;
        const orchardView = isOrchard && fruits && insects
          ? { fruits, insects, jokerPaneId: rt.jokerPaneId, animMs, mockMs, flashPanes }
          : null;

        renderPlayfield(pixi.playfield, rect, {
          session: rt.session, heroPaneId: rt.heroPaneId, enemyPaneId: rt.enemyPaneId, decayPaneIds: rt.decayPaneIds,
          orchard: orchardView,
          conceal: level.conceal,
        });
        renderHud(pixi.hud, rect.w, rect.h, {
          timeRemaining: rt.timeRemaining, combo: rt.combo.multiplier,
          objectiveText: level.intro, prefixArmed, capturing: true,
          promptText: promptVisible ? level.intro : null,
          recentKeys,
          windows: rt.session.windows.map((w, i) => ({ index: i, name: w.name, active: w.id === rt.session.activeWindowId })),
          score: rt.score,
          insects: rt.insectCount !== null ? { count: rt.insectCount, max: rt.maxInsects! } : null,
          joker: rt.jokerAlive === null ? null : rt.jokerAlive ? 'alive' : 'dead',
          alert: toast?.msg ?? null,
        });
        renderMinimap(svg, rt.session, orchardView ? {
          fruits: new Set(orchardView.fruits.keys()),
          insects: new Set(orchardView.insects.keys()),
          jokerPaneId: orchardView.jokerPaneId,
          windows: rt.session.windows.map((w, i) => {
            const ids = listLeaves(w.root).map((l) => l.id);
            return {
              index: i, active: w.id === rt.session.activeWindowId,
              fruits: ids.filter((id) => orchardView.fruits.has(id)).length,
              insects: ids.filter((id) => orchardView.insects.has(id)).length,
              joker: orchardView.jokerPaneId !== null && ids.includes(orchardView.jokerPaneId),
            };
          }),
        } : undefined);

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
        sfx.play(rt.status === 'won' ? 'win' : 'lose');
        const stats = rt.orchardStats;
        const result = {
          levelId: level.id, won: rt.status === 'won', timeMs: rt.elapsedMsValue, bestCombo: rt.combo.best,
          accuracy: rt.combo.accuracy(), cleanUses: rt.cleanUses,
          ...(stats ? { score: stats.score } : {}),
        };
        store.saveLevelResult(result);
        const detail = stats
          ? `Score ${stats.score}  ·  ${stats.harvested} harvested · ${stats.exterminated} exterminated${stats.destroyed ? ` · ${stats.destroyed} fruit destroyed` : ''}`
          : undefined;
        showReport(uiEl, level, { won: rt.status === 'won', timeMs: result.timeMs, bestCombo: result.bestCombo, accuracy: result.accuracy, detail })
          .then(() => resolve(rt.status === 'won' ? 'won' : 'lost'));
      });

      pauseCtl = attachPause({
        isPlaying: () => rt.status === 'playing',
        resync: () => { last = performance.now(); },
        cleanup: () => { handle.detach(); endTransition(); cancelAnimationFrame(raf); },
        replay: () => playLevel(pixi, svg, level),
        resolve,
      });
    });
  });
}

// Shared Esc-to-pause controller for every play loop. `onEscape` opens the pause
// menu (freezing the loop via `isPaused`) or resumes; Resume re-syncs the clock,
// Restart replays the level, Quit returns to the level picker.
interface PauseController { onEscape: () => void; isPaused: () => boolean; }
function attachPause(opts: {
  isPlaying: () => boolean;
  resync: () => void;            // re-sync frame clock so time doesn't jump on resume
  cleanup: () => void;           // detach keyboard + cancel rAF (+ any per-loop teardown)
  replay: () => Promise<'won' | 'lost'>;
  resolve: (r: 'won' | 'lost') => void;
}): PauseController {
  let paused = false;
  let el: HTMLElement | null = null;
  const close = () => { el?.remove(); el = null; };
  const resume = () => { if (!paused) return; paused = false; close(); opts.resync(); };
  const restart = () => { paused = false; close(); opts.cleanup(); opts.replay().then(opts.resolve); };
  const quit = () => { paused = false; close(); opts.cleanup(); opts.resolve('lost'); };
  const pause = () => {
    if (paused || !opts.isPlaying()) return;
    paused = true;
    el = showPauseMenu(uiEl, { onResume: resume, onRestart: restart, onQuit: quit });
  };
  return { onEscape: () => (paused ? resume() : pause()), isPaused: () => paused };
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

      let pauseCtl: PauseController;
      const handle = attachKeyboard(window, machine, (res, token) => {
        if (token && token.key === 'Escape') { pauseCtl.onEscape(); return; }
        if (pauseCtl.isPaused()) return;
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
        if (pauseCtl.isPaused()) { last = now; raf = requestAnimationFrame(tick); return; }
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

      pauseCtl = attachPause({
        isPlaying: () => rt.status === 'playing',
        resync: () => { last = performance.now(); },
        cleanup: () => { handle.detach(); cancelAnimationFrame(raf); },
        replay: () => playMazeLevel(pixi, ghost, level),
        resolve,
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

      let pauseCtl: PauseController;
      const handle = attachKeyboard(window, machine, (res, token) => {
        if (token && token.key === 'Escape') { pauseCtl.onEscape(); return; }
        if (pauseCtl.isPaused()) return;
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
        if (pauseCtl.isPaused()) { last = now; raf = requestAnimationFrame(tick); return; }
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

      pauseCtl = attachPause({
        isPlaying: () => rt.status === 'playing',
        resync: () => { last = performance.now(); },
        cleanup: () => { handle.detach(); cancelAnimationFrame(raf); },
        replay: () => playFlappyLevel(pixi, ghost, level),
        resolve,
      });
    });
  });
}

// World 5 — space invaders. Move the ship with C-b ←/→, fire with Space. Open
// the weapon menu with C-b n, pick a weapon with C-b ←/→, equip with C-b z, and
// return with C-b p. Clear every invader to win.
function playInvadersLevel(
  pixi: Awaited<ReturnType<typeof createPixiApp>>, tex: InvaderTextures, level: LevelDef,
): Promise<'won' | 'lost'> {
  return new Promise((resolve) => {
    showIntro(uiEl, level).then((choice) => {
      if (choice === 'back') { resolve('lost'); return; }
      const rt = new InvadersRuntime(level.invaders!);
      let scene: InvadersScene | null = null;
      let sceneW = 0, sceneH = 0;
      const enabled = new Set(level.enabledCommands);
      const prefix = { key: store.getSettings().prefixKey, ctrl: true };
      const machine = new InputMachine(defaultKeymap, { prefix, enabled });

      let prefixArmed = false;
      const recentKeys: string[] = [];

      let pauseCtl: PauseController;
      const handle = attachKeyboard(window, machine, (res, token) => {
        if (token && token.key === 'Escape') { pauseCtl.onEscape(); return; }
        if (pauseCtl.isPaused()) return;
        if (token) {
          recentKeys.push(keyLabel(token));
          if (recentKeys.length > RECENT_KEYS_MAX) recentKeys.shift();
        }
        prefixArmed = res.kind === 'prefix-armed';
        // Fire on a bare Space — "space to simplify" from the design sketch.
        if (token && token.key === ' ') rt.fire();
        if (res.kind === 'command') {
          const c = res.command;
          if (c.type === 'select-pane' && c.dir === 'left') { if (rt.mode === 'battle') rt.moveShip(-1); else rt.menuMove(-1); }
          else if (c.type === 'select-pane' && c.dir === 'right') { if (rt.mode === 'battle') rt.moveShip(1); else rt.menuMove(1); }
          else if (c.type === 'next-window') rt.openMenu();
          else if (c.type === 'prev-window') rt.closeMenu();
          else if (c.type === 'zoom') rt.equip();
        }
      });

      let last = performance.now();
      let raf = requestAnimationFrame(function tick(now: number) {
        if (pauseCtl.isPaused()) { last = now; raf = requestAnimationFrame(tick); return; }
        const dt = now - last; last = now;
        rt.update(dt);
        const rect = { x: 0, y: 0, w: pixi.app.screen.width, h: pixi.app.screen.height };

        const hint = rt.mode === 'menu' ? undefined
          : level.promptMode === 'always' ? 'C-b ←/→ move · Space fire · C-b n weapons · Esc pause'
          : undefined;
        if (!scene) {
          scene = new InvadersScene(pixi.playfield, pixi.app.renderer, rect, rt, tex);
          sceneW = rect.w; sceneH = rect.h;
        } else if (rect.w !== sceneW || rect.h !== sceneH) {
          scene.resize(rect);
          sceneW = rect.w; sceneH = rect.h;
        }
        scene.update(dt, hint);
        renderHud(pixi.hud, rect.w, rect.h, {
          timeRemaining: null, combo: rt.destroyed,
          objectiveText: rt.mode === 'menu'
            ? 'WEAPON MENU — pick a weapon, then C-b p to return'
            : '', // score/weapon/remaining live in the scene's bottom strip now
          prefixArmed, capturing: true,
          promptText: null, // the control hint is drawn in the playfield header, clear of the ship
          recentKeys, windows: [],
        });

        // Keep running while a final explosion or transient fx finishes animating.
        if (rt.status === 'playing' || rt.explosions.length > 0 || scene.busy()) { raf = requestAnimationFrame(tick); return; }

        handle.detach();
        cancelAnimationFrame(raf);
        scene.destroy();
        const won = rt.status === 'won';
        sfx.play(won ? 'win' : 'lose');
        const best = store.getProgress().results[level.id]?.score ?? 0;
        store.saveLevelResult({
          levelId: level.id, won, timeMs: 0, bestCombo: rt.destroyed, accuracy: 1, score: rt.score,
          cleanUses: { 'select-pane': rt.shots },
        });
        const bestLine = rt.score >= best ? '  ·  new best!' : `  ·  best ${best}`;
        showReport(uiEl, level, {
          won, timeMs: 0, bestCombo: rt.destroyed, accuracy: 1,
          detail: `Score ${rt.score}${bestLine}  ·  ${rt.destroyed} destroyed · ${rt.shots} shots`,
        }).then(() => resolve(won ? 'won' : 'lost'));
      });

      pauseCtl = attachPause({
        isPlaying: () => rt.status === 'playing',
        resync: () => { last = performance.now(); },
        cleanup: () => { handle.detach(); cancelAnimationFrame(raf); scene?.destroy(); },
        replay: () => playInvadersLevel(pixi, tex, level),
        resolve,
      });
    });
  });
}

main().catch((e) => { console.error(e); });
