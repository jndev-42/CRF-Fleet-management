// @vitest-environment node
/**
 * Test d'intégration — scripts/sync-vehicle-fleet-metadata.ts sur une base SQLite d'avant
 * la v5.68.0 (sans les nouvelles colonnes Vehicle). Exécute le vrai script (`npx tsx`) sur un
 * classeur fictif généré avec exceljs (un onglet « Véhicules » entouré d'onglets « annuaire »
 * dont aucune donnée ne doit apparaître dans la sortie ni dans le journal).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { createClient, type Client } from '@libsql/client';

const run = promisify(execFile);
const SCRIPT = path.resolve(__dirname, '../../../scripts/sync-vehicle-fleet-metadata.ts');
/** Jour figé : les cas CT (passage rétrocalculé passé ou futur) ne dépendent pas de la date réelle. */
const TODAY = '2026-12-01';
const SECRET = 'Jeanne Bénévole 06 12 34 56 78';

const HEADERS = [
    'DT 75 / UL', 'Immat', 'Indicatif', 'Opérationnel Mécanique', 'Raison Indispo', 'Prochain Controle Technique',
    'Prochain Controle Pollution', 'Marque', 'Modèle', 'Type', 'Date de MEC', 'Nom Syntéthique', 'Carte Grise',
    '# de Place', 'Commentaires', 'Lieu de Stationnement', 'Instructions pour récuperer le véhicule (lien vers google docs)',
    'Assurance', 'N° Serie BAUS', 'VIN',
];

type Row = Partial<Record<(typeof HEADERS)[number], string | number | Date>>;

const d = (s: string) => new Date(`${s}T00:00:00Z`);

