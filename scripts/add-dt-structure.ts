/**
 * Migration production — la Direction Territoriale devient une structure (v5.61.0) :
 *   - table `DirectionTerritoriale` (id `dt-<slug>`, nom et slug uniques) ;
 *   - colonne `UniteLocale.dtId` + index ;
 *   - reprise des `UniteLocale.dtCode` distincts (après trim) : une DT par code, chaque UL
 *     qui portait ce code y est rattachée ; une UL sans code reste sans DT.
 *
 * `UniteLocale.dtCode` est conservée (jamais supprimée) mais n'est plus écrite.
 *
 * Idempotente : ne crée que ce qui manque. La reprise des `dtCode` (création des DT et
 * rattachements) n'a lieu qu'à l'exécution qui AJOUTE la colonne `dtId` : relancée plus tard,
 * elle ne ré-attache pas une UL détachée volontairement. Les codes dont le slug est vide sont
 * ignorés et les codes fusionnés sous un même slug sont signalés. Écriture en un seul lot
 * (tout ou rien).
 *
 * À exécuter AVANT le déploiement de la v5.61.0 : sans la table et la colonne,
 * GET /api/ul, GET /api/vehicles et la session répondent 500.
 *
 * Usage :
 *   npx tsx scripts/add-dt-structure.ts                       # .env, dry-run
 *   npx tsx scripts/add-dt-structure.ts --apply               # applique, puis vérifie
 *   npx tsx scripts/add-dt-structure.ts --env .env.preview --apply
 */
import { createClient } from '@libsql/client';
import dotenv from 'dotenv';
import { DT_TABLE_DDL, UL_DT_ID_COLUMN, UL_DT_ID_DDL, UL_DT_ID_INDEX, UL_DT_ID_INDEX_NAME } from '../src/lib/dt/schema';
import { dtIdFromSlug, dtSlug, normalizeDtName } from '../src/lib/dt/slug';

const envFile = (() => {
    const i = process.argv.indexOf('--env');
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : '.env';
})();
dotenv.config({ path: envFile });

type Db = ReturnType<typeof createClient>;

async function tableExists(db: Db, table: string): Promise<boolean> {
    const res = await db.execute({ sql: `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`, args: [table] });
    return res.rows.length > 0;
}

async function hasColumn(db: Db, table: string, column: string): Promise<boolean> {
    const cols = await db.execute(`PRAGMA table_info("${table}")`);
    return cols.rows.some(r => r.name === column);
}

async function hasIndex(db: Db, name: string): Promise<boolean> {
    const res = await db.execute({ sql: `SELECT 1 FROM sqlite_master WHERE type = 'index' AND name = ?`, args: [name] });
    return res.rows.length > 0;
}

interface Plan {
    createTable: boolean;
    addColumn: boolean;
    createIndex: boolean;
    /** DT à créer : id → nom (premier libellé rencontré, espaces normalisés). */
    newDts: Map<string, { name: string; slug: string }>;
    /** UL à rattacher : ulId → dtId. */
    attach: Array<{ ulId: string; ulName: string; dtId: string }>;
    /** Codes ignorés : le slug dérivé est vide (ex. « !!! »). */
    skipped: Array<{ ulName: string; code: string }>;
    /** Codes différents regroupés sous le même slug : slug → libellés distincts. */
    merged: Map<string, Set<string>>;
}

/**
 * La reprise des `dtCode` n'est planifiée QUE par l'exécution qui ajoute la colonne `dtId`
 * (le lot d'écriture est atomique : cette exécution fait tout). Les suivantes ne créent que
 * ce qui manque (table, colonne, index) : elles ne ré-attachent jamais une UL qu'un
 * SUPER_ADMIN a détachée volontairement, alors que son ancien `dtCode` reste en base.
 */
