import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { isAdminOrAbove, canAccessAdminPanel, canManageVehicles, canManageReservations, canManageDtRole, resolveRoles, isSuperAdmin, MANAGEABLE_ROLES, ROLES } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { listsDtRole } from '@/lib/dt/roleList';
import { withAudit } from '@/lib/audit/log';
import { isVpspVehicle } from '@/lib/vehicleBorrowEligibility';
import { parseUlIds, USER_UL_IDS_SQL } from '@/lib/eligibleDrivers';
import { parisDay } from '@/lib/maintenanceUtils';

/** Zod schema for creating a new user */
const createUserSchema = z.object({
    email: z.string().email('Email invalide'),
    name: z.string().min(1, 'Le nom est requis').max(100),
    roles: z.array(z.string()).optional().default([]),
    ulId: z.string().optional().nullable(),
});

/** GET /api/users — `canAccessAdminPanel` (SUPER_ADMIN, ADMIN, PRESIDENT, CADRE) : liste tous les utilisateurs avec leurs rôles.
 *  ?drivers=true  → retourne uniquement les utilisateurs ayant le rôle CHVL ou CHVPSP
 *  ?vehicleType=VL|VPSP → uniquement les chauffeurs CHVL / CHVPSP
 *
 *  Gestionnaires de flotte sans accès au panneau (RESP_VEHICULE) : seules les listes
 *  de chauffeurs filtrées (`drivers`/`vehicleType`) des sélecteurs leur sont ouvertes,
 *  limitées à l'UL de session et réduites à `{ id, name, email }`. Sans filtre, 403.
 *  Les responsables de désinfection ont leurs propres routes (`…/desinf-responsables`). */
