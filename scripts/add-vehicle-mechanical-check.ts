/**
 * Migration production — vérification mécanique mensuelle par véhicule (v5.86.0) :
 *   - `Vehicle.mechanicalCheckEnabled` (`INTEGER NOT NULL DEFAULT 0`, désactivée par défaut)
 *   - table `"VehicleMechanicalCheck"` + index `idx_VehicleMechanicalCheck_vehicle_month`
 *     et `idx_VehicleMechanicalCheck_trip`.
 *
 * Idempotente : n'ajoute que ce qui manque. Écriture en un seul lot (tout ou rien),
 * puis vérification de la présence de la colonne, de la table et des deux index.
 *
 * À exécuter AVANT le déploiement de la v5.86.0 : sans la colonne et la table, la fiche
 * véhicule, le parcours QR, les emprunts/retours et le carnet de bord répondent 500.
 *
 * Usage :
 *   npx tsx scripts/add-vehicle-mechanical-check.ts                       # .env, dry-run
 *   npx tsx scripts/add-vehicle-mechanical-check.ts --apply               # applique, puis vérifie
 *   npx tsx scripts/add-vehicle-mechanical-check.ts --env .env.preview --apply
 */
import { createClient } from '@libsql/client';
import dotenv from 'dotenv';

const envFile = (() => {
    const i = process.argv.indexOf('--env');
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : '.env';
})();
dotenv.config({ path: envFile });

type Db = ReturnType<typeof createClient>;

const CREATE_TABLE_SQL = `CREATE TABLE IF NOT EXISTS "VehicleMechanicalCheck" (
    id TEXT PRIMARY KEY,
    vehicleId TEXT NOT NULL,
    tripId TEXT,
    month TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'SKIPPED')),
    stage TEXT NOT NULL CHECK (stage IN ('CHECKOUT', 'DURING_TRIP', 'CHECKIN')),
    performedById TEXT,
    performedByName TEXT,
    performedAt TEXT NOT NULL,
    items TEXT,
    hasIssues INTEGER NOT NULL DEFAULT 0,
    hasUnresolvedIssues INTEGER NOT NULL DEFAULT 0,
    skipReason TEXT,
    createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
)`;

const INDEXES = [
    {
        name: 'idx_VehicleMechanicalCheck_vehicle_month',
        sql: `CREATE INDEX IF NOT EXISTS idx_VehicleMechanicalCheck_vehicle_month ON "VehicleMechanicalCheck" (vehicleId, month, performedAt DESC)`,
    },
    {
        name: 'idx_VehicleMechanicalCheck_trip',
        sql: `CREATE INDEX IF NOT EXISTS idx_VehicleMechanicalCheck_trip ON "VehicleMechanicalCheck" (tripId)`,
    },
];

async function hasColumn(db: Db, table: string, column: string): Promise<boolean> {
    const cols = await db.execute(`PRAGMA table_info("${table}")`);
    return cols.rows.some(r => r.name === column);
}

async function hasObject(db: Db, type: 'table' | 'index', name: string): Promise<boolean> {
    const res = await db.execute({
        sql: `SELECT 1 FROM sqlite_master WHERE type = ? AND name = ?`,
        args: [type, name],
    });
    return res.rows.length > 0;
}

async function main() {
    const apply = process.argv.includes('--apply');
    console.log(`Migration (${envFile}) : vérification mécanique mensuelle ${apply ? '(--apply)' : '(dry-run)'}`);

    const url = process.env.TURSO_DATABASE_URL?.trim();
    if (!url) {
        console.error('TURSO_DATABASE_URL absente');
        process.exit(1);
    }

    const db = createClient({
        url,
        authToken: process.env.TURSO_AUTH_TOKEN?.trim(),
    });

    const hasEnabledCol = await hasColumn(db, 'Vehicle', 'mechanicalCheckEnabled');
    const hasTable = await hasObject(db, 'table', 'VehicleMechanicalCheck');
    const indexStates = await Promise.all(
        INDEXES.map(async idx => ({ ...idx, present: await hasObject(db, 'index', idx.name) })),
    );

    console.log(`  Vehicle.mechanicalCheckEnabled : ${hasEnabledCol ? 'présente' : 'ABSENTE'}`);
    console.log(`  table VehicleMechanicalCheck : ${hasTable ? 'présente' : 'ABSENTE'}`);
    for (const idx of indexStates) {
        console.log(`  index ${idx.name} : ${idx.present ? 'présent' : 'ABSENT'}`);
    }

    const statements: string[] = [];
    if (!hasEnabledCol) {
        statements.push(`ALTER TABLE "Vehicle" ADD COLUMN "mechanicalCheckEnabled" INTEGER NOT NULL DEFAULT 0`);
    }
    if (!hasTable) {
        statements.push(CREATE_TABLE_SQL);
    }
    for (const idx of indexStates) {
        if (!idx.present) {
            statements.push(idx.sql);
        }
    }

    if (statements.length === 0) {
        console.log('Rien à faire — base déjà à jour');
        return;
    }

    if (!apply) {
        console.log('\nPlan (aucune écriture) :');
        for (const sql of statements) console.log(`  ${sql}`);
        console.log('\nRelancer avec --apply pour exécuter.');
        return;
    }

    await db.batch(statements, 'write');

    if (!(await hasColumn(db, 'Vehicle', 'mechanicalCheckEnabled'))) {
        console.error('Colonne Vehicle.mechanicalCheckEnabled absente après ajout — migration NON valide');
        process.exit(1);
    }
    if (!(await hasObject(db, 'table', 'VehicleMechanicalCheck'))) {
        console.error('Table VehicleMechanicalCheck absente après création — migration NON valide');
        process.exit(1);
    }
    for (const idx of INDEXES) {
        if (!(await hasObject(db, 'index', idx.name))) {
            console.error(`Index ${idx.name} absent après création — migration NON valide`);
            process.exit(1);
        }
    }
    console.log('Colonne, table et index ajoutés et confirmés');
}

main().catch((error: unknown) => {
    console.error('Migration échouée :', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
