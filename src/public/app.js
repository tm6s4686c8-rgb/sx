/**
 * Dashboard von Sitesmith.
 *
 * Bewusst ohne Framework und ohne Build-Schritt: ein ES-Modul, Hash-Routing,
 * Ansichten werden als HTML-Zeichenkette erzeugt und danach verdrahtet.
 */

/* ------------------------------------------------------------------ */
/* Hilfsfunktionen                                                     */
/* ------------------------------------------------------------------ */

const view = document.getElementById('view');
const toastBox = document.getElementById('toast');
const dialog = document.getElementById('dialog');

/** Escaped Text für die Ausgabe in HTML. */
const h = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const $ = (selector, root = view) => root.querySelector(selector);
const $$ = (selector, root = view) => [...root.querySelectorAll(selector)];

let toastTimer;
function toast(message, isError = false) {
  toastBox.textContent = message;
  toastBox.classList.toggle('err', isError);
  toastBox.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastBox.hidden = true;
  }, 4000);
}

/** Ruft die REST-Schnittstelle auf und wirft bei Fehlern eine lesbare Meldung. */
async function api(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    headers: options.body ? { 'Content-Type': 'application/json' } : {},
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 204) return null;

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const details = Array.isArray(payload.details)
      ? ` (${payload.details.map((d) => d.message ?? d).join(', ')})`
      : '';
    throw new Error(`${payload.fehler ?? 'Anfrage fehlgeschlagen'}${details}`);
  }
  return payload;
}

const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' });
const timeFormat = new Intl.DateTimeFormat('de-DE', { timeStyle: 'medium' });
const formatDate = (iso) => (iso ? dateFormat.format(new Date(iso)) : '–');

const STATUS_LABEL = {
  entwurf: 'Entwurf',
  generiert: 'Generiert',
  veroeffentlicht: 'Veröffentlicht',
  wartend: 'Wartet',
  laeuft: 'Läuft',
  fertig: 'Fertig',
  fehler: 'Fehler',
};

const statusBadge = (status) => {
  const tone =
    status === 'veroeffentlicht' || status === 'fertig'
      ? 'ok'
      : status === 'fehler'
        ? 'err'
        : status === 'laeuft'
          ? 'warn'
          : '';
  return `<span class="badge ${tone}">${h(STATUS_LABEL[status] ?? status)}</span>`;
};

const scoreBadge = (score) => {
  if (score === null || score === undefined) return '<span class="badge">–</span>';
  const tone = score >= 85 ? 'ok' : score >= 65 ? 'warn' : 'err';
  return `<span class="badge ${tone}">${score}/100</span>`;
};

/** Zeigt einen Dialog mit Formular und liefert die Eingaben oder null. */
function openDialog(title, fieldsHtml, submitLabel = 'Speichern') {
  return new Promise((resolve) => {
    const form = document.getElementById('dialog-form');
    form.innerHTML = `
      <h2>${h(title)}</h2>
      <div class="form-grid">${fieldsHtml}</div>
      <div class="btn-row">
        <button class="btn" type="button" data-cancel>Abbrechen</button>
        <button class="btn btn-primary" type="submit">${h(submitLabel)}</button>
      </div>`;

    const close = (result) => {
      dialog.close();
      form.onsubmit = null;
      resolve(result);
    };

    form.querySelector('[data-cancel]').onclick = () => close(null);
    form.onsubmit = (event) => {
      event.preventDefault();
      close(Object.fromEntries(new FormData(form).entries()));
    };
    dialog.addEventListener('cancel', () => close(null), { once: true });
    dialog.showModal();
    form.querySelector('input, textarea, select')?.focus();
  });
}

async function confirmAction(message) {
  const result = await openDialog('Wirklich?', `<p class="field wide">${h(message)}</p>`, 'Ja, ausführen');
  return result !== null;
}

/* ------------------------------------------------------------------ */
/* Stammdaten                                                          */
/* ------------------------------------------------------------------ */

let meta = { sections: [], tones: [], themes: [], llm: { aktiv: false, modell: null } };

