/**
 * Comptes de test `@preview.local` insérés dans une base de preview, copie de la prod
 * recréée à chaque déploiement de PR (`scripts/seed-preview-users.ts`, clé `[db] seed`).
 *
 * Rejouable sans dommage : upserts uniquement, rien d'autre n'est supprimé que les
 * anciens comptes preview abandonnés. Les comptes sont rattachés à la VRAIE UL Paris 18
 * de la copie (retrouvée par id, slug ou nom), créée seulement si elle n'existe pas.
 */
import type { Client } from "@libsql/client";

export const PARIS_18_UL_ID = "ul-paris-18";

/** Comptes preview et rôles portés sur l'UL Paris 18 (et en rôles globaux). */
export const PREVIEW_SEED_USERS: ReadonlyArray<{ id: string; email: string; name: string; roles: string[] }> = [
    { id: 'preview-user-superadmin', email: 'preview-superadmin@preview.local', name: 'Super Admin Preview', roles: ['SUPER_ADMIN', 'CHVL'] },
    { id: 'preview-user-admin', email: 'preview-admin@preview.local', name: 'Admin Preview', roles: ['ADMIN', 'CHVL'] },
    { id: 'preview-user-president', email: 'preview-president@preview.local', name: 'Président Preview', roles: ['PRESIDENT', 'CHVL'] },
    { id: 'preview-user-tresorier', email: 'preview-tresorier@preview.local', name: 'Trésorier Preview', roles: ['TRESORIER'] },
    { id: 'preview-user-respo', email: 'preview-respo@preview.local', name: 'Responsable Preview', roles: ['RESPO'] },
    { id: 'preview-user-cadre', email: 'preview-cadre@preview.local', name: 'Cadre Preview', roles: ['CADRE', 'CHVL'] },
    { id: 'preview-user-resp-vehicule', email: 'preview-resp-vehicule@preview.local', name: 'Resp. Véhicule Preview', roles: ['RESP_VEHICULE'] },
    { id: 'preview-user-resp-uniforme', email: 'preview-resp-uniforme@preview.local', name: 'Resp. Uniforme Preview', roles: ['RESP_UNIFORME'] },
    { id: 'preview-user-resp-inventaire', email: 'preview-resp-inventaire@preview.local', name: 'Resp. Inventaire Preview', roles: ['RESP_INVENTAIRE'] },
    { id: 'preview-user-resp-mission', email: 'preview-resp-mission@preview.local', name: 'Resp. Mission Preview', roles: ['RESP_MISSION'] },
    { id: 'preview-user-resp-communication', email: 'preview-resp-communication@preview.local', name: 'Resp. Communication Preview', roles: ['RESP_COMMUNICATION'] },
    { id: 'preview-user-chvl', email: 'preview-chvl@preview.local', name: 'Chauffeur Preview', roles: ['CHVL'] },
    { id: 'preview-user-ci', email: 'preview-ci@preview.local', name: 'CI/RPAPS Preview', roles: ['CI/RPAPS'] },
    { id: 'preview-user-inactif', email: 'preview-inactif@preview.local', name: 'Inactif Preview', roles: ['INACTIF'] },
];

/** Rôles récents qu'une base peut ne pas encore porter (id de ligne `Role` → nom). */
const ENSURED_ROLES: ReadonlyArray<[string, string]> = [
    ['role-respo', 'RESPO'],
    ['role-resp_vehicule', 'RESP_VEHICULE'],
    ['role-resp_uniforme', 'RESP_UNIFORME'],
    ['role-resp_inventaire', 'RESP_INVENTAIRE'],
    ['role-resp_mission', 'RESP_MISSION'],
    ['role-resp_communication', 'RESP_COMMUNICATION'],
];

const LEGACY_USER_IDS = ['preview-user-secouriste'];

/**
 * Id de l'UL Paris 18 de la base : par id `ul-paris-18`, sinon slug `paris-18`, sinon nom
 * « Paris 18 » / « Paris 18ème » (hors UL d'appui de DT). Créée seulement si aucune n'existe.
 */
