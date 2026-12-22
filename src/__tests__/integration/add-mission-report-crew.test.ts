/**
 * Test d'intégration — scripts/add-mission-report-crew.ts.
 *
 * Exécute le vrai script (`npx tsx`) sur une base SQLite temporaire contenant
 * `mission_reports` avec des valeurs historiques `vehicle_id` / `driver_id`,
 * vérifie dry-run, `--apply` (création des 2 tables, 3 index et backfill),
 * puis l'idempotence d'une seconde exécution.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createClient, type Client } from '@libsql/client';

const run = promisify(execFile);
const SCRIPT = path.resolve(__dirname, '../../../scripts/add-mission-report-crew.ts');

let dir: string;
let dbUrl: string;
let db: Client;

async function migrate(...flags: string[]): Promise<string> {
    const { stdout } = await run('npx', ['tsx', SCRIPT, ...flags], {
        env: { ...process.env, TURSO_DATABASE_URL: dbUrl, TURSO_AUTH_TOKEN: '' },
    });
    return stdout;
}

async function snapshot() {
    const objects = await db.execute(`SELECT type, name FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name`);
    return {
        objects: objects.rows.map(r => [r.type, r.name]),
    };
}

beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'mission-crew-mig-'));
    dbUrl = `file:${path.join(dir, 'mig.db')}`;
    db = createClient({ url: dbUrl });
    await db.executeMultiple(`
        CREATE TABLE "User" (id TEXT PRIMARY KEY, email TEXT, name TEXT);
        CREATE TABLE "mission_reports" (
            id TEXT PRIMARY KEY,
            mission_name TEXT,
            vehicle_id TEXT,
            driver_id TEXT
        );
        INSERT INTO "User" (id, email, name) VALUES ('u1', 'u1@test.com', 'Alice');
        INSERT INTO "mission_reports" (id, mission_name, vehicle_id, driver_id) VALUES
            ('r1', 'Avec équipage', 'v1', 'u1'),
            ('r2', 'Sans équipage', NULL, NULL),
            ('r3', 'Externe seul', 'EXTERNAL_VL', '   ');
    `);
});

afterAll(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
});

describe('scripts/add-mission-report-crew.ts', () => {
    it('dry-run, --apply (tables, index, backfill) puis seconde exécution idempotente', async () => {
        const before = await snapshot();

        // Dry-run : aucune écriture
        const dry = await migrate();
        expect(dry).toContain('aucune écriture');
        expect(dry).toContain('mission_report_vehicles');
        expect(dry).toContain('mission_report_drivers');
        expect(await snapshot()).toEqual(before);

        // --apply : création des tables, index et backfill
        const applied = await migrate('--apply');
        expect(applied).toContain('confirmés');
        const after = await snapshot();
        expect(after.objects).toContainEqual(['table', 'mission_report_vehicles']);
        expect(after.objects).toContainEqual(['table', 'mission_report_drivers']);
        expect(after.objects).toContainEqual(['index', 'mission_report_vehicles_report_id_idx']);
        expect(after.objects).toContainEqual(['index', 'mission_report_drivers_report_id_idx']);
        expect(after.objects).toContainEqual(['index', 'mission_report_drivers_driver_id_idx']);

        // Backfill exact (r1 + r3 pour véhicules ; r1 seul pour chauffeurs)
        const vRows = await db.execute(`SELECT report_id, vehicle_id, position FROM "mission_report_vehicles" ORDER BY report_id`);
        expect(vRows.rows.map(r => [r.report_id, r.vehicle_id, Number(r.position)])).toEqual([
            ['r1', 'v1', 0],
            ['r3', 'EXTERNAL_VL', 0],
        ]);
        const dRows = await db.execute(`SELECT report_id, driver_id, position FROM "mission_report_drivers" ORDER BY report_id`);
        expect(dRows.rows.map(r => [r.report_id, r.driver_id, Number(r.position)])).toEqual([
            ['r1', 'u1', 0],
        ]);

        // Seconde exécution : rien à faire
        const again = await migrate('--apply');
        expect(again).toContain('Rien à faire');
    }, 60_000);
});
