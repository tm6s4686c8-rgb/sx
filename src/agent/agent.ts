import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { config } from '../config.js';
import type { Store } from '../store/db.js';
import type { AgentRun, Brief, Build, Page, Project, RunLogEntry, SiteModel } from '../types.js';
import { renderSite, type RenderedFile } from '../render/renderer.js';
import { renderDatenschutz, renderImpressum } from '../render/legal.js';
import { newId, nowIso } from '../util/id.js';
import { writeCopy } from './copywriter.js';
import { planSite } from './planner.js';
import { checkQuality } from './quality.js';
import { buildSeo, legalSeo } from './seo.js';
import { pickTheme } from './themes.js';

/**
 * Der Agent: vom Briefing zur ausgelieferten Website.
 *
 * Die Pipeline ist eine flache Folge benannter Schritte. Jeder Schritt schreibt
 * ins Lauf-Protokoll, damit im Dashboard nachvollziehbar ist, was passiert ist –
 * gerade dann, wenn etwas schiefgeht.
 */

export type Logger = (step: string, message: string, level?: RunLogEntry['level']) => void;

const noopLogger: Logger = () => {};

export interface SiteModelResult {
  model: SiteModel;
  source: 'llm' | 'offline';
}

/**
 * Baut das vollständige Seitenmodell aus einem Briefing.
 * Ohne Datenbank- oder Dateizugriff – dadurch gut testbar.
 */
export async function buildSiteModel(brief: Brief, log: Logger = noopLogger): Promise<SiteModelResult> {
  log('planung', 'Briefing wird in eine Seitenstruktur übersetzt.');
  const plan = planSite(brief);
  log('planung', `${plan.sections.length} Sektionen: ${plan.rationale.join(', ')}`);

  log('design', 'Passendes Design wird gewählt.');
  const theme = pickTheme({
    industry: brief.industry,
    primaryColor: brief.primaryColor,
    themeId: brief.themeId,
  });
  log('design', `Theme „${theme.name}" mit Primärfarbe ${theme.primary}.`);

  log('texte', config.hasLlm ? 'Texte werden von Claude geschrieben.' : 'Kein API-Key gesetzt – Texte kommen aus den Bausteinen.');
  const copy = await writeCopy(brief, plan.sections);
  if (copy.source === 'llm') {
    log('texte', 'Texte vom Modell übernommen.');
    if (copy.patchedSections.length) {
      log('texte', `Ergänzt aus Bausteinen: ${copy.patchedSections.join(', ')}.`, 'warn');
    }
  } else {
    log('texte', config.hasLlm ? 'Modell nicht erreichbar, Bausteine verwendet.' : 'Bausteine verwendet.', config.hasLlm ? 'warn' : 'info');
  }

  log('seo', 'Titel, Beschreibung und Schlüsselwörter werden gesetzt.');
  const seo = buildSeo(brief, copy.seo);
  log('seo', `Titel: „${seo.title}"`);

  const pages: Page[] = [
    { path: '/index.html', title: brief.companyName, sections: copy.sections, seo },
    {
      path: '/impressum.html',
      title: 'Impressum',
      sections: [],
      seo: legalSeo(brief, 'Impressum'),
      rawHtml: renderImpressum(brief.business, brief.companyName),
    },
    {
      path: '/datenschutz.html',
      title: 'Datenschutz',
      sections: [],
      seo: legalSeo(brief, 'Datenschutz'),
      rawHtml: renderDatenschutz(brief.business, brief.companyName),
    },
  ];
  log('rechtstexte', 'Impressum und Datenschutzerklärung erzeugt (rechtliche Prüfung bleibt nötig).');

  const model: SiteModel = {
    brand: brief.companyName,
    tagline: copy.tagline,
    language: brief.language,
    theme,
    nav: plan.nav,
    pages,
    business: brief.business,
    domain: brief.domain,
    contentSource: copy.source,
  };

  return { model, source: copy.source };
}

/** Schreibt die gerenderten Dateien in das Build-Verzeichnis. */
function writeFiles(files: RenderedFile[], targetDir: string): void {
  for (const file of files) {
    const fullPath = path.join(targetDir, file.path);
    mkdirSync(path.dirname(fullPath), { recursive: true });
    writeFileSync(fullPath, file.content, 'utf8');
  }
}

