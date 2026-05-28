import { describe, it, expect } from 'vitest';
import { ComboSystem } from '../../src/engine/combo';

describe('ComboSystem', () => {
  it('raises multiplier and score on correct chords', () => {
    const c = new ComboSystem();
    c.onCorrect();
    c.onCorrect();
    expect(c.multiplier).toBe(3); // starts at 1, +1 each correct
    expect(c.best).toBe(3);
    expect(c.score).toBe(500); // 100×2 (first) + 100×3 (second)
  });

  it('resets multiplier to 1 on mistake but keeps best', () => {
    const c = new ComboSystem();
    c.onCorrect(); c.onCorrect();
    c.onMistake();
    expect(c.multiplier).toBe(1);
    expect(c.best).toBe(3);
  });

  it('computes accuracy', () => {
    const c = new ComboSystem();
    c.onCorrect(); c.onCorrect(); c.onMistake();
    expect(c.accuracy()).toBeCloseTo(2 / 3, 5);
  });

  it('accuracy is 1 before any input', () => {
    expect(new ComboSystem().accuracy()).toBe(1);
  });
});
