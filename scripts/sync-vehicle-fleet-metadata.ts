/**
 * Migration production — métadonnées enrichies des véhicules et synchronisation de
 * l'inventaire Excel DT75 (v5.68.0, SPEC-vehicle-fleet-metadata CAP-7) :
 *   1. schéma : colonnes Vehicle des stories 1–4 (brand, model, seats, insurance,
 *      bausSerialNumber, pollutionTracking, nextCtDateOverride, nextPollutionDateOverride,
 *      assignedUlId) par ALTER TABLE après PRAGMA table_info, index idx_Vehicle_assignedUlId ;
 *   2. lecture du SEUL onglet « Véhicules » du classeur (les autres onglets — annuaire,
 *      bénévoles — ne sont ni lus, ni affichés, ni journalisés) ;
 *   3. appariement par plaque normalisée (alias SIV 791-RND-75 → HM-954-GS), mise à jour non
 *      destructive (renommage en indicatif + emplacement d'inventaire, notes complétées,
 *      stationnement seulement s'il est vide, métadonnées) ;
 *   4. création des véhicules actifs DT75 manquants (UL d'appui de la DT), et de ceux des UL
 *      demandées par --import-ul ; NAT et « Sorti du parc auto » ignorés ;
 *   5. pré-attributions VPSP 753 → Paris 15, VPSP 754 → Paris 7 (si assignedUlId est NULL) ;
 *   6. amorçage CT / contrôle pollution sans jamais écraser une donnée Martine plus récente.
 *
 * Décisions : module pur src/lib/fleetSync/dt75.ts. Écriture en une seule transaction (tout
 * ou rien), puis relecture : le plan recalculé doit être vide. Journal JSONL des écritures
 * dans scripts/out/ (origine « migration:dt75-inventory »). Idempotente : une seconde
 * exécution n'écrit rien. Prérequis : scripts/add-dt-backing-ul.ts (UL d'appui de la DT 75).
 *
 * À exécuter AVANT le déploiement de la v5.68.0 : sans les colonnes, la liste et les fiches
 * véhicule répondent 500.
 *
 * Usage :
 *   npx tsx scripts/sync-vehicle-fleet-metadata.ts --file Annuaire.xlsx                 # .env, dry-run
 *   npx tsx scripts/sync-vehicle-fleet-metadata.ts --file Annuaire.xlsx --apply
 *   npx tsx scripts/sync-vehicle-fleet-metadata.ts --env .env.production --file Annuaire.xlsx --apply
 *   npx tsx scripts/sync-vehicle-fleet-metadata.ts --file Annuaire.xlsx --import-ul "UL 07,UL 15"   # ou --import-ul all
 */
import { createClient, type InStatement } from '@libsql/client';
import dotenv from 'dotenv';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
    SYNC_ORIGIN,
    VEHICLES_SHEET_NAME,
    VEHICLE_ASSIGNED_UL_INDEX,
    VEHICLE_ASSIGNED_UL_INDEX_DDL,
    VEHICLE_SYNC_COLUMNS,
    buildSyncPlan,
    countWrites,
    findDt75,
    formatPlanReport,
    parseVehiclesSheet,
    type DbState,
    type DbVehicle,
    type ParsedSheet,
    type SheetRow,
    type SyncOptions,
    type SyncPlan,
} from '../src/lib/fleetSync/dt75';
import { backingUlId } from '../src/lib/dt/backing';
import { parisDay } from '../src/lib/maintenanceUtils';

function argValue(flag: string): string | null {
    const i = process.argv.indexOf(flag);
    return i !== -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : null;
}

const envFile = argValue('--env') ?? '.env';
dotenv.config({ path: envFile, quiet: true });

type Db = ReturnType<typeof createClient>;

class StopError extends Error {}

async function tableExists(db: Db, table: string): Promise<boolean> {
    const res = await db.execute({ sql: `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`, args: [table] });
    return res.rows.length > 0;
}

async function columnNames(db: Db, table: string): Promise<Set<string>> {
    const cols = await db.execute(`PRAGMA table_info("${table}")`);
    return new Set(cols.rows.map(r => String(r.name)));
}

