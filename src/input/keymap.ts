import type { Command } from '../commands/apply';

export type InputMode = 'normal' | 'copy';

export interface Binding {
  mode: InputMode;
  prefixed: boolean;   // requires the prefix to be armed first
  key: string;         // matched against KeyToken.key
  command: Command;
  world: string;       // which world unlocks this binding
}

export const defaultKeymap: Binding[] = [
  // World 1 — panes
  { mode: 'normal', prefixed: true, key: 'o', command: { type: 'select-pane' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'ArrowLeft', command: { type: 'select-pane', dir: 'left' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'ArrowRight', command: { type: 'select-pane', dir: 'right' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'ArrowUp', command: { type: 'select-pane', dir: 'up' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'ArrowDown', command: { type: 'select-pane', dir: 'down' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: '%', command: { type: 'split', arrange: 'lr' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: '"', command: { type: 'split', arrange: 'tb' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'z', command: { type: 'zoom' }, world: 'panes' },
  { mode: 'normal', prefixed: true, key: 'x', command: { type: 'kill-pane' }, world: 'panes' },
  // Copy mode — engine support only in v1 (World 3 content adds the levels)
  { mode: 'normal', prefixed: true, key: '[', command: { type: 'enter-copy' }, world: 'copy' },
  { mode: 'copy', prefixed: false, key: 'q', command: { type: 'exit-copy' }, world: 'copy' },
  { mode: 'copy', prefixed: false, key: 'Escape', command: { type: 'exit-copy' }, world: 'copy' },
];

export function matchBinding(
  keymap: Binding[], mode: InputMode, prefixArmed: boolean, key: string,
): Binding | undefined {
  return keymap.find((b) => b.mode === mode && b.prefixed === prefixArmed && b.key === key);
}