const ROWS: Row[] = [
    { 'DT 75 / UL': 'NAT', Immat: 'GR-319-XF', Type: 'VL' },
    { 'DT 75 / UL': 'DT75', Immat: 'DC-466-QV', Indicatif: 'Ancien VPSP 3/10', 'Opérationnel Mécanique': 'Sorti du parc auto', Type: 'VPSP' },
    { 'DT 75 / UL': 'DT75', Immat: 'FV-107-FA', Indicatif: 'VPSP 753', 'Opérationnel Mécanique': 'Oui', 'Prochain Controle Technique': d('2027-10-21'), Marque: 'PEUGEOT', 'Modèle': 'Boxer', Type: 'VPSP', 'Date de MEC': d('2020-11-19'), '# de Place': 5, Commentaires: 'Affecté au 15eme', 'Lieu de Stationnement': 'Garage Paris 15', 'Nom Syntéthique': SECRET, Assurance: 'Tous Risque', 'N° Serie BAUS': 'P03124-13', VIN: 'VF3YCCNFB12N79181' },
    { 'DT 75 / UL': 'DT75', Immat: 'GX-236-BL', Indicatif: 'VPSP 754', 'Prochain Controle Technique': d('2027-05-28'), Marque: 'PEUGEOT', 'Modèle': 'Boxer', Type: 'VPSP', 'Date de MEC': d('2024-05-23'), '# de Place': 5, Commentaires: 'Affecté au 7eme', Assurance: 'Tous Risque', 'N° Serie BAUS': 'P03884-01' },
    { 'DT 75 / UL': 'DT75', Immat: 'GP-413-FC', Indicatif: 'VL 753', 'Prochain Controle Technique': d('2027-05-31'), Marque: 'PEUGEOT', 'Modèle': 'E 2008', Type: 'VL', 'Date de MEC': d('2023-05-31'), '# de Place': 5, Assurance: 'Tous Risque', VIN: 'VR3UKZKXZPJ6S9944' },
    { 'DT 75 / UL': 'DT75', Immat: 'CP-434-XA', Indicatif: 'Remorque-1', Marque: 'SUN WAY', Type: 'Remorque', 'Date de MEC': d('2013-01-16'), '# de Place': 0, Assurance: 'Tous Risque' },
    { 'DT 75 / UL': 'DT75', Immat: 'CX-313-AR', Indicatif: 'LOG 751', 'Prochain Controle Technique': d('2027-11-24'), 'Prochain Controle Pollution': d('2026-11-24'), Marque: 'RENAULT', 'Modèle': 'Master', Type: 'Utilitaire', 'Date de MEC': d('2013-07-18'), '# de Place': 3, Assurance: 'Tous Risque' },
    { 'DT 75 / UL': 'DT75', Immat: 'FH-660-FA', Indicatif: 'VL 751', 'Prochain Controle Technique': d('2027-10-06'), Marque: 'DACIA', 'Modèle': 'Duster', Type: 'VL', 'Date de MEC': d('2019-06-24'), '# de Place': 5, Assurance: 'Tous Risque' },
    { 'DT 75 / UL': 'UL 15', Immat: 'HM-954-GS', Indicatif: '75 158', 'Prochain Controle Technique': d('2027-12-22'), Marque: 'PEUGEOT', 'Modèle': 'Partner', Type: 'VL', 'Date de MEC': d('2009-04-03'), '# de Place': 5, Commentaires: 'anciennement 791-RND-75', Assurance: 'Tiers' },
    { 'DT 75 / UL': 'UL 08', Immat: 'EG-488-GF', Indicatif: '75 088', 'Prochain Controle Technique': d('2030-01-16'), Marque: 'RENAULT', 'Modèle': 'Mégane', Type: 'VL', 'Date de MEC': d('2016-10-25'), '# de Place': 5, Assurance: 'Tous Risque' },
    { 'DT 75 / UL': 'UL 16', Immat: 'FS-871-LG', Indicatif: '75 16 VTA', 'Prochain Controle Technique': d('2028-09-06'), 'Prochain Controle Pollution': d('2027-09-06'), Marque: 'PEUGEOT', 'Modèle': 'Boxer', Type: 'VL', 'Date de MEC': d('2020-09-03'), '# de Place': 7, Assurance: 'Tous Risque' },
    { 'DT 75 / UL': 'UL 16', Immat: 'HK-151-YX', Indicatif: '75 168', 'Prochain Controle Technique': d('2030-07-26'), Marque: 'PEUGEOT', 'Modèle': 'Rifter', Type: 'VL', 'Date de MEC': d('2026-05-28'), '# de Place': 5, Assurance: 'Tous Risque' },
];

async function buildWorkbook(file: string): Promise<void> {
    const wb = new ExcelJS.Workbook();
    const annuaire = wb.addWorksheet('Annuaire DT');
    annuaire.addRow(['Nom', 'Téléphone']);
    annuaire.addRow([SECRET, '0612345678']);
    const ws = wb.addWorksheet('Véhicules');
    ws.getCell('B2').value = 'Inventaire des véhicules';
    ws.getRow(4).values = [null, ...HEADERS];
    ROWS.forEach((r, i) => {
        ws.getRow(5 + i).values = [null, ...HEADERS.map(h => r[h] ?? null)];
    });
    const benevoles = wb.addWorksheet('Bénévoles');
    benevoles.addRow([SECRET]);
    await wb.xlsx.writeFile(file);
}

