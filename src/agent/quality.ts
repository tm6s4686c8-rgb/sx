import type { QualityIssue, QualityReport, SiteModel } from '../types.js';
import type { RenderedFile } from '../render/renderer.js';
import { contrastRatio } from '../util/color.js';
import { stripTags } from '../util/html.js';

/**
 * Qualitätsprüfung auf dem fertig gerenderten HTML.
 *
 * Bewusst auf dem Ergebnis statt auf dem Modell: geprüft wird, was der Kunde
 * am Ende ausliefert, nicht was der Agent zu erzeugen glaubte.
 */

const WEIGHTS: Record<QualityIssue['level'], number> = { error: 15, warn: 6, info: 2 };

const countMatches = (haystack: string, pattern: RegExp): number =>
  (haystack.match(pattern) ?? []).length;

function checkPage(file: RenderedFile, html: string, issues: QualityIssue[]): void {
  const page = file.path;

  const title = html.match(/<title>([^<]*)<\/title>/)?.[1]?.trim() ?? '';
  if (!title) {
    issues.push({ level: 'error', code: 'seo.title.missing', message: `${page}: kein Seitentitel gesetzt.` });
  } else if (title.length > 60) {
    issues.push({
      level: 'warn',
      code: 'seo.title.long',
      message: `${page}: Titel ist ${title.length} Zeichen lang, Suchmaschinen kürzen ab etwa 60.`,
    });
  } else if (title.length < 15) {
    issues.push({ level: 'info', code: 'seo.title.short', message: `${page}: Titel ist sehr kurz.` });
  }

  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1]?.trim() ?? '';
  if (!description) {
    issues.push({
      level: 'error',
      code: 'seo.description.missing',
      message: `${page}: keine Meta-Beschreibung gesetzt.`,
    });
  } else if (description.length > 160) {
    issues.push({
      level: 'warn',
      code: 'seo.description.long',
      message: `${page}: Meta-Beschreibung ist ${description.length} Zeichen lang (Empfehlung: höchstens 160).`,
    });
  }

  const h1Count = countMatches(html, /<h1[\s>]/g);
  if (h1Count === 0) {
    issues.push({ level: 'error', code: 'a11y.h1.missing', message: `${page}: keine H1-Überschrift.` });
  } else if (h1Count > 1) {
    issues.push({
      level: 'warn',
      code: 'a11y.h1.multiple',
      message: `${page}: ${h1Count} H1-Überschriften, genau eine wäre richtig.`,
    });
  }

  const imagesWithoutAlt = countMatches(html, /<img(?![^>]*\salt=)[^>]*>/g);
  if (imagesWithoutAlt > 0) {
    issues.push({
      level: 'error',
      code: 'a11y.img.alt',
      message: `${page}: ${imagesWithoutAlt} Bild(er) ohne Alternativtext.`,
    });
  }

  if (!/<html lang="[a-z-]+"/.test(html)) {
    issues.push({ level: 'warn', code: 'a11y.lang', message: `${page}: Sprachattribut fehlt.` });
  }

  const placeholders = countMatches(html, /<mark>Bitte ergänzen/g);
  if (placeholders > 0) {
    issues.push({
      level: 'warn',
      code: 'content.placeholder',
      message: `${page}: ${placeholders} Pflichtangabe(n) fehlen und sind im Text markiert.`,
    });
  }
}

export function checkQuality(files: RenderedFile[], model: SiteModel): QualityReport {
  const issues: QualityIssue[] = [];
  const htmlFiles = files.filter((file) => file.path.endsWith('.html'));

  for (const file of htmlFiles) checkPage(file, file.content, issues);

  // Textmenge auf der Startseite – zu wenig Inhalt fällt bei Suchmaschinen durch.
  const index = htmlFiles.find((file) => file.path === 'index.html');
  const words = index ? stripTags(index.content).split(/\s+/).filter(Boolean).length : 0;
  if (index && words < 250) {
    issues.push({
      level: 'warn',
      code: 'content.thin',
      message: `Startseite hat nur ${words} Wörter. Mehr Inhalt im Briefing ergibt eine tragfähigere Seite.`,
    });
  }

  const ratio = contrastRatio(model.theme.primary, '#ffffff');
  if (ratio < 4.5) {
    issues.push({
      level: 'error',
      code: 'a11y.contrast',
      message: `Primärfarbe erreicht auf Weiß nur ein Kontrastverhältnis von ${ratio.toFixed(2)}:1 (nötig: 4,5:1).`,
    });
  }

  if (!files.some((file) => file.path === 'sitemap.xml')) {
    issues.push({ level: 'warn', code: 'seo.sitemap', message: 'Keine sitemap.xml erzeugt.' });
  }
  if (!model.domain) {
    issues.push({
      level: 'info',
      code: 'seo.domain',
      message: 'Ohne Wunschdomain enthalten sitemap.xml und robots.txt eine Platzhalter-Adresse.',
    });
  }

  const bytes = files.reduce((sum, file) => sum + Buffer.byteLength(file.content, 'utf8'), 0);
  const penalty = issues.reduce((sum, issue) => sum + WEIGHTS[issue.level], 0);

  return {
    score: Math.max(0, Math.min(100, 100 - penalty)),
    issues,
    stats: {
      pages: htmlFiles.length,
      sections: model.pages.reduce((sum, page) => sum + page.sections.length, 0),
      words,
      bytes,
    },
  };
}
