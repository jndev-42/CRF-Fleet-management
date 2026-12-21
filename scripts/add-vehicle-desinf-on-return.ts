/**
 * Migration production — désinfection « à chaque retour » sur un VPSP.
 *
 * Ajoute `Vehicle.desinfOnReturn` (INTEGER NOT NULL DEFAULT 0) : pour un VPSP, n° de lot et
 * type de désinfection demandés à chaque retour, en plus de la désinfection périodique.
 * Les non-VPSP gardent leur option `desinfTracking` (la colonne reste à 0 pour eux).
 *
 * À exécuter AVANT le déploiement de la v5.72.0 : sans la colonne, les fiches
 * véhicule, la lecture QR, la création / modification d'un véhicule, le retour d'un véhicule
 * et l'historique des désinfections répondent 500.
 *
 * Idempotent. Usage :
 *   npx tsx scripts/add-vehicle-desinf-on-return.ts            # dry-run, n'écrit rien
 *   npx tsx scripts/add-vehicle-desinf-on-return.ts --apply    # applique, puis vérifie
 *   npx tsx scripts/add-vehicle-desinf-on-return.ts --env .env.preview --apply
 */
import { createClient } from '@libsql/client';
import dotenv from 'dotenv';

// Cible l'environnement passé en `--env` (défaut : .env).
const envFile = (() => {
    const i = process.argv.indexOf('--env');
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : '.env';
})();
dotenv.config({ path: envFile });

async function hasColumn(db: ReturnType<typeof createClient>): Promise<boolean> {
    const cols = await db.execute(`PRAGMA table_info("Vehicle")`);
    return cols.rows.some(r => r.name === 'desinfOnReturn');
}

async function main() {
    const apply = process.argv.includes('--apply');
    console.log(`Migration (${envFile}) : Vehicle.desinfOnReturn ${apply ? '(--apply)' : '(dry-run)'}`);

    const db = createClient({
        url: process.env.TURSO_DATABASE_URL!,
        authToken: process.env.TURSO_AUTH_TOKEN
    });

    const present = await hasColumn(db);
    console.log(`  colonne desinfOnReturn : ${present ? 'présente' : 'ABSENTE'}`);

    if (present) {
        console.log("⚠️ Rien à faire — base déjà à jour");
        return;
    }

    if (!apply) {
        console.log("\nPlan (aucune écriture) :");
        console.log(`  ALTER TABLE "Vehicle" ADD COLUMN "desinfOnReturn" INTEGER NOT NULL DEFAULT 0`);
        console.log("\nRelancer avec --apply pour exécuter.");
        return;
    }

    await db.execute(`ALTER TABLE "Vehicle" ADD COLUMN "desinfOnReturn" INTEGER NOT NULL DEFAULT 0`);

    if (!(await hasColumn(db))) {
        console.error("❌ Colonne desinfOnReturn toujours absente — migration NON valide");
        process.exit(1);
    }
    console.log("✅ Colonne desinfOnReturn ajoutée et vérifiée");
}

main().catch((error: unknown) => {
    console.error("❌ Migration échouée :", error instanceof Error ? error.message : String(error));
    process.exit(1);
});
