import type { Brief, SectionKind } from '../types.js';
import type { LlmCopy } from './llm.js';

/**
 * Textbausteine für den Betrieb ohne API-Key.
 *
 * Die Texte sind deterministisch: gleiches Briefing ergibt exakt gleiche Texte.
 * Sie sind bewusst nüchtern gehalten und übernehmen so viel wie möglich wörtlich
 * aus dem Briefing, statt Fakten zu erfinden.
 */

const emptyItem = { title: '', text: '', meta: '', price: '', features: [] as string[] };

const item = (values: Partial<typeof emptyItem>) => ({ ...emptyItem, ...values });

const firstSentence = (text: string): string => {
  const match = text.match(/^[^.!?]+[.!?]?/);
  return (match?.[0] ?? text).trim();
};

const place = (brief: Brief): string => brief.business.city || 'Ihrer Region';

/** Sorgt dafür, dass ein übernommener Stichpunkt als vollständiger Satz endet. */
const sentence = (text: string | undefined): string => {
  const value = text?.trim();
  if (!value) return '';
  return /[.!?]$/.test(value) ? value : `${value}.`;
};

function heroCopy(brief: Brief): { heading: string; subheading: string } {
  // "Tischlerei von Tischlerei Brandt" wäre doppelt gemoppelt – trägt der Firmenname
  // die Branche schon, wird stattdessen der Ort herangezogen.
  const name = brief.companyName.toLowerCase();
  const industryWord = brief.industry.toLowerCase().split(/[\s/-]+/)[0] ?? '';
  const redundant = industryWord.length > 3 && name.includes(industryWord.slice(0, -1));

  const heading = redundant
    ? brief.business.city
      ? `${brief.companyName} in ${brief.business.city}`
      : brief.companyName
    : `${brief.industry} von ${brief.companyName}`;

  return { heading, subheading: firstSentence(brief.description) };
}

/* Vier Satzmuster, die reihum verwendet werden – sonst liest sich jede Karte gleich. */
const SERVICE_PATTERNS = [
  (service: string, brief: Brief) =>
    `${service} für ${brief.audience}. Wir klären vorab, was gebraucht wird, und halten Sie über den Stand auf dem Laufenden.`,
  (service: string) =>
    `${service}: Wir nehmen uns Zeit für die Bestandsaufnahme, bevor wir einen Vorschlag machen.`,
  (service: string, brief: Brief) =>
    `${service} gehört zu unserem Alltag in ${place(brief)}. Sie bekommen einen festen Termin und eine klare Zusage.`,
  (service: string) =>
    `${service}: Was zu tun ist, besprechen wir vorher – ohne Überraschungen bei der Abrechnung.`,
];

function servicesItems(brief: Brief) {
  return brief.services.map((service, index) =>
    item({
      title: service,
      text: SERVICE_PATTERNS[index % SERVICE_PATTERNS.length]!(service, brief),
    }),
  );
}

function trustItems(brief: Brief) {
  return brief.usps.slice(0, 4).map((usp) => item({ title: usp, text: '' }));
}

function processItems(brief: Brief) {
  return [
    item({ title: 'Erstkontakt', text: 'Sie schildern Ihr Anliegen – telefonisch oder per Formular.' }),
    item({ title: 'Einschätzung', text: 'Wir prüfen den Aufwand und melden uns mit einem konkreten Vorschlag.' }),
    item({ title: 'Umsetzung', text: 'Wir führen die Arbeiten zum vereinbarten Termin aus.' }),
    item({ title: 'Abschluss', text: 'Sie erhalten eine nachvollziehbare Abrechnung und behalten Ihren festen Ansprechpartner.' }),
  ];
}

function faqItems(brief: Brief) {
  const contact = brief.business.phone || brief.business.email || 'das Kontaktformular';
  return [
    item({
      title: 'Wie schnell bekomme ich eine Rückmeldung?',
      text: 'In der Regel melden wir uns innerhalb eines Werktages. Bei dringenden Fällen erreichen Sie uns direkt.',
    }),
    item({
      title: 'Was kostet eine erste Einschätzung?',
      text: 'Das erste Gespräch ist unverbindlich. Konkrete Kosten nennen wir erst, wenn der Umfang klar ist.',
    }),
    item({
      title: `Arbeiten Sie auch außerhalb von ${place(brief)}?`,
      text: 'Sprechen Sie uns an. Ob wir Ihren Ort abdecken, klären wir im ersten Gespräch.',
    }),
    item({
      title: 'Wie erreiche ich Sie am besten?',
      text: `Am schnellsten über ${contact}.`,
    }),
  ];
}