async function createSchema(db: Client, withBacking: boolean): Promise<void> {
    await db.execute(`CREATE TABLE "DirectionTerritoriale" (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, createdAt TEXT NOT NULL)`);
    await db.execute(`CREATE TABLE "UniteLocale" (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, dtId TEXT, isDtStructure INTEGER NOT NULL DEFAULT 0)`);
    // Vehicle d'avant la v5.68.0 : aucune des colonnes des stories 1–4.
    await db.execute(`CREATE TABLE "Vehicle" (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT, plate TEXT, status TEXT NOT NULL DEFAULT 'AVAILABLE', parkingSpot TEXT, fuelLevel INTEGER DEFAULT 100, mileage INTEGER DEFAULT 0, hasDSA INTEGER DEFAULT 0, desinfTracking INTEGER DEFAULT 0, notes TEXT, vin TEXT, fuelType TEXT DEFAULT 'Essence', transmission TEXT, firstRegistrationDate TEXT, ulId TEXT, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await db.execute(`CREATE TABLE "VehicleMaintenanceRecord" (id TEXT PRIMARY KEY, vehicleId TEXT NOT NULL, date TEXT NOT NULL, type TEXT NOT NULL, mileage INTEGER, createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
    await db.execute(`CREATE TABLE "InvLocation" (id TEXT PRIMARY KEY, type TEXT NOT NULL, name TEXT NOT NULL, vehicleId TEXT)`);
    await db.execute(`INSERT INTO "DirectionTerritoriale" VALUES ('dt-dt-75', 'DT 75', 'dt-75', 'x')`);
    await db.execute(`INSERT INTO "UniteLocale" (id, name, slug, dtId) VALUES ('ul-paris-15', 'Paris 15', 'paris-15', 'dt-dt-75'), ('ul-paris-7', 'Paris 7', 'paris-7', 'dt-dt-75'), ('ul-paris-16', 'Paris 16', 'paris-16', 'dt-dt-75'), ('ul-paris-8', 'Paris 8', 'paris-8', 'dt-dt-75')`);
    if (withBacking) {
        await db.execute(`INSERT INTO "UniteLocale" (id, name, slug, dtId, isDtStructure) VALUES ('ul-dt-dt-75', 'DT 75 (DT)', 'dt-dt-75', 'dt-dt-75', 1)`);
    }
    await db.execute(`INSERT INTO "Vehicle" (id, name, type, plate, parkingSpot, notes, ulId) VALUES
        ('v-753', 'VPSP3', 'vpsp', 'fv107fa', '', 'A', 'ul-dt-dt-75'),
        ('v-158', '75 158 ancien', 'VL', '791-RND-75', 'Rue de Vaugirard', NULL, 'ul-paris-15'),
        ('v-088', '75 088', 'VL', 'EG-488-GF', NULL, NULL, 'ul-paris-8'),
        ('v-751', 'VL 751', 'VL', 'FH-660-FA', NULL, NULL, 'ul-dt-dt-75'),
        ('v-amb', 'Ambulance', 'VPSP (Ambulance)', 'AA-000-AA', NULL, NULL, 'ul-paris-16')`);
    await db.execute(`INSERT INTO "InvLocation" VALUES ('loc-753', 'VEHICLE', 'VPSP3', 'v-753')`);
    // Données Martine plus récentes : CT du 2026-06-01 sur VL 751 (Excel → passage 2025-10-06).
    await db.execute(`INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type) VALUES ('rec-751', 'v-751', '2026-06-01', 'CT')`);
}

async function snapshot(db: Client): Promise<string[]> {
    const out: string[] = [];
    const schema = await db.execute(`SELECT type, name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name`);
    out.push(...schema.rows.map(r => `${String(r.type)}:${String(r.name)}:${String(r.sql)}`));
    for (const table of ['Vehicle', 'VehicleMaintenanceRecord', 'InvLocation', 'UniteLocale']) {
        const rows = await db.execute(`SELECT * FROM "${table}" ORDER BY id`);
        out.push(...rows.rows.map(r => `${table}|${JSON.stringify(r)}`));
    }
    return out;
}

let dir: string;
let xlsx: string;
let journalDir: string;
let dbUrl: string;
let db: Client;

async function sync(url: string, ...flags: string[]): Promise<string> {
    const { stdout } = await run('npx', ['tsx', SCRIPT, '--env', path.join(dir, 'none.env'), '--file', xlsx, ...flags], {
        env: { ...process.env, TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: '', SYNC_JOURNAL_DIR: journalDir, SYNC_TODAY: TODAY },
    });
    return stdout;
}

async function vehicle(plate: string) {
    const res = await db.execute({ sql: `SELECT * FROM "Vehicle" WHERE plate = ?`, args: [plate] });
    return res.rows[0];
}

beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), 'fleet-sync-'));
    xlsx = path.join(dir, 'Annuaire_DT_UL.xlsx');
    journalDir = path.join(dir, 'out');
    dbUrl = `file:${path.join(dir, 'sync.db')}`;
    await buildWorkbook(xlsx);
    db = createClient({ url: dbUrl });
    await createSchema(db, true);
});

