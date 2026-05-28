// Catppuccin Mocha palette (hex as 0x for PixiJS, and string for CSS/D3).
export const Mocha = {
  base: 0x1e1e2e, mantle: 0x181825, surface0: 0x313244, surface1: 0x45475a,
  text: 0xcdd6f4, subtext: 0xbac2de,
  green: 0xa6e3a1, blue: 0x89b4fa, red: 0xf38ba8, peach: 0xfab387,
  mauve: 0xcba6f7, yellow: 0xf9e2af, teal: 0x94e2d5,
} as const;

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

// Map a pane role to its accent colour.
export const roleColor = (role: string): number => ({
  editor: Mocha.green, server: Mocha.blue, tests: Mocha.red,
  shell: Mocha.mauve,
}[role] ?? Mocha.mauve);
