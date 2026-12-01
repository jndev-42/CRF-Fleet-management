/**
 * Migration production — UL d'appui des Directions Territoriales (v5.64.0) :
 *   - colonne `UniteLocale.isDtStructure` (INTEGER NOT NULL DEFAULT 0) ;
 *   - une UL d'appui cachée par DT (id `ul-<dtId>`, `dtId` = la DT, `isDtStructure = 1`)
 *     qui porte les véhicules propres de la DT. Jamais de ligne `UserUL` dessus.
 *
 * Prérequis : `scripts/add-dt-structure.ts` (table DirectionTerritoriale et UniteLocale.dtId).
 * Idempotente : ne crée que ce qui manque (colonne, UL d'appui). Nom (« <DT> (DT) ») et slug
 * (« dt-<slug DT> ») uniques parmi les UL : suffixe numérique au besoin. Écriture en un seul
 * lot (tout ou rien).
 *
 * À exécuter AVANT le déploiement de la v5.64.0 : sans la colonne, GET /api/ul, /api/vcard
 * et les sélecteurs d'UL répondent 500.
 *
 * Usage :
 *   npx tsx scripts/add-dt-backing-ul.ts                       # .env, dry-run
 *   npx tsx scripts/add-dt-backing-ul.ts --apply               # applique, puis vérifie
 *   npx tsx scripts/add-dt-backing-ul.ts --env .env.preview --apply
 */
import { createClient } from '@libsql/client';
import dotenv from 'dotenv';
import { UL_IS_DT_STRUCTURE_COLUMN, UL_IS_DT_STRUCTURE_DDL } from '../src/lib/dt/schema';
import { backingUlId, backingUlName, backingUlSlug } from '../src/lib/dt/backing';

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

interface Plan {
    addColumn: boolean;
    /** Ids `ul-<dtId>` déjà pris par une UL qui n'est PAS l'UL d'appui de cette DT. */
    conflicts: Array<{ id: string; dtId: string; ulName: string }>;
    create: Array<{ id: string; dtId: string; name: string; slug: string }>;
}

function freeValue(base: string, taken: Set<string>, sep: (n: number) => string): string {
    let v = base;
    for (let n = 2; taken.has(v); n++) v = `${base}${sep(n)}`;
    taken.add(v);
    return v;
}

async function buildPlan(db: Db): Promise<Plan> {
    const addColumn = !(await hasColumn(db, 'UniteLocale', UL_IS_DT_STRUCTURE_COLUMN));
    const uls = await db.execute(
        addColumn
            ? `SELECT id, name, slug, 0 AS isDtStructure, NULL AS dtId FROM "UniteLocale"`
            : `SELECT id, name, slug, isDtStructure, dtId FROM "UniteLocale"`,
    );
    const byId = new Map(uls.rows.map(r => [String(r.id), r]));
    const conflicts: Plan['conflicts'] = [];
    const names = new Set(uls.rows.map(r => String(r.name)));
    const slugs = new Set(uls.rows.map(r => String(r.slug)));
    const dts = await db.execute(`SELECT id, name, slug FROM "DirectionTerritoriale" ORDER BY name ASC`);
    const create: Plan['create'] = [];
    for (const d of dts.rows) {
        const id = backingUlId(String(d.id));
        const existing = byId.get(id);
        if (existing) {
            // Seule l'UL d'appui de CETTE DT peut porter cet id ; une vraie UL (slug `dt-…`) le
            // porterait par collision : on n'y touche pas et on s'arrête.
            const isBacking = Number(existing.isDtStructure) === 1 && String(existing.dtId) === String(d.id);
            if (!isBacking) conflicts.push({ id, dtId: String(d.id), ulName: String(existing.name) });
            continue;
        }
        create.push({
            id,
            dtId: String(d.id),
            name: freeValue(backingUlName(String(d.name)), names, n => ` ${n}`),
            slug: freeValue(backingUlSlug(String(d.slug)), slugs, n => `-${n}`),
        });
    }
    return { addColumn, conflicts, create };
}

async function main() {
    const apply = process.argv.includes('--apply');
    console.log(`Migration (${envFile}) : UL d'appui des DT ${apply ? '(--apply)' : '(dry-run)'}`);

    const db = createClient({
        url: process.env.TURSO_DATABASE_URL!,
        authToken: process.env.TURSO_AUTH_TOKEN,
    });

    if (!(await tableExists(db, 'UniteLocale')) || !(await tableExists(db, 'DirectionTerritoriale'))
        || !(await hasColumn(db, 'UniteLocale', 'dtId'))) {
        console.error('Structure DT absente : lancer d\'abord scripts/add-dt-structure.ts');
        process.exit(1);
    }

    const plan = await buildPlan(db);
    console.log(`  colonne UniteLocale.isDtStructure : ${plan.addColumn ? 'ABSENTE' : 'présente'}`);
    if (plan.conflicts.length > 0) {
        for (const c of plan.conflicts) {
            console.error(`  CONFLIT : l'UL « ${c.ulName} » porte l'id ${c.id}, réservé à l'UL d'appui de la DT ${c.dtId}. Renommer cette UL (id et slug) puis relancer.`);
        }
        console.error('Migration interrompue : conflit d\'identifiants UL');
        process.exit(1);
    }
    console.log(`  UL d'appui à créer : ${plan.create.length}`);
    for (const c of plan.create) console.log(`    ${c.id} « ${c.name} » (${c.slug}) → DT ${c.dtId}`);

    if (!plan.addColumn && plan.create.length === 0) {
        console.log('Rien à faire — base déjà à jour');
        return;
    }
    if (!apply) {
        console.log('\nAucune écriture (dry-run). Relancer avec --apply pour exécuter.');
        return;
    }

    const statements: Array<string | { sql: string; args: Array<string | number> }> = [];
    if (plan.addColumn) statements.push(UL_IS_DT_STRUCTURE_DDL);
    for (const c of plan.create) {
        statements.push({
            sql: `INSERT INTO "UniteLocale" (id, name, slug, dtId, isDtStructure) VALUES (?, ?, ?, ?, 1)`,
            args: [c.id, c.name, c.slug, c.dtId],
        });
    }
    await db.batch(statements, 'write');

    const after = await buildPlan(db);
    if (after.addColumn || after.create.length > 0) {
        console.error('État incohérent après migration — migration NON valide');
        process.exit(1);
    }
    console.log('Colonne et UL d\'appui appliquées et confirmées');
}

main().catch((error: unknown) => {
    console.error('Migration échouée :', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
