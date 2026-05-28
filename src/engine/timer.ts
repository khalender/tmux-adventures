export class Timer {
  remaining: number;
  constructor(seconds: number) { this.remaining = seconds; }
  tick(dtMs: number): void { this.remaining = Math.max(0, this.remaining - dtMs / 1000); }
  expired(): boolean { return this.remaining <= 0; }
}
