import type { InvadersSpec, InvaderWeapon } from '../content/schema';

export type InvaderKind = 'grunt' | 'tough' | 'boss';

export interface Invader {
  id: number;
  lane: number;     // column (0..lanes-1)
  baseRow: number;  // row in the formation (0 = top); descends over time
  kind: InvaderKind;
  hp: number;
  alive: boolean;
}

export type BulletStyle = InvaderWeapon | 'enemy';

export interface Bullet {
  x: number;          // horizontal position in lane units (fractional; lane centers are integers)
  y: number;          // vertical position in row units (0 = top, shipRow = bottom)
  vx: number;         // horizontal drift in lane units/sec (dispersed shots fan out)
  dmg: number;
  fromEnemy: boolean; // true = dropped by an invader, travels downward
  strong: boolean;    // fired by the 'single' weapon; only strong shots hurt the boss
  style: BulletStyle; // which projectile sprite to draw
  clinked: boolean;   // bossBlocked fx already emitted for this bullet
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const HP: Record<InvaderKind, number> = { grunt: 1, tough: 2, boss: 4 };
const POINTS: Record<InvaderKind, number> = { grunt: 100, tough: 250, boss: 1000 };

// Total lifetime of a destruction explosion, in ms (the renderer maps elapsed
// time across however many explosion frames it has).
export const EXPLOSION_MS = 560;

export interface Explosion { x: number; y: number; t: number } // x lane, y row, t elapsed ms

// One-shot visual cues for the renderer, drained once per frame via drainFx().
export type FxEvent =
  | { kind: 'kill'; x: number; y: number; points: number }
  | { kind: 'shot'; lane: number }
  | { kind: 'shipHit'; lane: number }
  | { kind: 'bossBlocked'; x: number; y: number };

const FX_CAP = 64; // drop-oldest beyond this so a paused renderer can't grow the queue

const FIELD_ROWS = 12;          // vertical cells; ship sits on the bottom row
const BULLET_SPEED = 16;        // player bullet rows/sec (upward)
const ENEMY_BULLET_SPEED = 7;   // enemy bullet rows/sec (downward)
const FIRE_COOLDOWN_MS = 260;   // min time between player shots

// Pure, Pixi-free model for the space-invaders mode. The ship moves between
// lanes and fires upward; invaders descend; a separate "menu" mode lets the
// player switch weapons (mirroring a tmux window/pane swap). The world freezes
// while the menu is open, so equipping a weapon is safe.
export class InvadersRuntime {
  static readonly FIELD_ROWS = FIELD_ROWS;

  status: 'playing' | 'won' | 'lost' = 'playing';
  mode: 'battle' | 'menu' = 'battle';
  readonly lanes: number;
  shipLane: number;
  invaders: Invader[] = [];
  bullets: Bullet[] = [];
  readonly weapons: InvaderWeapon[];
  weaponIndex = 0;            // highlighted weapon while in the menu
  equipped: InvaderWeapon;
  descend = 0;                // rows the formation has descended
  shots = 0;
  destroyed = 0;
  score = 0;
  explosions: Explosion[] = [];
  marchPhase: 0 | 1 = 0;          // classic two-pose march beat
  private marchAcc = 0;           // ms into the current beat
  private readonly totalInvaders: number;

  private fxEvents: FxEvent[] = [];

  private pushFx(e: FxEvent): void {
    this.fxEvents.push(e);
    if (this.fxEvents.length > FX_CAP) this.fxEvents.shift();
  }

  drainFx(): FxEvent[] {
    const out = this.fxEvents;
    this.fxEvents = [];
    return out;
  }

  private readonly spec: InvadersSpec;
  private fireTimer = FIRE_COOLDOWN_MS; // start ready to fire
  private enemyFireTimer = 0;
  private rngState: number;

  constructor(spec: InvadersSpec, seed = 1) {
    this.spec = spec;
    this.lanes = spec.lanes;
    this.shipLane = clamp(spec.startLane, 0, spec.lanes - 1);
    this.weapons = spec.weapons;
    this.equipped = spec.weapons[0];
    this.rngState = (seed >>> 0) || 1;

    let id = 0;
    spec.formation.forEach((line, row) => {
      for (let lane = 0; lane < this.lanes; lane++) {
        const ch = line[lane] ?? '.';
        const kind: InvaderKind | null = ch === 'x' ? 'grunt' : ch === 'o' ? 'tough' : ch === 'A' ? 'boss' : null;
        if (kind) this.invaders.push({ id: id++, lane, baseRow: row, kind, hp: HP[kind], alive: true });
      }
    });
    this.totalInvaders = this.invaders.length;
  }

  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0;
    return this.rngState / 0x100000000;
  }

  shipRow(): number { return FIELD_ROWS - 1; }
  effRow(inv: Invader): number { return inv.baseRow + this.descend; }
  remaining(): number { return this.invaders.reduce((n, i) => n + (i.alive ? 1 : 0), 0); }

  // Beat period speeds up as ranks thin: 900ms with the full formation → 280ms
  // when everything is destroyed.
  marchBeatMs(): number {
    const f = this.totalInvaders ? this.destroyed / this.totalInvaders : 0;
    return 900 - 620 * f;
  }

  // phase flips each beat (drives squash/flip pose); t is 0..1 within the beat.
  marchBeat(): { phase: 0 | 1; t: number } {
    return { phase: this.marchPhase, t: Math.min(1, this.marchAcc / this.marchBeatMs()) };
  }

  // ---- Input actions ----------------------------------------------------
  moveShip(dir: -1 | 1): void {
    if (this.status !== 'playing' || this.mode !== 'battle') return;
    this.shipLane = clamp(this.shipLane + dir, 0, this.lanes - 1);
  }

