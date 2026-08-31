import { Router, type Request, type Response } from 'express';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { config } from '../config.js';
import { startAgentRun } from '../agent/agent.js';
import { parseBrief, SECTION_LABELS, SECTION_KINDS, TONES } from '../agent/brief.js';
import { themes } from '../agent/themes.js';
import type { Store } from '../store/db.js';
import type { Customer, Project } from '../types.js';
import { newId, nowIso, uniqueSlug } from '../util/id.js';
import { createZip, type ZipEntry } from '../util/zip.js';

/**
 * Die REST-Schnittstelle des Dashboards.
 *
 * Bewusst schlank: das Dashboard ist der einzige Client, alle Antworten sind JSON,
 * Fehler kommen einheitlich als { fehler, details? }.
 */

const customerSchema = z.object({
  name: z.string().trim().min(1, 'Name fehlt'),
  contactName: z.string().trim().optional(),
  email: z.string().trim().optional(),
  phone: z.string().trim().optional(),
  notes: z.string().trim().optional(),
});

const projectSchema = z.object({
  customerId: z.string().trim().min(1, 'Kunde fehlt'),
  name: z.string().trim().optional(),
  brief: z.unknown(),
});

const fail = (res: Response, status: number, message: string, details?: unknown): void => {
  res.status(status).json(details ? { fehler: message, details } : { fehler: message });
};

/** Verhindert, dass über ../ aus dem Build-Verzeichnis ausgebrochen wird. */
export function resolveInside(baseDir: string, relative: string): string | undefined {
  const target = path.resolve(baseDir, relative);
  const base = path.resolve(baseDir);
  return target === base || target.startsWith(base + path.sep) ? target : undefined;
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

/** Liefert eine Datei aus einem Build-Verzeichnis aus. */
export function serveBuildFile(res: Response, buildDir: string, relativePath: string): void {
  const clean = relativePath.replace(/^\/+/, '') || 'index.html';
  const resolved = resolveInside(buildDir, clean);
  if (!resolved) {
    fail(res, 400, 'Ungültiger Pfad.');
    return;
  }

  let file = resolved;
  if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!existsSync(file)) {
    fail(res, 404, 'Datei nicht gefunden.');
    return;
  }

  res.type(MIME[path.extname(file)] ?? 'application/octet-stream');
  res.send(readFileSync(file));
}

/** Sammelt alle Dateien eines Builds als ZIP-Einträge. */
function buildZipEntries(store: Store, buildId: string): ZipEntry[] | undefined {
  const build = store.getBuild(buildId);
  if (!build) return undefined;
  const dir = path.join(config.sitesDir, build.dir);
  const entries: ZipEntry[] = [];
  for (const file of build.files) {
    const resolved = resolveInside(dir, file.path);
    if (resolved && existsSync(resolved)) {
      entries.push({ name: file.path, data: readFileSync(resolved) });
    }
  }
  return entries;
}

