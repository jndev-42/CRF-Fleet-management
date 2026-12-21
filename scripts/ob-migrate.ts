/**
 * Exécutant de migrations ciblé pour la CI OpenBot (`ob:migrate`).
 *
 * N'applique que la liste de fichiers passée en arguments (ou via
 * `OB_MIGRATION_FILES`, un chemin par ligne), dans l'ordre reçu.
 * Journalise chaque migration appliquée dans `_ob_migrations`
 * (`name`, `sha256`, `applied_at`) et échoue sans rien appliquer si une
 * migration déjà journalisée a été modifiée (sha256 différent).
 *
 * Usage :
 *   npm run --silent ob:migrate -- scripts/add-foo.ts [scripts/add-bar.ts ...]
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';

export interface RunMigrationsOptions {
  files: string[];
  cwd?: string;
  env?: Record<string, string | undefined>;
}

export interface RunMigrationsResult {
  applied: string[];
  skipped: string[];
}

function parseMigrationFiles(argv: string[], env: Record<string, string | undefined>): string[] {
  const fromArgs = argv.filter((arg) => arg !== '--').map((arg) => arg.trim()).filter(Boolean);
  if (fromArgs.length > 0) {
    return fromArgs;
  }
  const fromEnv = (env.OB_MIGRATION_FILES ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  return fromEnv;
}

function resolveDatabaseConfig(env: Record<string, string | undefined>): {
  url: string;
  token: string;
  urlVarName: string;
  tokenVarName: string;
} {
  const urlVarName = env.OB_ENV_MIGRATE_URL?.trim() || 'DATABASE_URL';
  const tokenVarName = env.OB_ENV_TOKEN?.trim() || 'DATABASE_AUTH_TOKEN';

  const url = env[urlVarName]?.trim() || env.DATABASE_URL?.trim() || '';
  if (!url) {
    throw new Error(
      `URL de base manquante : définir ${urlVarName} ou DATABASE_URL (aucun repli sur .env ou une base locale).`
    );
  }

  const token = env[tokenVarName]?.trim() || env.DATABASE_AUTH_TOKEN?.trim() || '';
  if (!url.startsWith('file:') && !token) {
    throw new Error(
      `Jeton Turso manquant : définir ${tokenVarName} ou DATABASE_AUTH_TOKEN pour une base distante.`
    );
  }

  return { url, token, urlVarName, tokenVarName };
}

function normalizeMigrationName(filePath: string, cwd: string): { resolved: string; name: string } {
  const resolved = path.resolve(cwd, filePath);
  const rel = path.relative(cwd, resolved);
  const name = rel.split(path.sep).join('/');
  return { resolved, name };
}

function resolveTsxBin(cwd: string): { command: string; prefixArgs: string[] } {
  const localTsx = path.resolve(cwd, 'node_modules', '.bin', process.platform === 'win32' ? 'tsx.cmd' : 'tsx');
  if (existsSync(localTsx)) {
    return { command: localTsx, prefixArgs: [] };
  }
  return { command: 'npx', prefixArgs: ['--no-install', 'tsx'] };
}

export async function runMigrations(options: RunMigrationsOptions): Promise<RunMigrationsResult> {
  const cwd = options.cwd ?? process.cwd();
  const env = options.env ?? process.env;
  const files = options.files.map((f) => f.trim()).filter(Boolean);

  if (files.length === 0) {
    return { applied: [], skipped: [] };
  }

  const { url, token, urlVarName, tokenVarName } = resolveDatabaseConfig(env);

  const entries = files.map((filePath) => {
    const { resolved, name } = normalizeMigrationName(filePath, cwd);
    if (!existsSync(resolved)) {
      throw new Error(`Fichier de migration introuvable : ${filePath}`);
    }
    const content = readFileSync(resolved);
    const sha256 = createHash('sha256').update(content).digest('hex');
    return { filePath, resolved, name, content, sha256 };
  });

  const db = createClient({
    url,
    authToken: token || undefined,
  });

  try {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS "_ob_migrations" (
        "name" TEXT PRIMARY KEY,
        "sha256" TEXT NOT NULL,
        "applied_at" TEXT NOT NULL
      )
    `);

    const pending: typeof entries = [];
    const skipped: string[] = [];

    // Vérifier tous les fichiers avant d'en appliquer un seul
    for (const entry of entries) {
      const existing = await db.execute({
        sql: `SELECT "sha256" FROM "_ob_migrations" WHERE "name" = ?`,
        args: [entry.name],
      });

      if (existing.rows.length > 0) {
        const recordedSha = String(existing.rows[0].sha256 ?? '');
        if (recordedSha !== entry.sha256) {
          throw new Error(
            `La migration "${entry.name}" déjà appliquée a changé (sha256 attendu: ${recordedSha}, obtenu: ${entry.sha256}). Aucune migration appliquée.`
          );
        }
        skipped.push(entry.name);
      } else {
        pending.push(entry);
      }
    }

    const applied: string[] = [];
    const { command: tsxCommand, prefixArgs: tsxPrefixArgs } = resolveTsxBin(cwd);

    const childEnv: NodeJS.ProcessEnv = {
      ...(env as NodeJS.ProcessEnv),
      DATABASE_URL: url,
      DATABASE_AUTH_TOKEN: token,
      TURSO_DATABASE_URL: url,
      TURSO_AUTH_TOKEN: token,
      [urlVarName]: url,
      [tokenVarName]: token,
    };

    for (const entry of pending) {
      if (entry.name.endsWith('.sql')) {
        await db.executeMultiple(entry.content.toString('utf8'));
      } else {
        execFileSync(tsxCommand, [...tsxPrefixArgs, entry.resolved, '--apply'], {
          cwd,
          env: childEnv,
          stdio: 'inherit',
        });
      }

      await db.execute({
        sql: `INSERT INTO "_ob_migrations" ("name", "sha256", "applied_at") VALUES (?, ?, ?)`,
        args: [entry.name, entry.sha256, new Date().toISOString()],
      });
      applied.push(entry.name);
    }

    return { applied, skipped };
  } finally {
    db.close();
  }
}

async function main() {
  const files = parseMigrationFiles(process.argv.slice(2), process.env);
  if (files.length === 0) {
    console.log('ob:migrate: aucun fichier de migration fourni — rien à appliquer.');
    return;
  }

  const result = await runMigrations({ files });
  console.log(
    `ob:migrate: ${result.applied.length} appliquée(s), ${result.skipped.length} déjà journalisée(s).`
  );
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((error: unknown) => {
    console.error(
      '❌ ob:migrate :',
      error instanceof Error ? error.message : String(error)
    );
    process.exit(1);
  });
}