  fire(): void {
    if (this.status !== 'playing' || this.mode !== 'battle') return;
    if (this.fireTimer < FIRE_COOLDOWN_MS) return;
    this.fireTimer = 0;
    this.shots += 1;
    this.pushFx({ kind: 'shot', lane: this.shipLane });
    const strong = this.equipped === 'single';
    const dmg = strong ? 2 : 1;
    // Each shot starts at the ship and rises; `vx` drifts it sideways.
    // single   → one straight strong bolt.
    // parallel → three straight bolts in adjacent lanes (||| ).
    // dispersed→ three bolts fanning out from the ship ( \ | / ).
    const shots = this.equipped === 'single' ? [{ dx: 0, vx: 0 }]
      : this.equipped === 'parallel' ? [{ dx: -1, vx: 0 }, { dx: 0, vx: 0 }, { dx: 1, vx: 0 }]
      : [{ dx: 0, vx: -3.5 }, { dx: 0, vx: 0 }, { dx: 0, vx: 3.5 }];
    for (const s of shots) {
      const x = this.shipLane + s.dx;
      if (x < -0.5 || x > this.lanes - 0.5) continue;
      this.bullets.push({ x, y: this.shipRow() - 0.5, vx: s.vx, dmg, fromEnemy: false, strong, style: this.equipped, clinked: false });
    }
  }

  openMenu(): void { if (this.status === 'playing') { this.mode = 'menu'; this.weaponIndex = Math.max(0, this.weapons.indexOf(this.equipped)); } }
  closeMenu(): void { if (this.status === 'playing') this.mode = 'battle'; }
  menuMove(dir: -1 | 1): void { if (this.mode === 'menu') this.weaponIndex = clamp(this.weaponIndex + dir, 0, this.weapons.length - 1); }
  equip(): void { if (this.mode === 'menu') this.equipped = this.weapons[this.weaponIndex]; }

  // ---- Simulation -------------------------------------------------------
  private boom(x: number, y: number): void { this.explosions.push({ x, y, t: 0 }); }

  update(dtMs: number): void {
    // Explosions keep animating even after the level ends (so the final blast
    // plays out) and regardless of menu/battle mode.
    for (const e of this.explosions) e.t += dtMs;
    if (this.explosions.length) this.explosions = this.explosions.filter((e) => e.t < EXPLOSION_MS);

    if (this.status !== 'playing') return;
    this.fireTimer += dtMs;
    if (this.mode === 'menu') return; // world freezes while equipping
    const dt = dtMs / 1000;

    this.marchAcc += dtMs;
    while (this.marchAcc >= this.marchBeatMs()) {
      this.marchAcc -= this.marchBeatMs();
      this.marchPhase = (this.marchPhase ^ 1) as 0 | 1;
    }

    if (this.spec.descendEvery > 0) this.descend += dtMs / this.spec.descendEvery;

    for (const b of this.bullets) {
      b.y += (b.fromEnemy ? ENEMY_BULLET_SPEED : -BULLET_SPEED) * dt;
      b.x += b.vx * dt;
    }

    // Player bullets vs invaders (matched by current x position, so fanned shots
    // hit whatever lane they have drifted into).
    for (const b of this.bullets) {
      if (b.fromEnemy || b.y < -50) continue;
      for (const inv of this.invaders) {
        if (!inv.alive || Math.abs(inv.lane - b.x) > 0.45) continue;
        const er = this.effRow(inv);
        if (b.y <= er + 0.45 && b.y >= er - 0.45) {
          if (inv.kind === 'boss' && !b.strong) {
            if (!b.clinked) { b.clinked = true; this.pushFx({ kind: 'bossBlocked', x: b.x, y: er }); }
            break; // ordinary shots bounce off the boss
          }
          inv.hp -= b.dmg;
          b.y = -999; // spent
          if (inv.hp <= 0) {
            inv.alive = false;
            this.destroyed += 1;
            this.score += POINTS[inv.kind];
            this.boom(inv.lane, er);
            this.pushFx({ kind: 'kill', x: inv.lane, y: er, points: POINTS[inv.kind] });
          }
          break;
        }
      }
    }

    // Enemy bullets vs ship.
    for (const b of this.bullets) {
      if (b.fromEnemy && Math.abs(b.x - this.shipLane) <= 0.45 && b.y >= this.shipRow() - 0.3) { this.boom(this.shipLane, this.shipRow()); this.pushFx({ kind: 'shipHit', lane: this.shipLane }); this.status = 'lost'; return; }
    }

    this.bullets = this.bullets.filter((b) => b.y > -1 && b.y < FIELD_ROWS + 1 && b.x > -1 && b.x < this.lanes);

    if (this.spec.enemyFire) {
      this.enemyFireTimer += dtMs;
      const every = this.spec.enemyFireEvery ?? 1600;
      while (this.enemyFireTimer >= every) {
        this.enemyFireTimer -= every;
        const alive = this.invaders.filter((i) => i.alive);
        if (alive.length) {
          const inv = alive[Math.floor(this.rand() * alive.length)];
          this.bullets.push({ x: inv.lane, y: this.effRow(inv) + 0.5, vx: 0, dmg: 1, fromEnemy: true, strong: false, style: 'enemy', clinked: false });
        }
      }
    }

    // Lose if any invader reaches the ship's row.
    for (const inv of this.invaders) {
      if (inv.alive && this.effRow(inv) >= this.shipRow()) { this.boom(this.shipLane, this.shipRow()); this.pushFx({ kind: 'shipHit', lane: this.shipLane }); this.status = 'lost'; return; }
    }

    if (this.remaining() === 0) this.status = 'won';
  }
}
