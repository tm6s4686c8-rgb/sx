import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Konfiguration kommt aus der Umgebung, optional ergänzt durch eine .env-Datei.
 * Bewusst ohne dotenv-Abhängigkeit – das Format ist simpel genug.
 */

export const rootDir = path.resolve(fileURLToPath(new URL('..', import.meta.url)));

function loadDotEnv(file: string): void {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env) && value) process.env[key] = value;
  }
}

loadDotEnv(path.join(rootDir, '.env'));

const resolveDir = (value: string | undefined, fallback: string): string =>
  path.resolve(rootDir, value || fallback);

export const config = {
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '127.0.0.1',
  dataDir: resolveDir(process.env.SITESMITH_DATA_DIR, 'data'),
  sitesDir: resolveDir(process.env.SITESMITH_SITES_DIR, 'sites'),
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  model: process.env.SITESMITH_MODEL || 'claude-opus-5',
  /** Ohne API-Key erzeugt der Agent Texte aus deterministischen Bausteinen. */
  get hasLlm(): boolean {
    return Boolean(process.env.ANTHROPIC_API_KEY);
  },
} as const;

export const dbFile = path.join(config.dataDir, 'db.json');
