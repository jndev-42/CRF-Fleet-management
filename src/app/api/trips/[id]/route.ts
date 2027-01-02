import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { deleteMediaRefIfUnshared } from '@/lib/media/server';
import { canManageVehicles } from '@/lib/roles';
import { forbiddenResponse, isOutsideVehicleAccess } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';

async function deleteHandler(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        const roles = session?.user?.roles || [];
        if (!canManageVehicles(roles)) {
            return forbiddenResponse();
        }

        const { id } = await params;

        // Find the trip to check if it has a drive folder or is currently active
        const tripRes = await db.execute({
            sql: `SELECT t.vehicleId, t.checkInAt, t.driveFolderId, t.missionType, v.ulId AS vehicleUlId, v.assignedUlId AS vehicleAssignedUlId
                  FROM Trip t LEFT JOIN Vehicle v ON v.id = t.vehicleId
                  WHERE t.id = ?`,
            args: [id]
        });

        if (tripRes.rows.length === 0) {
            return NextResponse.json({ success: true });
        }

        const trip = tripRes.rows[0];

        // Cloisonnement UL : rien n'est supprimé sur un trajet d'une autre UL.
        if (isOutsideVehicleAccess(roles, session?.user?.ulId, trip.vehicleUlId, trip.vehicleAssignedUlId, session?.user?.dtUlIds)) {
            return NextResponse.json({ error: 'Trajet non trouvé' }, { status: 404 });
        }

        const tx = await db.transaction('write');
        try {
            // Préserver l'historique des vérifications mécaniques du véhicule lors de la suppression d'un trajet.
            await tx.execute({
                sql: `UPDATE "VehicleMechanicalCheck" SET tripId = NULL WHERE tripId = ?`,
                args: [id],
            });
            await tx.execute({
                sql: `DELETE FROM Trip WHERE id = ?`,
                args: [id],
            });

            // If the deleted trip was active, ensure the vehicle goes back to AVAILABLE
            // (Only if there are no other active trips left for that vehicle)
            if (!trip.checkInAt) {
                const activeTripsRes = await tx.execute({
                    sql: `SELECT COUNT(*) as cnt FROM Trip WHERE vehicleId = ? AND checkInAt IS NULL`,
                    args: [trip.vehicleId as string]
                });
                if (activeTripsRes.rows[0].cnt === 0) {
                    await tx.execute({
                        sql: `UPDATE Vehicle SET status = 'AVAILABLE' WHERE id = ? AND status = 'IN_USE'`,
                        args: [trip.vehicleId as string]
                    });
                }
            }

            // If the deleted trip was a completed Désinfection, recompute vehicle desinf dates
            if (trip.missionType === 'Désinfection' && trip.checkInAt) {
                const lastDesinfRes = await tx.execute({
                    sql: `SELECT checkInAt FROM Trip
                          WHERE vehicleId = ? AND missionType = 'Désinfection' AND checkInAt IS NOT NULL
                          ORDER BY checkInAt DESC LIMIT 1`,
                    args: [trip.vehicleId as string],
                });
                if (lastDesinfRes.rows.length > 0) {
                    const lastDate = lastDesinfRes.rows[0].checkInAt as string;
                    await tx.execute({
                        sql: `UPDATE Vehicle SET lastDesinfDate = date(?), nextDesinfMaxDate = date(?, '+' || COALESCE(desinfIntervalMonths, 3) || ' months') WHERE id = ?`,
                        args: [lastDate, lastDate, trip.vehicleId as string],
                    });
                } else {
                    await tx.execute({
                        sql: `UPDATE Vehicle SET lastDesinfDate = NULL, nextDesinfMaxDate = NULL WHERE id = ?`,
                        args: [trip.vehicleId as string],
                    });
                }
            }

            await tx.commit();
        } catch (txError) {
            await tx.rollback();
            throw txError;
        }

        // Photos : après la suppression, en best-effort (un échec est journalisé, la
        // suppression du trajet est maintenue), seulement si aucun autre enregistrement
        // ne référence le même dossier.
        await deleteMediaRefIfUnshared(trip.driveFolderId as string | null, 'folder');

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting trip:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la suppression du trajet' },
            { status: 500 }
        );
    }
}

export const DELETE = withAudit(deleteHandler, { action: "Suppression d'un trajet", entityType: 'trip' });
