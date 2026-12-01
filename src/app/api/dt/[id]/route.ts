import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { isSuperAdmin } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { isUniqueViolation } from '@/lib/dt/errors';
import { dtSlug } from '@/lib/dt/slug';
import { backingUlId, backingUlName } from '@/lib/dt/backing';
import { dtNameSchema } from '@/lib/dt/validation';

type RouteContext = { params: Promise<{ id: string }> };

/** PATCH /api/dt/[id] — Renommer une DT (SUPER_ADMIN uniquement). L'id ne change jamais. */
async function patchHandler(request: Request, { params }: RouteContext) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }
        if (!isSuperAdmin(session.user.roles || [])) {
            return forbiddenResponse();
        }

        const parsed = dtNameSchema.safeParse(await request.json());
        if (!parsed.success) {
            return NextResponse.json({ error: 'Données invalides', details: parsed.error.issues }, { status: 400 });
        }
        const { name } = parsed.data;
        const slug = dtSlug(name);
        if (!slug) {
            return NextResponse.json({ error: 'Nom invalide' }, { status: 400 });
        }

        const { id } = await params;
        const current = await db.execute({ sql: `SELECT id, name FROM "DirectionTerritoriale" WHERE id = ?`, args: [id] });
        if (current.rows.length === 0) {
            return NextResponse.json({ error: 'DT introuvable' }, { status: 404 });
        }
        const oldName = current.rows[0].name as string;

        const clash = await db.execute({
            sql: `SELECT id FROM "DirectionTerritoriale" WHERE (name = ? OR slug = ?) AND id <> ?`,
            args: [name, slug, id],
        });
        if (clash.rows.length > 0) {
            return NextResponse.json({ error: 'Une DT avec ce nom existe déjà.' }, { status: 409 });
        }

        // Nom et slug de l'UL d'appui : mêmes règles d'unicité que la création (suffixe -2, -3…),
        // jamais en collision avec une autre UL. Son slug (dossier R2) ne change que si l'actuel
        // n'est plus celui de la DT ; on le garde tel quel.
        const backingId = backingUlId(id);
        const uls = await db.execute({ sql: `SELECT id, name FROM "UniteLocale" WHERE id <> ?`, args: [backingId] });
        const ulNames = new Set(uls.rows.map(r => r.name as string));
        let backingName = backingUlName(name);
        for (let n = 2; ulNames.has(backingName); n++) backingName = `${backingUlName(name)} ${n}`;

        // `mission_reports.dt_code` stocke le NOM de la DT : il suit le renommage, dans la
        // même transaction, sans quoi les rapports de mission rattachés à la DT seraient orphelins.
        await db.batch([
            { sql: `UPDATE "DirectionTerritoriale" SET name = ?, slug = ? WHERE id = ?`, args: [name, slug, id] },
            { sql: `UPDATE "mission_reports" SET dt_code = ? WHERE dt_code = ?`, args: [name, oldName] },
            { sql: `UPDATE "UniteLocale" SET name = ? WHERE id = ? AND isDtStructure = 1`, args: [backingName, backingId] },
        ], 'write');
        return NextResponse.json({ success: true, id, name, slug });
    } catch (error) {
        if (error instanceof SyntaxError) {
            return NextResponse.json({ error: 'Corps de requête invalide' }, { status: 400 });
        }
        if (isUniqueViolation(error)) {
            return NextResponse.json({ error: 'Une DT avec ce nom existe déjà.' }, { status: 409 });
        }
        console.error('Error updating DT:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

/** Tables du suivi technique qui référencent une UL (`ulId`). */
const FLEET_TRACKING_TABLES = ['FleetTask', 'FleetDossier', 'FleetContact', 'FleetControlAppointment', 'FleetAttachment'] as const;

/** Raison qui empêche de supprimer la DT (message 409), ou `null`. */
async function findDeleteBlocker(dtId: string, backingId: string): Promise<string | null> {
    const real = await db.execute({
        sql: `SELECT 1 FROM "UniteLocale" WHERE dtId = ? AND isDtStructure = 0 LIMIT 1`,
        args: [dtId],
    });
    if (real.rows.length > 0) return 'Cette DT a encore des UL rattachées : détachez-les d\'abord.';
    const vehicles = await db.execute({ sql: `SELECT 1 FROM "Vehicle" WHERE ulId = ? LIMIT 1`, args: [backingId] });
    if (vehicles.rows.length > 0) return 'Cette DT possède encore des véhicules : supprimez-les ou déplacez-les d\'abord.';
    for (const table of FLEET_TRACKING_TABLES) {
        try {
            const rows = await db.execute({ sql: `SELECT 1 FROM "${table}" WHERE ulId = ? LIMIT 1`, args: [backingId] });
            if (rows.rows.length > 0) return 'Le suivi technique de cette DT contient encore des tâches, dossiers, contacts, contrôles ou pièces jointes : supprimez-les d\'abord.';
        } catch (e) {
            // Table absente d'une base non migrée : rien à retenir.
            if (!(e instanceof Error && /no such (table|column)/i.test(e.message))) throw e;
        }
    }
    return null;
}

/** DELETE /api/dt/[id] — Supprimer une DT (SUPER_ADMIN uniquement, refusé tant qu'une UL y est rattachée). */
async function deleteHandler(_request: Request, { params }: RouteContext) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }
        if (!isSuperAdmin(session.user.roles || [])) {
            return forbiddenResponse();
        }

        const { id } = await params;
        const current = await db.execute({ sql: `SELECT id FROM "DirectionTerritoriale" WHERE id = ?`, args: [id] });
        if (current.rows.length === 0) {
            return NextResponse.json({ error: 'DT introuvable' }, { status: 404 });
        }

        const backingId = backingUlId(id);
        const blocker = await findDeleteBlocker(id, backingId);
        if (blocker) return NextResponse.json({ error: blocker }, { status: 409 });

        // Un seul lot : le test « aucune UL réelle rattachée, aucun véhicule » et la suppression
        // (DT, UL d'appui et lignes qui en dépendent) sont atomiques.
        const tx = await db.transaction('write');
        let deleted = false;
        try {
            const del = await tx.execute({
                sql: `DELETE FROM "DirectionTerritoriale" WHERE id = ?
                      AND NOT EXISTS (SELECT 1 FROM "UniteLocale" WHERE dtId = ? AND isDtStructure = 0)
                      AND NOT EXISTS (SELECT 1 FROM "Vehicle" WHERE ulId = ?)`,
                args: [id, id, backingId],
            });
            if (del.rowsAffected > 0) {
                deleted = true;
                await tx.execute({ sql: `DELETE FROM "Notification" WHERE ulId = ?`, args: [backingId] });
                await tx.execute({ sql: `DELETE FROM "SeasonalThemeUL" WHERE ul_id = ?`, args: [backingId] });
                await tx.execute({ sql: `DELETE FROM "UniteLocale" WHERE id = ? AND isDtStructure = 1`, args: [backingId] });
                await tx.commit();
            } else {
                await tx.rollback();
            }
        } catch (e) {
            await tx.rollback();
            throw e;
        }
        if (!deleted) {
            // Un rattachement est arrivé entre-temps : on renvoie la vraie raison.
            const again = await findDeleteBlocker(id, backingId);
            if (again) return NextResponse.json({ error: again }, { status: 409 });
            return NextResponse.json({ error: 'DT introuvable' }, { status: 404 });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting DT:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

export const PATCH = withAudit(patchHandler, { action: "Modification d'une DT", entityType: 'dt' });
export const DELETE = withAudit(deleteHandler, { action: "Suppression d'une DT", entityType: 'dt' });
