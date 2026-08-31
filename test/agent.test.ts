import assert from 'node:assert/strict';
import test, { describe } from 'node:test';

import { parseBrief } from '../src/agent/brief.js';
import { planSite } from '../src/agent/planner.js';
import { offlineCopy } from '../src/agent/offline.js';
import { buildSiteModel } from '../src/agent/agent.js';
import { checkQuality } from '../src/agent/quality.js';
import { pickTheme } from '../src/agent/themes.js';
import { renderSite } from '../src/render/renderer.js';
import { contrastRatio } from '../src/util/color.js';
import type { Brief } from '../src/types.js';

const rawBrief = {
  companyName: 'Elektro Vogt',
  industry: 'Elektrotechnik',
  description: 'Wir installieren und warten Elektroanlagen im Raum Kassel.',
  audience: 'Hausbesitzer und Hausverwaltungen',
  usps: 'Meisterbetrieb\nNotdienst rund um die Uhr\nFestpreise',
  services: 'Elektroinstallation\nLadestationen\nSmart Home\nPrüfung nach DGUV V3',
  tone: 'sachlich',
  language: 'de',
  primaryColor: '#7fd4ff',
  domain: 'elektro-vogt.example',
  business: {
    street: 'Bahnhofstraße 12',
    zip: '34117',
    city: 'Kassel',
    email: 'info@elektro-vogt.example',
    phone: '0561 123456',
    managingDirector: 'Andrea Vogt',
  },
};

const validBrief = (): Brief => {
  const parsed = parseBrief(rawBrief);
  assert.ok(parsed.ok, 'Beispiel-Briefing sollte gültig sein');
  return parsed.brief;
};

describe('Briefing', () => {
  test('meldet fehlende Pflichtfelder', () => {
    const parsed = parseBrief({ companyName: '', industry: '', description: '' });
    assert.ok(!parsed.ok);
    if (!parsed.ok) {
      assert.deepEqual(
        parsed.errors.map((error) => error.field).sort(),
        ['companyName', 'description', 'industry'],
      );
    }
  });

  test('zerlegt Zeilen in Listen', () => {
    const brief = validBrief();
    assert.deepEqual(brief.usps, ['Meisterbetrieb', 'Notdienst rund um die Uhr', 'Festpreise']);
    assert.equal(brief.services.length, 4);
  });

  test('ergänzt Vorgaben und Pflichtsektionen', () => {
    const parsed = parseBrief({ ...rawBrief, sections: ['services'] });
    assert.ok(parsed.ok);
    if (parsed.ok) {
      assert.ok(parsed.brief.sections.includes('hero'));
      assert.ok(parsed.brief.sections.includes('contact'));
      assert.equal(parsed.brief.business.country, 'Deutschland');
      assert.ok(parsed.brief.callToAction);
    }
  });
});

describe('Planung', () => {
  test('sortiert Sektionen in die Sollreihenfolge', () => {
    const brief = { ...validBrief(), sections: ['contact', 'services', 'hero'] as Brief['sections'] };
    const plan = planSite(brief);
    assert.deepEqual(plan.sections, ['hero', 'services', 'contact']);
  });

  test('nimmt Startbereich nicht in die Navigation auf', () => {
    const plan = planSite(validBrief());
    assert.ok(!plan.nav.some((entry) => entry.href === '#hero'));
    assert.ok(plan.nav.some((entry) => entry.href === '#contact'));
  });

  test('lässt Preise weg, wenn es kaum Leistungen gibt', () => {
    const brief = { ...validBrief(), services: ['Nur eine Leistung'], sections: ['hero', 'pricing', 'contact'] as Brief['sections'] };
    assert.ok(!planSite(brief).sections.includes('pricing'));
  });
});

describe('Offline-Texte', () => {
  test('sind deterministisch', () => {
    const brief = validBrief();
    const sections = planSite(brief).sections;
    assert.deepEqual(offlineCopy(brief, sections), offlineCopy(brief, sections));
  });

  test('liefern für jede geplante Sektion einen Eintrag', () => {
    const brief = validBrief();
    const sections = planSite(brief).sections;
    const copy = offlineCopy(brief, sections);
    assert.deepEqual(
      copy.sections.map((section) => section.id),
      sections,
    );
  });

  test('erfinden keine Kundenstimmen', () => {
    const brief = validBrief();
    const copy = offlineCopy(brief, ['testimonials']);
    const quotes = copy.sections[0]?.items ?? [];
    assert.ok(quotes.every((quote) => quote.meta === 'Bitte ersetzen'));
  });
});

