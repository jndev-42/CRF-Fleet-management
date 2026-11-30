import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { isSuperAdmin } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { isUniqueViolation } from '@/lib/dt/errors';
import { dtSlug } from '@/lib/dt/slug';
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

        // `mission_reports.dt_code` stocke le NOM de la DT : il suit le renommage, dans la
        // même transaction, sans quoi les rapports de mission rattachés à la DT seraient orphelins.
        await db.batch([
            { sql: `UPDATE "DirectionTerritoriale" SET name = ?, slug = ? WHERE id = ?`, args: [name, slug, id] },
            { sql: `UPDATE "mission_reports" SET dt_code = ? WHERE dt_code = ?`, args: [name, oldName] },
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

        // Un seul ordre : le test « aucune UL rattachée » et la suppression sont atomiques
        // (pas de dtId orphelin si une UL est rattachée entre-temps).
        const del = await db.execute({
            sql: `DELETE FROM "DirectionTerritoriale" WHERE id = ? AND NOT EXISTS (SELECT 1 FROM "UniteLocale" WHERE dtId = ?)`,
            args: [id, id],
        });
        if (del.rowsAffected === 0) {
            return NextResponse.json({ error: 'Cette DT a encore des UL rattachées : détachez-les d\'abord.' }, { status: 409 });
        }
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting DT:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

export const PATCH = withAudit(patchHandler, { action: "Modification d'une DT", entityType: 'dt' });
export const DELETE = withAudit(deleteHandler, { action: "Suppression d'une DT", entityType: 'dt' });
