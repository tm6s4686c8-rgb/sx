import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import * as z4 from 'zod/v4';
import { config } from '../config.js';
import type { Brief, SectionKind } from '../types.js';
import { SECTION_LABELS } from './brief.js';

/**
 * Anbindung an die Claude API für die Texterstellung.
 *
 * Wichtigste Eigenschaft: diese Funktion wirft nie. Schlägt der Aufruf fehl –
 * kein Key, Netzwerkproblem, Zeitüberschreitung, Ablehnung durch das Modell –
 * liefert sie `null`, und der Agent schreibt die Texte offline weiter.
 */

/* Alle Felder sind Pflicht (leerer String / leeres Array statt "optional"),
   weil strikte JSON-Schemata mit optionalen Feldern unnötig fehleranfällig sind. */
const itemSchema = z4.object({
  title: z4.string(),
  text: z4.string(),
  meta: z4.string(),
  price: z4.string(),
  features: z4.array(z4.string()),
});

const sectionSchema = z4.object({
  id: z4.string(),
  heading: z4.string(),
  subheading: z4.string(),
  body: z4.string(),
  items: z4.array(itemSchema),
});

const copySchema = z4.object({
  tagline: z4.string(),
  sections: z4.array(sectionSchema),
  seo: z4.object({
    title: z4.string(),
    description: z4.string(),
    keywords: z4.array(z4.string()),
  }),
});

export type LlmCopy = z4.infer<typeof copySchema>;

export interface CopyRequest {
  brief: Brief;
  sections: SectionKind[];
}

const TONE_HINTS: Record<Brief['tone'], string> = {
  sachlich: 'nüchtern, präzise, ohne Werbefloskeln',
  freundlich: 'warm und persönlich, per Sie, einladend',
  hochwertig: 'ruhig, wertig, mit Betonung von Qualität und Sorgfalt',
  verspielt: 'locker und leicht humorvoll, aber nie albern',
  technisch: 'fachlich genau, mit konkreten Begriffen der Branche',
};

/** Was der Texter je Sektion liefern soll – hält die Ausgabe brauchbar. */
const SECTION_BRIEFING: Record<SectionKind, string> = {
  hero: 'Überschrift (max. 8 Wörter), Unterzeile (max. 25 Wörter). Keine Items.',
  trust: '3 bis 4 Items mit sehr kurzen Belegen (title = Kennzahl oder Stichwort, text = ein Halbsatz).',
  services: 'Je Leistung ein Item: title = Leistung, text = 2 Sätze Nutzen.',
  about: 'Fließtext in 2 Absätzen über das Unternehmen. Keine Items.',
  process: '3 bis 5 Items als Ablaufschritte, title = Schritt, text = ein Satz.',
  gallery: '4 Items als Bildunterschriften für Projektfotos.',
  testimonials: '2 bis 3 Items: text = Zitat, title = Name, meta = Rolle oder Ort. Klar erfundene Namen vermeiden, neutrale Platzhalter verwenden.',
  pricing: '2 bis 3 Items: title = Paketname, price = Preisangabe mit "ab", features = 3 bis 4 Leistungen.',
  faq: '4 bis 6 Items: title = Frage, text = Antwort in 2 Sätzen.',
  cta: 'Kurze Überschrift und ein Satz, der zur Kontaktaufnahme auffordert. Keine Items.',
  contact: 'Überschrift und ein Satz zur Erreichbarkeit. Keine Items.',
};