async function loadMeta() {
  meta = await api('/meta');
  const badge = document.getElementById('llm-status');
  badge.textContent = meta.llm.aktiv ? `Claude: ${meta.llm.modell}` : 'Offline-Modus';
  badge.className = `badge ${meta.llm.aktiv ? 'ok' : 'warn'}`;
  badge.title = meta.llm.aktiv
    ? 'Texte werden von Claude geschrieben.'
    : 'Ohne ANTHROPIC_API_KEY entstehen die Texte aus Bausteinen.';
}

/* ------------------------------------------------------------------ */
/* Ansicht: Übersicht                                                  */
/* ------------------------------------------------------------------ */

async function renderOverview() {
  const stats = await api('/stats');

  view.innerHTML = `
    <div class="page-head">
      <div class="grow">
        <h1>Übersicht</h1>
        <p>Stand aller Kundenprojekte und der letzten Agent-Läufe.</p>
      </div>
      <a class="btn btn-primary" href="#/projekte/neu">Neues Projekt</a>
    </div>

    <div class="stat-grid">
      <div class="stat"><div class="value">${stats.kunden}</div><div class="label">Kunden</div></div>
      <div class="stat"><div class="value">${stats.projekte}</div><div class="label">Projekte</div></div>
      <div class="stat"><div class="value">${stats.veroeffentlicht}</div><div class="label">Veröffentlicht</div></div>
      <div class="stat"><div class="value">${stats.durchschnittsScore ?? '–'}</div><div class="label">Ø Qualität</div></div>
    </div>

    <section class="panel">
      <div class="panel-head"><h2>Letzte Läufe</h2></div>
      ${
        stats.letzteLaeufe.length
          ? `<table>
              <thead><tr><th>Projekt</th><th>Status</th><th>Gestartet</th><th></th></tr></thead>
              <tbody>
                ${stats.letzteLaeufe
                  .map(
                    (run) => `<tr>
                      <td>${h(run.projektName)}</td>
                      <td>${statusBadge(run.status)}</td>
                      <td>${formatDate(run.startedAt)}</td>
                      <td class="actions"><a class="btn btn-sm" href="#/projekte/${h(run.projectId)}">Öffnen</a></td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>`
          : '<p class="empty">Noch kein Lauf. Legen Sie ein Projekt an und starten Sie den Agenten.</p>'
      }
    </section>`;
}

/* ------------------------------------------------------------------ */
/* Ansicht: Kunden                                                     */
/* ------------------------------------------------------------------ */

const customerFields = (customer = {}) => `
  <div class="field wide">
    <label for="d-name">Firmenname</label>
    <input id="d-name" name="name" required value="${h(customer.name ?? '')}">
  </div>
  <div class="field">
    <label for="d-contact">Ansprechpartner</label>
    <input id="d-contact" name="contactName" value="${h(customer.contactName ?? '')}">
  </div>
  <div class="field">
    <label for="d-email">E-Mail</label>
    <input id="d-email" name="email" type="email" value="${h(customer.email ?? '')}">
  </div>
  <div class="field">
    <label for="d-phone">Telefon</label>
    <input id="d-phone" name="phone" value="${h(customer.phone ?? '')}">
  </div>
  <div class="field wide">
    <label for="d-notes">Notizen</label>
    <textarea id="d-notes" name="notes">${h(customer.notes ?? '')}</textarea>
  </div>`;

async function renderCustomers() {
  const customers = await api('/customers');

  view.innerHTML = `
    <div class="page-head">
      <div class="grow">
        <h1>Kunden</h1>
        <p>Wem gehören die Websites, die der Agent baut?</p>
      </div>
      <button class="btn btn-primary" data-new>Neuer Kunde</button>
    </div>

    <section class="panel">
      ${
        customers.length
          ? `<table>
              <thead><tr><th>Firma</th><th>Ansprechpartner</th><th>Kontakt</th><th>Projekte</th><th></th></tr></thead>
              <tbody>
                ${customers
                  .map(
                    (customer) => `<tr>
                      <td><strong>${h(customer.name)}</strong></td>
                      <td>${h(customer.contactName || '–')}</td>
                      <td>${h(customer.email || customer.phone || '–')}</td>
                      <td>${customer.projekte}</td>
                      <td class="actions">
                        <button class="btn btn-sm" data-edit="${h(customer.id)}">Bearbeiten</button>
                        <button class="btn btn-sm btn-danger" data-delete="${h(customer.id)}">Löschen</button>
                      </td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>`
          : '<p class="empty">Noch keine Kunden angelegt.</p>'
      }
    </section>`;

  $('[data-new]').onclick = async () => {
    const data = await openDialog('Neuer Kunde', customerFields(), 'Anlegen');
    if (!data) return;
    await api('/customers', { method: 'POST', body: data });
    toast('Kunde angelegt.');
    renderCustomers();
  };

  $$('[data-edit]').forEach((button) => {
    button.onclick = async () => {
      const customer = customers.find((entry) => entry.id === button.dataset.edit);
      const data = await openDialog('Kunde bearbeiten', customerFields(customer));
      if (!data) return;
      await api(`/customers/${customer.id}`, { method: 'PATCH', body: data });
      toast('Gespeichert.');
      renderCustomers();
    };
  });

  $$('[data-delete]').forEach((button) => {
    button.onclick = async () => {
      const customer = customers.find((entry) => entry.id === button.dataset.delete);
      const ok = await confirmAction(
        `„${customer.name}" und ${customer.projekte} zugehörige(s) Projekt(e) werden gelöscht.`,
      );
      if (!ok) return;
      await api(`/customers/${customer.id}`, { method: 'DELETE' });
      toast('Kunde gelöscht.');
      renderCustomers();
    };
  });
}

/* ------------------------------------------------------------------ */
/* Ansicht: Projektliste                                               */
/* ------------------------------------------------------------------ */

async function renderProjects() {
  const projects = await api('/projects');

  view.innerHTML = `
    <div class="page-head">
      <div class="grow">
        <h1>Projekte</h1>
        <p>Jedes Projekt ist eine Website mit eigenem Briefing und eigener Versionshistorie.</p>
      </div>
      <a class="btn btn-primary" href="#/projekte/neu">Neues Projekt</a>
    </div>

    <section class="panel">
      ${
        projects.length
          ? `<table>
              <thead><tr><th>Projekt</th><th>Kunde</th><th>Status</th><th>Qualität</th><th>Aktualisiert</th><th></th></tr></thead>
              <tbody>
                ${projects
                  .map(
                    (project) => `<tr>
                      <td><strong>${h(project.name)}</strong><br><code>/s/${h(project.slug)}</code></td>
                      <td>${h(project.kunde)}</td>
                      <td>${statusBadge(project.status)}</td>
                      <td>${scoreBadge(project.build?.quality?.score ?? null)}</td>
                      <td>${formatDate(project.updatedAt)}</td>
                      <td class="actions"><a class="btn btn-sm" href="#/projekte/${h(project.id)}">Öffnen</a></td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>`
          : '<p class="empty">Noch keine Projekte. Legen Sie das erste an.</p>'
      }
    </section>`;
}

/* ------------------------------------------------------------------ */
/* Briefing-Formular                                                   */
/* ------------------------------------------------------------------ */

function briefForm(brief = {}, customers = [], selectedCustomerId = '', showCustomer = true) {
  const business = brief.business ?? {};
  const chosen = new Set(brief.sections ?? ['hero', 'trust', 'services', 'about', 'process', 'testimonials', 'faq', 'contact']);
  const lines = (value) => h((value ?? []).join('\n'));

  return `
    <fieldset>
      <legend>Grunddaten</legend>
      <div class="form-grid">
        ${
          showCustomer
            ? `<div class="field">
                <label for="f-customer">Kunde</label>
                <select id="f-customer" name="customerId" required>
                  <option value="">– bitte wählen –</option>
                  ${customers
                    .map(
                      (customer) =>
                        `<option value="${h(customer.id)}"${customer.id === selectedCustomerId ? ' selected' : ''}>${h(customer.name)}</option>`,
                    )
                    .join('')}
                </select>
              </div>`
            : ''
        }
        <div class="field">
          <label for="f-company">Firmenname <span class="hint">Pflicht</span></label>
          <input id="f-company" name="companyName" required value="${h(brief.companyName ?? '')}">
        </div>
        <div class="field">
          <label for="f-industry">Branche <span class="hint">Pflicht</span></label>
          <input id="f-industry" name="industry" required placeholder="z. B. Elektrotechnik" value="${h(brief.industry ?? '')}">
        </div>
        <div class="field wide">
          <label for="f-description">Kurzbeschreibung <span class="hint">Ein bis zwei Sätze, Pflicht</span></label>
          <textarea id="f-description" name="description" required>${h(brief.description ?? '')}</textarea>
        </div>
        <div class="field">
          <label for="f-audience">Zielgruppe</label>
          <input id="f-audience" name="audience" value="${h(brief.audience ?? '')}">
        </div>
        <div class="field">
          <label for="f-domain">Wunschdomain</label>
          <input id="f-domain" name="domain" placeholder="beispiel.de" value="${h(brief.domain ?? '')}">
        </div>
        <div class="field wide">
          <label for="f-usps">Alleinstellungsmerkmale <span class="hint">eine Zeile je Punkt</span></label>
          <textarea id="f-usps" name="usps">${lines(brief.usps)}</textarea>
        </div>
        <div class="field wide">
          <label for="f-services">Leistungen <span class="hint">eine Zeile je Leistung</span></label>
          <textarea id="f-services" name="services">${lines(brief.services)}</textarea>
        </div>
      </div>
    </fieldset>

    <fieldset style="margin-top:1.25rem">
      <legend>Auftritt</legend>
      <div class="form-grid">
        <div class="field">
          <label for="f-tone">Tonalität</label>
          <select id="f-tone" name="tone">
            ${meta.tones
              .map((tone) => `<option value="${h(tone)}"${tone === (brief.tone ?? 'freundlich') ? ' selected' : ''}>${h(tone)}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label for="f-language">Sprache</label>
          <select id="f-language" name="language">
            <option value="de"${(brief.language ?? 'de') === 'de' ? ' selected' : ''}>Deutsch</option>
            <option value="en"${brief.language === 'en' ? ' selected' : ''}>Englisch</option>
          </select>
        </div>
        <div class="field">
          <label for="f-theme">Design</label>
          <select id="f-theme" name="themeId">
            <option value="">automatisch zur Branche</option>
            ${meta.themes
              .map((theme) => `<option value="${h(theme.id)}"${theme.id === brief.themeId ? ' selected' : ''}>${h(theme.name)}</option>`)
              .join('')}
          </select>
        </div>
        <div class="field">
          <label for="f-color">Markenfarbe</label>
          <label class="check" style="width:max-content">
            <input type="checkbox" id="f-color-on" name="primaryColorAktiv"${brief.primaryColor ? ' checked' : ''}>
            vorgeben
          </label>
          <input id="f-color" name="primaryColor" type="color" value="${h(brief.primaryColor || '#2563eb')}"${brief.primaryColor ? '' : ' disabled'}>
          <span class="hint">Ohne Vorgabe wählt der Agent die Farbe zur Branche. Zu helle Farben werden für die Lesbarkeit abgedunkelt.</span>
        </div>
        <div class="field wide">
          <label for="f-cta">Handlungsaufruf</label>
          <input id="f-cta" name="callToAction" placeholder="Jetzt unverbindlich anfragen" value="${h(brief.callToAction ?? '')}">
        </div>
        <div class="field wide">
          <label>Sektionen der Startseite</label>
          <div class="checks">
            ${meta.sections
              .map(
                (section) => `<label class="check">
                  <input type="checkbox" name="sections" value="${h(section.id)}"${chosen.has(section.id) ? ' checked' : ''}>
                  ${h(section.label)}
                </label>`,
              )
              .join('')}
          </div>
        </div>
      </div>
    </fieldset>

    <fieldset style="margin-top:1.25rem">
      <legend>Angaben für Impressum und Kontakt</legend>
      <div class="form-grid">
        <div class="field">
          <label for="f-legal">Vollständiger Firmenname</label>
          <input id="f-legal" name="business.legalName" value="${h(business.legalName ?? '')}">
        </div>
        <div class="field">
          <label for="f-director">Vertretungsberechtigte Person</label>
          <input id="f-director" name="business.managingDirector" value="${h(business.managingDirector ?? '')}">
        </div>
        <div class="field">
          <label for="f-street">Straße und Hausnummer</label>
          <input id="f-street" name="business.street" value="${h(business.street ?? '')}">
        </div>
        <div class="field">
          <label for="f-zip">PLZ</label>
          <input id="f-zip" name="business.zip" value="${h(business.zip ?? '')}">
        </div>
        <div class="field">
          <label for="f-city">Ort</label>
          <input id="f-city" name="business.city" value="${h(business.city ?? '')}">
        </div>
        <div class="field">
          <label for="f-bemail">E-Mail</label>
          <input id="f-bemail" name="business.email" type="email" value="${h(business.email ?? '')}">
        </div>
        <div class="field">
          <label for="f-bphone">Telefon</label>
          <input id="f-bphone" name="business.phone" value="${h(business.phone ?? '')}">
        </div>
        <div class="field">
          <label for="f-vat">USt-IdNr.</label>
          <input id="f-vat" name="business.vatId" value="${h(business.vatId ?? '')}">
        </div>
        <div class="field wide">
          <label for="f-hours">Erreichbarkeit</label>
          <input id="f-hours" name="business.openingHours" placeholder="Mo–Fr 8–17 Uhr" value="${h(business.openingHours ?? '')}">
        </div>
      </div>
    </fieldset>

    <fieldset style="margin-top:1.25rem">
      <legend>Hinweise für den Agenten</legend>
      <div class="field">
        <label for="f-notes" class="hint">Freitext, der unverändert in den Auftrag an das Modell übernommen wird.</label>
        <textarea id="f-notes" name="extraNotes">${h(brief.extraNotes ?? '')}</textarea>
      </div>
    </fieldset>`;
}

/** Das Farbfeld ist nur bedienbar, wenn die Farbe ausdrücklich vorgegeben wird. */
function wireColorToggle() {
  const toggle = $('#f-color-on');
  const input = $('#f-color');
  if (!toggle || !input) return;
  toggle.onchange = () => {
    input.disabled = !toggle.checked;
  };
}

/** Liest das Formular aus und baut daraus ein Briefing-Objekt. */
function readBriefForm(form) {
  const data = new FormData(form);
  const get = (name) => String(data.get(name) ?? '').trim();

  const brief = {
    companyName: get('companyName'),
    industry: get('industry'),
    description: get('description'),
    audience: get('audience'),
    usps: get('usps'),
    services: get('services'),
    tone: get('tone'),
    language: get('language'),
    themeId: get('themeId') || undefined,
    // Das Farbfeld liefert immer einen Wert – gültig ist er nur, wenn das Häkchen sitzt.
    primaryColor: data.get('primaryColorAktiv') ? get('primaryColor') || undefined : undefined,
    callToAction: get('callToAction') || undefined,
    domain: get('domain') || undefined,
    sections: data.getAll('sections').map(String),
    extraNotes: get('extraNotes') || undefined,
    business: {},
  };

  for (const [key, value] of data.entries()) {
    if (key.startsWith('business.') && String(value).trim()) {
      brief.business[key.slice('business.'.length)] = String(value).trim();
    }
  }
  return { brief, customerId: get('customerId') };
}

async function renderNewProject() {
  const customers = await api('/customers');

  if (!customers.length) {
    view.innerHTML = `
      <div class="page-head"><div class="grow"><h1>Neues Projekt</h1></div></div>
      <section class="panel"><p class="empty">Legen Sie zuerst einen <a href="#/kunden">Kunden</a> an.</p></section>`;
    return;
  }

  view.innerHTML = `
    <div class="breadcrumb"><a href="#/projekte">Projekte</a> / Neu</div>
    <div class="page-head"><div class="grow">
      <h1>Neues Projekt</h1>
      <p>Aus diesem Briefing baut der Agent die Website. Je konkreter die Angaben, desto brauchbarer das Ergebnis.</p>
    </div></div>
    <form id="brief-form" class="panel">
      ${briefForm({}, customers)}
      <div class="btn-row" style="margin-top:1.5rem">
        <a class="btn" href="#/projekte">Abbrechen</a>
        <button class="btn btn-primary" type="submit">Projekt anlegen</button>
      </div>
    </form>`;

  wireColorToggle();

  $('#brief-form').onsubmit = async (event) => {
    event.preventDefault();
    const { brief, customerId } = readBriefForm(event.target);
    try {
      const project = await api('/projects', { method: 'POST', body: { customerId, brief } });
      toast('Projekt angelegt.');
      location.hash = `#/projekte/${project.id}`;
    } catch (error) {
      toast(error.message, true);
    }
  };
}

/* ------------------------------------------------------------------ */
/* Ansicht: Projektdetail                                              */
/* ------------------------------------------------------------------ */

let activeTab = 'briefing';
let pollTimer;

async function renderProject(projectId) {
  clearInterval(pollTimer);
  const [project, runs] = await Promise.all([
    api(`/projects/${projectId}`),
    api(`/runs?projectId=${encodeURIComponent(projectId)}`),
  ]);

  const build = project.build;
  const published = project.status === 'veroeffentlicht';

  view.innerHTML = `
    <div class="breadcrumb"><a href="#/projekte">Projekte</a> / ${h(project.name)}</div>
    <div class="page-head">
      <div class="grow">
        <h1>${h(project.name)}</h1>
        <p>${h(project.kunde)} · ${statusBadge(project.status)} ${build ? `· Version ${build.version} · ${scoreBadge(build.quality.score)}` : ''}</p>
      </div>
      <div class="btn-row">
        <button class="btn btn-primary" data-generate>Website generieren</button>
        <button class="btn" data-publish${build ? '' : ' disabled'}>${published ? 'Zurückziehen' : 'Veröffentlichen'}</button>
        <a class="btn" ${build ? `href="/api/projects/${h(project.id)}/download"` : 'aria-disabled="true"'}>ZIP</a>
        <button class="btn btn-danger" data-delete>Löschen</button>
      </div>
    </div>

    ${
      published
        ? `<section class="panel" style="margin-bottom:1.25rem">
            <div class="panel-head">
              <h2>Live</h2>
              <span class="spacer"></span>
              <a class="btn btn-sm" href="/s/${h(project.slug)}/" target="_blank" rel="noopener">Website öffnen</a>
            </div>
            <p style="margin:0">Erreichbar unter <code>/s/${h(project.slug)}/</code></p>
          </section>`
        : ''
    }

    <div class="tabs">
      <button data-tab="briefing">Briefing</button>
      <button data-tab="lauf">Agent-Lauf</button>
      <button data-tab="vorschau">Vorschau</button>
      <button data-tab="versionen">Versionen</button>
    </div>
    <div id="tab-content"></div>`;

  const tabs = {
    briefing: () => tabBriefing(project),
    lauf: () => tabRun(project, runs),
    vorschau: () => tabPreview(project),
    versionen: () => tabVersions(project),
  };

  const showTab = (name) => {
    activeTab = tabs[name] ? name : 'briefing';
    $$('.tabs button').forEach((button) =>
      button.classList.toggle('is-active', button.dataset.tab === activeTab),
    );
    $('#tab-content').innerHTML = '';
    tabs[activeTab]();
  };

  $$('.tabs button').forEach((button) => {
    button.onclick = () => showTab(button.dataset.tab);
  });
  showTab(activeTab);

  $('[data-generate]').onclick = async () => {
    try {
      const { runId } = await api(`/projects/${project.id}/generate`, { method: 'POST' });
      toast('Agent gestartet.');
      activeTab = 'lauf';
      showTab('lauf');
      followRun(runId, project.id);
    } catch (error) {
      toast(error.message, true);
    }
  };

  $('[data-publish]').onclick = async () => {
    try {
      await api(`/projects/${project.id}/publish`, {
        method: 'POST',
        body: { veroeffentlicht: !published },
      });
      toast(published ? 'Website zurückgezogen.' : 'Website veröffentlicht.');
      renderProject(project.id);
    } catch (error) {
      toast(error.message, true);
    }
  };

  $('[data-delete]').onclick = async () => {
    if (!(await confirmAction(`Projekt „${project.name}" mit allen Versionen löschen?`))) return;
    await api(`/projects/${project.id}`, { method: 'DELETE' });
    toast('Projekt gelöscht.');
    location.hash = '#/projekte';
  };
}

function tabBriefing(project) {
  $('#tab-content').innerHTML = `
    <form id="brief-form" class="panel">
      ${briefForm(project.brief, [], project.customerId, false)}
      <div class="btn-row" style="margin-top:1.5rem">
        <button class="btn btn-primary" type="submit">Briefing speichern</button>
      </div>
    </form>`;

  wireColorToggle();

  $('#brief-form').onsubmit = async (event) => {
    event.preventDefault();
    const { brief } = readBriefForm(event.target);
    try {
      await api(`/projects/${project.id}`, { method: 'PATCH', body: { brief } });
      toast('Briefing gespeichert. Für Änderungen an der Website neu generieren.');
    } catch (error) {
      toast(error.message, true);
    }
  };
}

const logLine = (entry) => `
  <div class="log-line ${h(entry.level)}">
    <span class="time">${timeFormat.format(new Date(entry.at))}</span>
    <span class="step">${h(entry.step)}</span>
    <span class="msg">${h(entry.message)}</span>
  </div>`;

function tabRun(project, runs) {
  const run = runs[0];
  $('#tab-content').innerHTML = run
    ? `<section class="panel">
        <div class="panel-head">
          <h2>Lauf vom ${formatDate(run.startedAt)}</h2>
          <span class="spacer"></span>
          ${statusBadge(run.status)}
        </div>
        <div class="log" id="run-log">${run.log.map(logLine).join('')}</div>
      </section>`
    : '<section class="panel"><p class="empty">Noch kein Lauf. Starten Sie den Agenten oben rechts.</p></section>';

  if (run && run.status === 'laeuft') followRun(run.id, project.id);
}

/** Fragt einen laufenden Auftrag ab, bis er fertig ist. */
function followRun(runId, projectId) {
  clearInterval(pollTimer);
  if (!runId) return;

  pollTimer = setInterval(async () => {
    let run;
    try {
      run = await api(`/runs/${runId}`);
    } catch {
      clearInterval(pollTimer);
      return;
    }

    const log = document.getElementById('run-log');
    if (log) {
      log.innerHTML = run.log.map(logLine).join('');
      log.scrollTop = log.scrollHeight;
    }

    if (run.status !== 'laeuft') {
      clearInterval(pollTimer);
      toast(run.status === 'fertig' ? 'Website wurde erzeugt.' : `Lauf fehlgeschlagen: ${run.error}`, run.status !== 'fertig');
      if (location.hash === `#/projekte/${projectId}`) {
        activeTab = run.status === 'fertig' ? 'vorschau' : 'lauf';
        renderProject(projectId);
      }
    }
  }, 900);
}

function tabPreview(project) {
  if (!project.build) {
    $('#tab-content').innerHTML =
      '<section class="panel"><p class="empty">Es gibt noch keine erzeugte Version.</p></section>';
    return;
  }

  const pages = project.build.files.filter((file) => file.path.endsWith('.html'));
  $('#tab-content').innerHTML = `
    <section class="panel">
      <div class="preview-bar">
        <select id="preview-page">
          ${pages.map((page) => `<option value="${h(page.path)}">${h(page.path)}</option>`).join('')}
        </select>
        <div class="btn-row">
          <button class="btn btn-sm" data-width="100%">Desktop</button>
          <button class="btn btn-sm" data-width="768px">Tablet</button>
          <button class="btn btn-sm" data-width="390px">Mobil</button>
        </div>
        <span class="spacer" style="margin-left:auto"></span>
        <a class="btn btn-sm" href="/preview/${h(project.build.id)}/" target="_blank" rel="noopener">In neuem Tab</a>
      </div>
      <div class="preview-frame" id="frame-wrap" style="width:100%">
        <iframe id="preview" title="Vorschau der generierten Website" src="/preview/${h(project.build.id)}/index.html"></iframe>
      </div>
    </section>

    <section class="panel">
      <div class="panel-head">
        <h2>Qualitätsprüfung</h2>
        <span class="spacer"></span>
        <div class="score"><span class="n">${project.build.quality.score}</span><span>/100</span></div>
      </div>
      <p>${project.build.quality.stats.pages} Seiten · ${project.build.quality.stats.sections} Sektionen ·
         ${project.build.quality.stats.words} Wörter · ${Math.round(project.build.quality.stats.bytes / 1024)} kB ·
         Texte: ${project.build.contentSource === 'llm' ? `Claude (${h(project.build.model ?? '')})` : 'Bausteine'}</p>
      ${
        project.build.quality.issues.length
          ? `<ul class="issues">
              ${project.build.quality.issues
                .map(
                  (issue) => `<li class="${h(issue.level)}"><code>${h(issue.code)}</code><span>${h(issue.message)}</span></li>`,
                )
                .join('')}
            </ul>`
          : '<p class="empty">Keine Befunde.</p>'
      }
    </section>`;

  const frame = $('#preview');
  $('#preview-page').onchange = (event) => {
    frame.src = `/preview/${project.build.id}/${event.target.value}`;
  };
  $$('[data-width]').forEach((button) => {
    button.onclick = () => {
      $('#frame-wrap').style.width = button.dataset.width;
    };
  });
}

function tabVersions(project) {
  const builds = project.builds ?? [];
  $('#tab-content').innerHTML = `
    <section class="panel">
      ${
        builds.length
          ? `<table>
              <thead><tr><th>Version</th><th>Erzeugt</th><th>Texte</th><th>Qualität</th><th>Dateien</th><th></th></tr></thead>
              <tbody>
                ${builds
                  .map(
                    (build) => `<tr>
                      <td><strong>v${build.version}</strong> ${build.id === project.currentBuildId ? '<span class="badge ok">aktiv</span>' : ''}</td>
                      <td>${formatDate(build.createdAt)}</td>
                      <td>${build.contentSource === 'llm' ? 'Claude' : 'Bausteine'}</td>
                      <td>${scoreBadge(build.quality.score)}</td>
                      <td>${build.files.length}</td>
                      <td class="actions">
                        <a class="btn btn-sm" href="/preview/${h(build.id)}/" target="_blank" rel="noopener">Ansehen</a>
                        <a class="btn btn-sm" href="/api/projects/${h(project.id)}/download?buildId=${h(build.id)}">ZIP</a>
                        ${build.id === project.currentBuildId ? '' : `<button class="btn btn-sm" data-rollback="${h(build.id)}">Aktivieren</button>`}
                      </td>
                    </tr>`,
                  )
                  .join('')}
              </tbody>
            </table>`
          : '<p class="empty">Noch keine Version erzeugt.</p>'
      }
    </section>`;

  $$('[data-rollback]').forEach((button) => {
    button.onclick = async () => {
      await api(`/projects/${project.id}/rollback/${button.dataset.rollback}`, { method: 'POST' });
      toast('Version aktiviert.');
      renderProject(project.id);
    };
  });
}

/* ------------------------------------------------------------------ */
/* Routing                                                             */
/* ------------------------------------------------------------------ */

async function route() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [section, param] = parts;

  document.querySelectorAll('.sidebar nav a').forEach((link) => {
    link.classList.toggle('is-active', link.dataset.route === (section || 'uebersicht'));
  });

  view.innerHTML = '<div class="loading">Wird geladen …</div>';

  try {
    if (section === 'kunden') return await renderCustomers();
    if (section === 'projekte' && param === 'neu') return await renderNewProject();
    if (section === 'projekte' && param) return await renderProject(param);
    if (section === 'projekte') return await renderProjects();
    return await renderOverview();
  } catch (error) {
    view.innerHTML = `<section class="panel"><h2>Da ist etwas schiefgegangen</h2><p>${h(error.message)}</p></section>`;
  }
}

window.addEventListener('hashchange', () => {
  activeTab = 'briefing';
  route();
});

await loadMeta();
await route();
