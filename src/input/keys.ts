export interface KeyToken {
  key: string;   // e.g. 'b', '%', '"', 'o', 'z', 'x', '[', 'ArrowLeft'
  ctrl: boolean;
}

export function normalizeKey(e: KeyboardEvent): KeyToken {
  return { key: e.key, ctrl: e.ctrlKey || e.metaKey };
}
