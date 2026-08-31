import type { Theme } from '../types.js';
import { darken, ensureContrastOnWhite, lighten, normalizeHex } from '../util/color.js';

/**
 * Design-Katalog des Agenten.
 *
 * Bewusst nur System-Schriften: die generierten Seiten sollen ohne externe
 * Requests (Google Fonts o. Ä.) auskommen – schneller und DSGVO-freundlicher.
 */

const SANS = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const SERIF = "'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, 'Times New Roman', serif";
const GEOMETRIC = "'Avenir Next', Avenir, 'Segoe UI', system-ui, -apple-system, sans-serif";

export const themes: Theme[] = [
  {
    id: 'atlas',
    name: 'Atlas – ruhig und sachlich',
    primary: '#2563eb',
    accent: '#0ea5e9',
    surface: '#f8fafc',
    ink: '#0f172a',
    muted: '#475569',
    headingFont: SANS,
    bodyFont: SANS,
    radius: '14px',
    vibe: 'clean',
  },
  {
    id: 'terra',
    name: 'Terra – warm und handwerklich',
    primary: '#b45309',
    accent: '#78350f',
    surface: '#fdf8f3',
    ink: '#231a12',
    muted: '#6b5544',
    headingFont: SERIF,
    bodyFont: SANS,
    radius: '10px',
    vibe: 'editorial',
  },
  {
    id: 'mint',
    name: 'Mint – frisch und freundlich',
    primary: '#0f766e',
    accent: '#14b8a6',
    surface: '#f2fbf9',
    ink: '#0b2b28',
    muted: '#3f6360',
    headingFont: GEOMETRIC,
    bodyFont: SANS,
    radius: '18px',
    vibe: 'soft',
  },
  {
    id: 'nocturne',
    name: 'Nocturne – markant und hochwertig',
    primary: '#4338ca',
    accent: '#db2777',
    surface: '#f5f4ff',
    ink: '#161328',
    muted: '#4b4468',
    headingFont: GEOMETRIC,
    bodyFont: SANS,
    radius: '6px',
    vibe: 'bold',
  },
  {
    id: 'sonnenklar',
    name: 'Sonnenklar – offen und einladend',
    primary: '#c2410c',
    accent: '#f59e0b',
    surface: '#fffaf2',
    ink: '#27180d',
    muted: '#6b4f3a',
    headingFont: SANS,
    bodyFont: SANS,
    radius: '20px',
    vibe: 'soft',
  },
  {
    id: 'kanzlei',
    name: 'Kanzlei – seriös und zurückhaltend',
    primary: '#1e3a5f',
    accent: '#8c6d3f',
    surface: '#f7f7f5',
    ink: '#14202e',
    muted: '#4a5568',
    headingFont: SERIF,
    bodyFont: SANS,
    radius: '4px',
    vibe: 'editorial',
  },
];

/** Branchenstichwort -> bevorzugtes Theme. Erste Übereinstimmung gewinnt. */
const industryPreference: Array<[RegExp, string]> = [
  [/kanzlei|recht|anwalt|steuer|notar|versicher|finanz|beratung/i, 'kanzlei'],
  [/handwerk|bau|dach|maler|tischler|schreiner|garten|sanitär|elektro|schlosser/i, 'terra'],
  [/arzt|praxis|zahn|therapie|physio|pflege|gesundheit|heil|yoga/i, 'mint'],
  [/software|it|technik|digital|agentur|studio|design|marketing|startup/i, 'nocturne'],
  [/gastro|restaurant|café|cafe|bäcker|hotel|catering|event|floristik/i, 'sonnenklar'],
];

export function getTheme(id: string | undefined): Theme | undefined {
  return themes.find((t) => t.id === id);
}

/**
 * Wählt ein Theme anhand von Branche und optionaler Wunschfarbe.
 * Eine explizite Theme-Id im Briefing hat immer Vorrang.
 */
export function pickTheme(options: {
  industry: string;
  primaryColor?: string;
  themeId?: string;
}): Theme {
  const explicit = getTheme(options.themeId);
  const base =
    explicit ??
    getTheme(industryPreference.find(([pattern]) => pattern.test(options.industry))?.[1]) ??
    themes[0]!;

  const wanted = normalizeHex(options.primaryColor);
  if (!wanted) return { ...base };

  // Kundenfarbe übernehmen, aber lesbar halten und einen passenden Akzent ableiten.
  const primary = ensureContrastOnWhite(wanted, 4.5);
  return {
    ...base,
    primary,
    accent: lighten(primary, 0.18),
    surface: lighten(primary, 0.94),
    ink: darken(primary, 0.72),
  };
}
