// Game palette derived from the project theme (tweakcn "terminal brutalist", dark
// variant). Colors are authored in OKLCH (matching styles/theme.css) and converted
// to packed 0xRRGGBB integers for PixiJS, which needs numeric colors.

type Oklch = readonly [L: number, C: number, Hdeg: number];

// OKLCH → sRGB hex (Björn Ottosson's OKLab matrices + sRGB gamma).
function oklchToHex([L, C, H]: Oklch): number {
  const hr = (H * Math.PI) / 180;
  const a = C * Math.cos(hr);
  const b = C * Math.sin(hr);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  const rl = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const gl = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
  const gamma = (c: number): number => {
    const x = Math.max(0, Math.min(1, c));
    return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  };
  const r = Math.round(gamma(rl) * 255);
  const g = Math.round(gamma(gl) * 255);
  const bb = Math.round(gamma(bl) * 255);
  return (r << 16) | (g << 8) | bb;
}

// Source OKLCH tokens (dark variant) — mirror of styles/theme.css `.dark`.
const SRC = {
  background: [0.1641, 0.0064, 285.6767],
  sidebar: [0.1417, 0.0044, 285.8192],
  muted: [0.2272, 0.0118, 285.4252],
  border: [0.2633, 0.0071, 285.9047],
  foreground: [0.7713, 0.0086, 196.9785],
  mutedForeground: [0.5388, 0.0177, 285.7895],
  primary: [0.7193, 0.0439, 196.2166],
  chart1: [0.6755, 0.0759, 195.5043],
  chart2: [0.5518, 0.1268, 313.5842],
  chart4: [0.6524, 0.0752, 83.8957],
  chart5: [0.5548, 0.1006, 20.8071],
  accentForeground: [0.8114, 0.0793, 314.3502],
} as const satisfies Record<string, Oklch>;

// Semantic palette consumed by the renderers. Keys are kept stable so render
// modules read clearly (base/surface/text + a few accents).
export const Theme = {
  base: oklchToHex(SRC.background),        // page / canvas background
  mantle: oklchToHex(SRC.sidebar),         // deepest panel (minimap bg)
  surface0: oklchToHex(SRC.muted),         // pane fill
  surface1: oklchToHex(SRC.border),        // inactive strokes / minimap links
  text: oklchToHex(SRC.foreground),        // primary text
  subtext: oklchToHex(SRC.mutedForeground),// secondary text
  green: oklchToHex(SRC.chart1),           // role: editor
  blue: oklchToHex(SRC.primary),           // role: server
  red: oklchToHex(SRC.chart5),             // role: tests / enemy / decay
  mauve: oklchToHex(SRC.chart2),           // role: shell
  peach: oklchToHex(SRC.chart4),           // hero marker
  yellow: oklchToHex(SRC.primary),         // active pane / prefix-armed highlight
  teal: oklchToHex(SRC.accentForeground),  // capture log
} as const;

export const css = (hex: number): string => `#${hex.toString(16).padStart(6, '0')}`;

// Map a pane role to its accent colour.
export const roleColor = (role: string): number =>
  ({
    editor: Theme.green,
    server: Theme.blue,
    tests: Theme.red,
    shell: Theme.mauve,
  }[role] ?? Theme.mauve);
