export interface KeyToken {
  key: string;   // e.g. 'b', '%', '"', 'o', 'z', 'x', '[', 'ArrowLeft', 'Dead'
  ctrl: boolean;
  code?: string; // physical key, e.g. 'Quote' — used to recover dead keys ('"' on US-Intl)
}

export function normalizeKey(e: KeyboardEvent): KeyToken {
  return { key: e.key, ctrl: e.ctrlKey || e.metaKey, code: e.code };
}
