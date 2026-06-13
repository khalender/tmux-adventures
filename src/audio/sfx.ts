// Synthesized sound effects via WebAudio — no audio assets. The context is
// created lazily on the first play() so it always starts inside a user
// gesture (keydown/click), which autoplay policies require. Mute state
// persists across sessions in localStorage.

export type SfxName =
  | 'harvest'      // fruit collected (C-b z)
  | 'kill'         // insect exterminated (C-b x)
  | 'destroy'      // fruit destroyed by a careless kill — penalty
  | 'seed'         // the Joker seeded an insect
  | 'laugh'        // the Joker's cackle (dodge / taunt)
  | 'joker-dead'   // trapped and pruned
  | 'prune'        // clean window kill
  | 'blocked'      // prune refused (branch not clear / last window)
  | 'win'
  | 'lose';

const MUTE_KEY = 'tmux-game.sfx-muted';

// localStorage can be missing (tests) or throw (privacy modes) — never fatal.
function readMuted(): boolean {
  try { return globalThis.localStorage?.getItem(MUTE_KEY) === '1'; } catch { return false; }
}
function writeMuted(m: boolean): void {
  try { globalThis.localStorage?.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* non-fatal */ }
}

interface Note {
  freq: number;      // start frequency (Hz)
  slideTo?: number;  // glide target over the note's duration
  at: number;        // start offset (ms)
  dur: number;       // length (ms)
  type?: OscillatorType;
  gain?: number;
}

// Each effect is a tiny score of oscillator notes.
const SCORES: Record<SfxName, Note[]> = {
  harvest: [
    { freq: 660, at: 0, dur: 90, type: 'sine' },
    { freq: 880, at: 90, dur: 140, type: 'sine' },
  ],
  kill: [{ freq: 240, slideTo: 50, at: 0, dur: 110, type: 'square', gain: 0.5 }],
  destroy: [
    { freq: 440, slideTo: 180, at: 0, dur: 280, type: 'sawtooth', gain: 0.45 },
    { freq: 220, slideTo: 90, at: 120, dur: 260, type: 'sawtooth', gain: 0.35 },
  ],
  seed: [{ freq: 150, at: 0, dur: 90, type: 'triangle', gain: 0.6 }],
  laugh: [ // three descending "ha"s
    { freq: 480, slideTo: 420, at: 0, dur: 90, type: 'square', gain: 0.35 },
    { freq: 400, slideTo: 350, at: 130, dur: 90, type: 'square', gain: 0.35 },
    { freq: 330, slideTo: 280, at: 260, dur: 120, type: 'square', gain: 0.35 },
  ],
  'joker-dead': [
    { freq: 523, at: 0, dur: 100, type: 'triangle' },
    { freq: 659, at: 100, dur: 100, type: 'triangle' },
    { freq: 784, at: 200, dur: 220, type: 'triangle' },
  ],
  prune: [{ freq: 320, slideTo: 110, at: 0, dur: 160, type: 'triangle', gain: 0.6 }],
  blocked: [{ freq: 110, at: 0, dur: 200, type: 'square', gain: 0.4 }],
  win: [
    { freq: 523, at: 0, dur: 110, type: 'triangle' },
    { freq: 659, at: 110, dur: 110, type: 'triangle' },
    { freq: 784, at: 220, dur: 110, type: 'triangle' },
    { freq: 1047, at: 330, dur: 300, type: 'triangle' },
  ],
  lose: [
    { freq: 392, slideTo: 370, at: 0, dur: 220, type: 'sawtooth', gain: 0.4 },
    { freq: 311, slideTo: 250, at: 240, dur: 380, type: 'sawtooth', gain: 0.4 },
  ],
};

class Sfx {
  private ctx: AudioContext | null = null;
  private _muted = readMuted();

  get muted(): boolean { return this._muted; }

  toggle(): boolean {
    this._muted = !this._muted;
    writeMuted(this._muted);
    return this._muted;
  }

  play(name: SfxName): void {
    if (this._muted) return;
    const Ctor = globalThis.AudioContext;
    if (!Ctor) return; // jsdom / unsupported browser
    this.ctx ??= new Ctor();
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    const now = this.ctx.currentTime;
    for (const n of SCORES[name]) {
      const t0 = now + n.at / 1000;
      const t1 = t0 + n.dur / 1000;
      const osc = this.ctx.createOscillator();
      osc.type = n.type ?? 'sine';
      osc.frequency.setValueAtTime(n.freq, t0);
      if (n.slideTo) osc.frequency.exponentialRampToValueAtTime(n.slideTo, t1);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.12 * (n.gain ?? 1), t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t1);
      osc.connect(g).connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t1 + 0.02);
    }
  }
}

export const sfx = new Sfx();
