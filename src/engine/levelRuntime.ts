import { applyCommand, type Command } from '../commands/apply';
import type { FruitKind, InsectKind, LevelDef } from '../content/schema';
import { activeWindow, type PaneId, type Rect, type SessionState, type WindowState } from '../model/types';
import { ComboSystem } from './combo';
import { DecaySystem } from './decay';
import { EnemySystem } from './enemy';
import { OrchardSystem, type OrchardEvent } from './orchard';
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
  private orchard: OrchardSystem | null;
  private events: OrchardEvent[] = [];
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
    this.orchard = level.systems.orchard ? new OrchardSystem(level.systems.orchard) : null;
    this.prog = { visited: new Set([windows[0].activePaneId]), visitedWindows: new Set([windows[0].id]), elapsed: 0 };
    this.syncOrchard();
  }

  get heroPaneId(): PaneId { return activeWindow(this.session).activePaneId; }
  get enemyPaneId(): PaneId | null { return this.enemy?.paneId ?? null; }
  get decayPaneIds(): Set<PaneId> { return new Set(this.decay?.active() ?? []); }
  // Orchard state for the renderer/HUD; null on levels without an orchard.
  get fruitPanes(): Map<PaneId, FruitKind> | null { return this.orchard ? this.orchard.fruitPanes() : null; }
  get insectPanes(): Map<PaneId, InsectKind> | null { return this.orchard ? this.orchard.insectPanes() : null; }
  get jokerPaneId(): PaneId | null { return this.orchard?.jokerAlive ? this.orchard.jokerPaneId : null; }
  get jokerAlive(): boolean | null { return this.orchard && this.level.systems.orchard?.joker ? this.orchard.jokerAlive : null; }
  get insectCount(): number | null { return this.orchard?.insectCount ?? null; }
  get maxInsects(): number | null { return this.orchard?.maxInsects ?? null; }
  get score(): number | null { return this.orchard?.score ?? null; }
  get orchardStats(): { score: number; harvested: number; exterminated: number; destroyed: number } | null {
    return this.orchard
      ? { score: this.orchard.score, harvested: this.orchard.harvested, exterminated: this.orchard.exterminated, destroyed: this.orchard.destroyed }
      : null;
  }

  // Animation/alert events since the last drain (dodges, seeds, blocked
  // prunes, ...). The play loop drains these once per frame.
  drainOrchardEvents(): OrchardEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  // Apply a player command (only called for commands enabled this level).
  dispatch(cmd: Command): void {
    if (this.status !== 'playing') return;
    if (this.orchard && this.interceptOrchard(cmd)) { this.checkWin(); return; }
    // Capture what the kill commands are about to hit, before the model changes.
    const killedPaneId = cmd.type === 'kill-pane' ? this.heroPaneId : null;
    const jokerInPrunedWindow = cmd.type === 'kill-window'
      ? (this.orchard?.jokerInWindow(activeWindow(this.session)) ?? false)
      : false;
    const r = applyCommand(this.session, cmd, { viewport: this.rect, newId: this.newId });
    if (r.ok) {
      this.session = r.session;
      this.combo.onCorrect();
      this.cleanUses[cmd.type] = (this.cleanUses[cmd.type] ?? 0) + 1;
      this.prog.visited.add(this.heroPaneId);
      this.prog.visitedWindows.add(this.session.activeWindowId);
      if (this.orchard) {
        if (killedPaneId !== null) this.events.push(...this.orchard.onPaneKilled(killedPaneId, this.session));
        if (cmd.type === 'kill-window') this.events.push(...this.orchard.onWindowPruned(jokerInPrunedWindow));
      }
      this.syncOrchard();
    } else {
      this.combo.onMistake();
    }
    this.checkWin();
  }

  // Orchard rules that fire before the plain tmux command. Returns true when
  // the command was fully handled here (the model must not apply it):
  // C-b z on a fruit pane harvests it (zoom auto-toggles back, so no zoom
  // state change), and C-b & is refused while the window isn't clear or is
  // the session's last one.
  private interceptOrchard(cmd: Command): boolean {
    const orchard = this.orchard!;
    if (cmd.type === 'zoom') {
      const ev = orchard.harvest(this.heroPaneId);
      if (!ev) return false; // empty/insect pane → plain tmux zoom toggle
      this.events.push(ev);
      this.combo.onCorrect();
      this.cleanUses['zoom'] = (this.cleanUses['zoom'] ?? 0) + 1;
      this.syncOrchard();
      return true;
    }
    if (cmd.type === 'kill-window') {
      const veto = orchard.pruneVeto(this.session);
      if (veto) {
        this.events.push({ type: 'prune-blocked', reason: veto });
        this.combo.onMistake();
        return true;
      }
    }
    return false;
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
    if (this.orchard) {
      this.events.push(...this.orchard.tick(dtMs, this.session));
      this.syncOrchard();
      if (this.orchard.overrun()) return this.lose();
    }
    this.checkWin();
  }

  // Mirror OrchardSystem state into the objective progress (and drop entities
  // whose panes no longer exist) so 'harvest-all' evaluates like any objective.
  private syncOrchard(): void {
    if (!this.orchard) return;
    this.orchard.sync(this.session);
    this.prog.orchardClear = this.orchard.clear();
  }

  private checkWin(): void {
    if (this.status === 'playing' && evaluateObjective(this.level.objective, this.session, this.prog)) {
      this.status = 'won';
      // Remaining-time bonus: +1 point per full second left on the clock.
      if (this.orchard && this.timer) this.orchard.addTimeBonus(Math.floor(this.timer.remaining));
    }
  }

  private lose(): void { this.status = 'lost'; }

  get timeRemaining(): number | null { return this.timer ? this.timer.remaining : null; }
  get elapsedMsValue(): number { return this.elapsedMs; }
}
