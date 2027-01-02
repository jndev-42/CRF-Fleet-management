import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { canManageVehicles, isInactive } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse, isOutsideVehicleAccess } from '@/lib/apiAuth';
import { isOutsideUlForRead } from '@/lib/dt/readScope';
import { withAudit } from '@/lib/audit/log';
import { mechanicalCheckSubmissionSchema } from '@/lib/mechanicalCheck';
import {
    MechanicalCheckAlreadyCompletedError,
    insertMechanicalCheck,
    isMechanicalCheckDue,
    listVehicleMechanicalChecks,
    sendMechanicalCheckNotification,
} from '@/lib/mechanicalCheckServer';

export const dynamic = 'force-dynamic';

async function findVehicle(idOrName: string) {
    const res = await db.execute({
        sql: `SELECT id, name, ulId, assignedUlId, mechanicalCheckEnabled
              FROM Vehicle
              WHERE name = ? OR id = ?
              LIMIT 1`,
        args: [idOrName, idOrName],
    });
    return res.rows[0] ?? null;
}

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }
        const userRoles = session.user.roles || [];
        if (isInactive(userRoles)) {
            return forbiddenResponse('Compte inactif — accès refusé');
        }

        const { id } = await params;
        const vehicle = await findVehicle(id);
        if (!vehicle) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        if (await isOutsideUlForRead(
            userRoles,
            session.user.ulId,
            vehicle.ulId,
            session.user.dtUlIds,
            vehicle.assignedUlId,
        )) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        const checks = await listVehicleMechanicalChecks(String(vehicle.id));
        return NextResponse.json({ checks });
    } catch (error) {
        console.error('Error listing vehicle mechanical checks:', error);
        return NextResponse.json(
            { error: "Erreur lors de la récupération de l'historique des vérifications mécaniques" },
            { status: 500 },
        );
    }
}

async function postHandler(
    request: Request,
    { params }: { params: Promise<{ id: string }> },
) {
    try {
        const session = await auth();
        const userId = session?.user?.id;
        if (!userId) {
            return unauthorizedResponse();
        }
        const userRoles = session.user.roles || [];
        if (isInactive(userRoles)) {
            return forbiddenResponse('Compte inactif — accès refusé');
        }

        const { id } = await params;
        const body = await request.json();
        const data = mechanicalCheckSubmissionSchema.parse(body);

        const vehicle = await findVehicle(id);
        if (!vehicle) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        const activeTripRes = await db.execute({
            sql: `SELECT id, driverId, secondDriverId
                  FROM Trip
                  WHERE vehicleId = ? AND checkInAt IS NULL
                  ORDER BY checkOutAt DESC
                  LIMIT 1`,
            args: [vehicle.id],
        });
        const activeTrip = activeTripRes.rows[0] ?? null;

        const isTripDriver = !!activeTrip && (userId === activeTrip.driverId || userId === activeTrip.secondDriverId);
        const outsideManage = isOutsideVehicleAccess(
            userRoles,
            session.user.ulId,
            vehicle.ulId,
            vehicle.assignedUlId,
            session.user.dtUlIds,
        );

        if (!isTripDriver && outsideManage) {
            return NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 });
        }

        if (!activeTrip) {
            return NextResponse.json({ error: 'Aucune sortie en cours pour ce véhicule' }, { status: 404 });
        }

        const isAdmin = canManageVehicles(userRoles) && !outsideManage;
        if (!isTripDriver && !isAdmin) {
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
        console.error('Error recording mechanical check during trip:', error);
        return NextResponse.json(
            { error: "Erreur lors de l'enregistrement de la vérification mécanique" },
            { status: 500 },
        );
    }
}

export const POST = withAudit(postHandler, {
    action: 'Vérification mécanique mensuelle (en cours de sortie)',
    entityType: 'vehicle',
});
