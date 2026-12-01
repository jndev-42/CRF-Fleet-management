/**
 * Test d'intégration — scripts/add-dt-backing-ul.ts sur une base migrée en v5.61.0
 * (DT et UL rattachées, sans UL d'appui). Exécute le vrai script (`npx tsx`).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';

const run = promisify(execFile);
const SCRIPT = path.resolve(__dirname, '../../../scripts/add-dt-backing-ul.ts');

let dir: string;
let dbUrl: string;
let db: Client;

async function migrate(...flags: string[]): Promise<string> {
    const { stdout } = await run('npx', ['tsx', SCRIPT, ...flags], {
        env: { ...process.env, TURSO_DATABASE_URL: dbUrl, TURSO_AUTH_TOKEN: '' },
    });
    return stdout;
}

async function snapshot(): Promise<string[]> {
    const res = await db.execute(`SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name`);
    const rows = await db.execute(`SELECT id, name, slug FROM "UniteLocale" ORDER BY id`);
    return [...res.rows.map(r => `${String(r.type)}:${String(r.name)}:${String(r.sql)}`), ...rows.rows.map(r => `${String(r.id)}|${String(r.name)}|${String(r.slug)}`)];
}

beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'dt-backing-mig-'));
    dbUrl = `file:${path.join(dir, 'mig.db')}`;
    db = createClient({ url: dbUrl });
    await db.execute(`CREATE TABLE "DirectionTerritoriale" (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, createdAt TEXT NOT NULL)`);
    await db.execute(`CREATE TABLE "UniteLocale" (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, dtId TEXT)`);
    await db.execute(`INSERT INTO "DirectionTerritoriale" VALUES ('dt-dt-75', 'DT 75', 'dt-75', 'x'), ('dt-dt-92', 'DT 92', 'dt-92', 'x')`);
    // Une vraie UL occupe déjà le slug que prendrait l'UL d'appui de la DT 92.
    await db.execute(`INSERT INTO "UniteLocale" VALUES ('ul-1', 'UL 1', 'ul-1', 'dt-dt-75'), ('ul-2', 'UL 2', 'dt-dt-92', 'dt-dt-92')`);
});

afterAll(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
});

describe('scripts/add-dt-backing-ul.ts', () => {
    it('dry-run : annonce le plan et n\'écrit rien', async () => {
        const before = await snapshot();
        const out = await migrate();
        expect(out).toContain('dry-run');
        expect(out).toContain('UL d\'appui à créer : 2');
        expect(await snapshot()).toEqual(before);
    }, 60_000);

    it('--apply : une UL d\'appui cachée par DT, slug rendu unique', async () => {
        const out = await migrate('--apply');
        expect(out).toContain('appliquées et confirmées');
        const res = await db.execute(`SELECT id, name, slug, dtId, isDtStructure FROM "UniteLocale" WHERE isDtStructure = 1 ORDER BY id`);
        expect(res.rows.map(r => [r.id, r.name, r.slug, r.dtId])).toEqual([
            ['ul-dt-dt-75', 'DT 75 (DT)', 'dt-dt-75', 'dt-dt-75'],
            ['ul-dt-dt-92', 'DT 92 (DT)', 'dt-dt-92-2', 'dt-dt-92'],
        ]);
        const real = await db.execute(`SELECT isDtStructure FROM "UniteLocale" WHERE id IN ('ul-1','ul-2')`);
        expect(real.rows.every(r => Number(r.isDtStructure) === 0)).toBe(true);
    }, 60_000);

    it('second --apply : rien à faire, base inchangée', async () => {
        const before = await snapshot();
        const out = await migrate('--apply');
        expect(out).toContain('Rien à faire');
        expect(await snapshot()).toEqual(before);
    }, 60_000);

    it('une nouvelle DT reçoit son UL d\'appui à la relance', async () => {
        await db.execute(`INSERT INTO "DirectionTerritoriale" VALUES ('dt-dt-13', 'DT 13', 'dt-13', 'x')`);
        await migrate('--apply');
        const res = await db.execute(`SELECT id FROM "UniteLocale" WHERE dtId = 'dt-dt-13' AND isDtStructure = 1`);
        expect(res.rows).toHaveLength(1);
    }, 60_000);
});

describe("scripts/add-dt-backing-ul.ts — conflit d'identifiant", () => {
    it("une vraie UL d'id `ul-dt-dt-75` n'est jamais prise pour l'UL d'appui : abandon explicite, base inchangée", async () => {
        const dir2 = mkdtempSync(path.join(tmpdir(), 'dt-backing-conflict-'));
        const url2 = `file:${path.join(dir2, 'mig.db')}`;
        const db2 = createClient({ url: url2 });
        try {
            await db2.execute(`CREATE TABLE "DirectionTerritoriale" (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, createdAt TEXT NOT NULL)`);
            await db2.execute(`CREATE TABLE "UniteLocale" (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, dtId TEXT)`);
            await db2.execute(`INSERT INTO "DirectionTerritoriale" VALUES ('dt-dt-75', 'DT 75', 'dt-75', 'x')`);
            // POST /api/ul historique : id = `ul-${slug}` avec slug `dt-dt-75`.
            await db2.execute(`INSERT INTO "UniteLocale" VALUES ('ul-dt-dt-75', 'Vraie UL', 'dt-dt-75', 'dt-dt-75')`);
            const fail = await run('npx', ['tsx', SCRIPT, '--apply'], { env: { ...process.env, TURSO_DATABASE_URL: url2, TURSO_AUTH_TOKEN: '' } }).then(() => null, (e: { stderr: string }) => e);
            expect(fail).not.toBeNull();
            expect(fail!.stderr).toContain('CONFLIT');
            expect(fail!.stderr).toContain('Vraie UL');
            const cols = await db2.execute(`PRAGMA table_info("UniteLocale")`);
            expect(cols.rows.some(r => r.name === 'isDtStructure')).toBe(false);
        } finally {
            db2.close();
            rmSync(dir2, { recursive: true, force: true });
        }
    }, 60_000);
});
