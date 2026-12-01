import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { auth } from '@/auth';
import { isSuperAdmin } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import { withAudit } from '@/lib/audit/log';
import { dtIdFromSlug, dtSlug } from '@/lib/dt/slug';
import { isUniqueViolation } from '@/lib/dt/errors';
import { backingUlId, backingUlName, backingUlSlug } from '@/lib/dt/backing';
import { dtNameSchema, type DirectionTerritoriale } from '@/lib/dt/validation';

/** GET /api/dt — Liste des DT avec leur nombre d'UL (tout compte authentifié). */
export async function GET() {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        const res = await db.execute(
            `SELECT d.id, d.name, d.slug, COUNT(ul.id) AS ulCount
             FROM "DirectionTerritoriale" d
             LEFT JOIN "UniteLocale" ul ON ul.dtId = d.id AND ul.isDtStructure = 0
             GROUP BY d.id, d.name, d.slug
             ORDER BY d.name ASC`,
        );
        const dts: DirectionTerritoriale[] = res.rows.map(r => ({
            id: r.id as string,
            name: r.name as string,
            slug: r.slug as string,
            ulCount: Number(r.ulCount ?? 0),
        }));
        return NextResponse.json({ dts });
    } catch (error) {
        console.error('Error fetching DTs:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

/** POST /api/dt — Créer une DT (SUPER_ADMIN uniquement). */
async function postHandler(request: Request) {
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

        const existing = await db.execute({
            sql: `SELECT id FROM "DirectionTerritoriale" WHERE name = ? OR slug = ?`,
            args: [name, slug],
        });
        if (existing.rows.length > 0) {
            return NextResponse.json({ error: 'Une DT avec ce nom existe déjà.' }, { status: 409 });
        }

        // L'id ne change jamais au renommage : « dt-<slug> » peut être pris par une DT
        // renommée depuis. On suffixe (-2, -3…) jusqu'à trouver un id libre.
        const base = dtIdFromSlug(slug);
        const taken = await db.execute({
            sql: `SELECT id FROM "DirectionTerritoriale" WHERE id = ? OR id LIKE ?`,
            args: [base, `${base}-%`],
        });
        const takenIds = new Set(taken.rows.map(r => r.id as string));
        // L'id de l'UL d'appui (`ul-<id>`) doit lui aussi être libre parmi les UL.
        const takenUls = await db.execute({ sql: `SELECT id FROM "UniteLocale" WHERE id LIKE ?`, args: ['ul-dt-%'] });
        const takenUlIds = new Set(takenUls.rows.map(r => r.id as string));
        let id = base;
        for (let n = 2; takenIds.has(id) || takenUlIds.has(backingUlId(id)); n++) id = `${base}-${n}`;

        // UL d'appui de la DT (porte ses véhicules propres) : même transaction que la DT.
        // Nom et slug uniques parmi les UL, suffixés au besoin.
        const uls = await db.execute(`SELECT name, slug FROM "UniteLocale"`);
        const ulNames = new Set(uls.rows.map(r => r.name as string));
        const ulSlugs = new Set(uls.rows.map(r => r.slug as string));
        let ulName = backingUlName(name);
        for (let n = 2; ulNames.has(ulName); n++) ulName = `${backingUlName(name)} ${n}`;
        let ulSlug = backingUlSlug(slug);
        for (let n = 2; ulSlugs.has(ulSlug); n++) ulSlug = `${backingUlSlug(slug)}-${n}`;

        await db.batch([
            {
                sql: `INSERT INTO "DirectionTerritoriale" (id, name, slug, createdAt) VALUES (?, ?, ?, ?)`,
                args: [id, name, slug, new Date().toISOString()],
            },
            {
                sql: `INSERT INTO "UniteLocale" (id, name, slug, dtId, isDtStructure) VALUES (?, ?, ?, ?, 1)`,
                args: [backingUlId(id), ulName, ulSlug, id],
            },
        ], 'write');

        return NextResponse.json({ success: true, id, name, slug }, { status: 201 });
    } catch (error) {
        if (error instanceof SyntaxError) {
            return NextResponse.json({ error: 'Corps de requête invalide' }, { status: 400 });
        }
        if (isUniqueViolation(error)) {
            return NextResponse.json({ error: 'Une DT avec ce nom existe déjà.' }, { status: 409 });
        }
        console.error('Error creating DT:', error);
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Création d'une DT", entityType: 'dt' });
