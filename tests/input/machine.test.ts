import { describe, it, expect } from 'vitest';
import { InputMachine } from '../../src/input/machine';
import { defaultKeymap } from '../../src/input/keymap';

const make = (enabled = new Set(['select-pane', 'split', 'zoom', 'kill-pane'])) =>
  new InputMachine(defaultKeymap, { prefix: { key: 'b', ctrl: true }, enabled });

describe('InputMachine', () => {
  it('arms on prefix, then emits the command on the action key', () => {
    const m = make();
    expect(m.handle({ key: 'b', ctrl: true })).toEqual({ kind: 'prefix-armed' });
    expect(m.handle({ key: '%', ctrl: false })).toEqual({ kind: 'command', command: { type: 'split', arrange: 'lr' } });
  });

  it('ignores lone modifier keydowns so shifted chords still arm (Ctrl-b, Shift, %)', () => {
    const m = make();
    expect(m.handle({ key: 'b', ctrl: true })).toEqual({ kind: 'prefix-armed' });
    // Pressing Shift to type % fires its own keydown — it must NOT disarm the prefix.
    expect(m.handle({ key: 'Shift', ctrl: false })).toEqual({ kind: 'none' });
    expect(m.handle({ key: '%', ctrl: false })).toEqual({ kind: 'command', command: { type: 'split', arrange: 'lr' } });
  });

  it('recovers a dead-key " via its physical code (Ctrl-b then Dead/Quote → split tb)', () => {
    const m = make();
    expect(m.handle({ key: 'b', ctrl: true })).toEqual({ kind: 'prefix-armed' });
    // On US-International layouts the " key reports key:'Dead', code:'Quote'.
    expect(m.handle({ key: 'Dead', ctrl: false, code: 'Quote' }))
      .toEqual({ kind: 'command', command: { type: 'split', arrange: 'tb' } });
  });

  it('a bare action key without prefix is a forgot-prefix mistake', () => {
    const m = make();
    expect(m.handle({ key: '%', ctrl: false })).toEqual({ kind: 'mistake', reason: 'forgot-prefix' });
  });

  it('a wrong key after prefix is an unknown-key mistake and disarms', () => {
    const m = make();
    m.handle({ key: 'b', ctrl: true });
    const r = m.handle({ key: 'k', ctrl: false });
    expect(r.kind).toBe('mistake');
    expect((r as any).reason).toBe('unknown-key');
    // disarmed: next prefix re-arms
    expect(m.handle({ key: 'b', ctrl: true })).toEqual({ kind: 'prefix-armed' });
  });

  it('a command disabled for the current level reports not-yet', () => {
    const m = make(new Set(['select-pane'])); // split not enabled
    m.handle({ key: 'b', ctrl: true });
    const r = m.handle({ key: '%', ctrl: false });
    expect(r).toEqual({ kind: 'locked', command: { type: 'split', arrange: 'lr' } });
  });

  it('pressing prefix twice stays armed', () => {
    const m = make();
    m.handle({ key: 'b', ctrl: true });
    expect(m.handle({ key: 'b', ctrl: true })).toEqual({ kind: 'prefix-armed' });
  });

  it('timeout disarms and reports prefix-timeout', () => {
    const m = make();
    m.handle({ key: 'b', ctrl: true });
    expect(m.timeout()).toEqual({ kind: 'prefix-timeout' });
    expect(m.timeout()).toEqual({ kind: 'none' });
  });

  it('enter-copy switches to copy mode; q exits', () => {
    const m = new InputMachine(defaultKeymap, { prefix: { key: 'b', ctrl: true }, enabled: new Set(['enter-copy', 'exit-copy']) });
    m.handle({ key: 'b', ctrl: true });
    expect(m.handle({ key: '[', ctrl: false })).toEqual({ kind: 'command', command: { type: 'enter-copy' } });
    expect(m.mode).toBe('copy');
    expect(m.handle({ key: 'q', ctrl: false })).toEqual({ kind: 'command', command: { type: 'exit-copy' } });
    expect(m.mode).toBe('normal');
  });
});
