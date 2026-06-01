import { describe, it, expect } from 'vitest';
import { LocalScoreStore, type LevelResult } from '../../src/persistence/scoreStore';

// Minimal in-memory Storage stub.
class MemStorage {
  private m = new Map<string, string>();
  getItem(k: string) { return this.m.has(k) ? this.m.get(k)! : null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
  clear() { this.m.clear(); }
  key() { return null; }
  get length() { return this.m.size; }
}

const result = (over: Partial<LevelResult> = {}): LevelResult =>
  ({ levelId: '1-1', won: true, timeMs: 12000, bestCombo: 7, accuracy: 0.9, cleanUses: { 'select-pane': 4 }, ...over });

describe('LocalScoreStore', () => {
  it('persists and reloads level results', () => {
    const s = new LocalScoreStore(new MemStorage() as unknown as Storage);
    s.saveLevelResult(result());
    expect(s.getProgress().results['1-1'].bestCombo).toBe(7);
  });

  it('keeps the better result when a level is replayed', () => {
    const s = new LocalScoreStore(new MemStorage() as unknown as Storage);
    s.saveLevelResult(result({ bestCombo: 7, accuracy: 0.9 }));
    s.saveLevelResult(result({ bestCombo: 3, accuracy: 0.99 }));
    expect(s.getProgress().results['1-1'].bestCombo).toBe(7);   // best combo kept
    expect(s.getProgress().results['1-1'].accuracy).toBeCloseTo(0.99); // best accuracy kept
  });

  it('marks a binding mastered once clean uses reach the threshold across plays', () => {
    const s = new LocalScoreStore(new MemStorage() as unknown as Storage);
    s.saveLevelResult(result({ cleanUses: { 'split': 2 } }));
    s.saveLevelResult(result({ cleanUses: { 'split': 3 } }));
    expect(s.isMastered('split', 5)).toBe(true); // 2 + 3 >= 5
    expect(s.isMastered('zoom', 1)).toBe(false);
  });

  it('keeps a level cleared once won, even after a later losing attempt', () => {
    const s = new LocalScoreStore(new MemStorage() as unknown as Storage);
    s.saveLevelResult(result({ won: true }));
    s.saveLevelResult(result({ won: false }));
    expect(s.getProgress().results['1-1'].won).toBe(true);
  });

  it('round-trips settings (prefix key)', () => {
    const s = new LocalScoreStore(new MemStorage() as unknown as Storage);
    s.saveSettings({ prefixKey: 'a' });
    expect(s.getSettings().prefixKey).toBe('a');
  });
});