function buildPrompt(request: CopyRequest): string {
  const { brief, sections } = request;
  const lines = [
    `Unternehmen: ${brief.companyName}`,
    `Branche: ${brief.industry}`,
    `Beschreibung: ${brief.description}`,
    `Zielgruppe: ${brief.audience}`,
    `Alleinstellungsmerkmale: ${brief.usps.join(' | ') || '(keine angegeben)'}`,
    `Leistungen: ${brief.services.join(' | ') || '(keine angegeben)'}`,
    `Tonalität: ${brief.tone} (${TONE_HINTS[brief.tone]})`,
    `Handlungsaufruf: ${brief.callToAction}`,
    `Ort: ${[brief.business.zip, brief.business.city].filter(Boolean).join(' ') || '(nicht angegeben)'}`,
    '',
    'Zu textende Sektionen (die id muss exakt übernommen werden):',
    ...sections.map((kind) => `- ${kind} (${SECTION_LABELS[kind]}): ${SECTION_BRIEFING[kind]}`),
  ];
  if (brief.extraNotes) {
    lines.push('', `Zusätzliche Hinweise des Kunden: ${brief.extraNotes}`);
  }
  return lines.join('\n');
}

const SYSTEM_PROMPT = [
  'Du bist erfahrene Webtexterin für kleine und mittlere Unternehmen im deutschsprachigen Raum.',
  'Du schreibst die Texte für eine einseitige Unternehmenswebsite.',
  '',
  'Regeln:',
  '- Schreibe konkret. Keine Floskeln wie "Ihr starker Partner" oder "seit Jahren am Markt".',
  '- Erfinde keine Fakten: keine Jahreszahlen, Zertifikate, Auszeichnungen, Mitarbeiterzahlen oder Referenzkunden, die nicht im Briefing stehen.',
  '- Wo eine Zahl gut wäre, aber keine vorliegt, formuliere ohne Zahl.',
  '- Sprich die Leserin bzw. den Leser mit "Sie" an.',
  '- Fülle nur Felder, die zur Sektion passen; nicht benötigte Felder bleiben leerer String bzw. leeres Array.',
  '- Gib jede angeforderte Sektion genau einmal zurück, mit exakt der vorgegebenen id.',
].join('\n');

const ENGLISH_HINT = 'Write all texts in English instead of German, following the same rules.';

/**
 * Fordert die Texte beim Modell an.
 * @returns die Texte oder `null`, wenn der Aufruf aus irgendeinem Grund nicht klappt.
 */
export async function generateCopy(request: CopyRequest): Promise<LlmCopy | null> {
  if (!config.hasLlm) return null;

  const client = new Anthropic({ apiKey: config.anthropicApiKey });
  const system =
    request.brief.language === 'en' ? `${SYSTEM_PROMPT}\n\n${ENGLISH_HINT}` : SYSTEM_PROMPT;

  try {
    const message = await client.messages.parse(
      {
        model: config.model,
        max_tokens: 16000,
        system,
        thinking: { type: 'adaptive' },
        output_config: {
          effort: 'medium',
          format: zodOutputFormat(copySchema),
        },
        messages: [{ role: 'user', content: buildPrompt(request) }],
      },
      { timeout: 180_000 },
    );

    if (message.stop_reason === 'refusal') {
      console.warn('[llm] Modell hat die Anfrage abgelehnt, es wird offline getextet.');
      return null;
    }
    return message.parsed_output ?? null;
  } catch (error) {
    console.warn(`[llm] ${describeError(error)} – es wird offline getextet.`);
    return null;
  }
}

/** Übersetzt SDK-Fehler in eine kurze, für das Lauf-Protokoll taugliche Meldung. */
export function describeError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return 'API-Key wurde abgelehnt';
  if (error instanceof Anthropic.RateLimitError) return 'Rate-Limit erreicht';
  if (error instanceof Anthropic.BadRequestError) return `Anfrage ungültig: ${error.message}`;
  if (error instanceof Anthropic.APIConnectionTimeoutError) return 'Zeitüberschreitung';
  if (error instanceof Anthropic.APIConnectionError) return 'Verbindung zur API fehlgeschlagen';
  if (error instanceof Anthropic.APIError) return `API-Fehler ${error.status}: ${error.message}`;
  return `Unerwarteter Fehler: ${String(error)}`;
}