function pricingItems(brief: Brief) {
  const [first, second, third] = brief.services;
  return [
    item({
      title: 'Basis',
      price: 'auf Anfrage',
      features: [first ?? 'Grundleistung', 'Persönliche Beratung', 'Feste Terminzusage'].filter(Boolean),
    }),
    item({
      title: 'Standard',
      price: 'auf Anfrage',
      features: [first, second, 'Dokumentation der Arbeiten'].filter((v): v is string => Boolean(v)),
    }),
    item({
      title: 'Umfassend',
      price: 'auf Anfrage',
      features: [first, second, third, 'Laufende Betreuung'].filter((v): v is string => Boolean(v)),
    }),
  ];
}

function testimonialItems(brief: Brief) {
  // Bewusst als sichtbare Platzhalter – erfundene Kundenstimmen wären unredlich.
  return [
    item({
      title: 'Platzhalter',
      text: `Hier erscheint eine echte Kundenstimme zu ${brief.companyName}. Bitte im Dashboard durch ein Originalzitat ersetzen.`,
      meta: 'Bitte ersetzen',
    }),
    item({
      title: 'Platzhalter',
      text: 'Zweiter Platz für eine Rückmeldung Ihrer Kundinnen und Kunden.',
      meta: 'Bitte ersetzen',
    }),
  ];
}

function galleryItems(brief: Brief) {
  return brief.services.slice(0, 4).map((service, index) =>
    item({ title: `Projekt ${index + 1}`, text: service }),
  );
}

/** Baut den kompletten Textsatz einer Seite ohne Modellaufruf. */
export function offlineCopy(brief: Brief, sections: SectionKind[]): LlmCopy {
  const hero = heroCopy(brief);

  const build = (kind: SectionKind) => {
    switch (kind) {
      case 'hero':
        return { heading: hero.heading, subheading: hero.subheading, body: '', items: [] };
      case 'trust':
        return { heading: '', subheading: '', body: '', items: trustItems(brief) };
      case 'services':
        return {
          heading: 'Unsere Leistungen',
          subheading: `Was ${brief.companyName} für Sie übernimmt`,
          body: '',
          items: servicesItems(brief),
        };
      case 'about':
        return {
          heading: `Über ${brief.companyName}`,
          subheading: '',
          body: `${brief.description}\n\nWir arbeiten für ${brief.audience}. ${sentence(brief.usps[0])}`.trim(),
          items: [],
        };
      case 'process':
        return {
          heading: 'So arbeiten wir',
          subheading: 'Vier Schritte von der Anfrage bis zur Abnahme',
          body: '',
          items: processItems(brief),
        };
      case 'gallery':
        return { heading: 'Einblicke', subheading: '', body: '', items: galleryItems(brief) };
      case 'testimonials':
        return { heading: 'Kundenstimmen', subheading: '', body: '', items: testimonialItems(brief) };
      case 'pricing':
        return {
          heading: 'Pakete',
          subheading: 'Der passende Umfang für Ihr Vorhaben',
          body: '',
          items: pricingItems(brief),
        };
      case 'faq':
        return { heading: 'Häufige Fragen', subheading: '', body: '', items: faqItems(brief) };
      case 'cta':
        return {
          heading: brief.callToAction ?? 'Jetzt anfragen',
          subheading: 'Wir melden uns zeitnah mit einer konkreten Einschätzung.',
          body: '',
          items: [],
        };
      case 'contact':
        return {
          heading: 'Kontakt',
          subheading: `So erreichen Sie ${brief.companyName}`,
          body: '',
          items: [],
        };
    }
  };

  return {
    tagline: firstSentence(brief.description),
    sections: sections.map((kind) => ({ id: kind, ...build(kind) })),
    seo: {
      title: `${brief.companyName} – ${brief.industry}`,
      description: firstSentence(brief.description).slice(0, 155),
      keywords: [brief.industry, ...brief.services.slice(0, 4), brief.business.city ?? '']
        .map((k) => k.trim())
        .filter(Boolean),
    },
  };
}
