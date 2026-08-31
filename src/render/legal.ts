import type { BusinessInfo } from '../types.js';
import { esc } from '../util/html.js';

/**
 * Impressum und Datenschutzerklärung.
 *
 * Die Texte beschreiben genau das, was die generierte Seite tatsächlich tut:
 * keine externen Ressourcen, kein Tracking, keine Cookies, Kontaktformular über
 * das E-Mail-Programm der Besucherin bzw. des Besuchers. Fehlende Pflichtangaben
 * werden sichtbar markiert statt stillschweigend weggelassen.
 */

const NOTICE =
  'Dieser Text wurde automatisch aus den hinterlegten Angaben erzeugt. Bitte vor der Veröffentlichung rechtlich prüfen lassen – die Verantwortung für die Richtigkeit liegt beim Seitenbetreiber.';

const missing = (label: string): string =>
  `<mark>Bitte ergänzen: ${esc(label)}</mark>`;

const value = (input: string | undefined, label: string): string =>
  input?.trim() ? esc(input) : missing(label);

export function renderImpressum(business: BusinessInfo, brand: string): string {
  const address = [
    value(business.street, 'Straße und Hausnummer'),
    [business.zip, business.city].filter(Boolean).join(' ') || missing('PLZ und Ort'),
    esc(business.country ?? 'Deutschland'),
  ].join('<br>');

  return `    <section>
      <div class="container legal">
        <h1>Impressum</h1>
        <p class="notice">${esc(NOTICE)}</p>

        <h2>Angaben gemäß § 5 DDG</h2>
        <p>
          ${value(business.legalName ?? brand, 'Vollständiger Firmenname')}<br>
          ${address}
        </p>

        <h2>Vertreten durch</h2>
        <p>${value(business.managingDirector, 'Vertretungsberechtigte Person')}</p>

        <h2>Kontakt</h2>
        <p>
          Telefon: ${value(business.phone, 'Telefonnummer')}<br>
          E-Mail: ${value(business.email, 'E-Mail-Adresse')}
        </p>

        <h2>Umsatzsteuer-Identifikationsnummer</h2>
        <p>${business.vatId?.trim() ? esc(business.vatId) : 'Nicht angegeben. Sofern eine USt-IdNr. nach § 27 a UStG vorliegt, ist sie hier zu ergänzen.'}</p>

        <h2>Verantwortlich für den Inhalt</h2>
        <p>
          ${value(business.managingDirector ?? business.legalName ?? brand, 'Verantwortliche Person')}<br>
          Anschrift wie oben
        </p>

        <h2>Haftung für Inhalte und Links</h2>
        <p>
          Die Inhalte dieser Seiten wurden mit Sorgfalt erstellt. Für die Richtigkeit, Vollständigkeit
          und Aktualität der Inhalte kann jedoch keine Gewähr übernommen werden. Für Inhalte verlinkter
          externer Seiten ist stets deren Betreiber verantwortlich.
        </p>
      </div>
    </section>`;
}

export function renderDatenschutz(business: BusinessInfo, brand: string): string {
  const responsible = [
    value(business.legalName ?? brand, 'Vollständiger Firmenname'),
    business.street ? esc(business.street) : missing('Straße und Hausnummer'),
    [business.zip, business.city].filter(Boolean).join(' ') || missing('PLZ und Ort'),
    business.email ? `E-Mail: ${esc(business.email)}` : missing('E-Mail-Adresse'),
  ].join('<br>');

  return `    <section>
      <div class="container legal">
        <h1>Datenschutzerklärung</h1>
        <p class="notice">${esc(NOTICE)}</p>

        <h2>Verantwortliche Stelle</h2>
        <p>${responsible}</p>

        <h2>Welche Daten beim Aufruf der Seite anfallen</h2>
        <p>
          Beim Aufruf dieser Website übermittelt Ihr Browser technisch notwendige Daten an den Server
          des Hosting-Anbieters, darunter IP-Adresse, Datum und Uhrzeit, aufgerufene Adresse sowie
          Browser- und Betriebssystemangaben. Diese Daten sind für den Betrieb der Seite erforderlich
          (Art. 6 Abs. 1 lit. f DSGVO) und werden vom Hosting-Anbieter in Server-Protokollen gespeichert.
          <mark>Bitte ergänzen: Name und Anschrift des Hosting-Anbieters sowie die dort vereinbarte Speicherdauer.</mark>
        </p>

        <h2>Cookies, Analyse und externe Dienste</h2>
        <p>
          Diese Website setzt keine Cookies, bindet keine externen Schriftarten oder Skripte ein und
          verwendet keine Analyse- oder Tracking-Werkzeuge. Es werden keine Daten an Dritte übertragen.
        </p>

        <h2>Kontaktformular</h2>
        <p>
          Das Kontaktformular sendet keine Daten an diesen Server. Beim Absenden öffnet sich Ihr
          E-Mail-Programm mit einer vorbereiteten Nachricht, die Sie selbst verschicken. Ihre Angaben
          verlassen Ihr Gerät also erst, wenn Sie die E-Mail bewusst absenden. Wir verarbeiten die
          übermittelten Angaben ausschließlich zur Bearbeitung Ihrer Anfrage (Art. 6 Abs. 1 lit. b und f DSGVO).
        </p>

        <h2>Speicherdauer</h2>
        <p>
          Anfragen per E-Mail bewahren wir so lange auf, wie es zur Bearbeitung erforderlich ist,
          und darüber hinaus nur, soweit gesetzliche Aufbewahrungsfristen bestehen.
        </p>

        <h2>Ihre Rechte</h2>
        <p>
          Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung,
          Datenübertragbarkeit sowie Widerspruch gegen die Verarbeitung. Wenden Sie sich dazu an die
          oben genannte verantwortliche Stelle. Zudem steht Ihnen ein Beschwerderecht bei einer
          Datenschutz-Aufsichtsbehörde zu.
        </p>
      </div>
    </section>`;
}
