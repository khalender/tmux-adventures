import { describe, it, expect } from 'vitest';
import { InvadersRuntime } from '../../src/engine/invaders';
import type { InvadersSpec } from '../../src/content/schema';

const spec = (over: Partial<InvadersSpec> = {}): InvadersSpec => ({
  lanes: 7,
  startLane: 3,
  formation: ['x.x.x.x'],
  weapons: ['parallel'],
  descendEvery: 0,
  enemyFire: false,
  ...over,
});

// Advance the simulation in small steps so bullet motion can't tunnel.
function run(rt: InvadersRuntime, ms: number, step = 30): void {
  for (let t = 0; t < ms; t += step) rt.update(step);
}

describe('InvadersRuntime', () => {
  it('parses the formation into invaders with the right kinds', () => {
    const rt = new InvadersRuntime(spec({ lanes: 3, formation: ['x.o', '..A'] }));
    expect(rt.invaders.length).toBe(3);
    const kinds = rt.invaders.map((i) => i.kind).sort();
    expect(kinds).toEqual(['boss', 'grunt', 'tough']);
    expect(rt.remaining()).toBe(3);
  });

  it('moves the ship between lanes and clamps at the edges', () => {
    const rt = new InvadersRuntime(spec({ startLane: 0 }));
    rt.moveShip(-1);
    expect(rt.shipLane).toBe(0); // clamped
    rt.moveShip(1);
    expect(rt.shipLane).toBe(1);
  });

  it('respects the fire cooldown', () => {
    const rt = new InvadersRuntime(spec({ weapons: ['single'] }));
    rt.fire();
    expect(rt.bullets.length).toBe(1);
    rt.fire(); // too soon — blocked
    expect(rt.bullets.length).toBe(1);
    rt.update(300); // cooldown elapses
    rt.fire();
    expect(rt.bullets.length).toBe(2);
  });

  it('parallel fire covers three adjacent lanes, all straight', () => {
    const rt = new InvadersRuntime(spec({ weapons: ['parallel'], startLane: 3 }));
    rt.fire();
    expect(rt.bullets.map((b) => b.x).sort()).toEqual([2, 3, 4]);
    expect(rt.bullets.every((b) => b.vx === 0)).toBe(true);
  });

  it('dispersed fire actually scatters (bullets drift apart)', () => {
    const rt = new InvadersRuntime(spec({ weapons: ['dispersed'], startLane: 3 }));
    rt.fire();
    // All three start at the ship's lane but have differing horizontal velocities.
    expect(rt.bullets.every((b) => b.x === 3)).toBe(true);
    const vxs = rt.bullets.map((b) => b.vx).sort((a, c) => a - c);
    expect(vxs[0]).toBeLessThan(0);
    expect(vxs[vxs.length - 1]).toBeGreaterThan(0);
    // After advancing, they have spread to distinct x positions.
    rt.update(100);
    const xs = rt.bullets.map((b) => Math.round(b.x * 100));
    expect(new Set(xs).size).toBe(rt.bullets.length);
  });

  it('destroys an invader in the ship lane and wins when the field is clear', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...x...'], startLane: 3, weapons: ['single'] }));
    rt.fire();
    run(rt, 1500);
    expect(rt.remaining()).toBe(0);
    expect(rt.status).toBe('won');
    expect(rt.destroyed).toBe(1);
  });

  it('the boss shrugs off ordinary fire but falls to the single weapon', () => {
    const bounce = new InvadersRuntime(spec({ formation: ['...A...'], startLane: 3, weapons: ['parallel'] }));
    bounce.fire();
    run(bounce, 1500);
    expect(bounce.status).toBe('playing');
    expect(bounce.remaining()).toBe(1);

    const kill = new InvadersRuntime(spec({ formation: ['...A...'], startLane: 3, weapons: ['single'] }));
    kill.fire(); run(kill, 1500);          // first single hit: boss hp 4 -> 2
    expect(kill.status).toBe('playing');
    kill.fire(); run(kill, 1500);          // second hit: boss hp 2 -> 0
    expect(kill.status).toBe('won');
  });

  it('loses when invaders descend to the ship row', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...x...'], descendEvery: 100 }));
    run(rt, 2000); // 11 rows / (1 row per 100ms) ~ 1.1s to reach the ship
    expect(rt.status).toBe('lost');
  });

  it('the weapon menu freezes the world and equips the chosen weapon', () => {
    const rt = new InvadersRuntime(spec({ descendEvery: 1000, weapons: ['dispersed', 'parallel', 'single'] }));
    rt.openMenu();
    expect(rt.mode).toBe('menu');
    rt.update(5000);
    expect(rt.descend).toBe(0); // frozen while in the menu
    rt.menuMove(1); rt.menuMove(1); // -> 'single'
    rt.equip();
    expect(rt.equipped).toBe('single');
    rt.closeMenu();
    rt.update(1000);
    expect(rt.descend).toBeGreaterThan(0); // ticking again after returning
  });

  it('enemy fire kills a ship sharing the bullet lane, but dodging survives', () => {
    const hit = new InvadersRuntime(spec({ formation: ['x......'], startLane: 0, enemyFire: true, enemyFireEvery: 100 }));
    run(hit, 2500);
    expect(hit.status).toBe('lost');

    const dodge = new InvadersRuntime(spec({ formation: ['x......'], startLane: 6, enemyFire: true, enemyFireEvery: 100 }));
    run(dodge, 2500);
    expect(dodge.status).toBe('playing'); // bullets fall in lane 0, ship is in lane 6
  });

  it('awards points and spawns an explosion when an invader is destroyed', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...x...'], startLane: 3, weapons: ['single'] }));
    rt.fire();
    let guard = 0;
    while (rt.remaining() > 0 && guard++ < 200) rt.update(30);
    expect(rt.score).toBe(100);          // grunt = 100 points
    expect(rt.status).toBe('won');
    expect(rt.explosions.length).toBe(1); // blast spawned at the kill
    for (let i = 0; i < 25; i++) rt.update(30); // ~750ms > EXPLOSION_MS
    expect(rt.explosions.length).toBe(0); // and it expires
  });

  it('scores the boss higher and needs two single hits', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...A...'], startLane: 3, weapons: ['single'] }));
    rt.fire(); for (let i = 0; i < 50; i++) rt.update(30);
    rt.fire(); for (let i = 0; i < 50; i++) rt.update(30);
    expect(rt.status).toBe('won');
    expect(rt.score).toBe(1000);          // boss = 1000 points
  });

  it('does not move the ship while the menu is open', () => {
    const rt = new InvadersRuntime(spec({ startLane: 3 }));
    rt.openMenu();
    rt.moveShip(1);
    expect(rt.shipLane).toBe(3);
  });

  it('emits a shot event per successful fire and drainFx clears the queue', () => {
    const rt = new InvadersRuntime(spec({ weapons: ['single'], startLane: 2 }));
    rt.fire();
    rt.fire(); // cooldown-blocked — no event
    const events = rt.drainFx();
    expect(events).toEqual([{ kind: 'shot', lane: 2 }]);
    expect(rt.drainFx()).toEqual([]); // drained
  });

  it('emits exactly one kill event with position and points', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...x...'], startLane: 3, weapons: ['single'] }));
    rt.fire();
    run(rt, 1500);
    const kills = rt.drainFx().filter((e) => e.kind === 'kill');
    expect(kills).toEqual([{ kind: 'kill', x: 3, y: 0, points: 100 }]);
  });

  it('emits bossBlocked once when an ordinary shot bounces off the boss', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...A...'], startLane: 3, weapons: ['parallel'] }));
    rt.fire();
    run(rt, 1500);
    const blocked = rt.drainFx().filter((e) => e.kind === 'bossBlocked');
    expect(blocked.length).toBe(1); // one bullet overlaps the boss lane; flagged once despite many frames
    expect(blocked[0]).toMatchObject({ kind: 'bossBlocked', x: 3 });
  });

  it('emits shipHit when the ship is destroyed', () => {
    const rt = new InvadersRuntime(spec({ formation: ['x......'], startLane: 0, enemyFire: true, enemyFireEvery: 100 }));
    run(rt, 2500);
    expect(rt.status).toBe('lost');
    expect(rt.drainFx().some((e) => e.kind === 'shipHit')).toBe(true);
  });

  it('caps the fx queue at 64 events (drop-oldest)', () => {
    const rt = new InvadersRuntime(spec({ weapons: ['single'], startLane: 3 }));
    for (let i = 0; i < 70; i++) { rt.fire(); rt.update(300); }
    const events = rt.drainFx();
    expect(events.length).toBe(64);
    expect(events.every((e) => e.kind === 'shot')).toBe(true);
  });

  it('march beat starts at 900ms and reaches 280ms when all invaders are destroyed', () => {
    const rt = new InvadersRuntime(spec({ formation: ['...x...'], startLane: 3, weapons: ['single'] }));
    expect(rt.marchBeatMs()).toBe(900);
    rt.fire();
    run(rt, 1500);
    expect(rt.destroyed).toBe(1);
    expect(rt.marchBeatMs()).toBe(280);
  });

  it('march phase flips on the beat and freezes while the menu is open', () => {
    const rt = new InvadersRuntime(spec());
    expect(rt.marchBeat().phase).toBe(0);
    run(rt, 1000); // > one 900ms beat
    expect(rt.marchBeat().phase).toBe(1);

    rt.openMenu();
    run(rt, 2000);
    expect(rt.marchBeat().phase).toBe(1); // frozen in menu
    rt.closeMenu();
    run(rt, 1000);
    expect(rt.marchBeat().phase).toBe(0); // flipped again after returning
  });
});
