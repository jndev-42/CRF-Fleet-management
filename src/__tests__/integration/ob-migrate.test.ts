/**
 * Tests d'intégration et unitaires — scripts/ob-migrate.ts.
 * Exécute le vrai script (`npx tsx`) sur des bases SQLite temporaires (`file:`).
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient } from '@libsql/client';
import { normalizeMigrationPath, resolveDbConfig, resolveFiles } from '../../../scripts/ob-migrate';

const run = promisify(execFile);
const REPO_ROOT = path.resolve(__dirname, '../../..');
const RUNNER = path.resolve(REPO_ROOT, 'scripts/ob-migrate.ts');

let dir: string;
let dbUrl: string;

beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'ob-migrate-test-'));
    dbUrl = `file:${path.join(dir, 'test.db')}`;
});

afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
});

function writeMigration(name: string, body: string): string {
    const filePath = path.join(dir, name);
    writeFileSync(filePath, body, 'utf8');
    return filePath;
}

describe('scripts/ob-migrate.ts — helpers unitaires', () => {
    it('normalise et déduplique les chemins en conservant l\'ordre', () => {
        expect(resolveFiles(['./scripts/a.ts', 'scripts/b.ts', 'scripts/a.ts'])).toEqual([
            'scripts/a.ts',
            'scripts/b.ts',
        ]);
    });

    it('rejette un chemin commençant par "-" ou vide', () => {
        expect(() => normalizeMigrationPath('--eval')).toThrow(/commence par '-'/);
        expect(() => normalizeMigrationPath('.')).toThrow(/invalide/);
    });

    it('resolveDbConfig : lit strictement OB_ENV_MIGRATE_URL sans repli sur DATABASE_URL', () => {
        expect(() =>
            resolveDbConfig({
                OB_ENV_MIGRATE_URL: 'TURSO_DATABASE_URL',
                DATABASE_URL: 'file:/tmp/other.db',
            })
        ).toThrow(/TURSO_DATABASE_URL requis/);
    });

    it('resolveDbConfig : lit strictement OB_ENV_TOKEN sans repli sur DATABASE_AUTH_TOKEN', () => {
        expect(() =>
            resolveDbConfig({
                OB_ENV_MIGRATE_URL: 'TURSO_DATABASE_URL',
                TURSO_DATABASE_URL: 'libsql://example.turso.io',
                OB_ENV_TOKEN: 'TURSO_AUTH_TOKEN',
                DATABASE_AUTH_TOKEN: 'wrong-token',
            })
        ).toThrow(/TURSO_AUTH_TOKEN requis/);
    });

    it('resolveDbConfig : rejette :memory:', () => {
        expect(() => resolveDbConfig({ DATABASE_URL: ':memory:' })).toThrow(/:memory:/);
        expect(() => resolveDbConfig({ DATABASE_URL: 'file::memory:?cache=shared' })).toThrow(/:memory:/);
    });
});

describe('scripts/ob-migrate.ts — exécution CLI', () => {
    it('no-op sans arguments ni OB_MIGRATION_FILES (même sans URL)', async () => {
        const env = { ...process.env };
        delete env.DATABASE_URL;
        delete env.TURSO_DATABASE_URL;
        delete env.OB_MIGRATION_FILES;
        const { stdout } = await run('npx', ['--no-install', 'tsx', RUNNER], { cwd: REPO_ROOT, env });
        expect(stdout).toBe('');
    }, 60_000);

    it('applique dans l\'ordre, journalise _ob_migrations, déduplique, et saute lors du 2e passage', async () => {
        const m1 = writeMigration(
            'm1.ts',
            `
import { createClient } from '${path.resolve(REPO_ROOT, 'node_modules/@libsql/client').replace(/\\/g, '/')}';
async function run() {
  if (!process.argv.includes('--apply')) throw new Error('missing --apply');
  const db = createClient({ url: process.env.TURSO_DATABASE_URL! });
  try {
    await db.execute('CREATE TABLE IF NOT EXISTS "Log" (step TEXT)');
    await db.execute({ sql: 'INSERT INTO "Log" (step) VALUES (?)', args: ['m1:' + (process.env.TURSO_AUTH_TOKEN ?? 'NO_TOKEN')] });
  } finally {
    db.close();
  }
}
run().catch((e) => { console.error(e); process.exit(1); });
`
        );
        const relM1 = path.relative(REPO_ROOT, m1);

        const env: NodeJS.ProcessEnv = {
            ...process.env,
            DATABASE_URL: dbUrl,
            TURSO_AUTH_TOKEN: 'leaked-ambient-token',
            DATABASE_AUTH_TOKEN: '',
        };
        delete env.OB_ENV_MIGRATE_URL;
        delete env.OB_ENV_TOKEN;

        // 1er passage avec doublon ./relM1 et relM1
        await run('npx', ['--no-install', 'tsx', RUNNER, `./${relM1}`, relM1], { cwd: REPO_ROOT, env });

        // 2e passage via OB_MIGRATION_FILES : no-op idempotent
        await run('npx', ['--no-install', 'tsx', RUNNER], {
            cwd: REPO_ROOT,
            env: { ...env, OB_MIGRATION_FILES: `${relM1}\n` },
        });

        const db = createClient({ url: dbUrl });
        try {
            const logs = await db.execute('SELECT step FROM "Log"');
            expect(logs.rows.map((r) => String(r.step))).toEqual(['m1:NO_TOKEN']);

            const journal = await db.execute('SELECT name, sha256 FROM "_ob_migrations"');
            expect(journal.rows).toHaveLength(1);
            expect(String(journal.rows[0].name)).toBe(relM1.replace(/\\/g, '/'));
        } finally {
            db.close();
        }
    }, 60_000);

    it('échoue si une migration déjà appliquée a été modifiée (sha256 différent) sans exécuter les suivantes', async () => {
        const libsqlPath = path.resolve(REPO_ROOT, 'node_modules/@libsql/client').replace(/\\/g, '/');
        const m1 = writeMigration(
            'm1.ts',
            `
import { createClient } from '${libsqlPath}';
async function run() {
  const db = createClient({ url: process.env.TURSO_DATABASE_URL! });
  try {
    await db.execute('CREATE TABLE IF NOT EXISTS "Log" (step TEXT)');
    await db.execute("INSERT INTO \\"Log\\" (step) VALUES ('m1')");
  } finally {
    db.close();
  }
}
run().catch((e) => { console.error(e); process.exit(1); });
`
        );
        const m2 = writeMigration(
            'm2.ts',
            `
import { createClient } from '${libsqlPath}';
async function run() {
  const db = createClient({ url: process.env.TURSO_DATABASE_URL! });
  try {
    await db.execute("INSERT INTO \\"Log\\" (step) VALUES ('m2')");
  } finally {
    db.close();
  }
}
run().catch((e) => { console.error(e); process.exit(1); });
`
        );
        const relM1 = path.relative(REPO_ROOT, m1);
        const relM2 = path.relative(REPO_ROOT, m2);
        const env: NodeJS.ProcessEnv = { ...process.env, DATABASE_URL: dbUrl };
        delete env.OB_ENV_MIGRATE_URL;
        delete env.OB_ENV_TOKEN;

        await run('npx', ['--no-install', 'tsx', RUNNER, relM1], { cwd: REPO_ROOT, env });

        // Modifie m1 après application
        writeFileSync(m1, `${`// modified\n`}console.log('changed');\n`, 'utf8');

        await expect(
            run('npx', ['--no-install', 'tsx', RUNNER, relM1, relM2], { cwd: REPO_ROOT, env })
        ).rejects.toThrow(/Migration déjà appliquée modifiée/);

        // m2 ne doit pas avoir été exécutée
        const db = createClient({ url: dbUrl });
        try {
            const logs = await db.execute('SELECT step FROM "Log"');
            expect(logs.rows.map((r) => String(r.step))).toEqual(['m1']);
        } finally {
            db.close();
        }
    }, 60_000);
});
