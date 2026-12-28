import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { sendPushNotification } from '@/lib/push';
import { canSuperviseVehicles, ROLES } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse, isOutsideVehicleAccess } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { omitVehicleR2Keys } from '@/lib/vehiclePhoto';

const updateMetricsSchema = z.object({
    mileage: z.number().min(0).optional(),
    fuelLevel: z.number().min(0).max(100).optional(),
});

async function patchHandler(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const roles = session.user.roles || [];
        if (!canSuperviseVehicles(roles)) {
            return forbiddenResponse();
        }

        const { id: vehicleId } = await params;
        const body = await request.json();

        // Validate payload
        const data = updateMetricsSchema.parse(body);

        if (data.mileage === undefined && data.fuelLevel === undefined) {
            return NextResponse.json({ error: 'Aucune donnée à mettre à jour' }, { status: 400 });
        }

        // Fetch current vehicle
        const vehicleRes = await db.execute({
            sql: `SELECT * FROM Vehicle WHERE id = ?`,
            args: [vehicleId]
        });

        // Cloisonnement UL : un véhicule d'une autre UL est indiscernable d'un véhicule inconnu.
        if (vehicleRes.rows.length === 0 || isOutsideVehicleAccess(roles, session.user.ulId, vehicleRes.rows[0].ulId, vehicleRes.rows[0].assignedUlId, session.user.dtUlIds)) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        const vehicle = vehicleRes.rows[0];
        const vName = vehicle.name as string;

        // VERIFICATION : pas d'édition manuelle si le véhicule est connecté.
        // Le prédicat porte sur l'existence d'une connexion, PAS sur Vehicle.vin :
        // un VIN sans connexion (VIN saisi hors du flux de connexion) doit rester
        // éditable, faute de quoi son kilométrage n'aurait plus aucun chemin de
        // mise à jour — ni automatique, ni manuel.
        const connectionRes = await db.execute({
            sql: `SELECT 1 FROM VehicleConnection WHERE vehicleId = ? AND status IN ('CONNECTED','ERROR')`,
            args: [vehicleId],
        });
        if (connectionRes.rows.length > 0) {
            return forbiddenResponse('Interdit : les métriques d\'un véhicule connecté ne peuvent pas être modifiées manuellement.');
        }

        // Build update query
        const setClauses: string[] = [];
        const args: (string | number)[] = [];
        const changes: string[] = [];

        if (data.mileage !== undefined && data.mileage !== vehicle.mileage) {
            setClauses.push('mileage = ?');
            args.push(data.mileage);
            changes.push(`kilométrage (${vehicle.mileage}km ➡️ ${data.mileage}km)`);
        }

        if (data.fuelLevel !== undefined && data.fuelLevel !== vehicle.fuelLevel) {
            setClauses.push('fuelLevel = ?');
            args.push(data.fuelLevel);
            const fuelType = vehicle.fuelType === 'Électrique' ? 'batterie' : 'carburant';
            changes.push(`niveau de ${fuelType} (${vehicle.fuelLevel}% ➡️ ${data.fuelLevel}%)`);
        }

        if (setClauses.length === 0) {
            return NextResponse.json({ message: 'Aucun changement détecté', vehicle: omitVehicleR2Keys(vehicle) });
        }

        const timestamp = new Date().toISOString();
        setClauses.push('updatedAt = ?');
        args.push(timestamp);
        args.push(vehicleId);

        // Update Vehicle
        await db.execute({
            sql: `UPDATE Vehicle SET ${setClauses.join(', ')} WHERE id = ?`,
            args
        });

        // Notifications
        const userActionName = session.user.name || session.user.email || 'Un utilisateur';
        const changesText = changes.join(' et le ');
        const notificationTitle = `🔧 Mise à jour du véhicule ${vName}`;
        const notificationMessage = `${userActionName} a modifié manuellement le ${changesText} pour le véhicule ${vName}.`;
        const notificationUrl = `/vehicles/${encodeURIComponent(vName)}`;

        try {
            // Send Push Notification (it also creates in-app notifications automatically)
            await sendPushNotification({
                roles: ['ADMIN', ROLES.RESP_VEHICULE],
                headings: { en: notificationTitle, fr: notificationTitle },
                contents: { en: notificationMessage, fr: notificationMessage },
                mail: { kind: 'vehicle-metrics-updated', vehicle: vName },
                url: notificationUrl,
                ulId: vehicle.ulId as string || 'ul-paris-18',
                excludeUserId: session.user.id
            });
        } catch (notifError) {
            console.error('Erreur lors de la création des notifications:', notifError);
            // Non-blocking error
        }

        // Refetch updated vehicle to return
        const updatedVehicleRes = await db.execute({
            sql: `SELECT * FROM Vehicle WHERE id = ? `,
            args: [vehicleId]
        });

        return NextResponse.json(omitVehicleR2Keys(updatedVehicleRes.rows[0]));

    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Données invalides', details: error.issues }, { status: 400 });
        }
        console.error('Error in PATCH /api/vehicles/[id]/metrics:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

export const PATCH = withAudit(patchHandler, { action: "Modification des compteurs d'un véhicule", entityType: 'vehicle' });