const xmlAttr = (tag: string, name: string): string | null => {
    const m = new RegExp(`\\s${name.replace(':', '\\:')}="([^"]*)"`).exec(tag);
    return m ? m[1].replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : null;
};

const sameSheetName = (name: string | null) =>
    (name ?? '').trim().normalize('NFC') === VEHICLES_SHEET_NAME.normalize('NFC');

/** Parties du classeur conservées : structure, styles, chaînes partagées, thème — et l'onglet visé. */
const KEPT_PARTS = [/^\[Content_Types\]\.xml$/, /^_rels\/\.rels$/, /^xl\/workbook\.xml$/, /^xl\/_rels\/workbook\.xml\.rels$/, /^xl\/styles\.xml$/, /^xl\/sharedStrings\.xml$/, /^xl\/theme\/[^/]+\.xml$/];

/**
 * Lit l'onglet « Véhicules » et lui seul. Repère l'onglet par son nom dans `xl/workbook.xml`,
 * puis reconstruit en mémoire un classeur réduit à cet onglet avant de le confier à exceljs :
 * les autres onglets (annuaire DT/UL, bénévoles), leurs commentaires, tableaux et dessins ne
 * sont jamais analysés, affichés, journalisés ni écrits. Seule la table des chaînes partagées,
 * commune au classeur, reste chargée (indispensable pour décoder les cellules).
 */
