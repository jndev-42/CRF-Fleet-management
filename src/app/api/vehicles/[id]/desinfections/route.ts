import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import type { DesinfectionRecord } from '@/app/vehicles/[id]/types';
import { unauthorizedResponse } from '@/lib/apiAuth';
import { isOutsideUlForRead } from '@/lib/dt/readScope';

/**
 * GET /api/vehicles/[id]/desinfections
 *
 * Retourne la main courante des désinfections pour un véhicule.
 * - Pour les VPSP : trips de type "Désinfection" avec checkInAt renseigné, plus — si l'option
 *   « désinfection à chaque retour » (desinfOnReturn) est active — les trips rendus avec un desinfLotNumber.
 * - Pour les non-VPSP avec desinfTracking actif : tous les trips avec un desinfLotNumber renseigné.
 * [id] est le nom du véhicule (même convention que les autres routes vehicles/[id]).
 */
export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const { id } = await params;

        // Résoudre l'UUID du véhicule à partir de son nom et récupérer son type
        const vehicleResult = await db.execute({
            sql: `SELECT id, type, desinfTracking, desinfOnReturn, ulId, assignedUlId FROM "Vehicle" WHERE name = ?`,
            args: [id],
        });

        if (vehicleResult.rows.length === 0) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        if (await isOutsideUlForRead(session.user.roles || [], session.user.ulId, vehicleResult.rows[0].ulId, session.user.dtUlIds, vehicleResult.rows[0].assignedUlId)) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        const vehicleId = vehicleResult.rows[0].id as string;
        const vehicleType = (vehicleResult.rows[0].type as string) || '';
        const isVPSP = vehicleType.toUpperCase().includes('VPSP');
        const hasDesinfTracking = !!vehicleResult.rows[0].desinfTracking;
        const hasDesinfOnReturn = !!Number(vehicleResult.rows[0].desinfOnReturn ?? 0);

        let result;

        if (isVPSP) {
            // VPSP : trips de type Désinfection, et retours avec lot si l'option « à chaque retour » est active
            result = await db.execute({
                sql: `SELECT t.id, t.checkOutAt, t.checkInAt, t.desinfResponsable, t.desinfLotNumber, t.desinfType, t.missionType,
                             u.name AS driverName
                      FROM "Trip" t
                      JOIN "User" u ON u.id = t.driverId
                      WHERE t.vehicleId = ?
                        AND (t.missionType = 'Désinfection'
                             OR (? = 1 AND t.desinfLotNumber IS NOT NULL AND t.desinfLotNumber != ''))
                        AND t.checkInAt IS NOT NULL
                      ORDER BY t.checkInAt DESC`,
                args: [vehicleId, hasDesinfOnReturn ? 1 : 0],
            });
        } else if (hasDesinfTracking) {
            // Non-VPSP avec suivi activé : tous les trips rendus avec un numéro de lot
            result = await db.execute({
                sql: `SELECT t.id, t.checkOutAt, t.checkInAt, t.desinfResponsable, t.desinfLotNumber, t.desinfType, t.missionType,
                             u.name AS driverName
                      FROM "Trip" t
                      JOIN "User" u ON u.id = t.driverId
                      WHERE t.vehicleId = ?
                        AND t.desinfLotNumber IS NOT NULL
                        AND t.desinfLotNumber != ''
                        AND t.checkInAt IS NOT NULL
                      ORDER BY t.checkInAt DESC`,
                args: [vehicleId],
            });
        } else {
            // Pas de suivi : retourner une liste vide
            return NextResponse.json({ desinfections: [] });
        }

        const desinfections: DesinfectionRecord[] = result.rows.map(row => ({
            id: row.id as string,
            checkOutAt: row.checkOutAt as string,
            checkInAt: row.checkInAt as string,
            desinfResponsable: row.desinfResponsable as string | null,
            desinfLotNumber: row.desinfLotNumber as string | null,
            desinfType: row.desinfType as string | null,
            missionType: (row.missionType as string | null) ?? null,
            driverName: row.driverName as string | null,
        }));

        return NextResponse.json({ desinfections });
    } catch (error) {
        console.error('Error fetching desinfections:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la récupération de l\'historique de désinfection' },
            { status: 500 }
        );
    }
}
