import { z } from 'zod';
import type { Brief, SectionKind, Tone } from '../types.js';

/**
 * Validierung und Normalisierung des Briefings.
 *
 * Das Dashboard schickt Freitextfelder; hier werden sie in ein sauberes,
 * vollständiges Brief-Objekt überführt, auf das sich alle weiteren Schritte
 * verlassen können.
 */

export const SECTION_KINDS = [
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
] as const satisfies readonly SectionKind[];

export const TONES = ['sachlich', 'freundlich', 'hochwertig', 'verspielt', 'technisch'] as const;

/** Menschenlesbare Beschriftungen für Dashboard und Prompt. */
export const SECTION_LABELS: Record<SectionKind, string> = {
  hero: 'Startbereich',
  trust: 'Vertrauensleiste',
  services: 'Leistungen',
  about: 'Über uns',
  process: 'Ablauf',
  gallery: 'Galerie',
  testimonials: 'Kundenstimmen',
  pricing: 'Preise',
  faq: 'Häufige Fragen',
  cta: 'Handlungsaufruf',
  contact: 'Kontakt',
};

/** Nimmt Arrays oder Zeilen-/Kommagetrennte Strings entgegen. */
const listField = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) => {
    if (!value) return [] as string[];
    const parts = Array.isArray(value) ? value : value.split(/\r?\n|;|,/);
    return parts.map((p) => p.trim()).filter(Boolean);
  });

const businessSchema = z
  .object({
    legalName: z.string().trim().optional(),
    street: z.string().trim().optional(),
    zip: z.string().trim().optional(),
    city: z.string().trim().optional(),
    country: z.string().trim().optional(),
    email: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    vatId: z.string().trim().optional(),
    managingDirector: z.string().trim().optional(),
    openingHours: z.string().trim().optional(),
  })
  .default({});

export const briefSchema = z.object({
  companyName: z.string().trim().min(1, 'Firmenname fehlt'),
  industry: z.string().trim().min(1, 'Branche fehlt'),
  description: z.string().trim().min(1, 'Kurzbeschreibung fehlt'),
  audience: z.string().trim().default(''),
  usps: listField,
  services: listField,
  tone: z.enum(TONES).default('freundlich'),
  language: z.enum(['de', 'en']).default('de'),
  primaryColor: z.string().trim().optional(),
  themeId: z.string().trim().optional(),
  sections: z.array(z.enum(SECTION_KINDS)).optional(),
  callToAction: z.string().trim().optional(),
  domain: z.string().trim().optional(),
  business: businessSchema,
  extraNotes: z.string().trim().optional(),
});

/** Standard-Sektionen, wenn im Briefing nichts ausgewählt wurde. */
const DEFAULT_SECTIONS: SectionKind[] = [
  'hero',
  'trust',
  'services',
  'about',
  'process',
  'testimonials',
  'faq',
  'contact',
];

export interface BriefValidationError {
  field: string;
  message: string;
}

export type BriefParseResult =
  | { ok: true; brief: Brief }
  | { ok: false; errors: BriefValidationError[] };

export function parseBrief(input: unknown): BriefParseResult {
  const parsed = briefSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        field: issue.path.join('.') || '(root)',
        message: issue.message,
      })),
    };
  }
  return { ok: true, brief: normalizeBrief(parsed.data) };
}

type ParsedBrief = z.infer<typeof briefSchema>;

/** Füllt Lücken mit sinnvollen Vorgaben, damit der Renderer nie leer läuft. */
export function normalizeBrief(input: ParsedBrief): Brief {
  const services = input.services.length ? input.services : defaultServices(input.industry);
  const sections = (input.sections?.length ? input.sections : DEFAULT_SECTIONS).slice();

  // Ohne diese beiden Sektionen ist keine Website brauchbar.
  if (!sections.includes('hero')) sections.unshift('hero');
  if (!sections.includes('contact')) sections.push('contact');

  return {
    companyName: input.companyName,
    industry: input.industry,
    description: input.description,
    audience: input.audience || 'Kundinnen und Kunden aus der Region',
    usps: input.usps.length ? input.usps : defaultUsps(input.companyName),
    services,
    tone: input.tone as Tone,
    language: input.language,
    primaryColor: input.primaryColor,
    themeId: input.themeId,
    sections: dedupe(sections),
    callToAction: input.callToAction || 'Jetzt unverbindlich anfragen',
    domain: input.domain,
    business: {
      ...input.business,
      legalName: input.business.legalName || input.companyName,
      country: input.business.country || 'Deutschland',
    },
    extraNotes: input.extraNotes,
  };
}

function dedupe<T>(items: T[]): T[] {
  return [...new Set(items)];
}

function defaultServices(industry: string): string[] {
  return [`Beratung rund um ${industry}`, 'Planung und Umsetzung', 'Wartung und Betreuung'];
}

function defaultUsps(companyName: string): string[] {
  return [
    'Persönliche Ansprechpartner statt Warteschleife',
    'Feste Termine und verlässliche Zusagen',
    `Erfahrung, auf die sich Kunden von ${companyName} verlassen`,
  ];
}
