import type { SiteModel } from '../types.js';
import { esc } from '../util/html.js';
import { readableInk } from '../util/color.js';
import { renderCss } from './css.js';
import { renderJs } from './js.js';
import { renderPage } from './layout.js';

/**
 * Setzt aus einem SiteModel den kompletten Satz statischer Dateien zusammen.
 * Das Ergebnis ist ein Ordner, den man unverändert auf jeden Webspace legen kann.
 */

export interface RenderedFile {
  path: string;
  content: string;
}

/** Zwei Initialen als Favicon – ohne Bilddatei, damit nichts nachgeladen wird. */
function renderFavicon(model: SiteModel): string {
  const initials = model.brand
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="${esc(
    model.brand,
  )}">
  <rect width="64" height="64" rx="14" fill="${esc(model.theme.primary)}"/>
  <text x="50%" y="52%" dominant-baseline="central" text-anchor="middle"
        font-family="system-ui, sans-serif" font-size="28" font-weight="700"
        fill="${esc(readableInk(model.theme.primary))}">${esc(initials || 'W')}</text>
</svg>
`;
}

/** Normalisiert die Wunschdomain zu einer absoluten Basis-URL ohne Schrägstrich am Ende. */
export function baseUrl(model: SiteModel): string {
  const domain = model.domain?.trim();
  if (!domain) return 'https://beispiel.de';
  const withScheme = /^https?:\/\//i.test(domain) ? domain : `https://${domain}`;
  return withScheme.replace(/\/+$/, '');
}

function renderSitemap(model: SiteModel): string {
  const base = baseUrl(model);
  const today = new Date().toISOString().slice(0, 10);
  const urls = model.pages
    .map(
      (page) => `  <url>
    <loc>${esc(`${base}${page.path === '/index.html' ? '/' : page.path}`)}</loc>
    <lastmod>${today}</lastmod>
    <priority>${page.path === '/index.html' ? '1.0' : '0.3'}</priority>
  </url>`,
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}

function renderRobots(model: SiteModel): string {
  return `User-agent: *
Allow: /

Sitemap: ${baseUrl(model)}/sitemap.xml
`;
}

export function renderSite(model: SiteModel): RenderedFile[] {
  const files: RenderedFile[] = model.pages.map((page) => ({
    // page.path ist "/index.html" – im Build-Ordner ohne führenden Schrägstrich.
    path: page.path.replace(/^\//, ''),
    content: renderPage(page, model),
  }));

  files.push(
    { path: 'assets/style.css', content: renderCss(model.theme) },
    { path: 'assets/main.js', content: renderJs() },
    { path: 'favicon.svg', content: renderFavicon(model) },
    { path: 'robots.txt', content: renderRobots(model) },
    { path: 'sitemap.xml', content: renderSitemap(model) },
  );

  return files;
}
