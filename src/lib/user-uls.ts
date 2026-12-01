/**
 * UL d'un compte (`UserUL` ⨝ `UniteLocale`) et choix de l'UL active.
 *
 * Partagé par `src/auth.ts` (JWT de session) et le serveur MCP (`src/lib/mcp/tokens.ts`),
 * qui construit la session du propriétaire d'un jeton sur son UL d'attache.
 */
import type { Client } from "@libsql/client";
import { db } from "@/lib/db";
import { isQrBlocked } from "@/lib/roles";
import { listsDtRole } from "@/lib/dt/roleList";

export type ULEntry = { id: string; name: string; slug: string; isHome: boolean; dtId?: string | null; dtCode?: string | null; roles?: string[] };

/**
 * DT sélectionnable d'un compte. `ulId` = UL réelle de cette DT sur laquelle la session
 * prend ses rôles quand la DT est active ; `session.user.ulId` y vaut l'UL d'appui de la DT
 * (`ul-<dtId>`, jamais l'id de la DT elle-même).
 */
export type DTEntry = { id: string; name: string; slug: string; ulId: string };

/**
 * Ids des UL d'une DT, UL d'appui comprise (périmètre de gestion d'un porteur DT).
 * `null` en cas d'erreur de lecture (l'appelant garde la valeur précédente).
 */
export async function fetchDtUlIds(client: Client, dtId: string): Promise<string[] | null> {
    try {
        const res = await client.execute({ sql: `SELECT id FROM "UniteLocale" WHERE dtId = ?`, args: [dtId] });
        return res.rows.map(r => r.id as string);
    } catch {
        return null;
    }
}

/** `client` : `prodDb` pour l'identité de session (`src/auth.ts`), toujours lue en prod. */
export async function fetchUserULs(userId: string, client: Client = db): Promise<ULEntry[]> {
    try {
        const res = await client.execute({
            sql: `SELECT ul.id, ul.name, ul.slug, ul.dtId, dt.name AS dtName, uu.is_home, uu.roles
                  FROM "UserUL" uu
                  JOIN "UniteLocale" ul ON ul.id = uu.ulId
                  LEFT JOIN "DirectionTerritoriale" dt ON dt.id = ul.dtId
                  WHERE uu.userId = ?
                  ORDER BY uu.is_home DESC, ul.name ASC`,
            args: [userId],
        });
        return res.rows.map(r => {
            const rolesStr = r.roles as string | null;
            const roles = rolesStr 
                ? rolesStr.split(',').map(role => role.trim()).filter(Boolean) 
                : undefined;
            return {
                id: r.id as string,
                name: r.name as string,
                slug: r.slug as string,
                isHome: !!r.is_home,
                dtId: (r.dtId as string) || null,
                // `dtCode` = nom de la DT (lecture seule, jointure).
                dtCode: (r.dtName as string) || null,
                roles,
            };
        });
    } catch {
        return [];
    }
}

/** Retourne l'ulId actif : UL d'appartenance (is_home=1) en priorité, sinon première UL disponible, sinon 'default' */
export function resolveActiveUL(uls: ULEntry[]): string {
    if (uls.length === 0) return 'default';
    const home = uls.find(u => u.isHome);
    return home ? home.id : uls[0].id;
}

/**
 * DT que le compte peut choisir dans le sélecteur.
 *
 * - Une DT par DT de ses UL où il porte le rôle DT (CSV `UserUL.roles` si non vide, sinon
 *   rôles globaux `UserRole` — même cascade que `computeSessionRoles`). `ulId` = UL porteuse,
 *   rattachement principal d'abord.
 * - SUPER_ADMIN : toutes les DT ayant au moins une UL (ses propres UL d'abord pour `ulId`).
 * - Une DT n'est proposée que si son UL d'appui existe (migration `add-dt-backing-ul.ts` passée).
 * - Compte INACTIF (home ou global) : aucune DT (home lue sans jointure DT).
 * - En cas d'erreur de lecture : `null` (l'appelant garde la valeur précédente : une panne
 *   n'est pas « aucune DT »).
 */
export async function fetchUserDTs(client: Client, userId: string, isSuperAdmin: boolean): Promise<DTEntry[] | null> {
    try {
        const [globalRes, homeRes, ulRes] = await Promise.all([
            client.execute({
                sql: `SELECT r.name FROM "UserRole" ur JOIN "Role" r ON ur.roleId = r.id WHERE ur.userId = ?`,
                args: [userId],
            }),
            // Ligne home lue SANS jointure sur la DT : une UL de rattachement sans DT porte
            // tout autant le blocage INACTIF.
            client.execute({
                sql: `SELECT roles FROM "UserUL" WHERE userId = ? AND is_home = 1`,
                args: [userId],
            }),
            client.execute({
                sql: `SELECT ul.id AS ulId, ul.dtId, dt.name AS dtName, dt.slug AS dtSlug, uu.is_home, uu.roles
                      FROM "UserUL" uu
                      JOIN "UniteLocale" ul ON ul.id = uu.ulId
                      JOIN "DirectionTerritoriale" dt ON dt.id = ul.dtId
                      JOIN "UniteLocale" bk ON bk.id = 'ul-' || dt.id AND bk.isDtStructure = 1
                      WHERE uu.userId = ?
                      ORDER BY uu.is_home DESC, ul.name ASC`,
                args: [userId],
            }),
        ]);
        const globalRoles = globalRes.rows.map(r => r.name as string);
        const parse = (raw: unknown): string[] =>
            typeof raw === 'string' ? raw.split(',').map(x => x.trim()).filter(Boolean) : [];

        const homeRoles = parse(homeRes.rows[0]?.roles);
        if (isQrBlocked([...homeRoles, ...globalRoles])) return [];

        const result = new Map<string, DTEntry>();
        for (const r of ulRes.rows) {
            const ulRoles = parse(r.roles);
            const effective = ulRoles.length > 0 ? ulRoles : globalRoles;
            if (!listsDtRole(effective)) continue;
            const id = r.dtId as string;
            if (!result.has(id)) {
                result.set(id, { id, name: r.dtName as string, slug: r.dtSlug as string, ulId: r.ulId as string });
            }
        }

        if (isSuperAdmin) {
            const all = await client.execute(
                `SELECT dt.id, dt.name, dt.slug, MIN(ul.id) AS anyUlId
                 FROM "DirectionTerritoriale" dt
                 JOIN "UniteLocale" ul ON ul.dtId = dt.id AND ul.isDtStructure = 0
                 JOIN "UniteLocale" bk ON bk.id = 'ul-' || dt.id AND bk.isDtStructure = 1
                 GROUP BY dt.id, dt.name, dt.slug
                 ORDER BY dt.name ASC`,
            );
            const own = new Map<string, string>();
            for (const r of ulRes.rows) if (!own.has(r.dtId as string)) own.set(r.dtId as string, r.ulId as string);
            for (const r of all.rows) {
                const id = r.id as string;
                if (result.has(id)) continue;
                result.set(id, { id, name: r.name as string, slug: r.slug as string, ulId: own.get(id) ?? (r.anyUlId as string) });
            }
        }

        return Array.from(result.values()).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    } catch {
        return null;
    }
}
