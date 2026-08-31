import assert from 'node:assert/strict';
import test, { describe } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { slugify, uniqueSlug } from '../src/util/id.js';
import { contrastRatio, ensureContrastOnWhite, normalizeHex, readableInk } from '../src/util/color.js';
import { esc, paragraphs, stripTags } from '../src/util/html.js';
import { createZip } from '../src/util/zip.js';
import { truncate } from '../src/agent/seo.js';

describe('slugify', () => {
  test('wandelt Umlaute und Sonderzeichen um', () => {
    assert.equal(slugify('Müller & Söhne GmbH'), 'mueller-soehne-gmbh');
    assert.equal(slugify('Straße 1'), 'strasse-1');
    assert.equal(slugify('Café Küche'), 'cafe-kueche');
  });

  test('fällt auf einen Vorgabewert zurück', () => {
    assert.equal(slugify('!!!'), 'website');
  });

  test('vergibt eindeutige Slugs', () => {
    assert.equal(uniqueSlug('Test', []), 'test');
    assert.equal(uniqueSlug('Test', ['test']), 'test-2');
    assert.equal(uniqueSlug('Test', ['test', 'test-2', 'test-3']), 'test-4');
  });
});

describe('Farben', () => {
  test('erkennt Kurz- und Langschreibweise', () => {
    assert.equal(normalizeHex('#abc'), '#aabbcc');
    assert.equal(normalizeHex('2563EB'), '#2563eb');
    assert.equal(normalizeHex('kein Hex'), undefined);
  });

  test('dunkelt zu helle Farben auf lesbaren Kontrast ab', () => {
    const corrected = ensureContrastOnWhite('#7fd4ff', 4.5);
    assert.ok(contrastRatio(corrected, '#ffffff') >= 4.5, `Kontrast zu gering: ${corrected}`);
  });

  test('lässt bereits kontrastreiche Farben unverändert', () => {
    assert.equal(ensureContrastOnWhite('#1d4ed8', 4.5), '#1d4ed8');
  });

  test('wählt lesbare Schriftfarbe', () => {
    assert.equal(readableInk('#111827'), '#ffffff');
    assert.equal(readableInk('#fde68a'), '#111827');
  });
});

describe('HTML-Hilfen', () => {
  test('escaped gefährliche Zeichen', () => {
    assert.equal(esc('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
  });

  test('macht aus Leerzeilen Absätze', () => {
    assert.equal(paragraphs('eins\n\nzwei'), '<p>eins</p>\n<p>zwei</p>');
    assert.equal(paragraphs(undefined), '');
  });

  test('entfernt Tags und Skripte für die Wortzählung', () => {
    const text = stripTags('<p>hallo</p><script>böse()</script><b>welt</b>');
    assert.ok(text.includes('hallo') && text.includes('welt'));
    assert.ok(!text.includes('böse'));
  });
});

describe('ZIP-Export', () => {
  test('erzeugt ein Archiv, das unzip lesen kann', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'sitesmith-zip-'));
    const file = path.join(dir, 'test.zip');
    writeFileSync(
      file,
      createZip([
        { name: 'index.html', data: '<h1>Hallo Wörld</h1>'.repeat(40) },
        { name: 'assets/style.css', data: 'body{color:red}' },
      ]),
    );

    const listing = execFileSync('python3', [
      '-c',
      `import zipfile;z=zipfile.ZipFile(${JSON.stringify(file)});assert z.testzip() is None;print('|'.join(z.namelist()));print(z.read('index.html').decode('utf-8')[:20])`,
    ]).toString();

    assert.match(listing, /index\.html\|assets\/style\.css/);
    assert.match(listing, /<h1>Hallo Wörld<\/h1>/);
  });
});

describe('SEO-Kürzung', () => {
  test('kürzt an der Wortgrenze', () => {
    const result = truncate('Ein ziemlich langer Satz über Elektrotechnik in Kassel', 25);
    assert.ok(result.length <= 25, result);
    assert.ok(result.endsWith('…'));
    assert.ok(!result.includes('  '));
  });

  test('lässt kurze Texte unangetastet', () => {
    assert.equal(truncate('Kurz', 30), 'Kurz');
  });
});
