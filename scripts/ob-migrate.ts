/**
 * Exécutant de migrations ciblées pour la CI (`npm run --silent ob:migrate -- <fichiers…>`).
 *
 * N'applique que les fichiers passés en arguments (ou listés dans `OB_MIGRATION_FILES`),
 * dans l'ordre reçu, en journalisant chaque exécution dans `_ob_migrations` (nom, sha256, date).
 * Sans argument, n'applique rien.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';

const MIGRATION_TIMEOUT_MS = 120_000;

export function normalizeMigrationPath(raw: string): string {
    const posix = path.posix.normalize(raw.trim().replace(/\\/g, '/'));
    if (!posix || posix === '.' || posix === '..') {
        throw new Error(`Chemin de migration invalide : ${raw}`);
    }
    if (posix.startsWith('-')) {
        throw new Error(`Chemin de migration invalide (commence par '-') : ${raw}`);
    }
    return posix;
}

export function resolveFiles(
    argv: string[] = process.argv.slice(2),
    envFiles: string | undefined = process.env.OB_MIGRATION_FILES
): string[] {
    const cliFiles = argv.map((f) => f.trim()).filter(Boolean);
    const rawFiles =
        cliFiles.length > 0
            ? cliFiles
            : envFiles
                ? envFiles
                    .split(/\r?\n/)
                    .map((line) => line.trim())
                    .filter(Boolean)
                : [];

    const seen = new Set<string>();
    const normalized: string[] = [];
    for (const raw of rawFiles) {
        const key = normalizeMigrationPath(raw);
        if (!seen.has(key)) {
            seen.add(key);
            normalized.push(key);
        }
    }
    return normalized;
}

export function resolveDbConfig(env: Record<string, string | undefined> = process.env): { url: string; authToken?: string } {
    const urlVar = env.OB_ENV_MIGRATE_URL?.trim();
    const tokenVar = env.OB_ENV_TOKEN?.trim();

    const url = urlVar ? env[urlVar]?.trim() : env.DATABASE_URL?.trim();
    const authToken = tokenVar ? env[tokenVar]?.trim() : env.DATABASE_AUTH_TOKEN?.trim();

    if (!url) {
        const expected = urlVar ?? 'DATABASE_URL';
        throw new Error(`URL de base manquante (${expected} requis ; aucun repli sur .env)`);
    }

    if (url === ':memory:' || url.startsWith('file::memory:')) {
        throw new Error(
            'URL :memory: non supportée par ob:migrate (les sous-processus ne partagent pas une base en mémoire ; utiliser une URL file: en local)'
        );
    }

    const isLocalFile = url.startsWith('file:');
    if (!isLocalFile && !authToken) {
        const expected = tokenVar ?? 'DATABASE_AUTH_TOKEN';
        throw new Error(`Jeton de base manquant (${expected} requis)`);
    }

    return { url, authToken: authToken || undefined };
}

function sha256File(filePath: string): string {
    const content = readFileSync(filePath);
    return createHash('sha256').update(content).digest('hex');
}

function isUniqueConstraintError(error: unknown): boolean {
    const msg = error instanceof Error ? error.message : String(error);
    return /UNIQUE constraint failed|PRIMARY KEY constraint failed|SQLITE_CONSTRAINT/i.test(msg);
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
            OB_NO_DOTENV: '1',
            DATABASE_URL: url,
            TURSO_DATABASE_URL: url,
        };
        const urlVar = process.env.OB_ENV_MIGRATE_URL?.trim();
        const tokenVar = process.env.OB_ENV_TOKEN?.trim();

        if (authToken !== undefined) {
            childEnv.DATABASE_AUTH_TOKEN = authToken;
            childEnv.TURSO_AUTH_TOKEN = authToken;
            if (tokenVar) {
                childEnv[tokenVar] = authToken;
            }
        } else {
            delete childEnv.DATABASE_AUTH_TOKEN;
            delete childEnv.TURSO_AUTH_TOKEN;
            if (tokenVar) {
                delete childEnv[tokenVar];
            }
        }
        if (urlVar) {
            childEnv[urlVar] = url;
        }

        for (const { file, sha256 } of pending) {
            const resolvedScript = path.resolve(file);
            execFileSync('npx', ['--no-install', 'tsx', resolvedScript, '--apply'], {
                stdio: ['ignore', 'inherit', 'inherit'],
                env: childEnv,
                timeout: MIGRATION_TIMEOUT_MS,
            });
            try {
                await db.execute({
                    sql: `INSERT INTO "_ob_migrations" (name, sha256, applied_at) VALUES (?, ?, ?)`,
                    args: [file, sha256, new Date().toISOString()],
                });
            } catch (error: unknown) {
                if (!isUniqueConstraintError(error)) {
                    throw error;
                }
                const concurrent = await db.execute({
                    sql: `SELECT sha256 FROM "_ob_migrations" WHERE name = ?`,
                    args: [file],
                });
                const recorded = concurrent.rows[0] ? String(concurrent.rows[0].sha256) : undefined;
                if (recorded !== sha256) {
                    throw new Error(
                        `Conflit concurrent sur _ob_migrations pour ${file} (attendu ${sha256}, enregistré ${recorded ?? 'absent'})`
                    );
                }
            }
        }
    } finally {
        db.close();
    }
}

function isDirectRun(): boolean {
    const entry = process.argv[1];
    if (!entry) return false;
    try {
        const selfPath = realpathSync(fileURLToPath(import.meta.url));
        const candidates = [entry, `${entry}.ts`, `${entry}.mts`, `${entry}.js`];
        for (const candidate of candidates) {
            if (existsSync(candidate) && realpathSync(candidate) === selfPath) {
                return true;
            }
        }
    } catch {
        return false;
    }
    return false;
}

if (isDirectRun()) {
    main().catch((error: unknown) => {
        console.error('❌ ob:migrate échoué :', error instanceof Error ? error.message : String(error));
        process.exit(1);
    });
}
