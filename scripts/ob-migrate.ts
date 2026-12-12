/**
 * Exécutant de migrations ciblées pour la CI (`npm run --silent ob:migrate -- <fichiers…>`).
 *
 * N'applique que les fichiers passés en arguments (ou listés dans `OB_MIGRATION_FILES`),
 * dans l'ordre reçu, en journalisant chaque exécution dans `_ob_migrations` (nom, sha256, date).
 * Sans argument, n'applique rien.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createClient } from '@libsql/client';

function resolveFiles(): string[] {
    const cliFiles = process.argv.slice(2).map((f) => f.trim()).filter(Boolean);
    if (cliFiles.length > 0) return cliFiles;

    const envList = process.env.OB_MIGRATION_FILES;
    if (!envList) return [];
    return envList
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
}

function resolveDbConfig(): { url: string; authToken?: string } {
    const urlVar = process.env.OB_ENV_MIGRATE_URL;
    const tokenVar = process.env.OB_ENV_TOKEN;

    const url = (urlVar ? process.env[urlVar] : undefined) || process.env.DATABASE_URL;
    const authToken = (tokenVar ? process.env[tokenVar] : undefined) || process.env.DATABASE_AUTH_TOKEN;

    if (!url) {
        throw new Error(
            `URL de base manquante (${urlVar ? `${urlVar} ou ` : ''}DATABASE_URL requis ; aucun repli sur .env)`
        );
    }

    const isLocalFile = url.startsWith('file:') || url === ':memory:';
    if (!isLocalFile && !authToken) {
        throw new Error(
            `Jeton de base manquant (${tokenVar ? `${tokenVar} ou ` : ''}DATABASE_AUTH_TOKEN requis)`
        );
    }

    return { url, authToken };
}

function sha256File(filePath: string): string {
    const content = readFileSync(filePath);
    return createHash('sha256').update(content).digest('hex');
}

async function main(): Promise<void> {
    const files = resolveFiles();
    if (files.length === 0) {
        return;
    }

    const { url, authToken } = resolveDbConfig();
    const db = createClient({ url, authToken });

    try {
        await db.execute(`
            CREATE TABLE IF NOT EXISTS "_ob_migrations" (
                name TEXT PRIMARY KEY,
                sha256 TEXT NOT NULL,
                applied_at TEXT NOT NULL
            )
        `);

        const pending: Array<{ file: string; sha256: string }> = [];
        for (const file of files) {
            const sha256 = sha256File(file);
            const existing = await db.execute({
                sql: `SELECT sha256 FROM "_ob_migrations" WHERE name = ?`,
                args: [file],
            });
            if (existing.rows.length > 0) {
                const recorded = String(existing.rows[0].sha256);
                if (recorded !== sha256) {
                    throw new Error(
                        `Migration déjà appliquée modifiée : ${file} (attendu ${recorded}, reçu ${sha256})`
                    );
                }
                continue;
            }
            pending.push({ file, sha256 });
        }

        const childEnv: NodeJS.ProcessEnv = {
            ...process.env,
            DATABASE_URL: url,
            TURSO_DATABASE_URL: url,
        };
        if (authToken !== undefined) {
            childEnv.DATABASE_AUTH_TOKEN = authToken;
            childEnv.TURSO_AUTH_TOKEN = authToken;
        }
        if (process.env.OB_ENV_MIGRATE_URL) {
            childEnv[process.env.OB_ENV_MIGRATE_URL] = url;
        }
        if (process.env.OB_ENV_TOKEN && authToken !== undefined) {
            childEnv[process.env.OB_ENV_TOKEN] = authToken;
        }

        for (const { file, sha256 } of pending) {
            execFileSync('npx', ['--no-install', 'tsx', file, '--apply'], {
                stdio: 'inherit',
                env: childEnv,
            });
            await db.execute({
                sql: `INSERT INTO "_ob_migrations" (name, sha256, applied_at) VALUES (?, ?, ?)`,
                args: [file, sha256, new Date().toISOString()],
            });
        }
    } finally {
        db.close();
    }
}

main().catch((error: unknown) => {
    console.error('❌ ob:migrate échoué :', error instanceof Error ? error.message : String(error));
    process.exit(1);
});
