import { runAgent } from './agent/agent.js';
import { config } from './config.js';
import { seed } from './seed.js';
import { startServer } from './server.js';
import { getStore } from './store/db.js';

/**
 * Kommandozeile von Sitesmith.
 *
 *   npm start                       Server und Dashboard starten
 *   npx tsx src/index.ts seed       Beispieldaten anlegen
 *   npx tsx src/index.ts list       Kunden und Projekte auflisten
 *   npx tsx src/index.ts generate <projektId|slug>
 */

const HELP = `Sitesmith – Agent für Kundenwebsites

Befehle:
  serve                     Dashboard und API starten (Vorgabe)
  seed                      Beispielkunden und -projekte anlegen
  list                      Kunden und Projekte auflisten
  generate <projekt|slug>   Website für ein Projekt erzeugen
  help                      Diese Hilfe

Umgebung:
  ANTHROPIC_API_KEY   gesetzt: ${config.hasLlm ? 'ja' : 'nein'}${config.hasLlm ? ` (Modell ${config.model})` : ' – Texte kommen aus Bausteinen'}
  PORT                ${config.port}
`;

async function main(): Promise<void> {
  const [command = 'serve', argument] = process.argv.slice(2);

  switch (command) {
    case 'serve': {
      startServer();
      return;
    }

    case 'seed': {
      const store = getStore();
      const result = seed(store);
      await store.persist();
      if (!result.customers.length) {
        console.log('Beispieldaten waren bereits vorhanden.');
        return;
      }
      console.log(`${result.customers.length} Kunden und ${result.projects.length} Projekte angelegt:`);
      for (const project of result.projects) console.log(`  ${project.id}  ${project.name}`);
      console.log('\nJetzt generieren mit:');
      console.log(`  npx tsx src/index.ts generate ${result.projects[0]?.id ?? '<projektId>'}`);
      return;
    }

    case 'list': {
      const store = getStore();
      const customers = store.listCustomers();
      if (!customers.length) {
        console.log('Noch keine Kunden. Mit "seed" Beispieldaten anlegen.');
        return;
      }
      for (const customer of customers) {
        console.log(`\n${customer.name}  (${customer.id})`);
        for (const project of store.listProjects(customer.id)) {
          const build = project.currentBuildId ? store.getBuild(project.currentBuildId) : undefined;
          const version = build ? `v${build.version}, ${build.quality.score}/100` : 'noch nicht generiert';
          console.log(`  ${project.id}  ${project.name}  [${project.status}, ${version}]`);
        }
      }
      return;
    }

    case 'generate': {
      if (!argument) {
        console.error('Bitte eine Projekt-Id oder einen Slug angeben.');
        process.exitCode = 1;
        return;
      }
      const store = getStore();
      const project = store.getProject(argument) ?? store.getProjectBySlug(argument);
      if (!project) {
        console.error(`Projekt "${argument}" nicht gefunden.`);
        process.exitCode = 1;
        return;
      }

      const run = await runAgent(store, project.id);
      for (const entry of run.log) {
        const marker = entry.level === 'error' ? '!' : entry.level === 'warn' ? '~' : '·';
        console.log(`${marker} ${entry.step.padEnd(12)} ${entry.message}`);
      }
      await store.persist();

      if (run.status !== 'fertig') {
        console.error(`\nLauf fehlgeschlagen: ${run.error}`);
        process.exitCode = 1;
        return;
      }
      const build = run.buildId ? store.getBuild(run.buildId) : undefined;
      console.log(`\nFertig: sites/${build?.dir} (Bewertung ${build?.quality.score}/100)`);
      return;
    }

    case 'help':
    case '--help':
    case '-h': {
      console.log(HELP);
      return;
    }

    default: {
      console.error(`Unbekannter Befehl "${command}".\n`);
      console.log(HELP);
      process.exitCode = 1;
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
