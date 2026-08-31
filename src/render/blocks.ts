import type { Section, SectionItem, SectionKind, SiteModel } from '../types.js';
import { esc, paragraphs } from '../util/html.js';

/**
 * Je Sektionsart eine reine Funktion, die HTML zurückgibt.
 * Kein Zustand, keine Seiteneffekte – dadurch sind die Blöcke einzeln testbar.
 */

type BlockRenderer = (section: Section, model: SiteModel) => string;

const heading = (section: Section, eyebrow?: string): string => {
  if (!section.heading && !section.subheading) return '';
  return `      <div class="section-head">
${eyebrow ? `        <span class="eyebrow">${esc(eyebrow)}</span>\n` : ''}${
    section.heading ? `        <h2>${esc(section.heading)}</h2>\n` : ''
  }${section.subheading ? `        <p>${esc(section.subheading)}</p>\n` : ''}      </div>`;
};

const items = (section: Section): SectionItem[] => section.items ?? [];

/* ------------------------------------------------------------------ */

const hero: BlockRenderer = (section, model) => {
  // Der zweite Knopf verweist auf die erste inhaltliche Sektion – gibt es keine, entfällt er.
  const secondary = model.nav.find((entry) => entry.href !== '#contact');

  return `    <section id="hero" class="hero">
      <div class="container hero-inner">
        <h1>${esc(section.heading ?? model.brand)}</h1>
        ${section.subheading ? `<p>${esc(section.subheading)}</p>` : ''}
        <div class="hero-actions">
          <a class="btn btn-primary" href="${esc(section.cta?.href ?? '#contact')}">${esc(
            section.cta?.label ?? 'Kontakt aufnehmen',
          )}</a>
${
  secondary
    ? `          <a class="btn btn-ghost" href="${esc(secondary.href)}">${esc(secondary.label)} ansehen</a>`
    : ''
}
        </div>
      </div>
    </section>`;
};

const trust: BlockRenderer = (section) => `    <section id="trust" class="trust">
      <div class="container">
        <ul>
${items(section)
  .map(
    (entry) =>
      `          <li><strong>${esc(entry.title)}</strong>${entry.text ? ` ${esc(entry.text)}` : ''}</li>`,
  )
  .join('\n')}
        </ul>
      </div>
    </section>`;

const services: BlockRenderer = (section) => `    <section id="services">
      <div class="container">
${heading(section, 'Leistungen')}
        <div class="grid">
${items(section)
  .map(
    (entry) => `          <article class="card">
            <h3>${esc(entry.title)}</h3>
            ${entry.text ? `<p>${esc(entry.text)}</p>` : ''}
          </article>`,
  )
  .join('\n')}
        </div>
      </div>
    </section>`;

const about: BlockRenderer = (section, model) => {
  const facts = [
    model.business.city ? { label: 'Standort', value: model.business.city } : undefined,
    model.business.openingHours ? { label: 'Zeiten', value: model.business.openingHours } : undefined,
    model.business.phone ? { label: 'Telefon', value: model.business.phone } : undefined,
    model.business.email ? { label: 'E-Mail', value: model.business.email } : undefined,
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact));

  return `    <section id="about">
      <div class="container">
${heading(section, 'Über uns')}
        <div class="about-grid">
          <div>${paragraphs(section.body)}</div>
${
  facts.length
    ? `          <ul class="about-facts">
${facts
  .map((fact) => `            <li><strong>${esc(fact.label)}</strong>${esc(fact.value)}</li>`)
  .join('\n')}
          </ul>`
    : ''
}
        </div>
      </div>
    </section>`;
};

const process: BlockRenderer = (section) => `    <section id="process">
      <div class="container">
${heading(section, 'Ablauf')}
        <ol class="steps">
${items(section)
  .map(
    (entry) => `          <li>
            <h3>${esc(entry.title)}</h3>
            ${entry.text ? `<p>${esc(entry.text)}</p>` : ''}
          </li>`,
  )
  .join('\n')}
        </ol>
      </div>
    </section>`;

const gallery: BlockRenderer = (section) => `    <section id="gallery">
      <div class="container">
${heading(section, 'Einblicke')}
        <div class="gallery">
${items(section)
  .map(
    (entry) => `          <figure>
            <div class="placeholder" role="img" aria-label="Platzhalter für ein Foto: ${esc(
              entry.title,
            )}">Bild ersetzen</div>
            <figcaption>${esc(entry.text || entry.title)}</figcaption>
          </figure>`,
  )
  .join('\n')}
        </div>
      </div>
    </section>`;

