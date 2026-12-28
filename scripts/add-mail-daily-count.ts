/**
 * Migration production — compteur journalier de mails (v5.79.0) :
 *   - table `MailDailyCount` (`day` = jour Europe/Paris, `sent`, `refused`).
 *
 * Idempotente : ne crée la table que si elle manque.
 *
 * À exécuter AVANT le déploiement de la v5.79.0 : sans la table, les mails partent quand même
 * mais ne sont pas comptés, et le compteur de l'onglet « Journal d'audit »
 * (/api/audit-logs/mail-counts) répond 500 ; le journal, lui, s'affiche.
 *
 * Usage :
 *   npx tsx scripts/add-mail-daily-count.ts                       # .env, dry-run
 *   npx tsx scripts/add-mail-daily-count.ts --apply               # applique, puis vérifie
 *   npx tsx scripts/add-mail-daily-count.ts --env .env.preview --apply
 */
import { createClient } from '@libsql/client';
import dotenv from 'dotenv';
import { MAIL_DAILY_COUNT_DDL, MAIL_DAILY_COUNT_TABLE } from '../src/lib/mail/dailyCountSchema';

const envFile = (() => {
    const i = process.argv.indexOf('--env');
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : '.env';
})();
dotenv.config({ path: envFile });

async function main() {
    const apply = process.argv.includes('--apply');
    console.log(`Migration (${envFile}) : compteur journalier de mails ${apply ? '(--apply)' : '(dry-run)'}`);

    const db = createClient({
        url: process.env.TURSO_DATABASE_URL!,
        authToken: process.env.TURSO_AUTH_TOKEN,
    });
    const hasTable = async () => (await db.execute({
        sql: `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`,
        args: [MAIL_DAILY_COUNT_TABLE],
    })).rows.length > 0;

    const present = await hasTable();
    console.log(`  table ${MAIL_DAILY_COUNT_TABLE} : ${present ? 'présente' : 'ABSENTE'}`);
    if (present) {
        console.log('Rien à faire — base déjà à jour');
        return;
    }

    if (!apply) {
        console.log(`\nPlan (aucune écriture) :\n  ${MAIL_DAILY_COUNT_DDL.replace(/\s+/g, ' ')}`);
        console.log('\nRelancer avec --apply pour exécuter.');
        return;
    }

    await db.execute(MAIL_DAILY_COUNT_DDL);
    if (!(await hasTable())) {
        console.error(`Table ${MAIL_DAILY_COUNT_TABLE} absente après création — migration NON valide`);
        process.exit(1);
    }
    console.log('Table créée et confirmée');
}

main().catch((error: unknown) => {
    console.error('Migration échouée :', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
