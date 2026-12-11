/**
 * Test d'intégration — scripts/add-dt-structure.ts sur une base antérieure à la v5.63.0
 * (UniteLocale.dtCode en texte libre, sans table de DT). Exécute le vrai script (`npx tsx`).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';

const run = promisify(execFile);
const SCRIPT = path.resolve(__dirname, '../../../scripts/add-dt-structure.ts');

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
    const rows = await db.execute(`SELECT id, dtCode FROM "UniteLocale" ORDER BY id`);
    return [...res.rows.map(r => `${String(r.type)}:${String(r.name)}:${String(r.sql)}`), ...rows.rows.map(r => `${String(r.id)}=${String(r.dtCode)}`)];
}

beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'dt-structure-mig-'));
    dbUrl = `file:${path.join(dir, 'mig.db')}`;
    db = createClient({ url: dbUrl });
    await db.execute(`CREATE TABLE "UniteLocale" (id TEXT PRIMARY KEY, name TEXT NOT NULL, dtCode TEXT)`);
    for (const [id, code] of [['ul-1', 'DT 75'], ['ul-2', '  DT  75 '], ['ul-3', 'DT 92'], ['ul-4', null], ['ul-5', '   ']] as const) {
        await db.execute({ sql: `INSERT INTO "UniteLocale" (id, name, dtCode) VALUES (?, ?, ?)`, args: [id, `UL ${id}`, code] });
    }
});

afterAll(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
});

describe('scripts/add-dt-structure.ts', () => {
    it('dry-run : annonce le plan et n\'écrit rien', async () => {
        const before = await snapshot();
        const out = await migrate();
        expect(out).toContain('dry-run');
        expect(out).toContain('DT à créer : 2');
        expect(out).toContain('UL à rattacher : 3');
        expect(await snapshot()).toEqual(before);
    }, 60_000);

    it('--apply : 2 DT, 3 UL rattachées (trim), les autres sans DT, dtCode conservée', async () => {
        const out = await migrate('--apply');
        expect(out).toContain('appliqués et confirmés');

        const dts = await db.execute(`SELECT id, name, slug FROM "DirectionTerritoriale" ORDER BY name`);
        expect(dts.rows.map(r => [r.id, r.name, r.slug])).toEqual([
            ['dt-dt-75', 'DT 75', 'dt-75'],
            ['dt-dt-92', 'DT 92', 'dt-92'],
        ]);
        const uls = await db.execute(`SELECT id, dtId, dtCode FROM "UniteLocale" ORDER BY id`);
        expect(uls.rows.map(r => r.dtId)).toEqual(['dt-dt-75', 'dt-dt-75', 'dt-dt-92', null, null]);
        // Le texte libre n'est ni supprimé ni modifié.
        expect(uls.rows[1].dtCode).toBe('  DT  75 ');
    }, 60_000);

    it('second --apply : rien à faire, base inchangée', async () => {
        const before = await snapshot();
        const out = await migrate('--apply');
        expect(out).toContain('Rien à faire');
        expect(await snapshot()).toEqual(before);
    }, 60_000);

    it('relancée plus tard : une UL détachée volontairement le reste (dtCode périmé ignoré)', async () => {
        await db.execute(`UPDATE "UniteLocale" SET dtId = NULL WHERE id = 'ul-3'`);
        await db.execute({ sql: `INSERT INTO "UniteLocale" (id, name, dtCode) VALUES ('ul-6', 'UL 6', 'DT 92')`, args: [] });
        const before = await snapshot();
        const out = await migrate('--apply');
        expect(out).toContain('Rien à faire');
        expect(await snapshot()).toEqual(before);
        const uls = await db.execute(`SELECT id, dtId FROM "UniteLocale" WHERE id IN ('ul-3','ul-6') ORDER BY id`);
        expect(uls.rows.map(r => r.dtId)).toEqual([null, null]);
    }, 60_000);

    it('signale les codes ignorés (slug vide) et fusionnés (même slug), en dry-run', async () => {
        const dir2 = mkdtempSync(path.join(tmpdir(), 'dt-structure-mig2-'));
        const url2 = `file:${path.join(dir2, 'mig.db')}`;
        const db2 = createClient({ url: url2 });
        try {
            await db2.execute(`CREATE TABLE "UniteLocale" (id TEXT PRIMARY KEY, name TEXT NOT NULL, dtCode TEXT)`);
            for (const [id, code] of [['a', 'DT Île'], ['b', 'dt ile'], ['c', '!!!']] as const) {
                await db2.execute({ sql: `INSERT INTO "UniteLocale" (id, name, dtCode) VALUES (?, ?, ?)`, args: [id, `UL ${id}`, code] });
            }
            const { stdout } = await run('npx', ['tsx', SCRIPT], { env: { ...process.env, TURSO_DATABASE_URL: url2, TURSO_AUTH_TOKEN: '' } });
            expect(stdout).toContain('IGNORÉ (slug vide) : « !!! » sur UL c');
            expect(stdout).toContain('FUSIONNÉS sous « dt-ile »');
            expect(stdout).toContain('DT à créer : 1');
        } finally {
            db2.close();
            rmSync(dir2, { recursive: true, force: true });
        }
    }, 60_000);
});
