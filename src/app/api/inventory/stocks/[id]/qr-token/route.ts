import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { getErrorMessage } from '@/lib/utils/error';
import { canAccessAdminPanel, canManageInventory, isQrBlocked } from '@/lib/roles';
import { unauthorizedResponse, forbiddenResponse } from '@/lib/apiAuth';
import {
    ensureStockTableExists,
    getOrCreateStockQrToken,
    regenerateStockQrToken,
} from '@/lib/inventory/stocks';
import { withAudit } from '@/lib/audit/log';

/**
 * GET|POST /api/inventory/stocks/[id]/qr-token
 * Renvoie le token QR du stock, créé à la première demande. Aucune contrainte
 * de rôle — tout membre de l'UL du stock peut imprimer le QR.
 *
 * DELETE /api/inventory/stocks/[id]/qr-token
 * Régénère le token, invalidant les QR déjà imprimés. Réservé aux admins.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * Ces trois verbes sont scopés sur l'UL DU STOCK, alors que les routes de
 * consommation `/api/qr-stock/[token]/*` ne le sont pas. Ce n'est pas une
 * incohérence.
 *
 * La décision de conception — « quiconque tient le QR papier peut ajuster,
 * quelle que soit son UL » — porte sur le fait de SCANNER un QR physique. Elle
 * ne porte pas sur le droit d'ÉNUMÉRER les tokens par l'API. Sans ce scope,
 * n'importe quel compte connecté obtiendrait le token de n'importe quel stock
 * de l'organisation en itérant sur les identifiants, c'est-à-dire FABRIQUERAIT
 * l'accès sans jamais voir le QR — silencieusement et sans trace. Toute la
 * conception repose sur « le token est un secret qui peut fuir par accident »,
 * pas sur « le token s'obtient sur demande ».
 *
 * Autrement dit : le QR contourne les rôles et les UL ; l'API qui le fabrique
 * ne les contourne pas.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * Le scope d'UL ne suffit pas : un compte INACTIF est un membre parfaitement
 * légitime de l'UL au sens de `checkStockScope`. Les trois verbes portent donc
 * aussi la garde `isQrBlocked`, AVANT toute lecture en base.
 *
 * Un token est un SECRET TRANSMISSIBLE : le compte bloqué ne peut pas s'en
 * servir lui-même (`/api/qr-stock/[token]/*` le refuse), mais rien ne l'empêche
 * de le communiquer à un tiers qui l'exploitera sans trace remontant à lui. Et
 * `getOrCreateStockQrToken` CRÉE le token s'il n'existe pas encore : la simple
 * lecture est déjà une écriture.
 *
 * Sur `DELETE`, la garde de rôle seule (`canAccessAdminPanel || canManageInventory`)
 * est insuffisante : `canAccessAdminPanel` est satisfait par `['ADMIN','INACTIF']`. Un administrateur bloqué régénérerait
 * les tokens et invaliderait tous les QR papier déjà collés — déni de service
 * sur la fonctionnalité. `isQrBlocked` est ce qui ferme ce chemin.
 *
 * ATTENTION : `/api/vehicles/[id]/qr-token` porte le même trou (aucun scope). C'est un
 * écart connu, hors périmètre de cette PR. Ne pas « aligner » cette route-ci
 * en lui retirant son scope : c'est le précédent véhicule qui est en retard.
 */

/**
 * Vérifie que le stock existe ET appartient à l'UL de l'appelant.
 * @returns `'NOT_FOUND'` si le stock n'existe pas, `'FORBIDDEN'` s'il est
 *          ailleurs, `null` si l'accès est légitime.
 */
async function checkStockScope(stockId: string, ulId: string): Promise<'NOT_FOUND' | 'FORBIDDEN' | null> {
    const res = await db.execute({
        sql: `SELECT ulId FROM "InvStockList" WHERE id = ?`,
        args: [stockId],
    });
    if (!res?.rows || res.rows.length === 0) return 'NOT_FOUND';
    if (res.rows[0].ulId !== ulId) return 'FORBIDDEN';
    return null;
}

export async function GET(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        // Avant toute lecture en base : `getOrCreateStockQrToken` écrit le token
        // s'il manque, un refus tardif aurait déjà eu un effet de bord.
        if (isQrBlocked(session.user.roles || [])) {
            return forbiddenResponse('Compte inactif');
        }

        const { id } = await params;
        const ulId = session.user.ulId || 'default';

        // Hors transaction : cette fonction contient du DDL.
        await ensureStockTableExists();

        const scope = await checkStockScope(id, ulId);
        if (scope === 'NOT_FOUND') {
            return NextResponse.json({ error: 'Stock introuvable' }, { status: 404 });
        }
        if (scope === 'FORBIDDEN') {
            return forbiddenResponse('Ce stock appartient à une autre unité locale');
        }

        const token = await getOrCreateStockQrToken(id);
        if (!token) {
            return NextResponse.json({ error: 'Stock introuvable' }, { status: 404 });
        }

        return NextResponse.json({ token });
    } catch (e) {
        console.error('GET /api/inventory/stocks/[id]/qr-token error:', getErrorMessage(e));
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

/**
 * Identique au GET — conservé pour la cohérence sémantique, utilisé par la modale.
 * Il hérite donc de TOUTES ses gardes, `isQrBlocked` comprise. Ne pas le réécrire
 * en copie indépendante : la garde se perdrait au premier oubli.
 */
async function postHandler(
    request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    return GET(request, { params });
}

async function deleteHandler(
    _request: Request,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const session = await auth();
        if (!session?.user) {
            return unauthorizedResponse();
        }

        // `canAccessAdminPanel || canManageInventory` plus bas ne suffit pas : ils sont
        // satisfaits par `['ADMIN','INACTIF']`. La garde d'inactivité vient donc en premier.
        if (isQrBlocked(session.user.roles || [])) {
            return forbiddenResponse('Compte inactif');
        }

        const { id } = await params;
        const ulId = session.user.ulId || 'default';

        await ensureStockTableExists();

        // Le scope d'UL est contrôlé AVANT le rôle : un admin d'une autre UL
        // n'a pas plus à régénérer ce token qu'à le lire.
        const scope = await checkStockScope(id, ulId);
        if (scope === 'NOT_FOUND') {
            return NextResponse.json({ error: 'Stock introuvable' }, { status: 404 });
        }
        if (scope === 'FORBIDDEN') {
            return forbiddenResponse('Ce stock appartient à une autre unité locale');
        }

        const roles = session.user.roles || [];
        if (!canAccessAdminPanel(roles) && !canManageInventory(roles)) {
            return forbiddenResponse();
        }

        const token = await regenerateStockQrToken(id);
        if (!token) {
            return NextResponse.json({ error: 'Stock introuvable' }, { status: 404 });
        }

        return NextResponse.json({ token });
    } catch (e) {
        console.error('DELETE /api/inventory/stocks/[id]/qr-token error:', getErrorMessage(e));
        return NextResponse.json({ error: 'Erreur serveur' }, { status: 500 });
    }
}

export const POST = withAudit(postHandler, { action: "Génération du QR code d'un stock", entityType: 'inventoryStock' });
export const DELETE = withAudit(deleteHandler, { action: "Régénération du QR code d'un stock", entityType: 'inventoryStock' });
