import { mkdirSync, readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import path from 'node:path';
import { config, dbFile } from '../config.js';
import type { AgentRun, Build, Customer, Database, Id, Project } from '../types.js';
import { nowIso } from '../util/id.js';

/**
 * Persistenz als eine JSON-Datei.
 *
 * Für den Umfang dieser Anwendung (einige hundert Projekte) völlig ausreichend
 * und dabei mit jedem Editor inspizierbar. Geschrieben wird atomar über eine
 * temporäre Datei, damit ein Absturz mitten im Schreiben die Daten nicht zerstört.
 */

const emptyDb = (): Database => ({ customers: [], projects: [], builds: [], runs: [] });

export class Store {
  private data: Database;
  /** Serialisiert Schreibvorgänge, damit sich parallele Läufe nicht überholen. */
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private readonly file: string = dbFile) {
    mkdirSync(path.dirname(this.file), { recursive: true });
    mkdirSync(config.sitesDir, { recursive: true });
    this.data = this.read();
  }

  private read(): Database {
    if (!existsSync(this.file)) return emptyDb();
    try {
      const parsed = JSON.parse(readFileSync(this.file, 'utf8')) as Partial<Database>;
      return { ...emptyDb(), ...parsed };
    } catch (error) {
      // Eine kaputte Datei darf den Start nicht verhindern – sie wird beiseitegelegt.
      const backup = `${this.file}.corrupt-${Date.now()}`;
      renameSync(this.file, backup);
      console.warn(`[store] db.json war unlesbar (${String(error)}), Sicherung: ${backup}`);
      return emptyDb();
    }
  }

  /** Schreibt den aktuellen Stand auf die Platte. */
  persist(): Promise<void> {
    const snapshot = JSON.stringify(this.data, null, 2);
    this.writeChain = this.writeChain.then(() => {
      const tmp = `${this.file}.tmp`;
      writeFileSync(tmp, snapshot, 'utf8');
      renameSync(tmp, this.file);
    });
    return this.writeChain;
  }

  /* ---------------- Kunden ---------------- */

  listCustomers(): Customer[] {
    return [...this.data.customers].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }

  getCustomer(id: Id): Customer | undefined {
    return this.data.customers.find((c) => c.id === id);
  }

  addCustomer(customer: Customer): Customer {
    this.data.customers.push(customer);
    void this.persist();
    return customer;
  }

  updateCustomer(id: Id, patch: Partial<Customer>): Customer | undefined {
    const customer = this.getCustomer(id);
    if (!customer) return undefined;
    Object.assign(customer, patch, { id: customer.id, updatedAt: nowIso() });
    void this.persist();
    return customer;
  }

  /** Löscht den Kunden samt aller Projekte, Builds und Läufe. */
  deleteCustomer(id: Id): boolean {
    const before = this.data.customers.length;
    this.data.customers = this.data.customers.filter((c) => c.id !== id);
    if (this.data.customers.length === before) return false;
    for (const project of this.data.projects.filter((p) => p.customerId === id)) {
      this.deleteProject(project.id, { skipPersist: true });
    }
    void this.persist();
    return true;
  }

  /* ---------------- Projekte ---------------- */

  listProjects(customerId?: Id): Project[] {
    const projects = customerId
      ? this.data.projects.filter((p) => p.customerId === customerId)
      : [...this.data.projects];
    return projects.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  getProject(id: Id): Project | undefined {
    return this.data.projects.find((p) => p.id === id);
  }

  getProjectBySlug(slug: string): Project | undefined {
    return this.data.projects.find((p) => p.slug === slug);
  }

  addProject(project: Project): Project {
    this.data.projects.push(project);
    void this.persist();
    return project;
  }

  updateProject(id: Id, patch: Partial<Project>): Project | undefined {
    const project = this.getProject(id);
    if (!project) return undefined;
    Object.assign(project, patch, { id: project.id, updatedAt: nowIso() });
    void this.persist();
    return project;
  }

  deleteProject(id: Id, options: { skipPersist?: boolean } = {}): boolean {
    const before = this.data.projects.length;
    this.data.projects = this.data.projects.filter((p) => p.id !== id);
    if (this.data.projects.length === before) return false;
    this.data.builds = this.data.builds.filter((b) => b.projectId !== id);
    this.data.runs = this.data.runs.filter((r) => r.projectId !== id);
    if (!options.skipPersist) void this.persist();
    return true;
  }

  /** Alle Slugs – für die Vergabe eindeutiger neuer Slugs. */
  takenSlugs(): string[] {
    return this.data.projects.map((p) => p.slug);
  }

  /* ---------------- Builds ---------------- */

  listBuilds(projectId: Id): Build[] {
    return this.data.builds
      .filter((b) => b.projectId === projectId)
      .sort((a, b) => b.version - a.version);
  }

  getBuild(id: Id): Build | undefined {
    return this.data.builds.find((b) => b.id === id);
  }

  addBuild(build: Build): Build {
    this.data.builds.push(build);
    void this.persist();
    return build;
  }

  nextVersion(projectId: Id): number {
    const versions = this.data.builds.filter((b) => b.projectId === projectId).map((b) => b.version);
    return versions.length ? Math.max(...versions) + 1 : 1;
  }

  /* ---------------- Agent-Läufe ---------------- */

  listRuns(projectId?: Id, limit = 50): AgentRun[] {
    const runs = projectId ? this.data.runs.filter((r) => r.projectId === projectId) : [...this.data.runs];
    return runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, limit);
  }

  getRun(id: Id): AgentRun | undefined {
    return this.data.runs.find((r) => r.id === id);
  }

  addRun(run: AgentRun): AgentRun {
    this.data.runs.push(run);
    // Historie begrenzen, damit die Datei nicht unbegrenzt wächst.
    if (this.data.runs.length > 500) {
      this.data.runs = this.data.runs
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, 500);
    }
    void this.persist();
    return run;
  }

  /** Der Aufrufer mutiert das Run-Objekt direkt; hier wird nur gespeichert. */
  touchRun(): void {
    void this.persist();
  }

  /** Nur für Tests und Seed-Skripte. */
  raw(): Database {
    return this.data;
  }
}

let instance: Store | undefined;

export function getStore(): Store {
  instance ??= new Store();
  return instance;
}