export async function GET(request: Request) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const roles = session.user.roles || [];
        const { searchParams } = new URL(request.url);
        const driversOnly = searchParams.get('drivers') === 'true';
        const vehicleType = searchParams.get('vehicleType')?.toUpperCase();

        let roleFilter: string[] | null = null;
        if (vehicleType === 'VPSP') roleFilter = ['CHVPSP'];
        else if (vehicleType === 'VL') roleFilter = ['CHVL'];
        else if (driversOnly) roleFilter = ['CHVL', 'CHVPSP'];

        if (!canAccessAdminPanel(roles)) {
            const isFleetManager = canManageVehicles(roles) || canManageReservations(roles);
            // `Vehicle.type` est libre (« VPSP 4x4 », « Utilitaire »…) : on applique ici la
            // règle d'éligibilité (`isVpspVehicle`) plutôt que l'égalité stricte VL/VPSP.
            const managerFilter = vehicleType
                ? (isVpspVehicle(vehicleType) ? ['CHVPSP'] : ['CHVL'])
                : roleFilter;
            if (!isFleetManager || !managerFilter) {
                return forbiddenResponse();
            }
            return NextResponse.json({ users: await listMembersOfUl(managerFilter, session.user.ulId) });
        }

        // Lecture seule : les lignes `Role` sont des données créées par les scripts de
        // migration (ex. scripts/add-resp-inventaire-role.ts), jamais par une route.
        // Un rôle absent de la table n'est simplement pas proposé (`availableRoles`).
        const usersRes = await db.execute(
            roleFilter
                ? {
                    sql: `
                        SELECT
                            u.id,
                            u.email,
                            u.name,
                            u.createdAt,
                            u.papiers_valides,
                            u.last_validation,
                            u.start_date_invalidation_process,
                            u.validated_by,
                            GROUP_CONCAT(r.name) as roles,
                            home_ul.ulId as homeUlId,
                            home_ul.roles as homeUlRoles,
                            home_ul_info.name as homeUlName,
                            ${USER_UL_IDS_SQL} as ulIds
                        FROM "User" u
                        LEFT JOIN "UserRole" ur ON u.id = ur.userId
                        LEFT JOIN "Role" r ON ur.roleId = r.id
                        LEFT JOIN "UserUL" home_ul ON u.id = home_ul.userId AND home_ul.is_home = 1
                        LEFT JOIN "UniteLocale" home_ul_info ON home_ul.ulId = home_ul_info.id
                        WHERE u.id IN (
                            SELECT DISTINCT ur2.userId
                            FROM "UserRole" ur2
                            JOIN "Role" r2 ON ur2.roleId = r2.id
                            WHERE r2.name IN (${roleFilter.map(() => '?').join(', ')})
                        )
                        GROUP BY u.id
                        ORDER BY u.email ASC
                    `,
                    args: roleFilter,
                }
                : `
                    SELECT
                        u.id,
                        u.email,
                        u.name,
                        u.createdAt,
                        u.papiers_valides,
                        u.last_validation,
                        u.start_date_invalidation_process,
                        u.validated_by,
                        GROUP_CONCAT(r.name) as roles,
                        home_ul.ulId as homeUlId,
                        home_ul.roles as homeUlRoles,
                        home_ul_info.name as homeUlName,
                        ${USER_UL_IDS_SQL} as ulIds
                    FROM "User" u
                    LEFT JOIN "UserRole" ur ON u.id = ur.userId
                    LEFT JOIN "Role" r ON ur.roleId = r.id
                    LEFT JOIN "UserUL" home_ul ON u.id = home_ul.userId AND home_ul.is_home = 1
                    LEFT JOIN "UniteLocale" home_ul_info ON home_ul.ulId = home_ul_info.id
                    GROUP BY u.id
                    ORDER BY u.email ASC
                `
        );

        const rolesRes = await db.execute(`SELECT name FROM "Role"`);
        const isSuper = isSuperAdmin(roles);
        const dbRoles = new Set(rolesRes.rows.map(r => r.name as string));
        const availableRoles = MANAGEABLE_ROLES
            .filter(roleName => dbRoles.has(roleName))
            .filter(roleName => isSuper || roleName !== 'SUPER_ADMIN')
            // Le rôle DT n'est proposé qu'à qui peut l'attribuer (SUPER_ADMIN, ADMIN+DT).
            .filter(roleName => roleName !== ROLES.DT || canManageDtRole(roles));

        const users = usersRes.rows.map(row => {
            const globalRolesList = row.roles ? (row.roles as string).split(',').map(x => x.trim()).filter(Boolean) : [];
            const homeUlRolesList = row.homeUlRoles ? (row.homeUlRoles as string).split(',').map(x => x.trim()).filter(Boolean) : [];
            const combinedRoles = Array.from(new Set([...globalRolesList, ...homeUlRolesList]));

            return {
                id: row.id,
                email: row.email,
                name: row.name,
                createdAt: row.createdAt,
                papiers_valides: row.papiers_valides !== null ? Number(row.papiers_valides) : 1,
                last_validation: row.last_validation ?? null,
                start_date_invalidation_process: row.start_date_invalidation_process ?? null,
                validated_by: row.validated_by ?? null,
                roles: combinedRoles,
                homeUlId: row.homeUlId ?? null,
                homeUlName: row.homeUlName ?? null,
                ulIds: parseUlIds(row.ulIds),
            };
        });

        return NextResponse.json({ users, availableRoles });
    } catch (error) {
        console.error('Error fetching users:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la récupération des utilisateurs' },
            { status: 500 }
        );
    }
}

/**
 * Membres de l'UL `ulId` — restreints aux chauffeurs `roleFilter` s'il est fourni —,
 * réduits aux champs que consomment les sélecteurs. Sans UL de session (absente ou
 * sentinelle `default`), liste vide : on n'expose pas les membres d'une UL par défaut.
 */
async function listMembersOfUl(roleFilter: string[] | null, ulId: string | undefined) {
    if (!ulId || ulId === 'default') return [];
    const roleClause = roleFilter
        ? `AND u.id IN (
                SELECT ur.userId FROM "UserRole" ur
                JOIN "Role" r ON ur.roleId = r.id
                WHERE r.name IN (${roleFilter.map(() => '?').join(', ')})
            )`
        : '';
    const res = await db.execute({
        sql: `
            SELECT u.id, u.name, u.email, ${USER_UL_IDS_SQL} AS ul_ids
            FROM "User" u
            WHERE EXISTS (SELECT 1 FROM "UserUL" uu WHERE uu.userId = u.id AND uu.ulId = ?)
            ${roleClause}
            ORDER BY u.email ASC
        `,
        args: [ulId, ...(roleFilter ?? [])],
    });
    return res.rows.map(row => ({ id: row.id, name: row.name, email: row.email, ulIds: parseUlIds(row.ul_ids) }));
}

