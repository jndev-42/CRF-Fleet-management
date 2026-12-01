import { NextResponse } from 'next/server';
import { z } from 'zod';
import type { Session } from 'next-auth';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { hasDTRole, isSuperAdmin } from '@/lib/roles';
import { withAudit } from '@/lib/audit/log';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';

export const dynamic = 'force-dynamic';

/**
 * Attribution d'un véhicule propre de DT (UL d'appui, `isDtStructure = 1`) à une UL réelle de
 * la même DT (`Vehicle.assignedUlId`). L'UL attributaire gère le véhicule au quotidien ;
 * `Vehicle.ulId` ne change jamais. Réservé à `hasDTRole` (DT ou SUPER_ADMIN) : un ADMIN ou
 * RESP_VEHICULE de l'UL attributaire reçoit 403.
 *
 * Codes : 401 sans session ; 403 sans rôle DT ou véhicule d'une autre DT (hors SUPER_ADMIN) ;
 * 404 véhicule inconnu ; 400 corps invalide, véhicule d'une UL réelle, cible inconnue, UL
 * d'appui ou d'une autre DT.
 */
const assignmentSchema = z.object({
    assignedUlId: z.string().min(1).nullable(),
});

type Context = { params: Promise<{ id: string }> };

interface AssignableVehicle {
    id: string;
    ulId: string | null;
    assignedUlId: string | null;
    /** DT de l'UL propriétaire si c'est une UL d'appui, sinon `null` (véhicule non attribuable). */
    backingDtId: string | null;
    /** DT de l'UL propriétaire, UL d'appui ou non. */
    ulDtId: string | null;
}

/** Véhicule par identifiant ou par nom (le segment `[id]` des routes véhicule est le nom). */
async function loadVehicle(idOrName: string): Promise<AssignableVehicle | null> {
    const res = await db.execute({
        sql: `SELECT v.id, v.ulId, v.assignedUlId, ul.dtId AS ulDtId, ul.isDtStructure AS ulIsDtStructure
              FROM "Vehicle" v
              LEFT JOIN "UniteLocale" ul ON ul.id = v.ulId
              WHERE v.id = ? OR v.name = ?
              ORDER BY (v.id = ?) DESC
              LIMIT 1`,
        args: [idOrName, idOrName, idOrName],
    });
    const r = res.rows[0];
    if (!r) return null;
    const ulDtId = (r.ulDtId as string | null) || null;
    return {
        id: String(r.id),
        ulId: (r.ulId as string | null) ?? null,
        assignedUlId: (r.assignedUlId as string | null) ?? null,
        backingDtId: Number(r.ulIsDtStructure ?? 0) === 1 ? ulDtId : null,
        ulDtId,
    };
}

/**
 * La session agit-elle dans la DT du véhicule ? SUPER_ADMIN partout ; sinon le véhicule est dans
 * le périmètre de la DT active (`dtUlIds`) ou l'UL active appartient à la même DT.
 */
async function isInSessionDt(session: Session, vehicle: AssignableVehicle): Promise<boolean> {
    const roles = session.user.roles || [];
    if (isSuperAdmin(roles)) return true;
    const dtUlIds = session.user.dtUlIds;
    if (vehicle.ulId && dtUlIds && dtUlIds.length > 0) return dtUlIds.includes(vehicle.ulId);
    const sessionUlId = session.user.ulId;
    if (!sessionUlId || sessionUlId === 'default' || !vehicle.ulDtId) return false;
    const res = await db.execute({ sql: `SELECT dtId FROM "UniteLocale" WHERE id = ?`, args: [sessionUlId] });
    return (res.rows[0]?.dtId as string | null) === vehicle.ulDtId;
}

/** UL réelles (hors UL d'appui) de la DT, par nom. */
async function listEligibleUls(dtId: string): Promise<{ id: string; name: string }[]> {
    const res = await db.execute({
        sql: `SELECT id, name FROM "UniteLocale" WHERE dtId = ? AND COALESCE(isDtStructure, 0) = 0 ORDER BY name COLLATE NOCASE`,
        args: [dtId],
    });
    return res.rows.map(r => ({ id: String(r.id), name: String(r.name) }));
}

type Guarded = { ok: true; vehicle: AssignableVehicle & { backingDtId: string } } | { ok: false; response: NextResponse };

