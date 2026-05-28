import { normalizeKey, type KeyToken } from './keys';
import type { InputMachine, InputResult } from './machine';

export interface AdapterHandle { detach: () => void; }

// Attaches a keydown listener that feeds the machine and resets a prefix
// timeout. Calls `onResult` for every keystroke outcome; `token` is the raw
// normalized key (undefined for the synthetic prefix-timeout result).
export function attachKeyboard(
  target: HTMLElement | Window,
  machine: InputMachine,
  onResult: (r: InputResult, token?: KeyToken) => void,
  timeoutMs = 1500,
): AdapterHandle {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const clear = () => { if (timer) { clearTimeout(timer); timer = null; } };

  const listener = (ev: Event) => {
    const e = ev as KeyboardEvent;
    // We own all key handling while focused: stop the browser from acting on chords.
    e.preventDefault();
    e.stopPropagation();
    clear();
    const token = normalizeKey(e);
    const result = machine.handle(token);
    if (result.kind === 'prefix-armed') {
      timer = setTimeout(() => { timer = null; onResult(machine.timeout()); }, timeoutMs);
    }
    onResult(result, token);
  };

  target.addEventListener('keydown', listener as EventListener);
  return { detach: () => { clear(); target.removeEventListener('keydown', listener as EventListener); } };
}
