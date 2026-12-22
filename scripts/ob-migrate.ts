/**
 * Exécutant ciblé des migrations pour la CI (`npm run --silent ob:migrate -- <fichiers…>`).
 *
 * N'applique QUE les fichiers explicitement reçus en arguments (ou via `OB_MIGRATION_FILES`),
 * dans l'ordre reçu. Sans fichier, n'applique rien.
 *
 * Journalise chaque migration dans `_ob_migrations (name, sha256, applied_at)` :
 *   - déjà appliquée avec le même sha256 → ignorée (idempotente) ;
 *   - déjà appliquée avec un autre sha256 → échec sans rien appliquer.
 *
 * Lit l'URL et le jeton exclusivement dans l'environnement fourni par la CI
 * (`OB_ENV_MIGRATE_URL` / `DATABASE_URL` et `OB_ENV_TOKEN` / `DATABASE_AUTH_TOKEN`),
 * sans jamais charger `.env` ni se replier sur une base locale.
 */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { createClient } from '@libsql/client';

const execFileAsync = promisify(execFile);

function collectFiles(): string[] {
    const cliArgs = process.argv.slice(2).map(s => s.trim()).filter(Boolean);
    if (cliArgs.length > 0) return cliArgs;
    const fromEnv = (process.env.OB_MIGRATION_FILES ?? '')
        .split(/\r?\n/)
        .map(s => s.trim())
        .filter(Boolean);
    return fromEnv;
}

function isLocalUrl(url: string): boolean {
    return url.startsWith('file:') || url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1');
}

function sha256File(filePath: string): string {
    const content = readFileSync(filePath);
    return createHash('sha256').update(content).digest('hex');
}

async function main() {
    const files = collectFiles();
    if (files.length === 0) {
        console.log('ob:migrate : aucun fichier de migration à appliquer.');
        return;
    }

    const urlVar = process.env.OB_ENV_MIGRATE_URL || 'TURSO_DATABASE_URL';
    const tokenVar = process.env.OB_ENV_TOKEN || 'TURSO_AUTH_TOKEN';

    const dbUrl = (process.env[urlVar] || process.env.DATABASE_URL || '').trim();
    const dbToken = (process.env[tokenVar] || process.env.DATABASE_AUTH_TOKEN || '').trim();

    if (!dbUrl) {
        console.error(`❌ ob:migrate : URL de base manquante (${urlVar} / DATABASE_URL).`);
        process.exit(1);
    }
    if (!isLocalUrl(dbUrl) && !dbToken) {
        console.error(`❌ ob:migrate : jeton de base manquant (${tokenVar} / DATABASE_AUTH_TOKEN).`);
        process.exit(1);
    }

    const db = createClient({
        url: dbUrl,
        authToken: dbToken || undefined,
    });

    await db.execute(`
        CREATE TABLE IF NOT EXISTS "_ob_migrations" (
            "name"       TEXT PRIMARY KEY,
            "sha256"     TEXT NOT NULL,
            "applied_at" TEXT NOT NULL
        )
    `);

    const resolved = files.map(raw => {
        const abs = path.resolve(process.cwd(), raw);
        const rel = path.relative(process.cwd(), abs).split(path.sep).join('/');
        return { raw, abs, name: rel, sha256: sha256File(abs) };
    });

    // Vérifier d'abord tous les hashes avant d'appliquer quoi que ce soit.
    const toApply: typeof resolved = [];
    for (const item of resolved) {
        const existing = await db.execute({
            sql: `SELECT sha256 FROM "_ob_migrations" WHERE name = ?`,
            args: [item.name],
        });
        if (existing.rows.length > 0) {
            const storedHash = String(existing.rows[0].sha256);
            if (storedHash !== item.sha256) {
                console.error(`❌ ob:migrate : la migration "${item.name}" a déjà été appliquée avec un autre sha256 (attendu ${storedHash}, reçu ${item.sha256}).`);
                process.exit(1);
            }
            console.log(`⏭️  ob:migrate : déjà appliquée (${item.name})`);
            continue;
        }
        toApply.push(item);
    }

    const childEnv: NodeJS.ProcessEnv = {
        ...process.env,
        TURSO_DATABASE_URL: dbUrl,
        TURSO_AUTH_TOKEN: dbToken,
        DATABASE_URL: dbUrl,
        DATABASE_AUTH_TOKEN: dbToken,
        [urlVar]: dbUrl,
        [tokenVar]: dbToken,
    };

    for (const item of toApply) {
        console.log(`▶️  ob:migrate : exécution de ${item.name} --apply`);
        const { stdout, stderr } = await execFileAsync('npx', ['tsx', item.abs, '--apply'], {
            env: childEnv,
        });
        if (stdout) process.stdout.write(stdout);
        if (stderr) process.stderr.write(stderr);

        await db.execute({
            sql: `INSERT INTO "_ob_migrations" (name, sha256, applied_at) VALUES (?, ?, ?)`,
            args: [item.name, item.sha256, new Date().toISOString()],
        });
        console.log(`✅ ob:migrate : enregistrée (${item.name})`);
    }
}

main().catch((error: unknown) => {
    console.error('❌ ob:migrate échoué :', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