async function readVehiclesSheet(file: string): Promise<SheetRow[]> {
    const zip = await JSZip.loadAsync(readFileSync(file));
    const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
    const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
    if (!workbookXml || !relsXml) throw new StopError(`${path.basename(file)} n'est pas un classeur .xlsx lisible`);

    const sheetTag = (workbookXml.match(/<sheet\b[^>]*\/>/g) ?? []).find(tag => sameSheetName(xmlAttr(tag, 'name')));
    const rId = sheetTag ? xmlAttr(sheetTag, 'r:id') : null;
    if (!sheetTag || !rId) throw new StopError(`Onglet « ${VEHICLES_SHEET_NAME} » introuvable dans ${path.basename(file)}`);
    const relTags = relsXml.match(/<Relationship\b[^>]*\/>/g) ?? [];
    const relTag = relTags.find(tag => xmlAttr(tag, 'Id') === rId);
    const target = relTag ? xmlAttr(relTag, 'Target') : null;
    if (!target) throw new StopError(`Onglet « ${VEHICLES_SHEET_NAME} » illisible dans ${path.basename(file)}`);
    const sheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    const sheetXml = await zip.file(sheetPath)?.async('string');
    if (!sheetXml) throw new StopError(`Onglet « ${VEHICLES_SHEET_NAME} » illisible dans ${path.basename(file)}`);

    const reduced = new JSZip();
    for (const name of Object.keys(zip.files)) {
        const entry = zip.files[name];
        if (entry.dir || !KEPT_PARTS.some(re => re.test(name))) continue;
        if (name === 'xl/workbook.xml') {
            reduced.file(name, workbookXml
                .replace(/<sheets>[\s\S]*?<\/sheets>/, `<sheets>${sheetTag}</sheets>`)
                .replace(/<definedNames>[\s\S]*?<\/definedNames>/, ''));
        } else if (name === 'xl/_rels/workbook.xml.rels') {
            reduced.file(name, relsXml.replace(/<Relationship\b[^>]*\/>/g, tag =>
                /\/worksheet"/.test(tag) && tag !== relTag ? '' : tag));
        } else {
            reduced.file(name, await entry.async('nodebuffer'));
        }
    }
    // Seules les valeurs des cellules comptent : liens, dessins, commentaires et tableaux de
    // l'onglet sont retirés (leurs relations ne sont pas recopiées).
    reduced.file(sheetPath, sheetXml
        .replace(/<hyperlinks>[\s\S]*?<\/hyperlinks>/, '')
        .replace(/<(drawing|legacyDrawing|legacyDrawingHF|picture)\b[^>]*\/>/g, '')
        .replace(/<tableParts\b[\s\S]*?(<\/tableParts>|\/>)/, ''));

    const workbook = new ExcelJS.Workbook();
    // Les typages d'exceljs attendent l'ancien `Buffer` non générique de @types/node.
    await workbook.xlsx.load((await reduced.generateAsync({ type: 'nodebuffer' })) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
    const worksheet = workbook.worksheets[0];
    if (!worksheet) throw new StopError(`Onglet « ${VEHICLES_SHEET_NAME} » illisible dans ${path.basename(file)}`);
    const rows: SheetRow[] = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        rows.push({ rowNumber, cells: Array.isArray(row.values) ? row.values : [] });
    });
    return rows;
}

async function loadState(db: Db): Promise<DbState> {
    const vehicleCols = await columnNames(db, 'Vehicle');
    const missingColumns = VEHICLE_SYNC_COLUMNS.map(([c]) => c).filter(c => !vehicleCols.has(c));
    const idx = await db.execute({ sql: `SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = ?`, args: [VEHICLE_ASSIGNED_UL_INDEX] });

    const dts = await db.execute(`SELECT id, name, slug FROM "DirectionTerritoriale" ORDER BY name`);
    const dt = findDt75(dts.rows.map(r => ({ id: String(r.id), name: String(r.name), slug: String(r.slug) })));
    if (!dt) {
        throw new StopError('DT 75 introuvable (ou ambiguë) dans DirectionTerritoriale : lancer d\'abord scripts/add-dt-structure.ts puis scripts/add-dt-backing-ul.ts');
    }
    const backing = await db.execute({ sql: `SELECT id FROM "UniteLocale" WHERE id = ? AND isDtStructure = 1 AND dtId = ?`, args: [backingUlId(dt.id), dt.id] });
    if (backing.rows.length === 0) {
        throw new StopError(`UL d'appui de la ${dt.name} absente : lancer d'abord scripts/add-dt-backing-ul.ts`);
    }
    const uls = await db.execute(`SELECT id, name, slug, dtId, isDtStructure FROM "UniteLocale"`);

    const vRows = await db.execute(`SELECT * FROM "Vehicle"`);
    const records = new Map<string, Array<{ date: string; type: string }>>();
    if (await tableExists(db, 'VehicleMaintenanceRecord')) {
        const rec = await db.execute(`SELECT vehicleId, date, type FROM "VehicleMaintenanceRecord"`);
        for (const r of rec.rows) {
            const id = String(r.vehicleId);
            if (!records.has(id)) records.set(id, []);
            records.get(id)!.push({ date: String(r.date), type: String(r.type) });
        }
    }
    const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
    const vehicles: DbVehicle[] = vRows.rows.map(r => ({
        id: String(r.id),
        name: String(r.name),
        plate: str(r.plate),
        type: str(r.type),
        ulId: str(r.ulId),
        assignedUlId: str(r.assignedUlId),
        notes: str(r.notes),
        parkingSpot: str(r.parkingSpot),
        brand: str(r.brand),
        model: str(r.model),
        seats: r.seats === null || r.seats === undefined ? null : Number(r.seats),
        insurance: str(r.insurance),
        bausSerialNumber: str(r.bausSerialNumber),
        vin: str(r.vin),
        firstRegistrationDate: str(r.firstRegistrationDate),
        fuelType: str(r.fuelType),
        pollutionTracking: Number(r.pollutionTracking ?? 0) === 1,
        nextCtDateOverride: str(r.nextCtDateOverride),
        nextPollutionDateOverride: str(r.nextPollutionDateOverride),
        records: records.get(String(r.id)) ?? [],
    }));
    return {
        vehicles,
        uls: uls.rows.map(r => ({ id: String(r.id), name: String(r.name), slug: String(r.slug), dtId: str(r.dtId), isDtStructure: Number(r.isDtStructure) === 1 })),
        dt75: { id: dt.id, name: dt.name, backingUlId: backingUlId(dt.id) },
        missingColumns,
        missingIndex: idx.rows.length === 0,
    };
}

function buildStatements(plan: SyncPlan, hasInvLocation: boolean, now: string): InStatement[] {
    const statements: InStatement[] = [];
    for (const [col, type] of VEHICLE_SYNC_COLUMNS) {
        if (plan.schema.missingColumns.includes(col)) statements.push(`ALTER TABLE "Vehicle" ADD COLUMN "${col}" ${type}`);
    }
    if (plan.schema.missingIndex) statements.push(VEHICLE_ASSIGNED_UL_INDEX_DDL);

    for (const u of plan.updates) {
        const entries = Object.entries(u.set);
        statements.push({
            sql: `UPDATE "Vehicle" SET ${entries.map(([k]) => `"${k}" = ?`).join(', ')}, updatedAt = ? WHERE id = ?`,
            args: [...entries.map(([, v]) => (v ?? null) as string | number | null), now, u.vehicleId],
        });
        if (u.rename && hasInvLocation) {
            statements.push({
                sql: `UPDATE "InvLocation" SET name = ? WHERE type = 'VEHICLE' AND vehicleId = ? AND name = ?`,
                args: [u.rename.to, u.vehicleId, u.rename.from],
            });
        }
    }
    for (const c of plan.creates) {
        statements.push({
            sql: `INSERT INTO "Vehicle" (id, name, type, plate, status, parkingSpot, fuelLevel, mileage, hasDSA, desinfTracking, notes, vin, fuelType, transmission, firstRegistrationDate, brand, model, seats, insurance, bausSerialNumber, pollutionTracking, ulId, createdAt, updatedAt)
                  VALUES (?, ?, ?, ?, 'AVAILABLE', ?, 100, 0, 0, 0, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [c.id, c.name, c.type, c.plate, c.parkingSpot, c.notes, c.vin, c.fuelType, c.firstRegistrationDate, c.brand, c.model, c.seats, c.insurance, c.bausSerialNumber, c.pollutionTracking ? 1 : 0, c.ulId, now, now],
        });
    }
    for (const a of plan.assignments) {
        statements.push({
            sql: `UPDATE "Vehicle" SET assignedUlId = ?, updatedAt = ? WHERE id = ? AND assignedUlId IS NULL`,
            args: [a.ulId, now, a.vehicleId],
        });
    }
    for (const s of plan.seeds) {
        if (s.kind === 'CT_RECORD') {
            statements.push({
                sql: `INSERT INTO "VehicleMaintenanceRecord" (id, vehicleId, date, type, mileage, createdAt) VALUES (?, ?, ?, 'CT', NULL, ?)`,
                args: [randomUUID(), s.vehicleId, s.date, now],
            });
        } else if (s.kind === 'CT_OVERRIDE') {
            statements.push({ sql: `UPDATE "Vehicle" SET nextCtDateOverride = ?, updatedAt = ? WHERE id = ?`, args: [s.date, now, s.vehicleId] });
        } else if (s.kind === 'POLLUTION_OVERRIDE') {
            statements.push({ sql: `UPDATE "Vehicle" SET nextPollutionDateOverride = ?, updatedAt = ? WHERE id = ?`, args: [s.date, now, s.vehicleId] });
        } else {
            statements.push({ sql: `UPDATE "Vehicle" SET pollutionTracking = ?, updatedAt = ? WHERE id = ?`, args: [s.enabled === false ? 0 : 1, now, s.vehicleId] });
        }
    }
    return statements;
}

function writeJournal(plan: SyncPlan, now: string): string {
    const dir = process.env.SYNC_JOURNAL_DIR || path.join(process.cwd(), 'scripts', 'out');
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `vehicle-fleet-sync-${now.replace(/[:.]/g, '-')}.jsonl`);
    const line = (action: string, data: object) => JSON.stringify({ at: now, origin: SYNC_ORIGIN, action, ...data });
    const lines = [
        ...plan.schema.missingColumns.map(column => line('add-column', { column })),
        ...(plan.schema.missingIndex ? [line('create-index', { index: VEHICLE_ASSIGNED_UL_INDEX })] : []),
        ...plan.updates.map(u => line('update', { vehicleId: u.vehicleId, name: u.name, plate: u.plate, set: u.set, rename: u.rename ?? null })),
        ...plan.creates.map(c => line('create', { vehicle: c })),
        ...plan.assignments.map(a => line('assign', a)),
        ...plan.seeds.map(s => line('seed', s)),
        ...plan.preserved.map(p => line('preserved', p)),
    ];
    writeFileSync(file, `${lines.join('\n')}\n`);
    return file;
}

async function main() {
    const apply = process.argv.includes('--apply');
    const file = argValue('--file');
    const importUlArg = argValue('--import-ul');
    const importUl: SyncOptions['importUl'] = importUlArg === null
        ? null
        : importUlArg.trim().toLowerCase() === 'all' ? 'all' : importUlArg.split(',').map(s => s.trim()).filter(Boolean);
    console.log(`Synchronisation du parc DT75 (${envFile}) ${apply ? '(--apply)' : '(dry-run)'}`);
    if (!file) throw new StopError('Option --file <classeur.xlsx> obligatoire');
    if (!existsSync(file)) throw new StopError(`Fichier introuvable : ${file}`);
    if (!process.env.TURSO_DATABASE_URL) throw new StopError('TURSO_DATABASE_URL absent de l\'environnement');

    const db = createClient({ url: process.env.TURSO_DATABASE_URL, authToken: process.env.TURSO_AUTH_TOKEN });
    try {
        for (const table of ['Vehicle', 'UniteLocale', 'DirectionTerritoriale']) {
            if (!(await tableExists(db, table))) throw new StopError(`Table ${table} absente : lancer d'abord scripts/add-dt-structure.ts puis scripts/add-dt-backing-ul.ts`);
        }
        const ulCols = await columnNames(db, 'UniteLocale');
        if (!ulCols.has('dtId') || !ulCols.has('isDtStructure')) {
            throw new StopError('Structure DT incomplète (UniteLocale.dtId / isDtStructure) : lancer d\'abord scripts/add-dt-backing-ul.ts');
        }
        const state = await loadState(db);

        const sheet: ParsedSheet = parseVehiclesSheet(await readVehiclesSheet(file));
        console.log(`  onglet « ${VEHICLES_SHEET_NAME} » : ${sheet.vehicles.length} véhicules actifs, ${sheet.skipped.length} lignes exclues`);
        // SYNC_TODAY (AAAA-MM-JJ) : jour figé pour les tests uniquement.
        const today = /^\d{4}-\d{2}-\d{2}$/.test(process.env.SYNC_TODAY ?? '') ? process.env.SYNC_TODAY! : parisDay();
        const options: SyncOptions = { importUl, today, newId: () => randomUUID() };
        const plan = buildSyncPlan(sheet, state, options);
        for (const l of formatPlanReport(plan)) console.log(`  ${l}`);

        const writes = countWrites(plan);
        if (writes === 0) {
            console.log('Rien à faire — base déjà à jour');
            return;
        }
        if (!apply) {
            console.log('\nAucune écriture (dry-run). Relancer avec --apply pour exécuter.');
            return;
        }

        const now = new Date().toISOString();
        const statements = buildStatements(plan, await tableExists(db, 'InvLocation'), now);
        await db.batch(statements, 'write');
        // Journal écrit dès la validation de la transaction : il trace les écritures même si la
        // vérification qui suit échoue.
        const journal = path.relative(process.cwd(), writeJournal(plan, now));

        const after = buildSyncPlan(sheet, await loadState(db), options);
        if (countWrites(after) !== 0) {
            for (const l of formatPlanReport(after)) console.error(`  ${l}`);
            throw new StopError(`État incohérent après synchronisation : les ${writes} écritures SONT validées en base (journal : ${journal}), mais le plan recalculé n'est pas vide — vérifier avant de relancer`);
        }
        console.log(`${writes} écritures appliquées et confirmées (journal : ${journal})`);
    } finally {
        db.close();
    }
}

main().catch((error: unknown) => {
    console.error('Synchronisation échouée :', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
