import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { unauthorizedResponse } from '@/lib/apiAuth';
import { getErrorMessage } from '@/lib/utils/error';
import { ROLES } from '@/lib/roles';
import { parisToday } from '@/lib/themes/catalog';
import {
    activeAlertKeys,
    buildDesinfDigestMessage,
    buildDesinfMessage,
    buildStockDigestTitle,
    buildStockDigestMessage,
    DESINF_DIGEST_TITLE,
    detectDesinfAlerts,
    detectStockDigests,
    isLow,
    normalizeDay,
    restrictDigest,
    staleItemLowKeys,
    type DesinfAlert,
    type DesinfVehicle,
    type StockBatch,
    type StockItem,
} from '@/lib/alerts/detect';
import { sendControlsDigests } from '@/lib/alerts/controlsCheck';
import { checkPapers, sendPapersReminders } from '@/lib/alerts/papersCheck';
import { sendReminders } from '@/lib/alerts/remindersCheck';
import { claimKeys, deleteKeys, loadSentKeys, purgeOldAlerts } from '@/lib/alerts/store';

/** Libère des clés réservées sans jamais lever (appelé depuis un catch). */
async function releaseQuietly(keys: string[]): Promise<void> {
    try {
        await deleteKeys(keys);
    } catch (e: unknown) {
        console.error('[daily-alerts] libération des clés impossible :', getErrorMessage(e));
    }
}

/** Contenu d'un envoi : le véhicule s'il est seul, sinon un résumé. */
function desinfNotice(alerts: DesinfAlert[]) {
    if (alerts.length > 1) {
        const message = buildDesinfDigestMessage(alerts);
        return {
            headings: { fr: DESINF_DIGEST_TITLE, en: DESINF_DIGEST_TITLE },
            contents: { fr: message, en: message },
            mail: { kind: 'desinfection-digest' as const, alerts },
            url: '/vehicles',
        };
    }
    const [{ stage, vehicle }] = alerts;
    const { title, message } = buildDesinfMessage(alerts[0]);
    return {
        headings: { fr: title, en: title },
        contents: { fr: message, en: message },
        mail: {
            kind: stage === 'overdue' ? 'desinfection-overdue' as const : 'desinfection-soon' as const,
            vehicle: vehicle.name,
            dueDate: vehicle.nextDesinfMaxDate,
        },
        url: `/vehicles/${encodeURIComponent(vehicle.name)}`,
    };
}

interface DeadlineAlerts {
    desinfAlerts: number;
    stockDigests: number;
    /** Clés dont la condition est toujours vraie, à ne pas purger. */
    activeKeys: Set<string>;
}

/** Désinfection et stock. */
async function sendDeadlineAlerts(today: string, sentKeys: Set<string>): Promise<DeadlineAlerts> {
    const vehiclesRes = await db.execute(`
        SELECT id, name, ulId, nextDesinfMaxDate
        FROM "Vehicle"
        WHERE desinfTracking = 1 AND nextDesinfMaxDate IS NOT NULL AND ulId IS NOT NULL AND ulId != 'default'
    `);
    const vehicles: DesinfVehicle[] = vehiclesRes.rows.flatMap(row => {
        const nextDesinfMaxDate = normalizeDay(row.nextDesinfMaxDate);
        return nextDesinfMaxDate
            ? [{ id: row.id as string, name: row.name as string, ulId: row.ulId as string, nextDesinfMaxDate }]
            : [];
    });

    const batchesRes = await db.execute(`
        SELECT b.id AS batchId, b.itemId, i.name AS itemName, i.ulId, b.expiryDate
        FROM "InvBatch" b
        JOIN "InvItem" i ON b.itemId = i.id
        WHERE b.quantity > 0 AND b.expiryDate IS NOT NULL AND i.ulId IS NOT NULL AND i.ulId != 'default'
    `);
    const batches: StockBatch[] = batchesRes.rows.flatMap(row => {
        const expiryDate = normalizeDay(row.expiryDate);
        return expiryDate
            ? [{
                batchId: row.batchId as string,
                itemId: row.itemId as string,
                itemName: row.itemName as string,
                ulId: row.ulId as string,
                expiryDate,
            }]
            : [];
    });

    const itemsRes = await db.execute(`
        SELECT id, name, ulId, quantity, minStock
        FROM "InvItem"
        WHERE minStock IS NOT NULL AND ulId IS NOT NULL AND ulId != 'default'
    `);
    const items: StockItem[] = itemsRes.rows.map(row => ({
        id: row.id as string,
        name: row.name as string,
        ulId: row.ulId as string,
        quantity: Number(row.quantity),
        minStock: Number(row.minStock),
    }));

    // Un produit repassé au-dessus de son minimum (ou supprimé) perd sa clé :
    // la prochaine chute sous le minimum déclenchera une nouvelle alerte.
    const lowItemIds = new Set(items.filter(isLow).map(item => item.id));
    const stale = staleItemLowKeys(sentKeys, lowItemIds);
    await deleteKeys(stale);
    stale.forEach(key => sentKeys.delete(key));

    // Le repère « commandé » du récap Stock faible n'a de sens que tant que l'article
    // reste sous son minimum : on l'efface dès qu'il en sort. Sans effet sur les alertes.
    try {
        await db.execute(`UPDATE "InvItem" SET orderedAt = NULL WHERE orderedAt IS NOT NULL AND (minStock IS NULL OR quantity >= minStock)`);
    } catch (e: unknown) {
        console.error('[daily-alerts] remise à zéro des « commandé » ignorée', getErrorMessage(e));
    }

    const ulRes = await db.execute(`SELECT id, name FROM "UniteLocale"`);
    const ulNames = new Map(ulRes.rows.map(row => [row.id as string, row.name as string]));

    const { sendPushNotification } = await import('@/lib/push');
    let desinfAlerts = 0;
    let stockDigests = 0;

    // Un envoi par UL, quel que soit le nombre de véhicules. Isolation par UL : une erreur n'empêche pas les autres.
    const desinfByUl = new Map<string, DesinfAlert[]>();
    for (const alert of detectDesinfAlerts(vehicles, today, sentKeys)) {
        desinfByUl.set(alert.vehicle.ulId, [...(desinfByUl.get(alert.vehicle.ulId) ?? []), alert]);
    }
    for (const [ulId, alerts] of desinfByUl) {
        let claimed: string[] = [];
        try {
            claimed = await claimKeys(alerts.map(alert => alert.key));
            if (claimed.length === 0) continue;
            const mine = alerts.filter(alert => claimed.includes(alert.key));
            const sent = await sendPushNotification({
                roles: ['ADMIN', ROLES.RESP_VEHICULE, 'CHVPSP'],
                ...desinfNotice(mine),
                ulId,
            });
            if (sent === false) {
                await deleteKeys(claimed);
                continue;
            }
            desinfAlerts += mine.length;
        } catch (e: unknown) {
            await releaseQuietly(claimed);
            console.error('[daily-alerts] désinfections ignorées', ulId, getErrorMessage(e));
        }
    }

    // Isolation par UL.
    for (const digest of detectStockDigests(batches, items, today, sentKeys)) {
        let claimed: string[] = [];
        try {
            claimed = await claimKeys(digest.keys);
            if (claimed.length === 0) continue;
            const mine = restrictDigest(digest, new Set(claimed));
            const title = buildStockDigestTitle(ulNames.get(digest.ulId) ?? null);
            const message = buildStockDigestMessage(mine);
            const sent = await sendPushNotification({
                roles: [ROLES.ADMIN, ROLES.RESP_INVENTAIRE],
                headings: { fr: title, en: title },
                contents: { fr: message, en: message },
                mail: { kind: 'stock-digest', digest: mine },
                url: '/inventory',
                ulId: digest.ulId,
            });
            if (sent === false) {
                await deleteKeys(claimed);
                continue;
            }
            stockDigests++;
        } catch (e: unknown) {
            await releaseQuietly(claimed);
            console.error('[daily-alerts] résumé de stock ignoré', digest.ulId, getErrorMessage(e));
        }
    }

    return { desinfAlerts, stockDigests, activeKeys: activeAlertKeys(vehicles, batches, items, today) };
}

