import type { Brief, SeoMeta } from '../types.js';

/**
 * Bringt die SEO-Angaben auf brauchbare Längen.
 * Suchmaschinen schneiden Titel ab etwa 60 und Beschreibungen ab etwa 155 Zeichen ab.
 */

const TITLE_MAX = 60;
const DESCRIPTION_MAX = 155;

/** Kürzt an der letzten Wortgrenze und hängt bei Bedarf ein Auslassungszeichen an. */
export function truncate(text: string, max: number): string {
  const value = text.replace(/\s+/g, ' ').trim();
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function buildSeo(
  brief: Brief,
  raw: { title: string; description: string; keywords: string[] },
): SeoMeta {
  const title = truncate(raw.title || `${brief.companyName} – ${brief.industry}`, TITLE_MAX);
  const description = truncate(raw.description || brief.description, DESCRIPTION_MAX);
  const keywords = [...new Set(raw.keywords.map((k) => k.trim().toLowerCase()).filter(Boolean))].slice(
    0,
    10,
  );

  return {
    title,
    description,
    keywords,
    ogTitle: title,
    ogDescription: description,
  };
}

/** SEO für die Rechtsseiten – bewusst nicht indexrelevant, aber vollständig. */
export function legalSeo(brief: Brief, pageTitle: string): SeoMeta {
  const title = truncate(`${pageTitle} – ${brief.companyName}`, TITLE_MAX);
  return {
    title,
    description: truncate(`${pageTitle} von ${brief.companyName}.`, DESCRIPTION_MAX),
    keywords: [],
    ogTitle: title,
    ogDescription: `${pageTitle} von ${brief.companyName}.`,
  };
}
