import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../../../scripts/ob-migrate';

describe('ob:migrate', () => {
  let workDir: string;
  let dbUrl: string;

  beforeEach(() => {
    workDir = mkdtempSync(path.join(tmpdir(), 'ob-migrate-test-'));
    dbUrl = `file:${path.join(workDir, 'test.db')}`;
  });

  afterEach(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  it('ne fait rien quand la liste de fichiers est vide', async () => {
    const result = await runMigrations({
      files: [],
      cwd: workDir,
      env: {},
    });

    expect(result).toEqual({ applied: [], skipped: [] });
  });

  it("échoue sans rien appliquer si l'URL de base manque", async () => {
    const scriptPath = path.join(workDir, 'add-test.ts');
    writeFileSync(scriptPath, 'console.log("should not run");\n');

    await expect(
      runMigrations({
        files: ['add-test.ts'],
        cwd: workDir,
        env: {},
      })
    ).rejects.toThrow(/URL de base manquante/);
  });

  it('échoue sans rien appliquer si le jeton manque pour une base distante', async () => {
    const scriptPath = path.join(workDir, 'add-test.ts');
    writeFileSync(scriptPath, 'console.log("should not run");\n');

    await expect(
      runMigrations({
        files: ['add-test.ts'],
        cwd: workDir,
        env: {
          OB_ENV_MIGRATE_URL: 'TURSO_DATABASE_URL',
          OB_ENV_TOKEN: 'TURSO_AUTH_TOKEN',
          TURSO_DATABASE_URL: 'libsql://example.turso.io',
        },
      })
    ).rejects.toThrow(/Jeton Turso manquant/);
  });

  it('applique un script TS avec --apply, journalise dans _ob_migrations et ignore les ré-exécutions identiques', async () => {
    const scriptFile = path.join(workDir, 'add-sample.ts');
    writeFileSync(
      scriptFile,
      `
import { createClient } from '@libsql/client';
async function main() {
  if (!process.argv.includes('--apply')) {
    throw new Error('missing --apply flag');
  }
  const db = createClient({ url: process.env.TURSO_DATABASE_URL! });
  await db.execute('CREATE TABLE IF NOT EXISTS "Sample" ("id" TEXT PRIMARY KEY)');
  await db.execute('INSERT INTO "Sample" ("id") VALUES (\\'row-1\\')');
  db.close();
}
main().catch((err) => { console.error(err); process.exit(1); });
`
    );

    const env: NodeJS.ProcessEnv = {
      ...process.env,
      NODE_PATH: path.join(process.cwd(), 'node_modules'),
      OB_ENV_MIGRATE_URL: 'TURSO_DATABASE_URL',
      OB_ENV_TOKEN: 'TURSO_AUTH_TOKEN',
      TURSO_DATABASE_URL: dbUrl,
      TURSO_AUTH_TOKEN: '',
    };

    const first = await runMigrations({
      files: [scriptFile],
      cwd: process.cwd(),
      env,
    });
    expect(first.applied).toHaveLength(1);
    expect(first.skipped).toHaveLength(0);

    // Deuxième exécution : déjà journalisée avec le même sha256 → ignorée (sinon INSERT dupliqué échouerait)
    const second = await runMigrations({
      files: [scriptFile],
      cwd: process.cwd(),
      env,
    });
    expect(second.applied).toHaveLength(0);
    expect(second.skipped).toHaveLength(1);

    const db = createClient({ url: dbUrl });
    try {
      const rows = await db.execute('SELECT "id" FROM "Sample"');
      expect(rows.rows.map((r) => r.id)).toEqual(['row-1']);

      const journal = await db.execute('SELECT "name", "sha256" FROM "_ob_migrations"');
      expect(journal.rows).toHaveLength(1);
      expect(String(journal.rows[0].sha256)).toMatch(/^[a-f0-9]{64}$/);
    } finally {
      db.close();
    }
  });

  it("échoue sans rien appliquer si une migration déjà journalisée a changé de sha256", async () => {
    const firstFile = path.join(workDir, 'add-first.sql');
    const secondFile = path.join(workDir, 'add-second.sql');
    writeFileSync(firstFile, 'CREATE TABLE "First" ("id" TEXT PRIMARY KEY);\n');
    writeFileSync(secondFile, 'CREATE TABLE "Second" ("id" TEXT PRIMARY KEY);\n');

    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DATABASE_URL: dbUrl,
    };

    await runMigrations({ files: [firstFile], cwd: workDir, env });

    // Modifier la migration déjà appliquée
    writeFileSync(firstFile, 'CREATE TABLE "First" ("id" TEXT PRIMARY KEY, "extra" TEXT);\n');

    await expect(
      runMigrations({ files: [secondFile, firstFile], cwd: workDir, env })
    ).rejects.toThrow(/a changé/);

    const db = createClient({ url: dbUrl });
    try {
      const tables = await db.execute(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'Second'`
      );
      expect(tables.rows).toHaveLength(0);
    } finally {
      db.close();
    }
  });
});
