import type { Command } from '../commands/apply';
import type { KeyToken } from './keys';
import { matchBinding, type Binding, type InputMode } from './keymap';

// Lone modifier keydowns (e.g. Shift fired while typing % or ") must never
// disarm the prefix or count as a mistake — they are part of the next chord.
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock']);

export interface MachineOptions {
  prefix: { key: string; ctrl: boolean };
  enabled: Set<string>; // command.type values unlocked for the current level
}

export type InputResult =
  | { kind: 'none' }
  | { kind: 'prefix-armed' }
  | { kind: 'command'; command: Command }
  | { kind: 'mistake'; reason: 'forgot-prefix' | 'unknown-key' }
  | { kind: 'locked'; command: Command }
  | { kind: 'prefix-timeout' };

export class InputMachine {
  mode: InputMode = 'normal';
  private armed = false;

  constructor(private keymap: Binding[], private opts: MachineOptions) {}

  private isPrefix(t: KeyToken): boolean {
    return t.key === this.opts.prefix.key && t.ctrl === this.opts.prefix.ctrl;
  }

  handle(token: KeyToken): InputResult {
    // A modifier pressed on its own is a no-op: it neither arms, disarms, nor errors.
    if (MODIFIER_KEYS.has(token.key)) return { kind: 'none' };

    // Copy mode bindings are non-prefixed.
    if (this.mode === 'copy') {
      const b = matchBinding(this.keymap, 'copy', false, token.key, token.code);
      if (b) return this.emit(b);
      return { kind: 'none' };
    }

    if (!this.armed) {
      if (this.isPrefix(token)) { this.armed = true; return { kind: 'prefix-armed' }; }
      // bare key that maps to a prefixed binding => forgot the prefix
      const wouldBe = matchBinding(this.keymap, 'normal', true, token.key, token.code);
      if (wouldBe) return { kind: 'mistake', reason: 'forgot-prefix' };
      return { kind: 'none' };
    }

    // armed
    if (this.isPrefix(token)) return { kind: 'prefix-armed' }; // stay armed
    this.armed = false;
    const b = matchBinding(this.keymap, 'normal', true, token.key, token.code);
    if (!b) return { kind: 'mistake', reason: 'unknown-key' };
    return this.emit(b);
  }

  private emit(b: Binding): InputResult {
    if (!this.opts.enabled.has(b.command.type)) return { kind: 'locked', command: b.command };
    if (b.command.type === 'enter-copy') this.mode = 'copy';
    if (b.command.type === 'exit-copy') this.mode = 'normal';
    return { kind: 'command', command: b.command };
  }

  timeout(): InputResult {
    if (this.armed) { this.armed = false; return { kind: 'prefix-timeout' }; }
    return { kind: 'none' };
  }

  get isArmed(): boolean { return this.armed; }
}