/** POST /api/users — Admin: create a new user with optional initial roles */
async function postHandler(request: Request) {
    try {
        const session = await auth();
        const roles = session?.user?.roles || [];
        if (!isAdminOrAbove(roles)) {
            return forbiddenResponse();
        }

        const body = await request.json();

        let data: z.infer<typeof createUserSchema>;
        try {
            data = createUserSchema.parse(body);
        } catch (zodErr) {
            if (zodErr instanceof z.ZodError) {
                return NextResponse.json({ error: 'Données invalides', details: zodErr.issues }, { status: 400 });
            }
            throw zodErr;
        }

        const isSuper = isSuperAdmin(roles);
        const userUlId = session?.user?.ulId;

        // Si l'UL n'est pas fournie explicitement par un admin local, on utilise son UL
        let targetUlId = data.ulId || null;
        if (!isSuper && !targetUlId && userUlId) {
            targetUlId = userUlId;
        }

        if (!isSuper) {
            if (targetUlId && targetUlId !== userUlId) {
                return forbiddenResponse('Un administrateur local ne peut créer un utilisateur que pour sa propre Unité Locale.');
            }
        }

        // Check uniqueness
        const existing = await db.execute({
            sql: 'SELECT id FROM "User" WHERE email = ?',
            args: [data.email]
        });
        if (existing.rows.length > 0) {
            return NextResponse.json({ error: 'Un utilisateur avec cet email existe déjà.' }, { status: 409 });
        }

        const userId = crypto.randomUUID();
        const now = new Date().toISOString();
        const today = parisDay();
        let ulName: string | null = null;

        const resolvedRoles = resolveRoles(data.roles);
        if (listsDtRole(resolvedRoles) && !canManageDtRole(roles)) {
            return forbiddenResponse('Seul un Super Administrateur ou un administrateur portant le rôle DT peut attribuer le rôle "DT"');
        }
        // Seuls CHVL / CHVPSP sont soumis à la validation des papiers : le délai de grâce ne
        // démarre qu'avec un rôle chauffeur, sinon l'état « effacé » (cf. `@/lib/licenseLifecycle`).
        // Donnée de rôles (présence brute), pas décision d'accès.
        const startsAsDriver = resolvedRoles.some(r => r === 'CHVL' || r === 'CHVPSP');

        const tx = await db.transaction('write');
        try {
            await tx.execute({
                sql: 'INSERT INTO "User" (id, email, name, papiers_valides, last_validation, start_date_invalidation_process, createdAt) VALUES (?, ?, ?, 0, NULL, ?, ?)',
                args: [userId, data.email, data.name, startsAsDriver ? today : null, now]
            });

            // Assign initial roles
            for (const roleName of resolvedRoles) {
                const roleRes = await tx.execute({
                    sql: 'SELECT id FROM "Role" WHERE name = ? OR id = ?',
                    args: [roleName, roleName]
                });
                if (roleRes.rows.length > 0) {
                    await tx.execute({
                        sql: 'INSERT INTO "UserRole" (userId, roleId) VALUES (?, ?)',
                        args: [userId, roleRes.rows[0].id]
                    });
                }
            }

            // Assign UL
            if (targetUlId) {
                const ulRes = await tx.execute({
                    sql: 'SELECT name FROM "UniteLocale" WHERE id = ? OR slug = ?',
                    args: [targetUlId, targetUlId]
                });
                if (ulRes.rows.length > 0) {
                    ulName = ulRes.rows[0].name as string;
                    await tx.execute({
                        sql: 'INSERT INTO "UserUL" (userId, ulId, is_home, roles) VALUES (?, ?, 1, ?)',
                        args: [userId, targetUlId, resolvedRoles.join(',')]
                    });
                }
            }

            await tx.commit();
            return NextResponse.json({ success: true, id: userId, ulName }, { status: 201 });
        } catch (e) {
            await tx.rollback();
            throw e;
        }
    } catch (error) {
        console.error('Error creating user:', error);
        return NextResponse.json({ error: 'Erreur lors de la création de l\'utilisateur' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Création d'un utilisateur", entityType: 'user' });
