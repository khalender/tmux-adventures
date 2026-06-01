import { describe, it, expect } from 'vitest';
import { MazeRuntime, type MazeDir } from '../../src/engine/maze';

// Tiny deterministic maze:
//   #####
//   #S  #
//   ### #
//   #  E#
//   #####
// S at (1,1), E at (3,3).
const tiny = ['#####', '#S  #', '### #', '#  E#', '#####'];

describe('MazeRuntime constructor', () => {
  it('finds S and E and sets start/exit/hero', () => {
    const rt = new MazeRuntime(tiny);
    expect(rt.start).toEqual({ x: 1, y: 1 });
    expect(rt.exit).toEqual({ x: 3, y: 3 });
    expect(rt.hero).toEqual({ x: 1, y: 1 });
  });

  it('sets width to the longest row and height to the row count', () => {
    const rt = new MazeRuntime(tiny);
    expect(rt.width).toBe(5);
    expect(rt.height).toBe(5);
  });

  it('initializes counters to 0 and status to playing', () => {
    const rt = new MazeRuntime(tiny);
    expect(rt.steps).toBe(0);
    expect(rt.deaths).toBe(0);
    expect(rt.cleanStreak).toBe(0);
    expect(rt.bestStreak).toBe(0);
    expect(rt.status).toBe('playing');
  });
});

describe('cellAt', () => {
  const rt = new MazeRuntime(tiny);
  it("returns '#' for walls", () => {
    expect(rt.cellAt(0, 0)).toBe('#');
    expect(rt.cellAt(0, 2)).toBe('#');
  });
  it("returns '#' for out-of-bounds", () => {
    expect(rt.cellAt(-1, 1)).toBe('#');
    expect(rt.cellAt(99, 1)).toBe('#');
    expect(rt.cellAt(1, -1)).toBe('#');
    expect(rt.cellAt(1, 99)).toBe('#');
  });
  it("returns ' ' for floor, S and E", () => {
    expect(rt.cellAt(2, 1)).toBe(' '); // floor
    expect(rt.cellAt(1, 1)).toBe(' '); // S
    expect(rt.cellAt(3, 3)).toBe(' '); // E
  });
});

describe('move', () => {
  it('successful move increments steps & cleanStreak and moves hero', () => {
    const rt = new MazeRuntime(tiny);
    const r = rt.move('right');
    expect(r).toBe('ok');
    expect(rt.hero).toEqual({ x: 2, y: 1 });
    expect(rt.steps).toBe(1);
    expect(rt.cleanStreak).toBe(1);
    expect(rt.deaths).toBe(0);
  });

  it('hitting a wall increments deaths, resets cleanStreak, teleports to start, returns wall', () => {
    const rt = new MazeRuntime(tiny);
    rt.move('right'); // (2,1), cleanStreak 1
    expect(rt.cleanStreak).toBe(1);
    const r = rt.move('up'); // (2,0) is a wall
    expect(r).toBe('wall');
    expect(rt.deaths).toBe(1);
    expect(rt.cleanStreak).toBe(0);
    expect(rt.hero).toEqual({ x: 1, y: 1 }); // back to start
    expect(rt.steps).toBe(1); // a death is not a step
  });

  it('bestStreak tracks the max clean streak across the run', () => {
    const rt = new MazeRuntime(tiny);
    rt.move('right'); // streak 1
    rt.move('right'); // streak 2
    expect(rt.bestStreak).toBe(2);
    rt.move('up'); // wall death -> streak 0, best stays 2
    expect(rt.cleanStreak).toBe(0);
    expect(rt.bestStreak).toBe(2);
  });

  it('reaching E returns win and sets status to won', () => {
    const rt = new MazeRuntime(tiny);
    // (1,1) -> right (2,1) -> right (3,1) -> down (3,2) -> down (3,3)=E
    expect(rt.move('right')).toBe('ok');
    expect(rt.move('right')).toBe('ok');
    expect(rt.move('down')).toBe('ok');
    expect(rt.move('down')).toBe('win');
    expect(rt.status).toBe('won');
  });

  it('moves are no-ops once won', () => {
    const rt = new MazeRuntime(tiny);
    rt.move('right');
    rt.move('right');
    rt.move('down');
    rt.move('down'); // win
    const stepsAtWin = rt.steps;
    expect(rt.move('left')).toBe('ok'); // no-op
    expect(rt.steps).toBe(stepsAtWin);
    expect(rt.hero).toEqual({ x: 3, y: 3 });
  });
});

describe('maze grid 1 (First Steps) is solvable', () => {
  const grid1 = [
    '#########',
    '#S  #   #',
    '### ### #',
    '# #     #',
    '# ##### #',
    '#      E#',
    '#########',
  ];

  it('walks a known path to win without touching a wall', () => {
    const rt = new MazeRuntime(grid1);
    // S (1,1) -> ... -> E (7,5)
    const path: MazeDir[] = [
      'right', 'right',          // (2,1) (3,1)
      'down', 'down',            // (3,2) (3,3)
      'right', 'right', 'right', 'right', // (4,3)(5,3)(6,3)(7,3)
      'down', 'down',            // (7,4) (7,5)=E
    ];
    let last: 'ok' | 'wall' | 'win' = 'ok';
    for (const d of path) last = rt.move(d);
    expect(last).toBe('win');
    expect(rt.status).toBe('won');
    expect(rt.deaths).toBe(0);
    expect(rt.steps).toBe(path.length);
  });
});