/** Exécute une étape sans que son échec empêche les suivantes ; `null` en cas d'échec. */
async function attempt<T>(label: string, step: () => Promise<T>): Promise<T | null> {
    try {
        return await step();
    } catch (e: unknown) {
        console.error(`[daily-alerts] ${label} :`, getErrorMessage(e));
        return null;
    }
}

/** Les mails partent après la réponse, dans la même durée maximale. */
export const maxDuration = 300;

// Route sécurisée par Vercel Cron (CRON_SECRET), sans auth NextAuth.
export async function GET(request: Request) {
    const authHeader = request.headers.get('authorization');
    if (process.env.CRON_SECRET && authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
        return unauthorizedResponse();
    }

    try {
        const now = new Date();
        const today = parisToday(now);

        // Première lecture de la table : si elle est absente, on échoue (500) AVANT tout envoi.
        const sentKeys = await loadSentKeys();

        // Les délais des papiers démarrent en premier (rapide, sans envoi) ; leurs rappels, qui peuvent
        // être nombreux, passent après les alertes et résumés destinés aux responsables.
        const papers = await attempt('contrôle des papiers impossible', () => checkPapers(today));
        const deadlines = await attempt('désinfection et stock impossibles', () => sendDeadlineAlerts(today, sentKeys));
        const controls = await attempt('contrôles des véhicules impossibles', () => sendControlsDigests(today, sentKeys));
        const actions = await sendReminders(now, sentKeys);
        const reminders = await attempt('rappels des papiers impossibles', () => sendPapersReminders(papers?.due ?? []));
        if (papers && (papers.started > 0 || papers.due.length > 0)) {
            console.log(`[daily-alerts] papiers : ${papers.started} délais démarrés, ${reminders?.sent ?? 0} rappels envoyés, ${reminders?.postponed ?? 0} reportés au prochain contrôle.`);
        }

        if (controls && controls.digests > 0) {
            console.log(`[daily-alerts] contrôles : ${controls.digests} résumés envoyés.`);
        }

        if (actions.recipients > 0 || actions.postponed > 0) {
            console.log(`[daily-alerts] rappels et retards : ${actions.recipients} destinataires prévenus, ${actions.postponed} envois reportés au prochain contrôle.`);
        }

        // Sans la liste complète des clés actives, une purge relancerait des alertes déjà envoyées.
        if (papers && deadlines && controls?.complete && actions.complete) {
            await attempt('purge impossible', () => purgeOldAlerts(new Set([...deadlines.activeKeys, ...papers.activeKeys, ...controls.activeKeys, ...actions.activeKeys])));
        }

        // Un délai de papiers non démarré doit se voir : rien d'autre ne le démarrera avant le prochain contrôle.
        if (!papers || papers.failures > 0 || !deadlines || !controls || !reminders || !actions.complete) {
            return NextResponse.json({ success: false, error: 'Cron Failed' }, { status: 500 });
        }
        return NextResponse.json({ success: true, desinfAlerts: deadlines.desinfAlerts, stockDigests: deadlines.stockDigests });
    } catch (error: unknown) {
        console.error('Error daily alerts:', getErrorMessage(error));
        return NextResponse.json({ success: false, error: 'Cron Failed' }, { status: 500 });
    }
}
