import assert from 'node:assert/strict';
import test, { after, before, describe } from 'node:test';
import { mkdtempSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

/**
 * Integrationstest: echter Server, echter Store, echter Agent-Lauf.
 * Die Ablageorte zeigen dabei in ein temporäres Verzeichnis, damit der Test
 * die Arbeitsdaten des Projekts nicht anfasst.
 */

const workDir = mkdtempSync(path.join(tmpdir(), 'sitesmith-api-'));
process.env.SITESMITH_DATA_DIR = path.join(workDir, 'data');
process.env.SITESMITH_SITES_DIR = path.join(workDir, 'sites');
delete process.env.ANTHROPIC_API_KEY;

const { Store } = await import('../src/store/db.js');
const { createServer } = await import('../src/server.js');
const { seed } = await import('../src/seed.js');

const store = new Store(path.join(workDir, 'data', 'db.json'));
let server: Server;
let baseUrl: string;

const call = async (path: string, init?: RequestInit): Promise<Response> =>
  fetch(`${baseUrl}${path}`, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });

const json = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await call(path, init);
  assert.ok(response.ok, `${path} antwortete mit ${response.status}`);
  return (await response.json()) as T;
};

before(async () => {
  server = createServer(store).listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(() => {
  server.close();
});

describe('Store', () => {
  test('legt an, ändert und löscht mitsamt Projekten', async () => {
    const created = store.addCustomer({
      id: 'cust_test',
      name: 'Testkunde',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    assert.equal(store.getCustomer(created.id)?.name, 'Testkunde');

    store.updateCustomer(created.id, { name: 'Testkunde AG' });
    assert.equal(store.getCustomer(created.id)?.name, 'Testkunde AG');

    store.addProject({
      id: 'proj_test',
      customerId: created.id,
      name: 'Projekt',
      slug: 'projekt-test',
      status: 'entwurf',
      brief: store.raw().projects[0]?.brief ?? ({} as never),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    assert.equal(store.deleteCustomer(created.id), true);
    assert.equal(store.getProject('proj_test'), undefined, 'Projekt sollte mitgelöscht werden');
    assert.equal(store.deleteCustomer(created.id), false);
  });

  test('überlebt eine beschädigte Datenbankdatei', async () => {
    const file = path.join(workDir, 'kaputt.json');
    writeFileSync(file, '{ das ist kein JSON');
    const rescued = new Store(file);
    assert.deepEqual(rescued.listCustomers(), []);
  });
});

describe('API', () => {
  test('liefert Stammdaten für die Formulare', async () => {
    const meta = await json<{ sections: unknown[]; tones: unknown[]; themes: unknown[]; llm: { aktiv: boolean } }>(
      '/api/meta',
    );
    assert.equal(meta.sections.length, 11);
    assert.equal(meta.tones.length, 5);
    assert.ok(meta.themes.length >= 5);
    assert.equal(meta.llm.aktiv, false, 'im Test darf kein API-Key aktiv sein');
  });

  test('weist ein unvollständiges Briefing zurück', async () => {
    const customer = await json<{ id: string }>('/api/customers', {
      method: 'POST',
      body: JSON.stringify({ name: 'Ablehnungstest' }),
    });

    const response = await call('/api/projects', {
      method: 'POST',
      body: JSON.stringify({ customerId: customer.id, brief: { companyName: 'Nur ein Name' } }),
    });
    assert.equal(response.status, 400);

    const payload = (await response.json()) as { fehler: string; details: { field: string }[] };
    assert.match(payload.fehler, /Briefing/);
    assert.ok(payload.details.some((detail) => detail.field === 'industry'));
  });

  test('läuft von Beispieldaten bis zur veröffentlichten Website durch', async () => {
    const seeded = seed(store);
    const project = seeded.projects[0]!;

    // 1. Agent starten und auf das Ergebnis warten
    const { runId } = await json<{ runId: string }>(`/api/projects/${project.id}/generate`, {
      method: 'POST',
    });
    assert.ok(runId);

    let run = await json<{ status: string; log: unknown[]; error?: string }>(`/api/runs/${runId}`);
    for (let attempt = 0; attempt < 100 && run.status === 'laeuft'; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      run = await json(`/api/runs/${runId}`);
    }
    assert.equal(run.status, 'fertig', `Lauf endete mit: ${run.error ?? run.status}`);
    assert.ok(run.log.length > 5, 'das Protokoll sollte alle Schritte enthalten');

    // 2. Dateien liegen auf der Platte
    const detail = await json<{
      status: string;
      slug: string;
      build: { id: string; version: number; dir: string; quality: { score: number } };
      builds: unknown[];
    }>(`/api/projects/${project.id}`);
    assert.equal(detail.status, 'generiert');
    assert.equal(detail.build.version, 1);
    assert.ok(detail.build.quality.score >= 70);
    assert.ok(
      existsSync(path.join(workDir, 'sites', detail.build.dir, 'index.html')),
      'index.html sollte geschrieben sein',
    );

    // 3. Vorschau ist erreichbar, die Live-Adresse noch nicht
    const preview = await call(`/preview/${detail.build.id}/index.html`);
    assert.equal(preview.status, 200);
    assert.match(preview.headers.get('content-type') ?? '', /text\/html/);
    assert.match(await preview.text(), /<h1>/);

    assert.equal((await call(`/s/${detail.slug}/`)).status, 403, 'unveröffentlicht: kein Zugriff');

    // 4. Veröffentlichen schaltet die Live-Adresse frei
    await json(`/api/projects/${project.id}/publish`, {
      method: 'POST',
      body: JSON.stringify({ veroeffentlicht: true }),
    });
    const live = await call(`/s/${detail.slug}/`);
    assert.equal(live.status, 200);
    assert.match(await live.text(), /<!DOCTYPE html>/);

    const css = await call(`/s/${detail.slug}/assets/style.css`);
    assert.equal(css.status, 200);
    assert.match(css.headers.get('content-type') ?? '', /text\/css/);

    // 5. Zweiter Lauf ergibt eine zweite Version, Rückkehr zur ersten ist möglich
    const zweiter = await json<{ runId: string }>(`/api/projects/${project.id}/generate`, {
      method: 'POST',
    });
    let run2 = await json<{ status: string }>(`/api/runs/${zweiter.runId}`);
    for (let attempt = 0; attempt < 100 && run2.status === 'laeuft'; attempt++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      run2 = await json(`/api/runs/${zweiter.runId}`);
    }
    assert.equal(run2.status, 'fertig');

    const builds = await json<{ id: string; version: number }[]>(`/api/projects/${project.id}/builds`);
    assert.equal(builds.length, 2);
    assert.equal(builds[0]!.version, 2, 'neueste Version zuerst');

    const erste = builds.find((build) => build.version === 1)!;
    const zurueck = await json<{ currentBuildId: string }>(
      `/api/projects/${project.id}/rollback/${erste.id}`,
      { method: 'POST' },
    );
    assert.equal(zurueck.currentBuildId, erste.id);

    // 6. ZIP-Export enthält die Dateien der aktiven Version
    const zip = await call(`/api/projects/${project.id}/download`);
    assert.equal(zip.status, 200);
    assert.match(zip.headers.get('content-disposition') ?? '', /\.zip"$/);

    const zipFile = path.join(workDir, 'export.zip');
    writeFileSync(zipFile, Buffer.from(await zip.arrayBuffer()));
    const { execFileSync } = await import('node:child_process');
    const names = execFileSync('python3', [
      '-c',
      `import zipfile;z=zipfile.ZipFile(${JSON.stringify(zipFile)});assert z.testzip() is None;print('|'.join(sorted(z.namelist())))`,
    ]).toString();
    assert.match(names, /assets\/style\.css/);
    assert.match(names, /index\.html/);
  });

  test('wehrt Pfad-Ausbrüche bei der Auslieferung ab', async () => {
    const project = store.listProjects().find((entry) => entry.currentBuildId);
    assert.ok(project?.currentBuildId);

    const response = await call(`/preview/${project.currentBuildId}/..%2f..%2f..%2fdata%2fdb.json`);
    assert.ok(response.status === 400 || response.status === 404, `unerwartet: ${response.status}`);

    const body = await response.text();
    assert.ok(!body.includes('"customers"'), 'die Datenbank darf nicht ausgeliefert werden');
  });

  test('meldet unbekannte Kennungen sauber, ohne den Server zu stören', async () => {
    assert.equal((await call('/api/runs/gibtesnicht')).status, 404);
    assert.equal((await call('/api/projects/gibtesnicht')).status, 404);
    assert.equal((await call('/preview/gibtesnicht/index.html')).status, 404);
    assert.equal((await call('/s/gibtesnicht/')).status, 404);
    assert.equal((await call('/api/stats')).status, 200);
  });

  test('liefert das Dashboard aus', async () => {
    const response = await call('/');
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Sitesmith/);
    assert.match(html, /app\.js/);
  });
});
