/** Ranglar OKLCH'da tanlangan: [yorqinlik, to'yinganlik, tus]. CSS'dagi qiymatlar shundan, moslikni test tekshiradi. */
type Oklch = readonly [number, number, number];
export const LIGHT = {
  paper: [0.965, 0.004, 250], sheet: [1, 0, 0], sunk: [0.945, 0.005, 250],
  ink: [0.205, 0.01, 260], "ink-2": [0.44, 0.016, 258], "ink-3": [0.5, 0.016, 258],
  ok: [0.47, 0.11, 155], warn: [0.47, 0.1, 72], bad: [0.49, 0.175, 30],
  "ok-tint": [0.955, 0.028, 160], "warn-tint": [0.955, 0.035, 85], "bad-tint": [0.945, 0.025, 30],
  rest: [0.62, 0.155, 154],
} as const satisfies Record<string, Oklch>;
export const DARK = {
  paper: [0.165, 0.006, 258], sheet: [0.215, 0.008, 255], sunk: [0.262, 0.01, 255],
  ink: [0.965, 0.003, 250], "ink-2": [0.79, 0.014, 258], "ink-3": [0.7, 0.016, 258],
  ok: [0.8, 0.135, 158], warn: [0.8, 0.13, 78], bad: [0.765, 0.14, 32],
  "ok-tint": [0.27, 0.035, 160], "warn-tint": [0.275, 0.035, 78], "bad-tint": [0.275, 0.045, 28],
  rest: [0.74, 0.16, 155],
} as const satisfies Record<keyof typeof LIGHT, Oklch>;
export type ColorName = keyof typeof LIGHT;

function linear([L, C, H]: Oklch): [number, number, number] {
  const [a, b] = [C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  return [
    clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}
/** Rasm chizadigan joylar (ulashish kartasi) OKLCH'ni tushunmaydi. */
export const hex = (c: Oklch) =>
  `#${linear(c).map((v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, "0")).join("")}`;
export function contrast(a: Oklch, b: Oklch): number {
  const [x, y] = [a, b].map((c) => { const [r, g, bl] = linear(c); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; }).sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

/** Harakat jadvali. CSS'da shu nomlar bilan turadi, boshqa qiymat ishlatilmaydi. */
export const MOTION = {
  press: "120ms", quick: "200ms", settle: "360ms", story: "640ms",
  out: "cubic-bezier(0.22, 1, 0.36, 1)", move: "cubic-bezier(0.77, 0, 0.175, 1)",
} as const;
