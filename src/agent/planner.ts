import type { Brief, NavItem, SectionKind } from '../types.js';
import { SECTION_LABELS } from './brief.js';

/**
 * Legt Reihenfolge und Navigation der Seite fest.
 *
 * Die Auswahl im Briefing bestimmt, *welche* Sektionen erscheinen – die
 * Reihenfolge gibt der Agent vor, weil eine Website eine erzählerische Abfolge
 * braucht (erst überzeugen, dann erklären, zuletzt fragen).
 */

/** Dramaturgische Sollreihenfolge einer Startseite. */
const ORDER: SectionKind[] = [
  'hero',
  'trust',
  'services',
  'about',
  'process',
  'gallery',
  'testimonials',
  'pricing',
  'faq',
  'cta',
  'contact',
];

/** Sektionen, die keinen eigenen Navigationspunkt bekommen. */
const HIDDEN_FROM_NAV = new Set<SectionKind>(['hero', 'trust', 'cta']);

export interface SitePlan {
  sections: SectionKind[];
  nav: NavItem[];
  /** Kurzbegründung je Sektion – landet im Lauf-Protokoll. */
  rationale: string[];
}

export const sectionAnchor = (kind: SectionKind): string => `#${kind}`;

export function planSite(brief: Brief): SitePlan {
  const chosen = new Set<SectionKind>(brief.sections);

  // Preise nur, wenn es auch etwas zu bepreisen gibt.
  if (chosen.has('pricing') && brief.services.length < 2) {
    chosen.delete('pricing');
  }
  // Ein Handlungsaufruf lohnt sich erst bei ausreichend Inhalt davor.
  if (chosen.size > 5 && !chosen.has('cta')) {
    chosen.add('cta');
  }

  const sections = ORDER.filter((kind) => chosen.has(kind));

  const nav: NavItem[] = sections
    .filter((kind) => !HIDDEN_FROM_NAV.has(kind))
    .map((kind) => ({ label: SECTION_LABELS[kind], href: sectionAnchor(kind) }));

  const rationale = sections.map((kind) => `${SECTION_LABELS[kind]} (${kind})`);

  return { sections, nav, rationale };
}
