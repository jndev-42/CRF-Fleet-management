/**
 * Test d'intégration — scripts/ob-migrate.ts (exécutant ciblé pour la CI).
 *
 * Vérifie sur une base SQLite temporaire :
 *   1. liste vide → n'applique rien ;
 *   2. URL manquante → échec sans rien appliquer ;
 *   3. exécution ciblée avec `--apply`, journal `_ob_migrations` et idempotence ;
 *   4. modification d'une migration déjà appliquée (sha256 différent) → échec sans rien appliquer.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';

const run = promisify(execFile);
const RUNNER = path.resolve(__dirname, '../../../scripts/ob-migrate.ts');
const CREW_MIGRATION = path.resolve(__dirname, '../../../scripts/add-mission-report-crew.ts');

let dir: string;
let dbUrl: string;
let db: Client;

beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'ob-migrate-test-'));
    dbUrl = `file:${path.join(dir, 'test.db')}`;
    db = createClient({ url: dbUrl });
    await db.executeMultiple(`
        CREATE TABLE "User" (id TEXT PRIMARY KEY, email TEXT, name TEXT);
        CREATE TABLE "mission_reports" (id TEXT PRIMARY KEY, mission_name TEXT, vehicle_id TEXT, driver_id TEXT);
    `);
});

afterAll(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
});

describe('scripts/ob-migrate.ts', () => {
    it('sans argument : n\'applique rien et sort avec code 0', async () => {
        const { stdout } = await run('npx', ['tsx', RUNNER], {
            env: { ...process.env, TURSO_DATABASE_URL: '', DATABASE_URL: '', OB_MIGRATION_FILES: '' },
        });
        expect(stdout).toContain('aucun fichier');
    }, 30_000);

    it('sans URL de base : échoue sans rien appliquer', async () => {
        await expect(
            run('npx', ['tsx', RUNNER, CREW_MIGRATION], {
                env: { ...process.env, TURSO_DATABASE_URL: '', DATABASE_URL: '', OB_ENV_MIGRATE_URL: 'TURSO_DATABASE_URL' },
            }),
        ).rejects.toThrow();
    }, 30_000);

    it('applique une migration avec --apply, journalise dans _ob_migrations, reste idempotent et refuse un sha256 modifié', async () => {
        const env = {
            ...process.env,
            TURSO_DATABASE_URL: dbUrl,
            TURSO_AUTH_TOKEN: '',
            DATABASE_URL: dbUrl,
            DATABASE_AUTH_TOKEN: '',
            OB_ENV_MIGRATE_URL: 'TURSO_DATABASE_URL',
            OB_ENV_TOKEN: 'TURSO_AUTH_TOKEN',
        };

        // 1re exécution : applique add-mission-report-crew.ts
        const first = await run('npx', ['tsx', RUNNER, CREW_MIGRATION], { env });
        expect(first.stdout).toContain('enregistrée');
        const tbl = await db.execute(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'mission_report_vehicles'`);
        expect(tbl.rows).toHaveLength(1);
        const journal = await db.execute(`SELECT name, sha256 FROM "_ob_migrations"`);
        expect(journal.rows).toHaveLength(1);

        // 2e exécution : déjà appliquée → ignorée
        const second = await run('npx', ['tsx', RUNNER, CREW_MIGRATION], { env });
        expect(second.stdout).toContain('déjà appliquée');

        // Migration temporaire modifiée après application → échec sur sha256 différent
        const tmpMig = path.join(dir, 'mig-temp.ts');
        writeFileSync(tmpMig, `console.log('ok v1');\n`);
        await run('npx', ['tsx', RUNNER, tmpMig], { env });
        writeFileSync(tmpMig, `console.log('ok v2');\n`);
        await expect(run('npx', ['tsx', RUNNER, tmpMig], { env })).rejects.toThrow();
    }, 60_000);
});
