/**
 * Test d'intégration — scripts/add-vehicle-test.ts.
 * Exécute le vrai script (`npx tsx`) sur une base SQLite temporaire (`file:`).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';

const run = promisify(execFile);
const REPO_ROOT = path.resolve(__dirname, '../../..');
const SCRIPT = path.resolve(REPO_ROOT, 'scripts/add-vehicle-test.ts');

let dir: string;
let dbUrl: string;
let db: Client;

async function migrate(scriptPath: string, ...flags: string[]): Promise<string> {
    const { stdout } = await run('npx', ['--no-install', 'tsx', scriptPath, ...flags], {
        cwd: REPO_ROOT,
        env: { ...process.env, OB_NO_DOTENV: '1', TURSO_DATABASE_URL: dbUrl, TURSO_AUTH_TOKEN: '' },
    });
    return stdout;
}

async function snapshot(client: Client): Promise<string[]> {
    const res = await client.execute(
        `SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name`
    );
    return res.rows.map(r => `${String(r.type)}:${String(r.name)}:${String(r.sql)}`);
}

async function columns(client: Client, table: string): Promise<string[]> {
    return (await client.execute(`PRAGMA table_info("${table}")`)).rows.map(r => String(r.name));
}

beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'vehicle-test-mig-'));
    dbUrl = `file:${path.join(dir, 'mig.db')}`;
    db = createClient({ url: dbUrl });
    await db.execute(`CREATE TABLE "Vehicle" (id TEXT PRIMARY KEY, name TEXT NOT NULL, plate TEXT NOT NULL)`);
    await db.execute({
        sql: `INSERT INTO "Vehicle" (id, name, plate) VALUES (?, ?, ?)`,
        args: ['v-old', 'VL OLD', 'AA-000-AA'],
    });
});

afterAll(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
});

describe('scripts/add-vehicle-test.ts (CLI)', () => {
    it("dry-run : n'écrit rien", async () => {
        const before = await snapshot(db);
        const out = await migrate('scripts/add-vehicle-test.ts');
        expect(out).toContain('dry-run');
        expect(out).toContain('Relancer avec --apply');
        expect(await snapshot(db)).toEqual(before);
    }, 60_000);

    it('--apply : ajoute la colonne, préserve les véhicules existants avec test = NULL', async () => {
        const out = await migrate('scripts/add-vehicle-test.ts', '--apply');
        expect(out).toContain('Colonne test confirmée');
        expect(await columns(db, 'Vehicle')).toContain('test');
        const row = await db.execute(`SELECT id, name, test FROM "Vehicle" WHERE id = 'v-old'`);
        expect(row.rows[0]).toMatchObject({ id: 'v-old', name: 'VL OLD', test: null });
    }, 60_000);

    it('second --apply : rien à faire', async () => {
        const before = await snapshot(db);
        const out = await migrate('scripts/add-vehicle-test.ts', '--apply');
        expect(out).toContain('Rien à faire');
        expect(await snapshot(db)).toEqual(before);
    }, 60_000);

    it('fonctionne via lien symbolique (garde isDirectRun)', async () => {
        const linkPath = path.join(dir, 'add-vehicle-test-link.ts');
        symlinkSync(SCRIPT, linkPath);
        const symDbUrl = `file:${path.join(dir, 'sym.db')}`;
        const symDb = createClient({ url: symDbUrl });
        try {
            await symDb.execute(`CREATE TABLE "Vehicle" (id TEXT PRIMARY KEY, name TEXT NOT NULL, plate TEXT NOT NULL)`);
            const { stdout } = await run('npx', ['--no-install', 'tsx', linkPath, '--apply'], {
                cwd: REPO_ROOT,
                env: { ...process.env, OB_NO_DOTENV: '1', TURSO_DATABASE_URL: symDbUrl, TURSO_AUTH_TOKEN: '' },
            });
            expect(stdout).toContain('Colonne test confirmée');
            expect(await columns(symDb, 'Vehicle')).toContain('test');
        } finally {
            symDb.close();
        }
    }, 60_000);

    it('échoue si TURSO_DATABASE_URL est absente', async () => {
        const env: NodeJS.ProcessEnv = { ...process.env, OB_NO_DOTENV: '1' };
        delete env.TURSO_DATABASE_URL;
        await expect(
            run('npx', ['--no-install', 'tsx', SCRIPT, '--apply'], { cwd: REPO_ROOT, env })
        ).rejects.toThrow(/TURSO_DATABASE_URL manquante/);
    }, 60_000);

    it('échoue si la table "Vehicle" est absente', async () => {
        const emptyDbUrl = `file:${path.join(dir, 'empty.db')}`;
        const emptyDb = createClient({ url: emptyDbUrl });
        emptyDb.close();
        await expect(
            run('npx', ['--no-install', 'tsx', SCRIPT], {
                cwd: REPO_ROOT,
                env: { ...process.env, OB_NO_DOTENV: '1', TURSO_DATABASE_URL: emptyDbUrl, TURSO_AUTH_TOKEN: '' },
            })
        ).rejects.toThrow(/Table "Vehicle" introuvable/);
    }, 60_000);
});
