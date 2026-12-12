/**
 * Migration production — colonne texte facultative `test` sur un véhicule.
 *
 *   Vehicle.test  information libre facultative (255 caractères max), affichée sur la fiche véhicule
 *
 * À exécuter AVANT le déploiement : `POST /api/vehicles` et `PATCH /api/vehicles/[id]`
 * référencent nommément cette colonne — sans elle, ces routes répondent 500.
 *
 * Usage :
 *   npx tsx scripts/add-vehicle-test.ts            # dry-run, n'écrit rien
 *   npx tsx scripts/add-vehicle-test.ts --apply    # applique, puis vérifie
 */
import { createClient, type Client } from '@libsql/client';
import { pathToFileURL } from 'node:url';
import "dotenv/config";

const COLUMNS: Array<[string, string]> = [
    ['test', 'TEXT'],
];

export async function migrateVehicleTest(db: Client, apply: boolean): Promise<{ added: string[]; alreadyPresent: string[] }> {
    const cols = await db.execute(`PRAGMA table_info("Vehicle")`);
    const existing = new Set(cols.rows.map(r => r.name as string));
    const missing = COLUMNS.filter(([name]) => !existing.has(name));
    const alreadyPresent = COLUMNS.filter(([name]) => existing.has(name)).map(([name]) => name);

    for (const [name] of COLUMNS) {
        console.log(`  colonne ${name} : ${existing.has(name) ? 'présente' : 'ABSENTE'}`);
    }

    if (missing.length === 0) {
        console.log("⚠️ Rien à faire — base déjà à jour");
        return { added: [], alreadyPresent };
    }

    if (!apply) {
        console.log("\nPlan (aucune écriture) :");
        for (const [name, type] of missing) {
            console.log(`  ALTER TABLE "Vehicle" ADD COLUMN "${name}" ${type}`);
        }
        console.log("\nRelancer avec --apply pour exécuter.");
        return { added: [], alreadyPresent };
    }

    const added: string[] = [];
    for (const [name, type] of missing) {
        await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "${name}" ${type}`);
        added.push(name);
        console.log(`✅ Colonne ${name} ajoutée`);
    }

    const after = await db.execute(`PRAGMA table_info("Vehicle")`);
    const afterNames = new Set(after.rows.map(r => r.name as string));
    const stillMissing = COLUMNS.filter(([name]) => !afterNames.has(name));
    if (stillMissing.length > 0) {
        throw new Error(`Colonnes absentes après migration : ${stillMissing.map(([n]) => n).join(', ')}`);
    }
    console.log("✅ Colonne test confirmée");
    console.log("ℹ️ Les véhicules existants conservent test = NULL par défaut et restent consultables sur leur fiche.");
    return { added, alreadyPresent };
}

async function main() {
    const apply = process.argv.includes('--apply');
    console.log(`Migration : colonne test sur Vehicle ${apply ? '(--apply)' : '(dry-run)'}`);

    const url = process.env.TURSO_DATABASE_URL;
    if (!url) {
        throw new Error('Variable TURSO_DATABASE_URL manquante');
    }

    const db = createClient({
        url,
        authToken: process.env.TURSO_AUTH_TOKEN,
    });

    await migrateVehicleTest(db, apply);
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
    main().catch((error: unknown) => {
        console.error("❌ Migration échouée :", error instanceof Error ? error.message : String(error));
        process.exit(1);
    });
}
