// World 3 — "The Catacombs" maze logic. Pure model, no rendering: the ghost
// walks a perfect maze from start to exit; stepping into a wall is fatal and
// flings you back to the start. No timer — pressure comes from precision.

export type MazeDir = 'up' | 'down' | 'left' | 'right';

type Cell = '#' | ' ';

const DELTA: Record<MazeDir, { dx: number; dy: number }> = {
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export class MazeRuntime {
  status: 'playing' | 'won' = 'playing';
  hero: { x: number; y: number };
  readonly start: { x: number; y: number };
  readonly exit: { x: number; y: number };
  readonly width: number;
  readonly height: number;
  steps = 0;
  deaths = 0;
  cleanStreak = 0;
  bestStreak = 0;

  private readonly grid: string[];

  constructor(grid: string[]) {
    this.grid = grid;
    this.height = grid.length;
    this.width = grid.reduce((max, row) => Math.max(max, row.length), 0);

    let start: { x: number; y: number } | null = null;
    let exit: { x: number; y: number } | null = null;
    for (let y = 0; y < grid.length; y++) {
      const row = grid[y];
      for (let x = 0; x < row.length; x++) {
        if (row[x] === 'S') start = { x, y };
        else if (row[x] === 'E') exit = { x, y };
      }
    }
    if (!start) throw new Error('maze grid has no start (S)');
    if (!exit) throw new Error('maze grid has no exit (E)');

    this.start = { ...start };
    this.exit = { ...exit };
    this.hero = { ...start };
  }

  // Out-of-bounds reads as a wall; 'S'/'E'/' ' are all walkable floor.
  cellAt(x: number, y: number): Cell {
    if (y < 0 || y >= this.grid.length) return '#';
    const row = this.grid[y];
    if (x < 0 || x >= row.length) return '#';
    return row[x] === '#' ? '#' : ' ';
  }

  move(dir: MazeDir): 'ok' | 'wall' | 'win' {
    if (this.status !== 'playing') return 'ok';

    const { dx, dy } = DELTA[dir];
    const tx = this.hero.x + dx;
    const ty = this.hero.y + dy;

    if (this.cellAt(tx, ty) === '#') {
      this.deaths += 1;
      this.cleanStreak = 0;
      this.hero = { ...this.start };
      return 'wall';
    }

    this.hero = { x: tx, y: ty };
    this.steps += 1;
    this.cleanStreak += 1;
    if (this.cleanStreak > this.bestStreak) this.bestStreak = this.cleanStreak;

    if (tx === this.exit.x && ty === this.exit.y) {
      this.status = 'won';
      return 'win';
    }
    return 'ok';
  }
}