export function createApiRouter(store: Store): Router {
  const router = Router();

  /* ---------------- Stammdaten für die Formulare ---------------- */

  router.get('/meta', (_req, res) => {
    res.json({
      sections: SECTION_KINDS.map((kind) => ({ id: kind, label: SECTION_LABELS[kind] })),
      tones: TONES,
      themes: themes.map((theme) => ({ id: theme.id, name: theme.name, primary: theme.primary })),
      llm: { aktiv: config.hasLlm, modell: config.hasLlm ? config.model : null },
    });
  });

  router.get('/stats', (_req, res) => {
    const projects = store.listProjects();
    const builds = projects
      .map((project) => (project.currentBuildId ? store.getBuild(project.currentBuildId) : undefined))
      .filter((build) => build !== undefined);
    const scores = builds.map((build) => build.quality.score);

    res.json({
      kunden: store.listCustomers().length,
      projekte: projects.length,
      veroeffentlicht: projects.filter((p) => p.status === 'veroeffentlicht').length,
      entwuerfe: projects.filter((p) => p.status === 'entwurf').length,
      durchschnittsScore: scores.length
        ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
        : null,
      letzteLaeufe: store.listRuns(undefined, 8).map((run) => ({
        id: run.id,
        projectId: run.projectId,
        projektName: store.getProject(run.projectId)?.name ?? 'Gelöschtes Projekt',
        status: run.status,
        startedAt: run.startedAt,
      })),
    });
  });

  /* ---------------- Kunden ---------------- */

  router.get('/customers', (_req, res) => {
    const customers = store.listCustomers().map((customer) => ({
      ...customer,
      projekte: store.listProjects(customer.id).length,
    }));
    res.json(customers);
  });

  router.post('/customers', (req, res) => {
    const parsed = customerSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, 400, 'Eingabe unvollständig.', parsed.error.issues);

    const customer: Customer = {
      id: newId('cust'),
      ...parsed.data,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    res.status(201).json(store.addCustomer(customer));
  });

  router.patch('/customers/:id', (req, res) => {
    const parsed = customerSchema.partial().safeParse(req.body);
    if (!parsed.success) return fail(res, 400, 'Eingabe ungültig.', parsed.error.issues);

    const updated = store.updateCustomer(req.params.id, parsed.data);
    if (!updated) return fail(res, 404, 'Kunde nicht gefunden.');
    res.json(updated);
  });

  router.delete('/customers/:id', (req, res) => {
    if (!store.deleteCustomer(req.params.id)) return fail(res, 404, 'Kunde nicht gefunden.');
    res.status(204).end();
  });

  /* ---------------- Projekte ---------------- */

  const withBuild = (project: Project) => ({
    ...project,
    kunde: store.getCustomer(project.customerId)?.name ?? 'Unbekannt',
    build: project.currentBuildId ? store.getBuild(project.currentBuildId) : undefined,
  });

  router.get('/projects', (req, res) => {
    const customerId = typeof req.query.customerId === 'string' ? req.query.customerId : undefined;
    res.json(store.listProjects(customerId).map(withBuild));
  });

  router.get('/projects/:id', (req, res) => {
    const project = store.getProject(req.params.id);
    if (!project) return fail(res, 404, 'Projekt nicht gefunden.');
    res.json({ ...withBuild(project), builds: store.listBuilds(project.id) });
  });

  router.post('/projects', (req, res) => {
    const parsed = projectSchema.safeParse(req.body);
    if (!parsed.success) return fail(res, 400, 'Eingabe unvollständig.', parsed.error.issues);
    if (!store.getCustomer(parsed.data.customerId)) return fail(res, 400, 'Kunde nicht gefunden.');

    const brief = parseBrief(parsed.data.brief);
    if (!brief.ok) return fail(res, 400, 'Briefing unvollständig.', brief.errors);

    const name = parsed.data.name?.trim() || brief.brief.companyName;
    const project: Project = {
      id: newId('proj'),
      customerId: parsed.data.customerId,
      name,
      slug: uniqueSlug(name, store.takenSlugs()),
      status: 'entwurf',
      brief: brief.brief,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    };
    res.status(201).json(store.addProject(project));
  });

  router.patch('/projects/:id', (req, res) => {
    const project = store.getProject(req.params.id);
    if (!project) return fail(res, 404, 'Projekt nicht gefunden.');

    const patch: Partial<Project> = {};
    if (req.body?.brief !== undefined) {
      const brief = parseBrief(req.body.brief);
      if (!brief.ok) return fail(res, 400, 'Briefing unvollständig.', brief.errors);
      patch.brief = brief.brief;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) {
      patch.name = req.body.name.trim();
    }
    res.json(store.updateProject(project.id, patch));
  });

  router.delete('/projects/:id', (req, res) => {
    if (!store.deleteProject(req.params.id)) return fail(res, 404, 'Projekt nicht gefunden.');
    res.status(204).end();
  });

  /* ---------------- Agent ---------------- */

  router.post('/projects/:id/generate', (req, res) => {
    const project = store.getProject(req.params.id);
    if (!project) return fail(res, 404, 'Projekt nicht gefunden.');

    // Der Lauf arbeitet im Hintergrund weiter, das Dashboard fragt seinen Status ab.
    const run = startAgentRun(store, project.id);
    res.status(202).json({ runId: run.id });
  });

  router.get('/runs', (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId : undefined;
    res.json(store.listRuns(projectId, 20));
  });

  router.get('/runs/:id', (req, res) => {
    const run = store.getRun(req.params.id);
    if (!run) return fail(res, 404, 'Lauf nicht gefunden.');
    res.json(run);
  });

  /* ---------------- Versionen, Veröffentlichung, Export ---------------- */

  router.get('/projects/:id/builds', (req, res) => {
    if (!store.getProject(req.params.id)) return fail(res, 404, 'Projekt nicht gefunden.');
    res.json(store.listBuilds(req.params.id));
  });

  router.post('/projects/:id/rollback/:buildId', (req, res) => {
    const project = store.getProject(req.params.id);
    const build = store.getBuild(req.params.buildId);
    if (!project || !build || build.projectId !== project.id) {
      return fail(res, 404, 'Version nicht gefunden.');
    }
    res.json(store.updateProject(project.id, { currentBuildId: build.id }));
  });

  router.post('/projects/:id/publish', (req, res) => {
    const project = store.getProject(req.params.id);
    if (!project) return fail(res, 404, 'Projekt nicht gefunden.');
    if (!project.currentBuildId) return fail(res, 400, 'Es gibt noch keine generierte Version.');

    const publish = req.body?.veroeffentlicht !== false;
    res.json(
      store.updateProject(project.id, { status: publish ? 'veroeffentlicht' : 'generiert' }),
    );
  });

  router.get('/projects/:id/download', (req, res) => {
    const project = store.getProject(req.params.id);
    if (!project) return fail(res, 404, 'Projekt nicht gefunden.');

    const buildId =
      typeof req.query.buildId === 'string' ? req.query.buildId : project.currentBuildId;
    if (!buildId) return fail(res, 400, 'Es gibt noch keine generierte Version.');

    const entries = buildZipEntries(store, buildId);
    if (!entries?.length) return fail(res, 404, 'Zu dieser Version liegen keine Dateien vor.');

    const version = store.getBuild(buildId)?.version ?? 0;
    res.type('application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${project.slug}-v${version}.zip"`);
    res.send(createZip(entries));
  });

  return router;
}

/** Wird vom Server für die Vorschau- und Live-Routen gebraucht. */
export { fail };
