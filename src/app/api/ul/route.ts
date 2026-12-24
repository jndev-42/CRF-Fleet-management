import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { isSuperAdmin } from '@/lib/roles';
import { compressStampImage } from '@/lib/stamp';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { seedDefaultBudgets } from '@/lib/expenses/budgets';
import { withAudit } from '@/lib/audit/log';
import { DEFAULT_UL_FEATURES, parseUlFeatures } from '@/lib/ul-features';

const createULSchema = z.object({
    name: z.string().min(1, 'Le nom est requis'),
    slug: z.string().min(1, 'Le slug est requis').regex(/^[a-z0-9-]+$/, 'Slug invalide (lettres minuscules, chiffres, tirets)'),
    phoneNumbers: z.array(z.object({
        label: z.string().min(1, 'Le libellé est requis'),
        number: z.string().min(1, 'Le numéro est requis'),
    })).default([]),
    defaultParkingSpots: z.array(z.string()).default([]),
    stampImage: z.string().optional().nullable(),
    /** DT de rattachement (`DirectionTerritoriale.id`). */
    dtId: z.string().min(1).optional().nullable(),
});

/** GET /api/ul — Retourne toutes les UL (Utilisateurs connectés) */
export async function GET() {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const res = await db.execute(`SELECT ul.id, ul.name, ul.slug, ul.phoneNumbers, ul.defaultParkingSpots, ul.stampImage, ul.dtId, dt.name AS dtName, ul.minFuelReturnPercent, ul.checkoutPhotosRequired, ul.enabledFeatures
            FROM "UniteLocale" ul
            LEFT JOIN "DirectionTerritoriale" dt ON dt.id = ul.dtId
            WHERE ul.isDtStructure = 0
            ORDER BY ul.name ASC`);
        const uls = res.rows.map(r => ({
            id: r.id,
            name: r.name,
            slug: r.slug,
            phoneNumbers: r.phoneNumbers ? JSON.parse(r.phoneNumbers as string) : [],
            defaultParkingSpots: r.defaultParkingSpots ? JSON.parse(r.defaultParkingSpots as string) : [],
            stampImage: (r.stampImage as string) || null,
            dtId: (r.dtId as string) || null,
            // `dtCode` reste exposé en lecture : c'est le nom de la DT (missions, cartes, bandeaux).
            dtCode: (r.dtName as string) || null,
            minFuelReturnPercent: (r.minFuelReturnPercent as number | null) ?? null,
            checkoutPhotosRequired: Number(r.checkoutPhotosRequired ?? 0) === 1,
            enabledFeatures: parseUlFeatures(r.enabledFeatures),
        }));

        return NextResponse.json({ uls });
    } catch (error) {
        console.error('Error fetching ULs:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

/** POST /api/ul — Créer une nouvelle UL (ADMIN uniquement) */
async function postHandler(request: Request) {
    try {
        const session = await auth();
        if (!isSuperAdmin(session?.user?.roles || [])) {
            return forbiddenResponse();
        }

        const body = await request.json();
        const data = createULSchema.parse(body);

        // Le préfixe `dt-` est réservé aux UL d'appui des DT (id `ul-dt-…`, slug `dt-…`).
        if (data.slug.startsWith('dt-')) {
            return NextResponse.json({ error: 'Le slug ne peut pas commencer par « dt- » (réservé aux directions territoriales).' }, { status: 400 });
        }

        const existing = await db.execute({
            sql: `SELECT id FROM "UniteLocale" WHERE name = ? OR slug = ? OR id = ?`,
            args: [data.name, data.slug, `ul-${data.slug}`],
        });
        if (existing.rows.length > 0) {
            return NextResponse.json({ error: 'Une UL avec ce nom ou ce slug existe déjà.' }, { status: 409 });
        }

        let dtName: string | null = null;
        if (data.dtId) {
            const dtRes = await db.execute({ sql: `SELECT name FROM "DirectionTerritoriale" WHERE id = ?`, args: [data.dtId] });
            if (dtRes.rows.length === 0) {
                return NextResponse.json({ error: 'DT introuvable' }, { status: 400 });
            }
            dtName = dtRes.rows[0].name as string;
        }

        const compressedStamp = await compressStampImage(data.stampImage);

        const id = `ul-${data.slug}`;

        // UL et budgets analytiques par défaut dans la MÊME transaction : une note
        // de frais exige un budget par ligne, donc une UL sans budget serait
        // inutilisable, et un budget sans UL serait orphelin.
        const now = new Date().toISOString();
        const tx = await db.transaction('write');
        try {
            await tx.execute({
                sql: `INSERT INTO "UniteLocale" (id, name, slug, phoneNumbers, defaultParkingSpots, stampImage, dtId) VALUES (?, ?, ?, ?, ?, ?, ?)`,
                args: [id, data.name, data.slug, JSON.stringify(data.phoneNumbers), JSON.stringify(data.defaultParkingSpots), compressedStamp || null, data.dtId || null],
            });
            await seedDefaultBudgets(tx, id, now);
            await tx.commit();
        } catch (e) {
            await tx.rollback();
            throw e;
        }

        return NextResponse.json({ success: true, id, name: data.name, slug: data.slug, phoneNumbers: data.phoneNumbers, defaultParkingSpots: data.defaultParkingSpots, stampImage: compressedStamp || null, dtId: data.dtId || null, dtCode: dtName, enabledFeatures: { ...DEFAULT_UL_FEATURES } }, { status: 201 });
    } catch (error) {
        if (error instanceof z.ZodError) {
            return NextResponse.json({ error: 'Données invalides', details: error.issues }, { status: 400 });
        }
        console.error('Error creating UL:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Création d'une UL", entityType: 'ul' });
