import type { FlappySpec } from '../content/schema';

export interface Pillar {
  x: number;       // pillar's LEFT edge, in play units
  gapY: number;    // top of the gap, in play units
  gapH: number;    // gap height, in play units
  passed: boolean; // ghost has fully cleared this pillar
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

// Pure, Pixi-free physics + collision model for the ghost-flap mode. The ghost's
// x is fixed; only its y moves. The world (pillars) scrolls left past it. Pillar
// gap positions come from a seeded LCG so runs are deterministic for tests.
export class FlappyRuntime {
  static readonly PLAY_W = 100;   // virtual play area width (units)
  static readonly PLAY_H = 100;   // virtual play area height (units)
  static readonly GHOST_X = 30;   // ghost's fixed horizontal center (units)
  static readonly GHOST_SIZE = 9; // ghost hitbox size (units)
  static readonly PILLAR_W = 10;  // pillar width (units)

  status: 'playing' | 'won' | 'lost' = 'playing';
  ghostY = 50;
  vy = 0;
  distance = 0;
  speed: number;
  passed = 0;
  bestStreak = 0;
  pillars: Pillar[] = [];

  private readonly spec: FlappySpec;
  private elapsedSec = 0;
  private sinceSpawn = 0; // distance traveled since the last spawn
  private rngState: number;

  constructor(spec: FlappySpec, seed = 1) {
    this.spec = spec;
    this.speed = spec.scrollStart;
    // Keep the LCG state away from 0 so it never sticks.
    this.rngState = (seed >>> 0) || 1;
    // Seed an initial pillar at the right edge so the first one scrolls in.
    this.spawnPillar();
  }

  // Numerical Recipes LCG → float in [0, 1).
  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 0x100000000;
  }

  private currentGapH(): number {
    const t = this.spec.goalDistance > 0 ? this.distance / this.spec.goalDistance : 0;
    return clamp(lerp(this.spec.gapStart, this.spec.gapMin, t), this.spec.gapMin, this.spec.gapStart);
  }

  private spawnPillar(): void {
    const gapH = this.currentGapH();
    const margin = 8;
    const maxY = Math.max(margin, FlappyRuntime.PLAY_H - margin - gapH);
    const gapY = margin + this.rand() * (maxY - margin);
    this.pillars.push({ x: FlappyRuntime.PLAY_W, gapY, gapH, passed: false });
  }

  flap(): void {
    if (this.status !== 'playing') return;
    this.vy = -this.spec.flapImpulse;
  }

  dive(): void {
    if (this.status !== 'playing') return;
    this.vy += this.spec.diveImpulse;
  }

  update(dtMs: number): void {
    if (this.status !== 'playing') return;
    const dt = dtMs / 1000;
    this.elapsedSec += dt;

    this.speed = Math.min(this.spec.scrollMax, this.spec.scrollStart + this.spec.rampPerSec * this.elapsedSec);

    // Gravity / integration.
    this.vy += this.spec.gravity * dt;
    this.ghostY += this.vy * dt;

    // Scroll the world left.
    const dx = this.speed * dt;
    for (const p of this.pillars) p.x -= dx;
    this.distance += dx;
    this.sinceSpawn += dx;

    // Spawn new pillars at a fixed distance cadence.
    while (this.sinceSpawn >= this.spec.spawnEvery) {
      this.sinceSpawn -= this.spec.spawnEvery;
      this.spawnPillar();
    }

    // Recycle pillars that have fully scrolled off the left edge.
    this.pillars = this.pillars.filter((p) => p.x + FlappyRuntime.PILLAR_W >= 0);

    const ghostLeft = FlappyRuntime.GHOST_X - FlappyRuntime.GHOST_SIZE / 2;
    const ghostRight = FlappyRuntime.GHOST_X + FlappyRuntime.GHOST_SIZE / 2;
    const ghostTop = this.ghostY - FlappyRuntime.GHOST_SIZE / 2;
    const ghostBottom = this.ghostY + FlappyRuntime.GHOST_SIZE / 2;

    // Ceiling / floor collision.
    if (ghostTop < 0 || ghostBottom > FlappyRuntime.PLAY_H) {
      this.status = 'lost';
      return;
    }

    // Pillar collisions + pass tracking.
    for (const p of this.pillars) {
      const pLeft = p.x;
      const pRight = p.x + FlappyRuntime.PILLAR_W;
      const overlapX = pLeft < ghostRight && pRight > ghostLeft;
      if (overlapX) {
        const insideGap = ghostTop >= p.gapY && ghostBottom <= p.gapY + p.gapH;
        if (!insideGap) {
          this.status = 'lost';
          return;
        }
      }
      // Passed: pillar's right edge has moved past the ghost's left edge.
      if (!p.passed && pRight < ghostLeft) {
        p.passed = true;
        this.passed += 1;
        if (this.passed > this.bestStreak) this.bestStreak = this.passed;
      }
    }

    if (this.distance >= this.spec.goalDistance) {
      this.status = 'won';
    }
  }

  // The gap of the next un-passed pillar ahead of (or overlapping) the ghost.
  nextGap(): { y: number; h: number } | null {
    const ghostLeft = FlappyRuntime.GHOST_X - FlappyRuntime.GHOST_SIZE / 2;
    let best: Pillar | null = null;
    for (const p of this.pillars) {
      if (p.x + FlappyRuntime.PILLAR_W >= ghostLeft) {
        if (!best || p.x < best.x) best = p;
      }
    }
    return best ? { y: best.gapY, h: best.gapH } : null;
  }
}
