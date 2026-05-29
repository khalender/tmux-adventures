import './styles/theme.css';
import world1 from './content/worlds/world-01-panes.json';
import { validateLevel } from './content/loader';
import type { LevelDef } from './content/schema';
import { createPixiApp } from './render/pixi/app';
import { renderPlayfield } from './render/pixi/playfield';
import { renderHud } from './render/pixi/hud';
import { renderMinimap } from './render/d3/minimap';
import { LevelRuntime } from './engine/levelRuntime';
import { InputMachine } from './input/machine';
import { attachKeyboard } from './input/browserAdapter';
import type { KeyToken } from './input/keys';
import { defaultKeymap } from './input/keymap';
import { LocalScoreStore } from './persistence/scoreStore';
import { showFocusGate, showIntro, showReport, showLevelSelect } from './ui/screens';

const gameEl = document.getElementById('game')!;
const uiEl = document.getElementById('ui')!;
const levels: LevelDef[] = (world1 as any).levels.map(validateLevel);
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
  const minimapSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  minimapSvg.style.cssText = 'position:absolute;right:12px;bottom:12px;z-index:5';
  gameEl.appendChild(minimapSvg);

  await showFocusGate(uiEl);

  // Determine unlocked progress (highest cleared index + 1).
  const cleared = new Set(Object.keys(store.getProgress().results));
  let unlocked = 0;
  for (let i = 0; i < levels.length; i++) { if (cleared.has(levels[i].id)) unlocked = Math.min(levels.length - 1, i + 1); }

  for (;;) {
    const choice = await showLevelSelect(uiEl, levels, unlocked);
    const outcome = await playLevel(pixi, minimapSvg, levels[choice]);
    if (outcome === 'won') {
      unlocked = Math.min(levels.length - 1, Math.max(unlocked, choice + 1));
    }
  }
}

function playLevel(
  pixi: Awaited<ReturnType<typeof createPixiApp>>, svg: SVGSVGElement, level: LevelDef,
): Promise<'won' | 'lost'> {
  return new Promise((resolve) => {
    showIntro(uiEl, level).then(() => {
      const rect = { x: 0, y: 0, w: pixi.app.screen.width, h: pixi.app.screen.height };
      const rt = new LevelRuntime(level, rect, newId);
      const enabled = new Set(level.enabledCommands);
      const prefix = { key: store.getSettings().prefixKey, ctrl: true };
      const machine = new InputMachine(defaultKeymap, { prefix, enabled });

      let prefixArmed = false;
      let promptVisible = level.promptMode === 'always';
      const recentKeys: string[] = [];

      const handle = attachKeyboard(window, machine, (res, token) => {
        if (token) {
          recentKeys.push(keyLabel(token));
          if (recentKeys.length > RECENT_KEYS_MAX) recentKeys.shift();
        }
        if (res.kind === 'prefix-armed') { prefixArmed = true; }
        else { prefixArmed = false; }
        if (res.kind === 'command') {
          rt.dispatch(res.command);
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
        });
        renderMinimap(svg, rt.session);

        if (rt.status === 'playing') { raf = requestAnimationFrame(tick); return; }

        // Level ended.
        handle.detach();
        cancelAnimationFrame(raf);
        const result = {
          levelId: level.id, timeMs: rt.elapsedMsValue, bestCombo: rt.combo.best,
          accuracy: rt.combo.accuracy(), cleanUses: rt.cleanUses,
        };
        store.saveLevelResult(result);
        showReport(uiEl, level, { won: rt.status === 'won', timeMs: result.timeMs, bestCombo: result.bestCombo, accuracy: result.accuracy })
          .then(() => resolve(rt.status === 'won' ? 'won' : 'lost'));
      });
    });
  });
}

main().catch((e) => { console.error(e); });