/** Contrôles communs au GET et au PATCH (401, 403, 404, 400 véhicule non attribuable). */
async function guard(session: Session | null, idOrName: string): Promise<Guarded> {
    if (!session?.user) return { ok: false, response: unauthorizedResponse() };
    if (!hasDTRole(session.user.roles || [])) {
        return { ok: false, response: forbiddenResponse("Seul le rôle DT peut modifier l'attribution d'un véhicule") };
    }
    const vehicle = await loadVehicle(idOrName);
    if (!vehicle) return { ok: false, response: NextResponse.json({ error: 'Véhicule non trouvé' }, { status: 404 }) };
    if (!(await isInSessionDt(session, vehicle))) {
        return { ok: false, response: forbiddenResponse("Ce véhicule n'appartient pas à votre DT") };
    }
    if (!vehicle.backingDtId) {
        return { ok: false, response: NextResponse.json({ error: "Seul un véhicule propre d'une DT peut être attribué à une UL" }, { status: 400 }) };
    }
    return { ok: true, vehicle: { ...vehicle, backingDtId: vehicle.backingDtId } };
}

/**
 * GET /api/vehicles/[id]/assignment — attribution actuelle et UL éligibles (UL réelles de la
 * même DT), pour le contrôle « Attribution à une UL ».
 */
export async function GET(_request: Request, { params }: Context) {
    try {
        const session = await auth();
        const { id } = await params;
        const guarded = await guard(session, id);
        if (!guarded.ok) return guarded.response;
        const uls = await listEligibleUls(guarded.vehicle.backingDtId);
        return NextResponse.json({ assignedUlId: guarded.vehicle.assignedUlId, uls });
    } catch (error: unknown) {
        console.error('GET /api/vehicles/[id]/assignment error:', error instanceof Error ? error.message : String(error));
        return NextResponse.json({ error: "Erreur lors de la lecture de l'attribution" }, { status: 500 });
    }
}

/**
 * PATCH /api/vehicles/[id]/assignment — `{ assignedUlId: string | null }` : attribue, réattribue
 * ou retire (`null`) l'attribution. Le retrait ne supprime rien (dossiers, tâches et rendez-vous
 * de l'ancienne UL attributaire gardent leur `ulId`).
 */
async function patchHandler(request: Request, { params }: Context) {
    try {
        const session = await auth();
        if (!session?.user) return unauthorizedResponse();
        if (!hasDTRole(session.user.roles || [])) {
            return forbiddenResponse("Seul le rôle DT peut modifier l'attribution d'un véhicule");
        }

        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: 'Données invalides' }, { status: 400 });
        }
        const parsed = assignmentSchema.safeParse(body);
        if (!parsed.success) {
            return NextResponse.json({ error: 'Données invalides', details: parsed.error.issues }, { status: 400 });
        }
        const { assignedUlId } = parsed.data;

        const { id } = await params;
        const guarded = await guard(session, id);
        if (!guarded.ok) return guarded.response;
        const vehicle = guarded.vehicle;

        let assignedUlName: string | null = null;
        if (assignedUlId !== null) {
            const target = await db.execute({
                sql: `SELECT id, name, dtId, isDtStructure FROM "UniteLocale" WHERE id = ?`,
                args: [assignedUlId],
            });
            const t = target.rows[0];
            if (!t || Number(t.isDtStructure ?? 0) === 1 || t.dtId !== vehicle.backingDtId) {
                return NextResponse.json({ error: 'Choisissez une unité locale de la même DT' }, { status: 400 });
            }
            assignedUlName = String(t.name);
        }

        await db.execute({
            sql: `UPDATE "Vehicle" SET assignedUlId = ?, updatedAt = ? WHERE id = ?`,
            args: [assignedUlId, new Date().toISOString(), vehicle.id],
        });

        return NextResponse.json({ success: true, assignedUlId, assignedUlName });
    } catch (error: unknown) {
        console.error('PATCH /api/vehicles/[id]/assignment error:', error instanceof Error ? error.message : String(error));
        return NextResponse.json({ error: "Erreur lors de la modification de l'attribution" }, { status: 500 });
    }
}

export const PATCH = withAudit(patchHandler, { action: "Attribution d'un véhicule de DT à une UL", entityType: 'vehicle', idParam: 'id' });