describe('Design', () => {
  test('wählt zur Branche passend', () => {
    assert.equal(pickTheme({ industry: 'Rechtsanwaltskanzlei' }).id, 'kanzlei');
    assert.equal(pickTheme({ industry: 'Physiotherapie-Praxis' }).id, 'mint');
  });

  test('macht eine zu helle Kundenfarbe lesbar', () => {
    const theme = pickTheme({ industry: 'Elektrotechnik', primaryColor: '#7fd4ff' });
    assert.ok(contrastRatio(theme.primary, '#ffffff') >= 4.5);
  });

  test('achtet auf eine ausdrücklich gewählte Vorlage', () => {
    assert.equal(pickTheme({ industry: 'Elektrotechnik', themeId: 'nocturne' }).id, 'nocturne');
  });
});

describe('Vollständiger Lauf ohne API-Key', () => {
  test('erzeugt eine ausliefer­bare Website', async () => {
    const brief = validBrief();
    const { model, source } = await buildSiteModel(brief);
    const files = renderSite(model);

    assert.equal(source, 'offline');
    const paths = files.map((file) => file.path);
    for (const expected of [
      'index.html',
      'impressum.html',
      'datenschutz.html',
      'assets/style.css',
      'assets/main.js',
      'favicon.svg',
      'robots.txt',
      'sitemap.xml',
    ]) {
      assert.ok(paths.includes(expected), `${expected} fehlt`);
    }

    const index = files.find((file) => file.path === 'index.html')!.content;
    assert.equal((index.match(/<h1[\s>]/g) ?? []).length, 1, 'genau eine H1 erwartet');
    assert.match(index, /<title>[^<]{10,60}<\/title>/);
    assert.match(index, /<meta name="description" content="[^"]+"/);
    assert.match(index, /<html lang="de">/);
    assert.ok(!index.includes('undefined'), 'kein "undefined" im Ergebnis');
    assert.ok(!/\$\{/.test(index), 'keine unaufgelösten Platzhalter');

    const sitemap = files.find((file) => file.path === 'sitemap.xml')!.content;
    assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.equal((sitemap.match(/<loc>/g) ?? []).length, 3);
    assert.match(sitemap, /https:\/\/elektro-vogt\.example\//);
  });

  test('bewertet das Ergebnis ohne kritische Befunde', async () => {
    const { model } = await buildSiteModel(validBrief());
    const report = checkQuality(renderSite(model), model);

    assert.ok(report.score >= 80, `Bewertung zu niedrig: ${report.score}`);
    assert.deepEqual(
      report.issues.filter((issue) => issue.level === 'error'),
      [],
    );
    assert.equal(report.stats.pages, 3);
    assert.ok(report.stats.words > 250);
  });

  test('markiert fehlende Pflichtangaben im Impressum', async () => {
    const parsed = parseBrief({ ...rawBrief, business: { city: 'Kassel' } });
    assert.ok(parsed.ok);
    if (!parsed.ok) return;

    const { model } = await buildSiteModel(parsed.brief);
    const impressum = renderSite(model).find((file) => file.path === 'impressum.html')!.content;
    assert.match(impressum, /Bitte ergänzen: Straße und Hausnummer/);
    assert.match(impressum, /Bitte ergänzen: Telefonnummer/);
  });

  test('escaped Eingaben aus dem Briefing', async () => {
    const parsed = parseBrief({ ...rawBrief, companyName: '<script>alert(1)</script>' });
    assert.ok(parsed.ok);
    if (!parsed.ok) return;

    const { model } = await buildSiteModel(parsed.brief);
    const index = renderSite(model).find((file) => file.path === 'index.html')!.content;
    assert.ok(!index.includes('<script>alert(1)</script>'));
    assert.match(index, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  });
});