async function buildPlan(db: Db): Promise<Plan> {
    const createTable = !(await tableExists(db, 'DirectionTerritoriale'));
    const addColumn = !(await hasColumn(db, 'UniteLocale', UL_DT_ID_COLUMN));
    const createIndex = !(await hasIndex(db, UL_DT_ID_INDEX_NAME));

    const existing = new Map<string, string>(); // slug → id
    if (!createTable) {
        const res = await db.execute(`SELECT id, slug FROM "DirectionTerritoriale"`);
        for (const r of res.rows) existing.set(String(r.slug), String(r.id));
    }

    const newDts = new Map<string, { name: string; slug: string }>();
    const attach: Plan['attach'] = [];
    const skipped: Plan['skipped'] = [];
    const merged = new Map<string, Set<string>>();
    if (addColumn && (await hasColumn(db, 'UniteLocale', 'dtCode'))) {
        const uls = await db.execute(`SELECT id, name, dtCode FROM "UniteLocale" WHERE dtCode IS NOT NULL AND TRIM(dtCode) <> '' ORDER BY name ASC`);
        const labels = new Map<string, Set<string>>(); // slug → libellés distincts
        for (const r of uls.rows) {
            const name = normalizeDtName(String(r.dtCode));
            const slug = dtSlug(name);
            if (!slug) {
                skipped.push({ ulName: String(r.name), code: String(r.dtCode) });
                continue;
            }
            const set = labels.get(slug) ?? new Set<string>();
            set.add(name);
            labels.set(slug, set);
            let dtId = existing.get(slug);
            if (!dtId) {
                dtId = dtIdFromSlug(slug);
                if (!newDts.has(dtId)) newDts.set(dtId, { name, slug });
            }
            attach.push({ ulId: String(r.id), ulName: String(r.name), dtId });
        }
        for (const [slug, set] of labels) if (set.size > 1) merged.set(slug, set);
    }
    return { createTable, addColumn, createIndex, newDts, attach, skipped, merged };
}

async function main() {
    const apply = process.argv.includes('--apply');
    console.log(`Migration (${envFile}) : structure Direction Territoriale ${apply ? '(--apply)' : '(dry-run)'}`);

    const db = createClient({
        url: process.env.TURSO_DATABASE_URL!,
        authToken: process.env.TURSO_AUTH_TOKEN,
    });

    if (!(await tableExists(db, 'UniteLocale'))) {
        console.error('Table UniteLocale absente');
        process.exit(1);
    }

    const plan = await buildPlan(db);
    console.log(`  table DirectionTerritoriale : ${plan.createTable ? 'ABSENTE' : 'présente'}`);
    console.log(`  colonne UniteLocale.dtId : ${plan.addColumn ? 'ABSENTE' : 'présente'}`);
    console.log(`  index ${UL_DT_ID_INDEX_NAME} : ${plan.createIndex ? 'ABSENT' : 'présent'}`);
    console.log(`  DT à créer : ${plan.newDts.size}`);
    for (const [id, dt] of plan.newDts) console.log(`    ${id} → « ${dt.name} »`);
    console.log(`  UL à rattacher : ${plan.attach.length}`);
    for (const a of plan.attach) console.log(`    ${a.ulName} (${a.ulId}) → ${a.dtId}`);
    for (const k of plan.skipped) console.log(`  IGNORÉ (slug vide) : « ${k.code} » sur ${k.ulName}`);
    for (const [slug, set] of plan.merged) console.log(`  FUSIONNÉS sous « ${slug} » : ${[...set].map(c => `« ${c} »`).join(', ')}`);

    if (!plan.createTable && !plan.addColumn && !plan.createIndex && plan.newDts.size === 0 && plan.attach.length === 0) {
        console.log('Rien à faire — base déjà à jour');
        return;
    }

    if (!apply) {
        console.log('\nAucune écriture (dry-run). Relancer avec --apply pour exécuter.');
        return;
    }

    const now = new Date().toISOString();
    const statements: Array<string | { sql: string; args: string[] }> = [];
    if (plan.createTable) statements.push(DT_TABLE_DDL);
    if (plan.addColumn) statements.push(UL_DT_ID_DDL);
    if (plan.createIndex) statements.push(UL_DT_ID_INDEX);
    for (const [id, dt] of plan.newDts) {
        statements.push({
            sql: `INSERT INTO "DirectionTerritoriale" (id, name, slug, createdAt) VALUES (?, ?, ?, ?)`,
            args: [id, dt.name, dt.slug, now],
        });
    }
    for (const a of plan.attach) {
        statements.push({ sql: `UPDATE "UniteLocale" SET dtId = ? WHERE id = ?`, args: [a.dtId, a.ulId] });
    }

    // Un seul lot en transaction d'écriture : tout est appliqué, ou rien.
    await db.batch(statements, 'write');

    const after = await buildPlan(db);
    if (after.createTable || after.addColumn || after.createIndex || after.newDts.size > 0 || after.attach.length > 0) {
        console.error('État incohérent après migration — migration NON valide');
        process.exit(1);
    }
    console.log('Table, colonne, DT et rattachements appliqués et confirmés');
}

main().catch((error: unknown) => {
    console.error('Migration échouée :', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
