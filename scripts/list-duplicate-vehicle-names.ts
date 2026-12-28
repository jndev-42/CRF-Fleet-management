/**
 * Liste (LECTURE SEULE) les véhicules dont le nom est identique une fois retirés les espaces du
 * début et de la fin et sans tenir compte de la casse, toutes UL confondues. N'écrit rien, ne
 * corrige rien. Depuis la v5.78.0, un tel nom est refusé à la création et au renommage.
 *
 * Usage :
 *   npx tsx scripts/list-duplicate-vehicle-names.ts                      # .env
 *   npx tsx scripts/list-duplicate-vehicle-names.ts --env .env.preview
 */
import { createClient } from '@libsql/client';
import dotenv from 'dotenv';

// Cible l'environnement passé en `--env` (défaut : .env).
const envFile = (() => {
    const i = process.argv.indexOf('--env');
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : '.env';
})();
dotenv.config({ path: envFile });

async function main() {
    console.log(`Noms de véhicule en double (${envFile}, lecture seule)`);

    const db = createClient({
        url: process.env.TURSO_DATABASE_URL!,
        authToken: process.env.TURSO_AUTH_TOKEN,
    });

    const res = await db.execute(
        `SELECT v.id, v.name, v.plate, ul.name AS ulName, UPPER(TRIM(v.name)) AS nameKey
         FROM "Vehicle" v LEFT JOIN "UniteLocale" ul ON ul.id = v.ulId
         WHERE UPPER(TRIM(v.name)) IN (SELECT UPPER(TRIM(name)) FROM "Vehicle" GROUP BY UPPER(TRIM(name)) HAVING COUNT(*) > 1)
         ORDER BY nameKey, v.id`,
    );

    // Nom entre guillemets : une espace finale reste visible.
    for (const r of res.rows) {
        console.log(`  ${JSON.stringify(r.name)} | id : ${r.id} | plaque : ${r.plate ?? '—'} | UL : ${r.ulName ?? '—'}`);
    }

    const names = new Set(res.rows.map(r => r.nameKey)).size;
    console.log(`\nTotal : ${names} nom(s) en double, ${res.rows.length} véhicule(s).`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
