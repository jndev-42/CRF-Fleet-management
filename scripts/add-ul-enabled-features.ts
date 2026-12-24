/**
 * Migration production — activation/désactivation des fonctionnalités par Unité Locale.
 *
 * Ajoute `UniteLocale.enabledFeatures` (TEXT nullable, JSON) :
 * `NULL` est interprété comme toutes les fonctionnalités optionnelles activées
 * (`{ expenses: true, missions: true, inventory: true, uniforms: true }`).
 *
 * À exécuter AVANT le déploiement : `GET /api/ul`, `PATCH /api/ul/[id]` et les gardes
 * de fonctionnalités lisent cette colonne.
 *
 * Idempotent. Usage :
 *   npx tsx scripts/add-ul-enabled-features.ts            # dry-run, n'écrit rien
 *   npx tsx scripts/add-ul-enabled-features.ts --apply    # applique, puis vérifie
 *   npx tsx scripts/add-ul-enabled-features.ts --env .env.preview --apply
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
    const cols = await db.execute(`PRAGMA table_info("UniteLocale")`);
    return cols.rows.some(r => r.name === 'enabledFeatures');
}

async function main() {
    const apply = process.argv.includes('--apply');
    console.log(`Migration (${envFile}) : UniteLocale.enabledFeatures ${apply ? '(--apply)' : '(dry-run)'}`);

    const db = createClient({
        url: process.env.TURSO_DATABASE_URL!,
        authToken: process.env.TURSO_AUTH_TOKEN,
    });

    const present = await hasColumn(db);
    console.log(`  colonne enabledFeatures : ${present ? 'présente' : 'ABSENTE'}`);

    if (present) {
        console.log('⚠️ Rien à faire — base déjà à jour');
        return;
    }

    if (!apply) {
        console.log('\nPlan (aucune écriture) :');
        console.log(`  ALTER TABLE "UniteLocale" ADD COLUMN "enabledFeatures" TEXT`);
        console.log('\nRelancer avec --apply pour exécuter.');
        return;
    }

    await db.execute(`ALTER TABLE "UniteLocale" ADD COLUMN "enabledFeatures" TEXT`);

    if (!(await hasColumn(db))) {
        console.error('❌ Colonne enabledFeatures toujours absente — migration NON valide');
        process.exit(1);
    }
    console.log('✅ Colonne enabledFeatures ajoutée et vérifiée');
}

main().catch((error: unknown) => {
    console.error('❌ Migration échouée :', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
