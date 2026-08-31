import type { Page, SiteModel } from '../types.js';
import { esc } from '../util/html.js';
import { renderSection } from './blocks.js';

/**
 * Der Seitenrahmen: Kopf, Navigation, Inhalt, Fußbereich.
 * Alle Seiten einer Website teilen sich diesen Rahmen.
 */

function renderHeader(model: SiteModel, currentPath: string): string {
  const home = currentPath === '/index.html' ? '#hero' : 'index.html';
  const link = (href: string): string => (currentPath === '/index.html' ? href : `index.html${href}`);

  return `    <header class="site-header">
      <div class="container">
        <a class="brand" href="${esc(home)}">${esc(model.brand)}<span>.</span></a>
        <button class="nav-toggle" type="button" aria-expanded="false" aria-controls="hauptmenue">Menü</button>
        <nav class="nav" id="hauptmenue" aria-label="Hauptmenü">
${model.nav.map((entry) => `          <a href="${esc(link(entry.href))}">${esc(entry.label)}</a>`).join('\n')}
        </nav>
      </div>
    </header>`;
}

function renderFooter(model: SiteModel): string {
  const b = model.business;
  const address = [b.street, [b.zip, b.city].filter(Boolean).join(' '), b.country]
    .filter(Boolean)
    .map((line) => `            <li>${esc(line as string)}</li>`)
    .join('\n');

  const contact = [
    b.phone ? `            <li><a href="tel:${esc(b.phone.replace(/[^+\d]/g, ''))}">${esc(b.phone)}</a></li>` : '',
    b.email ? `            <li><a href="mailto:${esc(b.email)}">${esc(b.email)}</a></li>` : '',
    b.openingHours ? `            <li>${esc(b.openingHours)}</li>` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return `    <footer class="site-footer">
      <div class="container">
        <div class="footer-grid">
          <div>
            <h3>${esc(model.brand)}</h3>
            <ul>
${address || '            <li>—</li>'}
            </ul>
          </div>
          <div>
            <h3>Kontakt</h3>
            <ul>
${contact || '            <li>—</li>'}
            </ul>
          </div>
          <div>
            <h3>Seite</h3>
            <ul>
${model.nav.map((entry) => `              <li><a href="index.html${esc(entry.href)}">${esc(entry.label)}</a></li>`).join('\n')}
            </ul>
          </div>
        </div>
        <div class="footer-bottom">
          <span>© ${new Date().getFullYear()} ${esc(b.legalName ?? model.brand)}</span>
          <nav aria-label="Rechtliches">
            <a href="impressum.html">Impressum</a>
            <a href="datenschutz.html">Datenschutz</a>
          </nav>
        </div>
      </div>
    </footer>`;
}

/** Strukturierte Daten, damit Suchmaschinen das Unternehmen erkennen. */
function renderJsonLd(model: SiteModel): string {
  const b = model.business;
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: b.legalName ?? model.brand,
    description: model.tagline,
  };
  if (b.street || b.city) {
    data.address = {
      '@type': 'PostalAddress',
      streetAddress: b.street,
      postalCode: b.zip,
      addressLocality: b.city,
      addressCountry: b.country,
    };
  }
  if (b.phone) data.telephone = b.phone;
  if (b.email) data.email = b.email;

  // </script> im JSON würde das Skript-Tag vorzeitig beenden.
  const json = JSON.stringify(data, null, 2).replace(/</g, '\\u003c');
  return `    <script type="application/ld+json">\n${json}\n    </script>`;
}

export function renderPage(page: Page, model: SiteModel): string {
  const body = page.rawHtml ?? page.sections.map((section) => renderSection(section, model)).join('\n');

  return `<!DOCTYPE html>
<html lang="${esc(model.language)}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(page.seo.title)}</title>
  <meta name="description" content="${esc(page.seo.description)}">
${page.seo.keywords.length ? `  <meta name="keywords" content="${esc(page.seo.keywords.join(', '))}">\n` : ''}  <meta property="og:type" content="website">
  <meta property="og:title" content="${esc(page.seo.ogTitle)}">
  <meta property="og:description" content="${esc(page.seo.ogDescription)}">
  <meta name="theme-color" content="${esc(model.theme.primary)}">
  <link rel="icon" href="favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="assets/style.css">
</head>
<body>
  <a class="skip-link" href="#inhalt">Zum Inhalt springen</a>
${renderHeader(model, page.path)}
  <main id="inhalt">
${body}
  </main>
${renderFooter(model)}
${renderJsonLd(model)}
  <script src="assets/main.js" defer></script>
</body>
</html>
`;
}
