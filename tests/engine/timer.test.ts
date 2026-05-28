import { describe, it, expect } from 'vitest';
import { Timer } from '../../src/engine/timer';

describe('Timer', () => {
  it('counts down in seconds from dt in ms', () => {
    const t = new Timer(2);
    t.tick(500);
    expect(t.remaining).toBeCloseTo(1.5, 5);
    expect(t.expired()).toBe(false);
  });

  it('expires at zero and clamps', () => {
    const t = new Timer(1);
    t.tick(2000);
    expect(t.remaining).toBe(0);
    expect(t.expired()).toBe(true);
  });
});