export async function resolveParis18UlId(client: Client): Promise<{ id: string; created: boolean }> {
    const res = await client.execute({
        sql: `SELECT id FROM "UniteLocale"
              WHERE COALESCE(isDtStructure, 0) = 0
                AND (id = ? OR lower(slug) = 'paris-18'
                     OR lower(trim(name)) IN ('paris 18', 'paris 18e', 'paris 18ème', 'paris 18eme', 'ul paris 18'))
              ORDER BY CASE WHEN id = ? THEN 0 WHEN lower(slug) = 'paris-18' THEN 1 ELSE 2 END
              LIMIT 1`,
        args: [PARIS_18_UL_ID, PARIS_18_UL_ID],
    });
    const found = res.rows[0]?.id as string | undefined;
    if (found) return { id: found, created: false };
    await client.execute({
        sql: `INSERT INTO "UniteLocale" (id, name, slug) VALUES (?, 'Paris 18ème', 'paris-18')`,
        args: [PARIS_18_UL_ID],
    });
    return { id: PARIS_18_UL_ID, created: true };
}

export type PreviewSeedResult = { ulId: string; ulCreated: boolean; users: number };

/** Insère ou rafraîchit les comptes preview sur l'UL Paris 18 de la base. */
export async function seedPreviewUsers(client: Client, today: string = new Date().toISOString().slice(0, 10)): Promise<PreviewSeedResult> {
    const { id: ulId, created } = await resolveParis18UlId(client);

    for (const legacyId of LEGACY_USER_IDS) {
        await client.execute({ sql: `DELETE FROM "UserRole" WHERE userId = ?`, args: [legacyId] });
        await client.execute({ sql: `DELETE FROM "UserUL" WHERE userId = ?`, args: [legacyId] });
        await client.execute({ sql: `DELETE FROM "User" WHERE id = ?`, args: [legacyId] });
    }

    for (const [roleId, roleName] of ENSURED_ROLES) {
        await client.execute({
            sql: `INSERT INTO "Role" (id, name) SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM "Role" WHERE name = ?)`,
            args: [roleId, roleName, roleName],
        });
    }

    for (const u of PREVIEW_SEED_USERS) {
        // Papiers validés aujourd'hui : aucun rôle n'en est dispensé pour emprunter.
        // Upsert (pas de REPLACE) : un DELETE implicite déclencherait les cascades.
        await client.execute({
            sql: `INSERT INTO "User" (id, email, name, papiers_valides, last_validation, validated_by, start_date_invalidation_process)
                  VALUES (?, ?, ?, 1, ?, 'System Preview', NULL)
                  ON CONFLICT(id) DO UPDATE SET email = excluded.email, name = excluded.name,
                      papiers_valides = 1, last_validation = excluded.last_validation,
                      validated_by = excluded.validated_by, start_date_invalidation_process = NULL`,
            args: [u.id, u.email, u.name, today],
        });
        // Une seule UL, celle de rattachement : on retire tout autre rattachement résiduel.
        await client.execute({ sql: `DELETE FROM "UserUL" WHERE userId = ? AND ulId <> ?`, args: [u.id, ulId] });
        await client.execute({
            sql: `INSERT INTO "UserUL" (userId, ulId, is_home, roles) VALUES (?, ?, 1, ?)
                  ON CONFLICT(userId, ulId) DO UPDATE SET is_home = 1, roles = excluded.roles`,
            args: [u.id, ulId, u.roles.join(',')],
        });
        // Rôles globaux exacts (repli de session, et rôle de conduite lu dans UserRole seul).
        await client.execute({ sql: `DELETE FROM "UserRole" WHERE userId = ?`, args: [u.id] });
        for (const roleName of u.roles) {
            await client.execute({
                sql: `INSERT OR IGNORE INTO "UserRole" (userId, roleId) SELECT ?, id FROM "Role" WHERE name = ?`,
                args: [u.id, roleName],
            });
        }
    }

    return { ulId, ulCreated: created, users: PREVIEW_SEED_USERS.length };
}
