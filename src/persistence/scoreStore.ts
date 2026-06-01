export interface LevelResult {
  levelId: string;
  won: boolean;                       // whether this level was cleared (not just attempted)
  timeMs: number;
  bestCombo: number;
  accuracy: number;
  score?: number;                     // arcade score (e.g. space invaders); best is kept
  cleanUses: Record<string, number>; // command.type -> clean uses this play
}

export interface Settings { prefixKey: string; }

export interface Progress {
  results: Record<string, LevelResult>;
  cleanUsesTotal: Record<string, number>; // command.type -> cumulative clean uses
}

export interface ScoreStore {
  getProgress(): Progress;
  saveLevelResult(r: LevelResult): void;
  isMastered(command: string, threshold: number): boolean;
  getSettings(): Settings;
  saveSettings(s: Settings): void;
}

const PROGRESS_KEY = 'tmuxgame.progress.v1';
const SETTINGS_KEY = 'tmuxgame.settings.v1';
const DEFAULT_SETTINGS: Settings = { prefixKey: 'b' };

export class LocalScoreStore implements ScoreStore {
  constructor(private storage: Storage = globalThis.localStorage) {}

  getProgress(): Progress {
    const raw = this.storage.getItem(PROGRESS_KEY);
    if (!raw) return { results: {}, cleanUsesTotal: {} };
    return JSON.parse(raw) as Progress;
  }

  saveLevelResult(r: LevelResult): void {
    const p = this.getProgress();
    const prev = p.results[r.levelId];
    p.results[r.levelId] = prev
      ? { ...r, won: prev.won || r.won, bestCombo: Math.max(prev.bestCombo, r.bestCombo), accuracy: Math.max(prev.accuracy, r.accuracy), timeMs: Math.min(prev.timeMs, r.timeMs), score: Math.max(prev.score ?? 0, r.score ?? 0) }
      : r;
    for (const [cmd, n] of Object.entries(r.cleanUses)) {
      p.cleanUsesTotal[cmd] = (p.cleanUsesTotal[cmd] ?? 0) + n;
    }
    this.storage.setItem(PROGRESS_KEY, JSON.stringify(p));
  }

  isMastered(command: string, threshold: number): boolean {
    return (this.getProgress().cleanUsesTotal[command] ?? 0) >= threshold;
  }

  getSettings(): Settings {
    const raw = this.storage.getItem(SETTINGS_KEY);
    return raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
  }

  saveSettings(s: Settings): void {
    this.storage.setItem(SETTINGS_KEY, JSON.stringify(s));
  }
}