export interface RunOptions {
  /** Nur rendern, nichts auf die Platte schreiben – für Tests und Vorschauen. */
  dryRun?: boolean;
}

/**
 * Legt einen Lauf an und startet ihn im Hintergrund.
 *
 * Gibt den Lauf sofort zurück, damit die API dem Dashboard direkt eine Lauf-Id
 * nennen kann, die es anschließend abfragt.
 */
export function startAgentRun(store: Store, projectId: string, options: RunOptions = {}): AgentRun {
  const project = store.getProject(projectId);
  if (!project) throw new Error(`Projekt ${projectId} existiert nicht.`);

  const run: AgentRun = {
    id: newId('run'),
    projectId,
    status: 'laeuft',
    startedAt: nowIso(),
    log: [],
  };
  store.addRun(run);

  void executeRun(store, project, run, options);
  return run;
}

/**
 * Führt einen kompletten Lauf aus und wartet auf das Ergebnis.
 * Für CLI und Tests; das Dashboard nutzt startAgentRun.
 */
export async function runAgent(store: Store, projectId: string, options: RunOptions = {}): Promise<AgentRun> {
  const project = store.getProject(projectId);
  if (!project) throw new Error(`Projekt ${projectId} existiert nicht.`);

  const run: AgentRun = {
    id: newId('run'),
    projectId,
    status: 'laeuft',
    startedAt: nowIso(),
    log: [],
  };
  store.addRun(run);
  return executeRun(store, project, run, options);
}

/** Die eigentliche Pipeline. Wirft nicht – Fehler landen im Lauf-Protokoll. */
async function executeRun(
  store: Store,
  project: Project,
  run: AgentRun,
  options: RunOptions,
): Promise<AgentRun> {
  const log: Logger = (step, message, level = 'info') => {
    run.log.push({ at: nowIso(), step, message, level });
    store.touchRun();
  };

  try {
    log('start', `Lauf für „${project.name}" gestartet.`);
    const { model, source } = await buildSiteModel(project.brief, log);

    log('rendern', 'HTML, CSS und JavaScript werden erzeugt.');
    const files = renderSite(model);
    log('rendern', `${files.length} Dateien erzeugt.`);

    log('pruefung', 'Qualitätsprüfung läuft.');
    const quality = checkQuality(files, model);
    const errors = quality.issues.filter((issue) => issue.level === 'error').length;
    log(
      'pruefung',
      `Bewertung ${quality.score}/100 – ${quality.issues.length} Hinweis(e), davon ${errors} kritisch.`,
      errors ? 'warn' : 'info',
    );
    for (const issue of quality.issues) log('pruefung', issue.message, issue.level);

    const version = store.nextVersion(project.id);
    const dir = path.join(project.slug, `v${version}`);

    if (!options.dryRun) {
      log('ablegen', `Dateien werden nach sites/${dir} geschrieben.`);
      writeFiles(files, path.join(config.sitesDir, dir));
    }

    const build: Build = {
      id: newId('build'),
      projectId: project.id,
      version,
      createdAt: nowIso(),
      contentSource: source,
      model: source === 'llm' ? config.model : undefined,
      themeId: model.theme.id,
      files: files.map((file) => ({ path: file.path, bytes: Buffer.byteLength(file.content, 'utf8') })),
      quality,
      dir,
    };

    if (!options.dryRun) {
      store.addBuild(build);
      store.updateProject(project.id, {
        currentBuildId: build.id,
        status: project.status === 'veroeffentlicht' ? 'veroeffentlicht' : 'generiert',
      });
    }

    run.status = 'fertig';
    run.buildId = build.id;
    run.finishedAt = nowIso();
    log('fertig', `Version ${version} steht bereit.`);
    store.touchRun();
    return run;
  } catch (error) {
    run.status = 'fehler';
    run.error = error instanceof Error ? error.message : String(error);
    run.finishedAt = nowIso();
    log('fehler', run.error, 'error');
    store.touchRun();
    return run;
  }
}
