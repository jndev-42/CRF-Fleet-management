import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { canManageVehicles, isQrBlocked } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { mechanicalCheckSubmissionSchema } from '@/lib/mechanicalCheck';
import {
    MechanicalCheckAlreadyCompletedError,
    insertMechanicalCheck,
    isMechanicalCheckDue,
    sendMechanicalCheckNotification,
} from '@/lib/mechanicalCheckServer';

/**
 * POST /api/qr/[token]/mechanical-checks
 *
 * Enregistre la vérification mécanique mensuelle pendant une sortie en cours via QR code.
 * Même règle que /api/qr/[token]/checkin : conducteur, second conducteur ou gestionnaire,
 * sans cloisonnement UL (bypass QR volontaire), comptes INACTIF/GUEST refusés.
 */
async function postHandler(
    request: Request,
    { params }: { params: Promise<{ token: string }> },
) {
    try {
        const session = await auth();
        const userId = session?.user?.id;
        if (!userId) {
            return unauthorizedResponse();
        }

        const userRoles = session.user.roles || [];
        if (isQrBlocked(userRoles)) {
            return forbiddenResponse('Compte inactif — accès refusé');
        }

        const { token } = await params;
        const body = await request.json();
        const data = mechanicalCheckSubmissionSchema.parse(body);

        const vehicleRes = await db.execute({
            sql: `SELECT id, name, ulId, mechanicalCheckEnabled FROM Vehicle WHERE qrToken = ?`,
            args: [token],
        });
        if (vehicleRes.rows.length === 0) {
            return NextResponse.json({ error: 'QR Code invalide ou expiré' }, { status: 404 });
        }
        const vehicle = vehicleRes.rows[0];

        const tripRes = await db.execute({
            sql: `SELECT id, driverId, secondDriverId
                  FROM Trip
                  WHERE vehicleId = ? AND checkInAt IS NULL
                  ORDER BY checkOutAt DESC
                  LIMIT 1`,
            args: [vehicle.id],
        });
        if (tripRes.rows.length === 0) {
            return NextResponse.json({ error: 'Aucun emprunt actif pour ce véhicule' }, { status: 404 });
        }
        const activeTrip = tripRes.rows[0];

        const isAdmin = canManageVehicles(userRoles);
        const isFirstDriver = userId === activeTrip.driverId;
        const isSecondDriver = userId === activeTrip.secondDriverId;
        if (!isAdmin && !isFirstDriver && !isSecondDriver) {
            return forbiddenResponse("Vous n'êtes pas autorisé à enregistrer la vérification mécanique pour cette sortie.");
        }

        const enabled = Number(vehicle.mechanicalCheckEnabled ?? 0) === 1;
        if (!enabled) {
            return NextResponse.json(
                { error: "La vérification mécanique mensuelle n'est pas activée sur ce véhicule." },
                { status: 400 },
            );
        }

        const due = await isMechanicalCheckDue(db, String(vehicle.id), enabled);
        if (!due) {
            return NextResponse.json(
                { error: 'Une vérification mécanique a déjà été effectuée ce mois-ci pour ce véhicule.' },
                { status: 400 },
            );
        }

        const tx = await db.transaction('write');
        let check;
        try {
            check = await insertMechanicalCheck(tx, {
                mode: 'COMPLETED',
                vehicleId: String(vehicle.id),
                tripId: String(activeTrip.id),
                stage: 'DURING_TRIP',
                performedById: userId,
                performedByName: session.user.name || session.user.email || null,
                items: data.items,
            });
            await tx.commit();
        } catch (txError) {
            await tx.rollback();
            if (txError instanceof MechanicalCheckAlreadyCompletedError) {
                return NextResponse.json({ error: txError.message }, { status: 400 });
            }
            throw txError;
        }

        await sendMechanicalCheckNotification({
            check,
            vehicleName: String(vehicle.name),
            vehicleUlId: (vehicle.ulId as string | null) ?? null,
            excludeUserId: userId,
        });

        return NextResponse.json({ check }, { status: 201 });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json(
                { error: error.issues[0]?.message || 'Données invalides', details: error.issues },
                { status: 400 },
            );
        }
        console.error('Error recording QR mechanical check:', error);
        return NextResponse.json(
            { error: "Erreur lors de l'enregistrement de la vérification mécanique" },
            { status: 500 },
        );
    }
}

export const POST = withAudit(postHandler, {
    action: 'Vérification mécanique mensuelle via QR code',
    entityType: 'vehicle',
});
