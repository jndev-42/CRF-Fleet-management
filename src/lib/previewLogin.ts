/**
 * Connexion en preview avec n'importe quel compte de la base (copie de la prod par PR).
 *
 * Fermée par défaut : il faut DEUX signaux preview indépendants — la variable de l'appli
 * (`NEXT_PUBLIC_APP_ENV=preview`) ET l'environnement d'exécution Vercel (`VERCEL_ENV=preview`) —
 * et une base qui n'est pas celle de la prod. Hors de ce cas, ni liste, ni connexion.
 */
import type { Client } from "@libsql/client";

/** Nom de la base Turso de production (`.openbot/deploy.toml`, `[db] prod`). */
export const PROD_DB_NAME = "cr-chauffeur";

/** Seuls les comptes de ce domaine sont proposés : la session refuse les autres. */
const ALLOWED_DOMAIN = "@croix-rouge.fr";

/** Nombre maximal de comptes affichés pour une recherche. */
export const PREVIEW_SEARCH_LIMIT = 30;

type Env = Record<string, string | undefined>;

/** Vrai si l'URL vise la base de prod (`libsql://cr-chauffeur-<org>.<région>.turso.io`). Illisible = prod. */
export function isProdDatabaseUrl(url: string | undefined): boolean {
    const raw = (url ?? "").trim();
    if (!raw) return true;
    let host: string;
    try {
        host = new URL(raw).hostname.toLowerCase();
    } catch {
        return true;
    }
    if (!host) return true;
    const label = host.split(".")[0];
    return label === PROD_DB_NAME || label.startsWith(`${PROD_DB_NAME}-`);
}

/** La connexion par choix de compte est-elle ouverte ? Évalué côté serveur, à chaque appel. */
export function isPreviewLoginEnabled(env: Env = process.env): boolean {
    return env.NEXT_PUBLIC_APP_ENV === "preview"
        && env.VERCEL_ENV === "preview"
        && !isProdDatabaseUrl(env.TURSO_DATABASE_URL);
}

export type PreviewAccount = {
    email: string;
    name: string;
    ulName: string | null;
    roles: string[];
};

/** Échappe `%`, `_` et `\` pour un `LIKE … ESCAPE '\'`. */
function likeEscape(s: string): string {
    return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * Comptes `@croix-rouge.fr` dont le nom ou l'email contient `query` (insensible à la casse),
 * avec leur UL de rattachement et les rôles qu'ils y portent. Moins de 2 caractères : rien.
 */
export async function searchPreviewAccounts(
    client: Client,
    query: string,
    limit: number = PREVIEW_SEARCH_LIMIT,
): Promise<PreviewAccount[]> {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const pattern = `%${likeEscape(q)}%`;
    const res = await client.execute({
        sql: `SELECT u.email, u.name, ul.name AS ulName, uu.roles
              FROM "User" u
              LEFT JOIN "UserUL" uu ON uu.userId = u.id AND uu.is_home = 1
              LEFT JOIN "UniteLocale" ul ON ul.id = uu.ulId
              WHERE lower(u.email) LIKE ? ESCAPE '\\'
                AND (lower(u.email) LIKE ? ESCAPE '\\' OR lower(COALESCE(u.name, '')) LIKE ? ESCAPE '\\')
              GROUP BY u.id
              ORDER BY lower(COALESCE(u.name, u.email))
              LIMIT ?`,
        args: [`%${likeEscape(ALLOWED_DOMAIN)}`, pattern, pattern, limit],
    });
    return res.rows.map((r) => ({
        email: r.email as string,
        name: (r.name as string | null) || (r.email as string),
        ulName: (r.ulName as string | null) ?? null,
        roles: ((r.roles as string | null) ?? "").split(",").map((x) => x.trim()).filter(Boolean),
    }));
}

/** Compte existant et sélectionnable pour cet email, ou `null` (absent, ou hors `@croix-rouge.fr`). */
export async function findPreviewAccount(
    client: Client,
    email: string,
): Promise<{ email: string; name: string } | null> {
    const normalized = email.trim().toLowerCase();
    if (!normalized.endsWith(ALLOWED_DOMAIN)) return null;
    const res = await client.execute({
        sql: `SELECT email, name FROM "User" WHERE lower(email) = ? LIMIT 1`,
        args: [normalized],
    });
    const row = res.rows[0];
    if (!row) return null;
    return { email: row.email as string, name: (row.name as string | null) || (row.email as string) };
}
