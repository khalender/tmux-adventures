import { describe, it, expect } from 'vitest';
import { FlappyRuntime } from '../../src/engine/flappy';
import type { FlappySpec } from '../../src/content/schema';

// A gentle, generous spec: survival is easy and the goal is far, so tests can
// drive the runtime deliberately without fighting the tuning.
function spec(over: Partial<FlappySpec> = {}): FlappySpec {
  return {
    gravity: 120,
    flapImpulse: 46,
    diveImpulse: 22,
    scrollStart: 12,
    scrollMax: 30,
    rampPerSec: 1.5,
    gapStart: 90, // very wide — pillars are effectively harmless
    gapMin: 90,
    spawnEvery: 55,
    goalDistance: 320,
    ...over,
  };
}

describe('FlappyRuntime', () => {
  it('starts centered and playing', () => {
    const rt = new FlappyRuntime(spec());
    expect(rt.ghostY).toBe(50);
    expect(rt.status).toBe('playing');
    expect(rt.vy).toBe(0);
    expect(rt.distance).toBe(0);
  });

  it('gravity pulls the ghost down over time', () => {
    const rt = new FlappyRuntime(spec());
    const start = rt.ghostY;
    for (let i = 0; i < 5; i++) rt.update(16);
    expect(rt.ghostY).toBeGreaterThan(start);
  });

  it('flap pushes the ghost upward', () => {
    const rt = new FlappyRuntime(spec());
    rt.flap();
    expect(rt.vy).toBeLessThan(0); // upward
    const before = rt.ghostY;
    rt.update(16); // short step — gravity has not yet overcome the impulse
    expect(rt.ghostY).toBeLessThan(before);
  });

  it('dive adds downward velocity', () => {
    const rt = new FlappyRuntime(spec());
    const before = rt.vy;
    rt.dive();
    expect(rt.vy).toBe(before + 22);
  });

  it('falling with no flaps eventually loses (hits the floor)', () => {
    const rt = new FlappyRuntime(spec());
    let guard = 0;
    while (rt.status === 'playing' && guard < 2000) {
      rt.update(16);
      guard++;
    }
    expect(rt.status).toBe('lost');
    expect(rt.ghostY).toBeGreaterThan(50);
  });

  it('is deterministic for a given seed', () => {
    // Wide gaps (so a roughly-centered ghost survives long enough to spawn many
    // pillars) but a gapY that still varies with the RNG.
    const s = spec({ gapStart: 70, gapMin: 70, goalDistance: 100000 });
    // Record the gapY of every pillar the moment it spawns, so recycling can't
    // hide differences.
    const sequence = (seed: number): number[] => {
      const rt = new FlappyRuntime(s, seed);
      const seen = new Set<typeof rt.pillars[number]>();
      const out: number[] = [];
      for (const p of rt.pillars) { seen.add(p); out.push(p.gapY); }
      for (let i = 0; i < 600; i++) {
        if (rt.ghostY > 50) rt.flap(); // stay roughly centered so we survive to spawn many pillars
        rt.update(16);
        for (const p of rt.pillars) {
          if (!seen.has(p)) { seen.add(p); out.push(p.gapY); }
        }
      }
      return out;
    };

    const a = sequence(42);
    const b = sequence(42);
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(1);

    // A different seed should produce a different gap sequence.
    expect(sequence(7)).not.toEqual(a);
  });

  it('reaching goalDistance wins', () => {
    // Tiny goal + full-height gaps → trivial to survive long enough to win.
    const rt = new FlappyRuntime(spec({ goalDistance: 20, gapStart: 100, gapMin: 100, scrollStart: 40 }));
    let guard = 0;
    while (rt.status === 'playing' && guard < 1000) {
      rt.flap(); // keep aloft so we don't lose before winning
      rt.update(16);
      guard++;
    }
    expect(rt.status).toBe('won');
    expect(rt.distance).toBeGreaterThanOrEqual(20);
  });

  it('nextGap returns the gap ahead, or null when cleared', () => {
    const rt = new FlappyRuntime(spec());
    const g = rt.nextGap();
    expect(g).not.toBeNull();
    if (g) {
      expect(g.h).toBeGreaterThan(0);
      expect(g.y).toBeGreaterThanOrEqual(0);
    }
  });
});
