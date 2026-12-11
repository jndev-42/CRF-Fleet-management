import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { deleteMediaRefIfUnshared } from '@/lib/media/server';
import { canManageVehicles } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse, isOutsideVehicleAccess } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';

async function deleteHandler(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }
        if (!canManageVehicles(session.user.roles || [])) {
            return forbiddenResponse();
        }

        const { id } = await params;

        const vehicleResult = await db.execute({
            sql: `SELECT ulId, assignedUlId FROM Vehicle WHERE id = ?`,
            args: [id],
        });
        if (vehicleResult.rows.length === 0) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }
        if (isOutsideVehicleAccess(session.user.roles || [], session.user.ulId, vehicleResult.rows[0].ulId, vehicleResult.rows[0].assignedUlId, session.user.dtUlIds)) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        // Fetch all trips for this vehicle to delete their Drive folders
        const tripsRes = await db.execute({
            sql: `SELECT driveFolderId FROM Trip WHERE vehicleId = ?`,
            args: [id]
        });

        const foldersToDelete = tripsRes.rows
            .map(row => row.driveFolderId as string)
            .filter(Boolean);

        const tx = await db.transaction('write');
        try {
            await tx.execute({
                sql: `DELETE FROM Trip WHERE vehicleId = ?`,
                args: [id],
            });

            await tx.execute({
                sql: `UPDATE Vehicle SET status = 'AVAILABLE' WHERE id = ? AND status = 'IN_USE'`,
                args: [id]
            });

            await tx.commit();
        } catch (txError) {
            await tx.rollback();
            throw txError;
        }

        // Photos : après la suppression des trajets, en best-effort, si non partagées.
        for (const folderId of new Set(foldersToDelete)) {
            await deleteMediaRefIfUnshared(folderId, 'folder');
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error clearing vehicle trips:', error);
        return NextResponse.json(
            { error: 'Erreur lors de la suppression de l\'historique' },
            { status: 500 }
        );
    }
}

export const DELETE = withAudit(deleteHandler, { action: "Suppression de l'historique de trajets d'un véhicule", entityType: 'vehicle' });
