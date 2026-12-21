/**
 * Comptes de test @preview.local dans une base de PREVIEW (copie de la prod par PR).
 *
 * Lancé par le CI après les migrations de la PR (clé `[db] seed` de .openbot/deploy.toml),
 * ou à la main :  TURSO_DATABASE_URL=… TURSO_AUTH_TOKEN=… npx tsx scripts/seed-preview-users.ts
 *
 * Rejouable sans dommage ; rattache les comptes à la vraie UL Paris 18 de la copie
 * (logique : src/lib/previewSeed.ts). Refuse la base de prod et une URL absente.
 * Code de sortie : 0 succès, 1 échec, 2 refus (base de prod ou URL absente).
 */
import { createClient } from '@libsql/client';
import { isProdDatabaseUrl, PROD_DB_NAME } from '../src/lib/previewLogin';
import { seedPreviewUsers, PREVIEW_SEED_USERS } from '../src/lib/previewSeed';

async function main(): Promise<number> {
    const url = (process.env.TURSO_DATABASE_URL || '').trim();
    if (isProdDatabaseUrl(url)) {
        console.error(`❌ Refus : TURSO_DATABASE_URL absente, illisible ou base de prod (${PROD_DB_NAME}).`);
        return 2;
    }
    const host = new URL(url).hostname;
    console.log(`🔌 Base de preview : ${host}`);

    const db = createClient({ url, authToken: (process.env.TURSO_AUTH_TOKEN || '').trim() });
    try {
        const res = await seedPreviewUsers(db);
        console.log(`🏠 UL Paris 18 : ${res.ulId}${res.ulCreated ? ' (créée)' : ''}`);
        for (const u of PREVIEW_SEED_USERS) console.log(`  • ${u.email} → [${u.roles.join(', ')}]`);
        console.log(`✅ ${res.users} comptes preview à jour.`);
        return 0;
    } finally {
        db.close();
    }
}

main().then(
    (code) => process.exit(code),
    (err: unknown) => {
        console.error('❌ Seed en échec :', err instanceof Error ? err.message : String(err));
        process.exit(1);
    },
);
