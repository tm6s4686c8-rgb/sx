import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { createApiRouter, serveBuildFile } from './api/routes.js';
import { getStore, type Store } from './store/db.js';

/**
 * HTTP-Server: Dashboard, REST-Schnittstelle, Vorschau und Auslieferung
 * der veröffentlichten Kundenwebsites – alles aus einem Prozess.
 */

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');

export function createServer(store: Store = getStore()) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createApiRouter(store));

  /** Vorschau einer beliebigen Version: /preview/<buildId>/… */
  app.get('/preview/:buildId{/*pfad}', (req, res) => {
    const build = store.getBuild(req.params.buildId);
    if (!build) {
      res.status(404).type('text/plain; charset=utf-8').send('Version nicht gefunden.');
      return;
    }
    serveBuildFile(res, path.join(config.sitesDir, build.dir), relativePath(req));
  });

  /** Veröffentlichte Website unter ihrem Slug: /s/<slug>/… */
  app.get('/s/:slug{/*pfad}', (req, res) => {
    const project = store.getProjectBySlug(req.params.slug);
    const build = project?.currentBuildId ? store.getBuild(project.currentBuildId) : undefined;

    if (!project || !build) {
      res.status(404).type('text/plain; charset=utf-8').send('Diese Website ist nicht verfügbar.');
      return;
    }
    if (project.status !== 'veroeffentlicht') {
      res
        .status(403)
        .type('text/plain; charset=utf-8')
        .send('Diese Website ist noch nicht veröffentlicht.');
      return;
    }
    serveBuildFile(res, path.join(config.sitesDir, build.dir), relativePath(req));
  });

  app.use(express.static(publicDir, { extensions: ['html'] }));

  app.use((_req, res) => {
    res.status(404).json({ fehler: 'Nicht gefunden.' });
  });

  app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[server]', error);
    res.status(500).json({ fehler: 'Interner Fehler.', details: error.message });
  });

  return app;
}

/** Holt den Pfad hinter dem Routen-Präfix, z. B. "assets/style.css". */
function relativePath(req: Request): string {
  const raw = (req.params as Record<string, unknown>).pfad;
  if (Array.isArray(raw)) return raw.join('/');
  return typeof raw === 'string' ? raw : '';
}

export function startServer(): void {
  const app = createServer();
  app.listen(config.port, config.host, () => {
    console.log(`Sitesmith läuft auf http://${config.host}:${config.port}`);
    console.log(
      config.hasLlm
        ? `Texte werden von ${config.model} geschrieben.`
        : 'Kein ANTHROPIC_API_KEY gesetzt – Texte kommen aus den Bausteinen.',
    );
  });
}