const testimonials: BlockRenderer = (section) => `    <section id="testimonials">
      <div class="container">
${heading(section, 'Referenzen')}
        <div class="quotes">
${items(section)
  .map(
    (entry) => `          <div class="quote">
            <blockquote>${esc(entry.text ?? '')}</blockquote>
            <cite>${esc(entry.title)}</cite>
            ${entry.meta ? `<div class="role">${esc(entry.meta)}</div>` : ''}
          </div>`,
  )
  .join('\n')}
        </div>
      </div>
    </section>`;

const pricing: BlockRenderer = (section) => `    <section id="pricing">
      <div class="container">
${heading(section, 'Preise')}
        <div class="plans">
${items(section)
  .map(
    (entry, index) => `          <div class="plan${index === 1 ? ' is-featured' : ''}">
            <h3>${esc(entry.title)}</h3>
            <div class="price">${esc(entry.price ?? 'auf Anfrage')}</div>
            <ul>
${(entry.features ?? []).map((feature) => `              <li>${esc(feature)}</li>`).join('\n')}
            </ul>
            <a class="btn btn-ghost" href="#contact">Anfragen</a>
          </div>`,
  )
  .join('\n')}
        </div>
      </div>
    </section>`;

const faq: BlockRenderer = (section) => `    <section id="faq">
      <div class="container">
${heading(section, 'Fragen')}
        <div class="faq">
${items(section)
  .map(
    (entry) => `          <details>
            <summary>${esc(entry.title)}</summary>
            <p>${esc(entry.text ?? '')}</p>
          </details>`,
  )
  .join('\n')}
        </div>
      </div>
    </section>`;

const cta: BlockRenderer = (section) => `    <section id="cta" class="cta-band">
      <div class="container">
        <h2>${esc(section.heading ?? 'Sprechen wir darüber')}</h2>
        ${section.subheading ? `<p>${esc(section.subheading)}</p>` : ''}
        <div class="hero-actions">
          <a class="btn btn-primary" href="${esc(section.cta?.href ?? '#contact')}">${esc(
            section.cta?.label ?? 'Jetzt anfragen',
          )}</a>
        </div>
      </div>
    </section>`;

const contact: BlockRenderer = (section, model) => {
  const b = model.business;
  const address = [b.street, [b.zip, b.city].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const rows = [
    address ? { label: 'Adresse', value: address, href: '' } : undefined,
    b.phone ? { label: 'Telefon', value: b.phone, href: `tel:${b.phone.replace(/[^+\d]/g, '')}` } : undefined,
    b.email ? { label: 'E-Mail', value: b.email, href: `mailto:${b.email}` } : undefined,
    b.openingHours ? { label: 'Erreichbarkeit', value: b.openingHours, href: '' } : undefined,
  ].filter((row): row is { label: string; value: string; href: string } => Boolean(row));

  return `    <section id="contact">
      <div class="container">
${heading(section, 'Kontakt')}
        <div class="contact-grid">
          <ul class="contact-details">
${rows
  .map(
    (row) => `            <li>
              <span class="label">${esc(row.label)}</span>
              ${row.href ? `<a href="${esc(row.href)}">${esc(row.value)}</a>` : esc(row.value)}
            </li>`,
  )
  .join('\n')}
          </ul>
          <form data-contact="${esc(b.email ?? '')}" data-brand="${esc(model.brand)}" novalidate>
            <div class="field">
              <label for="feld-name">Name</label>
              <input id="feld-name" name="name" type="text" autocomplete="name" required>
              <span class="field-error" aria-live="polite"></span>
            </div>
            <div class="field">
              <label for="feld-email">E-Mail</label>
              <input id="feld-email" name="email" type="email" autocomplete="email" required>
              <span class="field-error" aria-live="polite"></span>
            </div>
            <div class="field">
              <label for="feld-nachricht">Ihr Anliegen</label>
              <textarea id="feld-nachricht" name="nachricht" required></textarea>
              <span class="field-error" aria-live="polite"></span>
            </div>
            <button class="btn btn-primary" type="submit">Nachricht senden</button>
            <p class="form-note">Das Formular öffnet Ihr E-Mail-Programm mit einer vorbereiteten Nachricht. Es werden keine Daten an Dritte übertragen.</p>
          </form>
        </div>
      </div>
    </section>`;
};

const renderers: Record<SectionKind, BlockRenderer> = {
  hero,
  trust,
  services,
  about,
  process,
  gallery,
  testimonials,
  pricing,
  faq,
  cta,
  contact,
};

export function renderSection(section: Section, model: SiteModel): string {
  return renderers[section.kind](section, model);
}
