import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { isSuperAdmin, isAdminOrAbove } from '@/lib/roles';
import { compressStampImage } from '@/lib/stamp';
import { forbiddenResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { parseUlFeatures, ulFeaturesPatchSchema } from '@/lib/ul-features';

const updateUlSchema = z.object({
    name: z.string().min(1).optional(),
    slug: z.string().min(1).optional(),
    phoneNumbers: z.array(z.object({ label: z.string(), number: z.string() })).optional(),
    defaultParkingSpots: z.array(z.string()).optional(),
    stampImage: z.string().nullable().optional(),
    /** DT de rattachement (`DirectionTerritoriale.id`) ; null = aucune. SUPER_ADMIN uniquement. */
    dtId: z.string().min(1).nullable().optional(),
    /** Seuil de carburant au retour (%) ; null = valeur par défaut (25). */
    minFuelReturnPercent: z.number().int().min(0).max(100).nullable().optional(),
    /** Photos de départ obligatoires (dérogation possible à la prise). */
    checkoutPhotosRequired: z.boolean().optional(),
    /** Fonctionnalités optionnelles activées/désactivées pour cette UL. */
    enabledFeatures: ulFeaturesPatchSchema.optional(),
});

/** DELETE /api/ul/[id] — Supprimer une UL (ADMIN uniquement) */
async function deleteHandler(_request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth();
        if (!isSuperAdmin(session?.user?.roles || [])) {
            return forbiddenResponse();
        }

        const { id } = await params;

        // Vérifier qu'elle existe
        // L'UL d'appui d'une DT (`isDtStructure`) vit et meurt avec sa DT : introuvable ici.
        const existing = await db.execute({ sql: `SELECT id FROM "UniteLocale" WHERE id = ? AND isDtStructure = 0`, args: [id] });
        if (existing.rows.length === 0) {
            return NextResponse.json({ error: 'UL introuvable' }, { status: 404 });
        }

        // Les clés étrangères ne sont pas appliquées : on retire le périmètre de thèmes avec l'UL.
        await db.batch([
            { sql: `DELETE FROM "SeasonalThemeUL" WHERE ul_id = ?`, args: [id] },
            { sql: `DELETE FROM "UniteLocale" WHERE id = ?`, args: [id] },
        ], 'write');

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting UL:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

/** PATCH /api/ul/[id] — Modifier une UL (ADMIN uniquement) */
async function patchHandler(request: Request, { params }: { params: Promise<{ id: string }> }) {
    try {
        const session = await auth();
        const roles = session?.user?.roles || [];
        const isSuper = isSuperAdmin(roles);
        const { id } = await params;
        const isLocalAdmin = isAdminOrAbove(roles) && id === session?.user?.ulId;

        if (!isSuper && !isLocalAdmin) {
            return forbiddenResponse();
        }

        const real = await db.execute({ sql: `SELECT id, enabledFeatures FROM "UniteLocale" WHERE id = ? AND isDtStructure = 0`, args: [id] });
        if (real.rows.length === 0) {
            return NextResponse.json({ error: 'UL introuvable' }, { status: 404 });
        }

        const body = await request.json();
        let parsed: z.infer<typeof updateUlSchema>;
        try {
            parsed = updateUlSchema.parse(body);
        } catch (zodErr) {
            if (zodErr instanceof z.ZodError) {
                return NextResponse.json({ error: 'Données invalides', details: zodErr.issues }, { status: 400 });
            }
            throw zodErr;
        }
        const { name, slug, phoneNumbers, defaultParkingSpots, stampImage, dtId, minFuelReturnPercent, checkoutPhotosRequired, enabledFeatures } = parsed;

        if (!name && !slug && !phoneNumbers && !defaultParkingSpots && stampImage === undefined && dtId === undefined && minFuelReturnPercent === undefined && checkoutPhotosRequired === undefined && enabledFeatures === undefined) {
            return NextResponse.json({ error: 'Aucune donnée à modifier' }, { status: 400 });
        }

        if (dtId !== undefined) {
            // Rattacher une UL à une DT est une décision de structure : SUPER_ADMIN seulement.
            if (!isSuper) {
                return forbiddenResponse();
            }
            if (dtId !== null) {
                const dtRes = await db.execute({ sql: `SELECT id FROM "DirectionTerritoriale" WHERE id = ?`, args: [dtId] });
                if (dtRes.rows.length === 0) {
                    return NextResponse.json({ error: 'DT introuvable' }, { status: 400 });
                }
            }
        }

        if (name) await db.execute({ sql: `UPDATE "UniteLocale" SET name = ? WHERE id = ?`, args: [name, id] });
        if (slug) await db.execute({ sql: `UPDATE "UniteLocale" SET slug = ? WHERE id = ?`, args: [slug, id] });
        if (phoneNumbers) await db.execute({ sql: `UPDATE "UniteLocale" SET phoneNumbers = ? WHERE id = ?`, args: [JSON.stringify(phoneNumbers), id] });
        if (defaultParkingSpots) await db.execute({ sql: `UPDATE "UniteLocale" SET defaultParkingSpots = ? WHERE id = ?`, args: [JSON.stringify(defaultParkingSpots), id] });
        if (stampImage !== undefined) {
            const compressed = await compressStampImage(stampImage);
            await db.execute({ sql: `UPDATE "UniteLocale" SET stampImage = ? WHERE id = ?`, args: [compressed, id] });
        }
        if (dtId !== undefined) {
            await db.execute({ sql: `UPDATE "UniteLocale" SET dtId = ? WHERE id = ?`, args: [dtId, id] });
        }
        if (minFuelReturnPercent !== undefined) {
            await db.execute({ sql: `UPDATE "UniteLocale" SET minFuelReturnPercent = ? WHERE id = ?`, args: [minFuelReturnPercent, id] });
        }

        if (checkoutPhotosRequired !== undefined) {
            await db.execute({ sql: `UPDATE "UniteLocale" SET checkoutPhotosRequired = ? WHERE id = ?`, args: [checkoutPhotosRequired ? 1 : 0, id] });
        }

        if (enabledFeatures !== undefined) {
            const merged = { ...parseUlFeatures(real.rows[0].enabledFeatures), ...enabledFeatures };
            await db.execute({ sql: `UPDATE "UniteLocale" SET enabledFeatures = ? WHERE id = ?`, args: [JSON.stringify(merged), id] });
        }

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error updating UL:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

export const DELETE = withAudit(deleteHandler, { action: "Suppression d'une UL", entityType: 'ul' });
export const PATCH = withAudit(patchHandler, { action: "Modification d'une UL", entityType: 'ul' });
