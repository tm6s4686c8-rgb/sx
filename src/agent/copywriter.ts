import type { Brief, Section, SectionItem, SectionKind } from '../types.js';
import { generateCopy, type LlmCopy } from './llm.js';
import { offlineCopy } from './offline.js';
import { sectionAnchor } from './planner.js';

/**
 * Erzeugt die Texte einer Seite und bringt sie in die Section-Struktur.
 *
 * Egal ob die Texte vom Modell oder aus den Bausteinen kommen: hier wird
 * sichergestellt, dass am Ende jede geplante Sektion befüllt ist. Fehlt in der
 * Modellantwort eine Sektion, springt für genau diese der Offline-Text ein.
 */

export interface CopyResult {
  tagline: string;
  sections: Section[];
  seo: LlmCopy['seo'];
  source: 'llm' | 'offline';
  /** Sektionen, die das Modell nicht geliefert hat und die ergänzt wurden. */
  patchedSections: SectionKind[];
}

const clean = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

function toItems(raw: LlmCopy['sections'][number]['items']): SectionItem[] | undefined {
  const items = (raw ?? [])
    .map((entry) => {
      const item: SectionItem = { title: entry.title?.trim() || '' };
      const text = clean(entry.text);
      const meta = clean(entry.meta);
      const price = clean(entry.price);
      const features = (entry.features ?? []).map((f) => f.trim()).filter(Boolean);
      if (text) item.text = text;
      if (meta) item.meta = meta;
      if (price) item.price = price;
      if (features.length) item.features = features;
      return item;
    })
    .filter((item) => item.title || item.text);
  return items.length ? items : undefined;
}

function toSection(kind: SectionKind, raw: LlmCopy['sections'][number], brief: Brief): Section {
  const section: Section = { id: kind, kind };
  const heading = clean(raw.heading);
  const subheading = clean(raw.subheading);
  const body = clean(raw.body);
  const items = toItems(raw.items);
  if (heading) section.heading = heading;
  if (subheading) section.subheading = subheading;
  if (body) section.body = body;
  if (items) section.items = items;

  // Hero und CTA tragen den Handlungsaufruf.
  if (kind === 'hero' || kind === 'cta') {
    section.cta = { label: brief.callToAction ?? 'Kontakt aufnehmen', href: sectionAnchor('contact') };
  }
  return section;
}

/** Indiziert die Modellantwort nach Sektions-Id. */
function indexById(copy: LlmCopy): Map<string, LlmCopy['sections'][number]> {
  return new Map(copy.sections.map((section) => [section.id, section]));
}

export async function writeCopy(brief: Brief, sections: SectionKind[]): Promise<CopyResult> {
  const fallback = offlineCopy(brief, sections);
  const fallbackById = indexById(fallback);

  const generated = await generateCopy({ brief, sections });
  const source: CopyResult['source'] = generated ? 'llm' : 'offline';
  const byId = generated ? indexById(generated) : fallbackById;

  const patchedSections: SectionKind[] = [];
  const built = sections.map((kind) => {
    let raw = byId.get(kind);
    if (!raw || (!raw.heading?.trim() && !raw.body?.trim() && !raw.items?.length)) {
      if (generated) patchedSections.push(kind);
      raw = fallbackById.get(kind)!;
    }
    return toSection(kind, raw, brief);
  });

  const chosen = generated ?? fallback;
  return {
    tagline: clean(chosen.tagline) ?? fallback.tagline,
    sections: built,
    seo: {
      title: clean(chosen.seo?.title) ?? fallback.seo.title,
      description: clean(chosen.seo?.description) ?? fallback.seo.description,
      keywords: chosen.seo?.keywords?.length ? chosen.seo.keywords : fallback.seo.keywords,
    },
    source,
    patchedSections,
  };
}