afterAll(() => {
    db.close();
    rmSync(dir, { recursive: true, force: true });
});

describe('scripts/sync-vehicle-fleet-metadata.ts', () => {
    it('dry-run : affiche le plan sans écrire et sans aucune donnée des autres onglets', async () => {
        const before = await snapshot(db);
        const out = await sync(dbUrl);
        expect(out).toContain('dry-run');
        expect(out).toContain('Colonnes Vehicle à ajouter : 9');
        expect(out).toContain('VPSP3 → VPSP 753');
        expect(out).toContain('Martine 2028-06-01 conservée, Excel 2027-10-06 ignorée');
        expect(out).not.toContain('Jeanne');
        expect(await snapshot(db)).toEqual(before);
    }, 60_000);

    it('--apply : met à jour, crée les véhicules DT75, pré-attribue et amorce les contrôles', async () => {
        const out = await sync(dbUrl, '--apply');
        expect(out).toContain('appliquées et confirmées');
        expect(out).not.toContain('Jeanne');

        const cols = await db.execute(`PRAGMA table_info("Vehicle")`);
        expect(cols.rows.map(r => r.name)).toEqual(expect.arrayContaining(['brand', 'bausSerialNumber', 'pollutionTracking', 'assignedUlId']));
        const idx = await db.execute(`SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = 'idx_Vehicle_assignedUlId'`);
        expect(idx.rows).toHaveLength(1);

        // Véhicule apparié : renommé, emplacement d'inventaire suivi, notes complétées, parking rempli.
        const v753 = await vehicle('fv107fa');
        expect(v753.name).toBe('VPSP 753');
        expect(v753.type).toBe('VPSP');
        expect(v753.notes).toBe('A\n\nAffecté au 15eme');
        expect(v753.parkingSpot).toBe('Garage Paris 15');
        expect(v753.bausSerialNumber).toBe('P03124-13');
        expect(v753.insurance).toBe('Tous risques');
        expect(v753.assignedUlId).toBe('ul-paris-15');
        const loc = await db.execute(`SELECT name FROM "InvLocation" WHERE id = 'loc-753'`);
        expect(loc.rows[0].name).toBe('VPSP 753');

        // Alias SIV : plaque actualisée, stationnement non vide conservé.
        const v158 = await vehicle('HM-954-GS');
        expect(v158.id).toBe('v-158');
        expect(v158.name).toBe('75 158');
        expect(v158.parkingSpot).toBe('Rue de Vaugirard');

        // Créations DT75 (UL d'appui) avec défauts.
        const v754 = await vehicle('GX-236-BL');
        expect(v754.ulId).toBe('ul-dt-dt-75');
        expect(v754.assignedUlId).toBe('ul-paris-7');
        expect(Number(v754.pollutionTracking)).toBe(1);
        expect(Number(v754.mileage)).toBe(0);
        expect(Number(v754.fuelLevel)).toBe(100);
        const vl753 = await vehicle('GP-413-FC');
        expect(vl753.fuelType).toBe('Électrique');
        expect(vl753.vin).toBe('VR3UKZKXZPJ6S9944');
        const trailer = await vehicle('CP-434-XA');
        expect(trailer.fuelType).toBe('Non applicable');
        expect(Number(trailer.seats)).toBe(0);
        expect(Number(trailer.pollutionTracking)).toBe(0);
        const log = await vehicle('CX-313-AR');
        expect(Number(log.pollutionTracking)).toBe(1);
        expect(log.nextPollutionDateOverride).toBeNull();
        const logCt = await db.execute({ sql: `SELECT date, type FROM "VehicleMaintenanceRecord" WHERE vehicleId = ?`, args: [log.id] });
        expect(logCt.rows.map(r => [r.date, r.type])).toEqual([['2025-11-24', 'CT']]);

        // Exclusions et UL non importées.
        expect(await vehicle('GR-319-XF')).toBeUndefined();
        expect(await vehicle('DC-466-QV')).toBeUndefined();
        expect(await vehicle('FS-871-LG')).toBeUndefined();

        // CT aberrant : surcharge, aucun passage futur.
        const v088 = await vehicle('EG-488-GF');
        expect(v088.nextCtDateOverride).toBe('2030-01-16');
        const recs088 = await db.execute(`SELECT 1 FROM "VehicleMaintenanceRecord" WHERE vehicleId = 'v-088'`);
        expect(recs088.rows).toHaveLength(0);

        // Donnée Martine plus récente : rien écrit.
        const recs751 = await db.execute(`SELECT date FROM "VehicleMaintenanceRecord" WHERE vehicleId = 'v-751'`);
        expect(recs751.rows.map(r => r.date)).toEqual(['2026-06-01']);

        // Type hors liste en base : signalé, pas deviné.
        expect(out).toContain('« VPSP (Ambulance) » hors liste');
        expect((await vehicle('AA-000-AA')).type).toBe('VPSP (Ambulance)');

        const journals = readdirSync(journalDir);
        expect(journals).toHaveLength(1);
        const journal = readFileSync(path.join(journalDir, journals[0]), 'utf8');
        expect(journal).toContain('migration:dt75-inventory');
        expect(journal).not.toContain('Jeanne');
    }, 60_000);

    it('second --apply : aucune écriture, base inchangée', async () => {
        const before = await snapshot(db);
        const out = await sync(dbUrl, '--apply');
        expect(out).toContain('Rien à faire');
        expect(await snapshot(db)).toEqual(before);
    }, 60_000);

    it('--import-ul "UL 16" importe les véhicules manquants de cette UL', async () => {
        await sync(dbUrl, '--apply', '--import-ul', 'UL 16');
        const vta = await vehicle('FS-871-LG');
        expect(vta.ulId).toBe('ul-paris-16');
        // VL avec une date pollution : suivi forcé, égal au calcul (dernier CT + 1 an).
        expect(Number(vta.pollutionTracking)).toBe(1);
        expect(vta.nextPollutionDateOverride).toBeNull();
        // Véhicule neuf : pas de passage fictif, surcharge si la date Excel diffère du calcul.
        const v168 = await vehicle('HK-151-YX');
        expect(v168.nextCtDateOverride).toBe('2030-07-26');
        const recs = await db.execute({ sql: `SELECT 1 FROM "VehicleMaintenanceRecord" WHERE vehicleId = ?`, args: [v168.id] });
        expect(recs.rows).toHaveLength(0);
        const again = await sync(dbUrl, '--apply', '--import-ul', 'UL 16');
        expect(again).toContain('Rien à faire');
    }, 60_000);
});

describe("scripts/sync-vehicle-fleet-metadata.ts — UL d'appui absente", () => {
    it('arrêt explicite renvoyant vers add-dt-backing-ul.ts, base inchangée', async () => {
        const url2 = `file:${path.join(dir, 'no-backing.db')}`;
        const db2 = createClient({ url: url2 });
        try {
            await createSchema(db2, false);
            const before = await snapshot(db2);
            const fail = await run('npx', ['tsx', SCRIPT, '--env', path.join(dir, 'none.env'), '--file', xlsx, '--apply'], {
                env: { ...process.env, TURSO_DATABASE_URL: url2, TURSO_AUTH_TOKEN: '', SYNC_TODAY: TODAY },
            }).then(() => null, (e: { stderr: string; code: number }) => e);
            expect(fail).not.toBeNull();
            expect(fail!.code).not.toBe(0);
            expect(fail!.stderr).toContain('add-dt-backing-ul.ts');
            expect(await snapshot(db2)).toEqual(before);
        } finally {
            db2.close();
        }
    }, 60_000);
});
