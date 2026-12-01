import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { z } from 'zod';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { isInactive } from '@/lib/roles';
import { resolveStatsScope, DT_BACKING_UL_LABEL } from '@/lib/dt/statsScope';
import { withAudit } from '@/lib/audit/log';

function csvEscape(value: unknown): string {
    const str = value == null ? '' : String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

const MAX_DATE_RANGE_DAYS = 62;

const postSchema = z.object({
    dateFrom: z.string().min(1),
    dateTo: z.string().min(1),
    ulId: z.string().optional(),
}).refine(data => {
    const diff = (new Date(data.dateTo).getTime() - new Date(data.dateFrom).getTime()) / (1000 * 60 * 60 * 24);
    return diff >= 0;
}, { message: 'La date de début doit être antérieure à la date de fin.', path: ['dateFrom'] })
.refine(data => {
    const diff = (new Date(data.dateTo).getTime() - new Date(data.dateFrom).getTime()) / (1000 * 60 * 60 * 24);
    return diff <= MAX_DATE_RANGE_DAYS;
}, { message: `La plage de dates est limitée à ${MAX_DATE_RANGE_DAYS} jours.`, path: ['dateTo'] });


async function postHandler(request: Request) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const roles = (session.user.roles || ['INACTIF']) as string[];
        if (isInactive(roles)) {
            return forbiddenResponse();
        }

        const body = await request.json();
        const parsed = postSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Paramètres invalides', details: parsed.error.issues }, { status: 400 });
        }

        const { dateFrom, dateTo, ulId: requestedUlId } = parsed.data;

        // Cloisonnement UL, comme `GET /api/stats` : l'UL de session, ou en DT active les UL de la DT.
        const scope = resolveStatsScope(session.user, requestedUlId);
        if (!scope.ok) {
            if ('empty' in scope) return NextResponse.json({ error: 'Aucune unité locale active' }, { status: 400 });
            return NextResponse.json({ error: scope.error }, { status: scope.status });
        }
        const ulIds = scope.dt ? scope.ulIds : [scope.ulId];
        const ulPlaceholders = ulIds.map(() => '?').join(', ');

        const result = await db.execute({
            sql: `SELECT
                    t.checkOutAt,
                    t.checkInAt,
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

        const headers = [
            ...(scope.dt ? ['Unite locale'] : []),
            'Date depart', 'Date retour', 'Chauffeur', 'Email chauffeur',
            '2e chauffeur', 'Email 2e chauffeur', 'Vehicule', 'Plaque',
            'Type de mission', 'Nom de mission',
            'Km depart', 'Km retour', 'Km parcourus',
            'Carburant depart (%)', 'Carburant retour (%)',
            'Etat depart', 'Etat retour',
            'Proprete depart', 'Proprete retour',
            'Parking depart', 'Parking retour',
            'DSA verifie',
            'Incident', 'Commentaires depart', 'Commentaires retour',
        ];

        const rows = result.rows.map((t) => {
            const mileageOut = t.mileageOut as number | null;
            const mileageIn = t.mileageIn as number | null;
            return [
                ...(scope.dt ? [t.ulName] : []),
                t.checkOutAt, t.checkInAt,
                t.driverName, t.driverEmail,
                t.secondDriverName, t.secondDriverEmail,
                t.vehicleName, t.vehiclePlate,
                t.missionType, t.missionName,
                mileageOut, mileageIn,
                mileageOut != null && mileageIn != null ? mileageIn - mileageOut : '',
                t.fuelOut, t.fuelIn,
                t.conditionOut, t.conditionIn,
                t.cleanlinessOut, t.cleanlinessIn,
                t.parkingOut, t.parkingIn,
                t.dsaChecked ? 'Oui' : 'Non',
                t.incident, t.commentsOut, t.commentsIn,
            ].map(csvEscape).join(',');
        });

        const csv = [headers.map(csvEscape).join(','), ...rows].join('\n');
        const buffer = Buffer.from('\uFEFF' + csv, 'utf-8');

        return new NextResponse(new Uint8Array(buffer), {
            status: 200,
            headers: {
                'Content-Type': 'text/csv; charset=utf-8',
                'Content-Disposition': `attachment; filename="trips-martine.csv"`,
                'Content-Length': String(buffer.length),
            },
        });
    } catch (error) {
        console.error('[POST /api/stats/csv]', error);
        return NextResponse.json({ error: 'Erreur lors de la génération du CSV' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Export CSV des statistiques de trajets", entityType: 'stats' });
