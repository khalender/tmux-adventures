import { applyCommand, type Command } from '../commands/apply';
import type { LevelDef } from '../content/schema';
import { activeWindow, type PaneId, type Rect, type SessionState, type WindowState } from '../model/types';
import { ComboSystem } from './combo';
import { DecaySystem } from './decay';
import { EnemySystem } from './enemy';
import { Timer } from './timer';
import { evaluateObjective, type ObjectiveProgress } from './objective';

export type LevelStatus = 'playing' | 'won' | 'lost';

export class LevelRuntime {
  status: LevelStatus = 'playing';
  session: SessionState;
  combo = new ComboSystem();
  cleanUses: Record<string, number> = {};
  private timer: Timer | null;
  private enemy: EnemySystem | null;
  private decay: DecaySystem | null;
  private prog: ObjectiveProgress;
  private elapsedMs = 0;

  constructor(private level: LevelDef, private rect: Rect, private newId: () => string) {
    const windows: WindowState[] = level.initialWindows
      ? level.initialWindows.map((w, i) => ({ id: `w${i + 1}`, name: w.name, root: w.layout, activePaneId: w.activePaneId, zoomedPaneId: null }))
      : [{ id: 'w1', name: level.title, root: level.initialLayout!, activePaneId: level.activePaneId!, zoomedPaneId: null }];
    this.session = { windows, activeWindowId: windows[0].id, copyBuffer: null };
    this.timer = level.systems.timer ? new Timer(level.systems.timer) : null;
    this.enemy = level.systems.enemy ? new EnemySystem(level.systems.enemy.startPaneId, level.systems.enemy.cadenceMs) : null;
    this.decay = level.systems.decay ? new DecaySystem() : null;
    if (this.decay && level.systems.decay) {
      for (const id of level.systems.decay.paneIds) this.decay.setDecay(id, level.systems.decay.seconds);
    }
    this.prog = { visited: new Set([windows[0].activePaneId]), visitedWindows: new Set([windows[0].id]), elapsed: 0 };
  }

  get heroPaneId(): PaneId { return activeWindow(this.session).activePaneId; }
  get enemyPaneId(): PaneId | null { return this.enemy?.paneId ?? null; }
  get decayPaneIds(): Set<PaneId> { return new Set(this.decay?.active() ?? []); }

  // Apply a player command (only called for commands enabled this level).
  dispatch(cmd: Command): void {
    if (this.status !== 'playing') return;
    const r = applyCommand(this.session, cmd, { viewport: this.rect, newId: this.newId });
    if (r.ok) {
      this.session = r.session;
      this.combo.onCorrect();
      this.cleanUses[cmd.type] = (this.cleanUses[cmd.type] ?? 0) + 1;
      this.prog.visited.add(this.heroPaneId);
      this.prog.visitedWindows.add(this.session.activeWindowId);
    } else {
      this.combo.onMistake();
    }
    this.checkWin();
  }

  registerMistake(): void { this.combo.onMistake(); }

  update(dtMs: number): void {
    if (this.status !== 'playing') return;
    this.elapsedMs += dtMs;
    this.prog.elapsed = this.elapsedMs / 1000;

    if (this.timer) { this.timer.tick(dtMs); if (this.timer.expired()) return this.lose(); }
    if (this.decay) {
      this.decay.tick(dtMs);
      const dead = this.decay.expired();
      if (dead.includes(this.heroPaneId)) return this.lose();
    }
    if (this.enemy) {
      this.enemy.tick(dtMs, activeWindow(this.session), this.rect, this.heroPaneId);
      if (this.enemy.caught(this.heroPaneId)) return this.lose();
    }
    this.checkWin();
  }

  private checkWin(): void {
    if (this.status === 'playing' && evaluateObjective(this.level.objective, this.session, this.prog)) {
      this.status = 'won';
    }
  }

  private lose(): void { this.status = 'lost'; }

  get timeRemaining(): number | null { return this.timer ? this.timer.remaining : null; }
  get elapsedMsValue(): number { return this.elapsedMs; }
}
