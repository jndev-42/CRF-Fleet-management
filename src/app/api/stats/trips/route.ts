import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { z } from 'zod';
import { isInactive } from '@/lib/roles';
import { resolveStatsScope, DT_BACKING_UL_LABEL } from '@/lib/dt/statsScope';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';

const querySchema = z.object({
    dateFrom: z.string().min(1),
    dateTo: z.string().min(1),
    ulId: z.string().optional(),
});

export async function GET(request: Request) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        // Seuls les rôles actifs (non INACTIF/GUEST) peuvent accéder aux stats
        const roles = (session.user.roles || ['INACTIF']) as string[];
        if (isInactive(roles)) {
            return forbiddenResponse();
        }

        const { searchParams } = new URL(request.url);
        const parsed = querySchema.safeParse({
            dateFrom: searchParams.get('dateFrom'),
            dateTo: searchParams.get('dateTo'),
            ulId: searchParams.get('ulId') ?? undefined,
        });

        if (!parsed.success) {
            return NextResponse.json({ error: 'Paramètres manquants' }, { status: 400 });
        }

        const { dateFrom, dateTo, ulId: requestedUlId } = parsed.data;

        // Validate date range (max 62 days, consistent with /api/stats)
        const fromDate = new Date(dateFrom);
        const toDate = new Date(dateTo);
        const diffDays = (toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24);

        if (diffDays < 0) {
            return NextResponse.json({ error: 'La date de début doit être antérieure à la date de fin.' }, { status: 400 });
        }
        if (diffDays > 62) {
            return NextResponse.json({ error: 'La plage de dates est limitée à 62 jours.' }, { status: 400 });
        }

        const scope = resolveStatsScope(session.user, requestedUlId);
        if (!scope.ok) {
            if ('empty' in scope) return NextResponse.json({ trips: [] });
            return NextResponse.json({ error: scope.error }, { status: scope.status });
        }
        const ulIds = scope.dt ? scope.ulIds : [scope.ulId];
        const ulPlaceholders = ulIds.map(() => '?').join(', ');

        const result = await db.execute({
            sql: `SELECT
                    t.id,
                    t.checkOutAt,
                    t.checkInAt,
                    t.driverId,
                    u.name  AS driverName,
                    u.email AS driverEmail,
                    u2.name  AS secondDriverName,
                    u2.email AS secondDriverEmail,
                    v.name  AS vehicleName,
                    v.plate AS vehiclePlate,
                    t.missionType,
                    t.missionName,
                    t.mileageOut,
                    t.mileageIn,
                    t.fuelOut,
                    t.fuelIn,
                    t.conditionOut,
                    t.conditionIn,
                    t.cleanlinessOut,
                    t.cleanlinessIn,
                    t.parkingOut,
                    t.parkingIn,
                    t.dsaChecked,
                    t.incident,
                    t.commentsOut,
                    t.commentsIn${scope.dt ? ',\n                    CASE WHEN ul.isDtStructure = 1 THEN ? ELSE ul.name END AS ulName' : ''}
                  FROM Trip t
                  JOIN Vehicle v ON v.id = t.vehicleId
                  ${scope.dt ? 'LEFT JOIN "UniteLocale" ul ON ul.id = v.ulId' : ''}
                  JOIN "User" u ON u.id = t.driverId
                  LEFT JOIN "User" u2 ON u2.id = t.secondDriverId
                  WHERE DATE(t.checkOutAt) >= ? AND DATE(t.checkOutAt) <= ?
                    AND v.ulId IN (${ulPlaceholders})
                  ORDER BY t.checkOutAt DESC`,
            args: [...(scope.dt ? [DT_BACKING_UL_LABEL] : []), dateFrom, dateTo, ...ulIds],
        });

        return NextResponse.json({ trips: result.rows });

    } catch (error) {
        console.error('[GET /api/stats/trips]', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}