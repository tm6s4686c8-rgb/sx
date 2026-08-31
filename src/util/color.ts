/** Kleine Farbhilfen – bewusst ohne Abhängigkeit, arbeitet auf Hex-Strings. */

export function normalizeHex(input: string | undefined): string | undefined {
  if (!input) return undefined;
  const value = input.trim().replace(/^#/, '');
  const expanded = value.length === 3 ? value.replace(/(.)/g, '$1$1') : value;
  return /^[0-9a-fA-F]{6}$/.test(expanded) ? `#${expanded.toLowerCase()}` : undefined;
}

function toRgb(hex: string): [number, number, number] {
  const v = hex.replace('#', '');
  return [
    parseInt(v.slice(0, 2), 16),
    parseInt(v.slice(2, 4), 16),
    parseInt(v.slice(4, 6), 16),
  ];
}

function toHex(rgb: [number, number, number]): string {
  return `#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
}

export function mix(a: string, b: string, weight: number): string {
  const [r1, g1, b1] = toRgb(a);
  const [r2, g2, b2] = toRgb(b);
  const w = Math.max(0, Math.min(1, weight));
  return toHex([r1 + (r2 - r1) * w, g1 + (g2 - g1) * w, b1 + (b2 - b1) * w]);
}

export const lighten = (hex: string, amount: number): string => mix(hex, '#ffffff', amount);
export const darken = (hex: string, amount: number): string => mix(hex, '#000000', amount);

/** Relative Luminanz nach WCAG. */
export function luminance(hex: string): number {
  const channels = toRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(a: string, b: string): number {
  const l1 = luminance(a);
  const l2 = luminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/** Wählt Schwarz oder Weiß – je nachdem, was auf `background` besser lesbar ist. */
export function readableInk(background: string): string {
  return contrastRatio(background, '#ffffff') >= contrastRatio(background, '#111827')
    ? '#ffffff'
    : '#111827';
}

/**
 * Dunkelt eine Farbe so weit ab, bis sie auf Weiß das geforderte Kontrastverhältnis
 * erreicht. Nötig, weil Kunden gern sehr helle Markenfarben liefern.
 */
export function ensureContrastOnWhite(hex: string, minRatio = 4.5): string {
  let color = hex;
  for (let i = 0; i < 20 && contrastRatio(color, '#ffffff') < minRatio; i++) {
    color = darken(color, 0.08);
  }
  return color;
}
